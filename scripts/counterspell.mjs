import {buttons, promptSession} from "./prompts.mjs";
import {callCounterspell, castingCosts, isCounterspell, refundWorkflowSlots} from "./counterspell-casting.mjs";
import {freeSetting, managed, moduleId} from "./counterspell-data.mjs";

const pending = new WeakMap();
const stopped = new WeakSet();
const escape = value => foundry.utils.escapeHTML(String(value ?? ""));
let warnedGambits = false;

function components(workflow) {
    const properties = workflow.item.system.properties;
    return ["vocal", "somatic", "material"].filter(key => properties?.has(key));
}

function triggerFor(workflow) {
    const {item, activity} = workflow;
    if (!item || !activity || workflow.workflowOptions?.[managed] || workflow.aborted) return;
    if (item.type === "spell") {
        // A repeat damage/save activity on an existing spell is not a new cast.
        const noSlotMethod = ["atwill", "innate"].includes(item.system.method) || item.flags?.dnd5e?.cachedFor;
        if (activity.consumption?.spellSlot || (noSlotMethod && !activity.midiProperties?.automationOnly)) {
            const visible = components(workflow);
            if (visible.length) return {free: false, vocalOnly: visible.length === 1 && visible[0] === "vocal"};
        }
    } else if (["weapon", "feat"].includes(item.type) && activity.type === "attack" &&
        activity.attack?.type?.classification === "spell" && game.settings.get(moduleId, freeSetting)) {
        return {free: true, vocalOnly: false};
    }
}

function gambitsEnabled() {
    return game.modules.get("gambits-premades")?.active &&
        (game.gpsSettings?.counterspellEnabled ?? MidiQOL.safeGetGameSetting("gambits-premades", "Enable Counterspell"));
}

function feetInScene(feet, scene) {
    const metric = ["m", "meter", "meters"].includes(String(scene.grid.units).toLowerCase());
    return metric ? feet * 0.3048 : feet;
}

function canReact(reactor, source, rule) {
    const actor = reactor?.actor;
    if (!actor || actor.uuid === source.actor?.uuid || reactor.document.parent !== source.document.parent ||
        MidiQOL.hasUsedReaction(actor) || MidiQOL.checkIncapacitated(actor, false, false)) return false;
    const {FRIENDLY, HOSTILE, SECRET} = CONST.TOKEN_DISPOSITIONS;
    const side = reactor.document.disposition;
    const other = source.document.disposition;
    const opposite = (side === FRIENDLY && other === HOSTILE) || (side === HOSTILE && other === FRIENDLY);
    if (rule.free ? !opposite : side === other || side === SECRET || other === SECRET) return false;
    if (rule.vocalOnly && actor.statuses.has("deafened")) return false;
    const distance = MidiQOL.computeDistance(reactor, source, {wallsBlock: true, includeCover: true});
    return distance >= 0 && distance <= feetInScene(60, source.document.parent) && MidiQOL.canSee(reactor, source);
}

function castingClient(token, gm) {
    const scene = token.document.parent.id;
    if (gm.viewedScene === scene || (gm.id === game.user.id && canvas.scene?.id === scene)) return gm;
    const user = chrisPremades.utils.socketUtils.firstOwner(token.actor);
    return user?.active && user.viewedScene === scene && token.actor.testUserPermission(user, "OWNER") ? user : undefined;
}

function panel(title, text) {
    return `<section style="padding:15px 17px;border:1px solid #96afdf;border-radius:11px;background:linear-gradient(135deg,#1d2949,#28213c);color:#eef2ff;overflow-wrap:anywhere">
        <h2 style="margin:0 0 6px;border:0;color:#b7ceff">${title}</h2><p style="margin:0">${text}</p></section>`;
}

async function offer(reactor, source, label, rule, valid) {
    const choices = reactor.actor.items.filter(isCounterspell)
        .flatMap(item => castingCosts(item, rule.free).map(cost => ({...cost, item})));
    if (!choices.length || !canReact(reactor, source, rule)) return;
    const title = rule.free ? "Free Counterspell" : "Counterspell";
    const text = `<strong>${escape(source.name)}</strong> is using <strong>${escape(label)}</strong>. Make them roll a Constitution save to try to stop it.` +
        (rule.free ? " The Reaction is spent if the attack stops. A spell slot is not required." : " Casting spends a Reaction.");
    const answer = await buttons(promptSession(reactor.actor, valid), title, panel(title, text),
        [...choices.map((cost, index) => [escape(choices.some(other => other.item !== cost.item)
            ? `${cost.item.name} · ${cost.label}` : cost.label), String(index)]), ["Decline", "decline"]]);
    return typeof answer === "string" && /^\d+$/.test(answer) ? choices[Number(answer)] : undefined;
}

async function report(reactor, target, label, result, free) {
    const Chat = ChatMessage.implementation;
    const content = panel(free ? "Free Counterspell" : "Counterspell",
        `<strong>${escape(reactor.name)}</strong> tried to interrupt <strong>${escape(target.name)}</strong> using <strong>${escape(label)}</strong>. ${result}`);
    try {
        await Chat.create({speaker: Chat.getSpeaker({token: reactor.document, actor: reactor.actor}), content});
    } catch (error) {
        console.warn("Machinations could not report Counterspell", error);
    }
}

async function resolve(workflow, candidates, source, label, rule, valid, stopSource) {
    const gm = game.users.activeGM;
    if (!gm?.active) return false;
    const checked = new Set();
    for (const reactor of candidates) {
        if (!valid()) return false;
        if (!reactor.actor || checked.has(reactor.actor.uuid) || !canReact(reactor, source, rule)) continue;
        const client = castingClient(reactor, gm);
        if (!client) continue;
        checked.add(reactor.actor.uuid);
        const choice = await offer(reactor, source, label, rule, () => valid() && canReact(reactor, source, rule));
        if (!choice || !valid() || !canReact(reactor, source, rule)) continue;
        const payload = {
            id: foundry.utils.randomID(), initiator: workflow.token.document.uuid,
            combat: game.combat.uuid, round: game.combat.round, turn: game.combat.turn,
            reactor: reactor.document.uuid, target: source.document.uuid, item: choice.item.uuid, cost: choice.key, free: rule.free
        };
        const onGM = action => callCounterspell(gm, action, payload);
        const onCaster = (action, fields) => callCounterspell(client, action, {...payload, ...fields});
        try {
            if (!await onGM("reserve")) continue;
            if (!await onCaster("cast") || !valid()) {
                await onCaster("refund", {all: true});
                if (!valid()) return false;
                continue;
            }
            if (!rule.free && !await onGM("spend")) {
                await onCaster("refund", {all: true});
                await report(reactor, source, label, "Midi could not record the Reaction. The original action continues.", false);
                continue;
            }

            // The free house rule keeps the existing order: the attack must fail its save before anyone can counter the free attempt.
            const saved = rule.free ? await onCaster("save") : undefined;
            if (!valid()) return false;
            if (!rule.free || saved === "failed") {
                const countered = await resolve(workflow, candidates, reactor, "Counterspell", {free: false, vocalOnly: false}, valid,
                    () => onCaster("refund"));
                if (countered) {
                    await report(reactor, source, label, "This Counterspell was countered. Its target can continue.", rule.free);
                    continue;
                }
            }

            if (!valid()) return false;
            const outcome = rule.free ? saved : await onCaster("save");
            if (!valid()) return false;
            if (outcome !== "failed") {
                await report(reactor, source, label, outcome === "passed"
                    ? `The creature passed its save.${rule.free ? " Reaction kept." : ""}`
                    : "No completed save was returned. The original action continues.", rule.free);
                continue;
            }
            if (rule.free && !await onGM("spend")) {
                await report(reactor, source, label, "Midi could not record the Reaction. The attack continues.", true);
                continue;
            }
            try {
                await stopSource();
            } catch (error) {
                console.warn("Machinations could not refund a countered spell slot", error);
                ui.notifications.warn("Counterspell stopped the action. Check whether its spell slot was refunded.");
            }
            await report(reactor, source, label,
                `The creature failed its save. The ${rule.free ? "attack" : "spell"} was stopped. Reaction spent.`, rule.free);
            return true;
        } finally {
            await Promise.allSettled([onGM("release"), onCaster("forget")]);
        }
    }
    return false;
}

async function intercept(workflow) {
    if (pending.has(workflow)) return pending.get(workflow);
    const rule = triggerFor(workflow);
    const source = workflow.token;
    if (!rule || !source?.actor || !canvas.ready || !game.combat?.started || MidiQOL.configSettings().autoCheckSaves === "none") return;
    const candidates = source.layer.placeables.filter(token => token.actor?.items.some(isCounterspell));
    if (!candidates.length) return;
    if (gambitsEnabled()) {
        if (!warnedGambits && game.user.isGM) {
            warnedGambits = true;
            ui.notifications.info("Turn off Gambit's Counterspell automation to use the MMM Medkit version.");
        }
        return;
    }
    const combat = game.combat;
    const {round, turn} = combat;
    const valid = () => !workflow.aborted && !source.destroyed && game.combat?.uuid === combat.uuid &&
        combat.round === round && combat.turn === turn;
    const resolution = Promise.resolve().then(async () => {
        const result = await resolve(workflow, candidates, source, workflow.item.name, rule, valid, async () => {
            workflow.aborted = true;
            stopped.add(workflow);
            // Run card cleanup independently even if the slot refund fails.
            const jobs = [rule.free ? undefined : refundWorkflowSlots(workflow)];
            if (workflow.itemCardUuid) jobs.push(MidiQOL.Workflow.removeItemCardButtons(workflow.itemCardUuid,
                {removeAllButtons: true, removeDamageButtons: true, removeConfirmButtons: true, removeAllDnd5eButtons: true}));
            const [refund] = await Promise.allSettled(jobs);
            if (refund.status === "rejected") throw refund.reason;
        });
        if (result) return false;
    }).catch(error => {
        console.warn("Machinations Counterspell could not finish", error);
        if (workflow.aborted) return false;
    }).finally(() => {
        pending.delete(workflow);
    });
    pending.set(workflow, resolution);
    return resolution;
}

Hooks.once("init", () => {
    game.settings.register(moduleId, freeSetting, {
        name: "Free Counterspell Against Spell Attacks",
        hint: "Allow 2024 Counterspell against spell attacks made by weapons and features. The Reaction is spent if the attack stops.",
        scope: "world", config: true, type: Boolean, default: false
    });
});

Hooks.once("ready", () => {
    Hooks.on("midi-qol.prePreambleComplete", intercept);
    for (const method of ["rollAttack", "rollDamage"]) {
        libWrapper.register(moduleId, "MidiQOL.activityTypes.attack.documentClass.prototype." + method,
            function (wrapped, config, ...args) {
                const workflow = config?.workflow;
                if (pending.has(workflow) || stopped.has(workflow)) return Promise.resolve([]);
                return wrapped(config, ...args);
            }, "MIXED");
    }
});
