import {withinFeet} from "../lib/utilities/distance.mjs?mmm=4f20b322f76d35425579";
import {withAbjurationBreaker} from "../classes/gunslinger/abjuration-breaker.mjs?mmm=4f20b322f76d35425579";
import {buttons, promptSession} from "../lib/utilities/prompts.mjs?mmm=4f20b322f76d35425579";
import {callCounterspell, castingCosts, isCounterspell, refundWorkflowSlots} from "./counterspell-casting.mjs?mmm=4f20b322f76d35425579";
import {freeSetting, managed, moduleId} from "./counterspell-data.mjs?mmm=4f20b322f76d35425579";

let pending = new WeakMap();
let stopped = new WeakSet();
let reviewed = new WeakSet();
let escape = value => foundry.utils.escapeHTML(String(value ?? ""));
let warnedGambits = false;

function components(workflow) {
    let properties = workflow.item.system.properties;
    return ["vocal", "somatic", "material"].filter(key => properties?.has(key));
}

function triggerFor(workflow) {
    let {item, activity} = workflow;
    if (!item || !activity || workflow.workflowOptions?.[managed] || workflow.workflowOptions?.mmmDualTarget || workflow.aborted) return;
    if (item.type === "spell") {
        if (chrisPremades.utils.workflowUtils.isSustainedRoll(workflow)) return;
        let noSlotMethod = ["atwill", "innate"].includes(item.system.method) || item.flags?.dnd5e?.cachedFor;
        let cantripCast = item.system.level === 0 && activity.activation?.type === item.system.activation.type;
        if (activity.consumption?.spellSlot || cantripCast || (noSlotMethod && !activity.midiProperties?.automationOnly)) {
            let visible = components(workflow);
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

function canReact(reactor, source, rule) {
    let actor = reactor?.actor;
    if (!actor || actor.uuid === source.actor?.uuid || reactor.document.parent !== source.document.parent ||
        MidiQOL.hasUsedReaction(actor) || MidiQOL.checkIncapacitated(actor, false, false)) return false;
    if (game.modules.get(moduleId)?.api?.pawnOfTheWyrd?.reserved(actor)) return false;
    let {FRIENDLY, HOSTILE, SECRET} = CONST.TOKEN_DISPOSITIONS;
    let side = reactor.document.disposition;
    let other = source.document.disposition;
    let opposite = (side === FRIENDLY && other === HOSTILE) || (side === HOSTILE && other === FRIENDLY);
    if (rule.free ? !opposite : side === other || side === SECRET || other === SECRET) return false;
    if (rule.vocalOnly && actor.statuses.has("deafened")) return false;
    let distance = MidiQOL.getDistance(reactor, source, {wallsBlock: true, includeCover: true});
    return withinFeet(distance, 60, source.document.parent) && MidiQOL.canSee(reactor, source);
}

function castingClient(token, gm) {
    let scene = token.document.parent.id;
    if (gm.viewedScene === scene || (gm.id === game.user.id && canvas.scene?.id === scene)) return gm;
    let user = chrisPremades.utils.socketUtils.firstOwner(token.actor);
    return user?.active && user.viewedScene === scene && token.actor.testUserPermission(user, "OWNER") ? user : undefined;
}

function panel(title, text) {
    return `<section style="padding:15px 17px;border:1px solid #96afdf;border-radius:11px;background:linear-gradient(135deg,#1d2949,#28213c);color:#eef2ff;overflow-wrap:anywhere">
        <h2 style="margin:0 0 6px;border:0;color:#b7ceff">${title}</h2><p style="margin:0">${text}</p></section>`;
}

async function offer(reactor, source, label, rule, valid) {
    let choices = reactor.actor.items.filter(isCounterspell)
        .flatMap(item => castingCosts(item, rule.free).map(cost => ({...cost, item})))
        .sort((a, b) => Number(!!a.cause) - Number(!!b.cause));
    if (!choices.length || !canReact(reactor, source, rule)) return;
    let title = rule.free ? "Free Counterspell" : "Counterspell";
    let text = `<p><strong>${escape(source.name)}</strong> is using <strong>${escape(label)}</strong>.</p>
        <p>A failed Constitution save stops the ${rule.free ? "attack" : "spell"}.</p>`;
    if (rule.free) text += "<p>Spend your reaction only if the attack stops. Item charges still apply.</p>";
    let reaction = {feature: "counterspell", stage: rule.free ? "free" : "owner", img: choices[0].item.img};
    let spells = new Set(choices.filter(cost => !cost.cause).map(cost => cost.item));
    let options = choices.map((cost, index) => [
        !cost.cause && spells.size > 1 ? `${cost.item.name} · ${cost.label}` : cost.label,
        cost.cause ? `charge-${index}` : String(index)
    ]);
    let answer = await buttons(promptSession(reactor.actor, valid), title, text,
        [...options, ["Decline", "decline"]], {reaction});
    return choices[options.findIndex(([, name]) => name === answer)];
}

async function report(reactor, target, label, result, free) {
    let Chat = ChatMessage.implementation;
    let content = panel(free ? "Free Counterspell" : "Counterspell",
        `<strong>${escape(reactor.name)}</strong> tried to interrupt <strong>${escape(target.name)}</strong> using <strong>${escape(label)}</strong>. ${result}`);
    try {
        await Chat.create({speaker: Chat.getSpeaker({token: reactor.document, actor: reactor.actor}), content});
    } catch (error) {
        console.warn("Machinations could not report Counterspell", error);
    }
}

async function resolve(workflow, candidates, source, label, rule, valid, stopSource) {
    let gm = game.users.activeGM;
    if (!gm?.active) return false;
    let checked = new Set();
    for (let reactor of candidates) {
        if (!valid()) return false;
        if (!reactor.actor || checked.has(reactor.actor.uuid) || !canReact(reactor, source, rule)) continue;
        let client = castingClient(reactor, gm);
        if (!client) continue;
        checked.add(reactor.actor.uuid);
        let choice = await offer(reactor, source, label, rule, () => valid() && canReact(reactor, source, rule));
        if (!choice || !valid() || !canReact(reactor, source, rule)) continue;
        let payload = {
            id: foundry.utils.randomID(), initiator: workflow.token.document.uuid,
            combat: game.combat.uuid, round: game.combat.round, turn: game.combat.turn,
            reactor: reactor.document.uuid, target: source.document.uuid, item: choice.item.uuid, cost: choice.key, free: rule.free
        };
        let onGM = action => callCounterspell(gm, action, payload);
        let onCaster = (action, fields) => callCounterspell(client, action, {...payload, ...fields});
        try {
            if (!await onGM("reserve")) continue;
            let cast;
            try {
                cast = await onCaster("cast");
            } catch (error) {
                await onCaster("refund", {all: true});
                throw error;
            }
            if (!cast || !valid()) {
                await onCaster("refund", {all: true});
                if (!valid()) return false;
                continue;
            }
            if (!rule.free && !await onGM("spend")) {
                await onCaster("refund", {all: true});
                await report(reactor, source, label, "Midi could not record the Reaction. The original action continues.", false);
                continue;
            }

            let saved = rule.free ? await onCaster("save") : undefined;
            if (!valid()) return false;
            if (cast !== "concealed" && (!rule.free || saved === "failed")) {
                let countered = await resolve(workflow, candidates, reactor, "Counterspell", {free: false, vocalOnly: false}, valid,
                    () => onCaster("refund"));
                if (countered) {
                    await report(reactor, source, label, "This Counterspell was countered. Its target can continue.", rule.free);
                    continue;
                }
            }

            if (!valid()) return false;
            let outcome = rule.free ? saved : await onCaster("save");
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
    if (stopped.has(workflow)) return false;
    if (reviewed.has(workflow)) return;
    let rule = triggerFor(workflow);
    let source = workflow.token;
    if (!rule || !source?.actor || !canvas.ready || !game.combat?.started || MidiQOL.configSettings().autoCheckSaves === "none") return;
    let candidates = source.layer.placeables.filter(token => token.actor?.items.some(isCounterspell));
    if (!candidates.length) return;
    if (gambitsEnabled()) {
        if (!warnedGambits && game.user.isGM) {
            warnedGambits = true;
            ui.notifications.info("Turn off Gambit's Counterspell automation to use the MMM Medkit version.");
        }
        return;
    }
    reviewed.add(workflow);
    let combat = game.combat;
    let {round, turn} = combat;
    let valid = () => !workflow.aborted && !source.destroyed && combat.started && game.combat?.uuid === combat.uuid &&
        combat.round === round && combat.turn === turn;
    let resolution = Promise.resolve().then(async () => {
        let result = await resolve(workflow, candidates, source, workflow.item.name, rule, valid, async () => {
            workflow.aborted = true;
            stopped.add(workflow);
            let jobs = [rule.free ? undefined : refundWorkflowSlots(workflow)];
            if (workflow.itemCardUuid) jobs.push(MidiQOL.Workflow.removeItemCardButtons(workflow.itemCardUuid,
                {removeAllButtons: true, removeDamageButtons: true, removeConfirmButtons: true, removeAllDnd5eButtons: true}));
            let [refund] = await Promise.allSettled(jobs);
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
    for (let method of ["rollAttack", "rollDamage"]) {
        libWrapper.register(moduleId, "MidiQOL.activityTypes.attack.documentClass.prototype." + method,
            function (wrapped, config, ...args) {
                let workflow = config?.workflow;
                if (pending.has(workflow) || stopped.has(workflow) || workflow?.workflowOptions?.mmmReflectPending) return Promise.resolve([]);
                if (method === "rollAttack") return withAbjurationBreaker(wrapped, config, ...args);
                return wrapped(config, ...args);
            }, "MIXED");
    }
});
