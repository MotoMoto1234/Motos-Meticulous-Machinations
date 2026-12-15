import {registerItemMacros} from "../../../items/shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";
import {registerMedkitRule} from "../../../lib/utilities/medkit.mjs?mmm=809d70322e7e450942f5";
import {registerRequest, requestUser} from "../../../lib/utilities/user-requests.mjs?mmm=809d70322e7e450942f5";
import {ownsActor} from "../../../lib/utilities/spend-permissions.mjs?mmm=809d70322e7e450942f5";
import {ask, buttons, promptSession} from "../../../lib/utilities/prompts.mjs?mmm=809d70322e7e450942f5";

let cpr = "chris-premades";
let rolls = new WeakMap();
let claims = new Map();
let paid = new Map();
let jinxes = {
    snake: "sinEffect0000000", nightmare: "sinEffect0000001", whiskey: "sinEffect0000002",
    cheap: "sinEffect0000003", withered: "sinEffect0000004", bad: "sinEffect0000005", deadMan: "sinEffect0000006"
};

let explanations = {
    snake: "On the target's next turn it can only move, take an Action, or take a Bonus Action. Attacks against you or your allies on that turn trigger 2d6 Psychic damage.",
    nightmare: "Frightened until the end of its next turn (unless immune). It must immediately use its Reaction, if available, to move as far away from you as possible, up to its Speed. Move the token manually.",
    whiskey: "Drop everything currently held. Until the end of its next turn, use the temporary Whiskey Bottle - Pick Up Item activity for each pickup: DC 15 Dexterity save or drop the item immediately. Inventory changes are manual.",
    cheap: "Speed is halved, and attack rolls against the target have Advantage, until the end of its next turn.",
    withered: "Disadvantage on Strength-based attacks, checks, skills, and saving throws until the end of its next turn.",
    bad: "Subtract 1d6 from attack rolls and saving throws until the end of its next turn.",
    deadMan: "Your next attack roll before the end of your next turn: a miss becomes a hit; a hit becomes a Critical Hit; a natural 20 rolls three sets of damage dice."
};

export let sinnerPanel = (heading, body) => `<section style="box-sizing:border-box;border:1px solid #ab8754;border-radius:14px;padding:20px;background:linear-gradient(145deg,#171321,#30202b,#142a25);color:#f3e8d2;line-height:1.6;overflow-wrap:anywhere;"><div style="font-size:10px;letter-spacing:3px;color:#d6b576;">CARDS &bull; BONES &bull; BORROWED FORTUNE</div><h2 style="border:0;color:#ead198;"><i class="fas fa-dice"></i> ${heading}</h2>${body}</section>`;

export function preserveSettings(item, changes) {
    let next = changes.flags[cpr];
    let current = item.flags[cpr].config ?? {};
    for (let option of next.customConfig) {
        if (!Object.hasOwn(current, option.value)) continue;
        if (option.options && !option.options.some(entry => entry.value === current[option.value])) continue;
        next.config[option.value] = current[option.value];
    }
}

export async function animate(item, token, key) {
    try {
        let {itemUtils} = chrisPremades.utils;
        if (!token || !globalThis.Sequence || !itemUtils.getConfig(item, "playAnimation")) return;
        let file = itemUtils.getConfig(item, key + "Animation");
        if (!file || !globalThis.Sequencer?.Database?.entryExists(file)) return;
        let opacity = Number(itemUtils.getConfig(item, "opacityPercent")) / 100;
        if (!Number.isFinite(opacity) || opacity <= 0) return;
        await new Sequence().effect().file(file).atLocation(token).scaleToObject(1.6).opacity(Math.min(1, opacity)).play();
    } catch (error) {
        console.warn("MMM | Sinner animation unavailable", error);
    }
}

function prepare({trigger, workflow}) {
    if (workflow.aborted || workflow.hitTargets.size !== 1 || rolls.has(workflow)) return;
    let {itemUtils, workflowUtils} = chrisPremades.utils;
    if (!workflowUtils.isAttackType(workflow, "attack") || !itemUtils.getItemByIdentifier(workflow.actor, "sneakAttack")?.system.uses.value) return;
    let mode = itemUtils.getConfig(trigger.entity, "hexSlingerMode");
    rolls.set(workflow, {
        feature: trigger.entity, target: workflow.hitTargets.first(), before: new Set(workflow.damageRolls), mode,
        naturalCritical: mode === "criticalChoice" && workflow.isCritical && workflow.attackRoll?.isCritical
    });
}

function capture({trigger, workflow}) {
    let pending = rolls.get(workflow);
    if (!pending?.before || pending.feature !== trigger.entity) return;
    let added = workflow.damageRolls.filter(roll => !pending.before.has(roll));
    delete pending.before;
    if (added.length !== 1 || !(added[0].total > 0)) {
        if (added.length > 1) ui.notifications.warn("Cannot isolate Sneak Attack. Resolve Hex Slinger manually. No use was spent.");
        return;
    }
    let sneak = added[0];
    if (pending.mode === "choose") pending.selection = "paid";
    else if (pending.naturalCritical && workflow.isCritical) pending.selection = "free";
    else {
        let faces = sneak.dice.filter(die => die.faces === 6).flatMap(die => die.results
            .filter(result => result.active !== false && !result.discarded).map(result => result.result));
        if (faces.length < 2) {
            ui.notifications.info("Hex Slinger needs two rolled Sneak Attack d6s. No use was spent.");
            return;
        }
        pending.faces = faces.slice(0, 2);
        pending.total = faces[0] + faces[1];
    }
    pending.damageType = sneak.options.type || workflow.defaultDamageType;
}

function trackDamage({trigger, workflow, ditem}) {
    let pending = rolls.get(workflow);
    if (!pending?.damageType || pending.feature !== trigger.entity || ditem.damageSelector !== "combinedDamage") return;
    if (ditem.targetUuid === pending.target.document.uuid) pending.damage = ditem;
}

function validHit(workflow, {feature, target, damage, damageType}) {
    return !workflow.aborted && workflow.actor.items.get(feature.id) === feature && workflow.hitTargets.size === 1
        && workflow.hitTargets.has(target) && target.document.object === target && damage?.wasHit
        && damage.actorUuid === target.actor?.uuid && (damage.hpDamage > 0 || damage.tempDamage > 0)
        && damage.damageDetails.defaultDamage.some(part => part.type === damageType && part.value > 0 && !part.active?.absorption);
}

function canPay(feature, payment, borrowed) {
    if (payment === "charge") return feature.system.uses.value > 0;
    if (payment === "inspiration") return !!borrowed && !!feature.actor.system.attributes.inspiration;
    return payment === "free" && chrisPremades.utils.itemUtils.getConfig(feature, "hexSlingerMode") === "criticalChoice";
}

async function spend(sender, {actorUuid, itemId, effectUuid, payment, rollId}) {
    if (game.users.activeGM && game.users.activeGM.id !== game.user.id) return false;
    let previous = claims.get(actorUuid) ?? Promise.resolve();
    let claim = previous.catch(() => {}).then(async () => {
        let actor = await fromUuid(actorUuid);
        let feature = actor?.items?.get(itemId);
        if (!ownsActor(sender, actor) || feature?.flags[cpr]?.info?.identifier !== "hexSlinger") return false;
        let effect = await fromUuid(effectUuid);
        let state = effect?.flags?.[cpr]?.sinner;
        if (!effect?.active || effect.origin !== feature.uuid || state?.sourceActorUuid !== actorUuid ||
            !Object.hasOwn(jinxes, state.kind) || state.rollId !== rollId || paid.has(rollId)) return false;
        let borrowed = chrisPremades.utils.itemUtils.getItemByIdentifier(actor, "borrowedLuck");
        if (!canPay(feature, payment, borrowed)) return false;
        let spent = feature.system.uses.spent;
        if (payment === "charge" && !await feature.update({"system.uses.spent": spent + 1})) return false;
        let inspiration = payment !== "inspiration";
        try {
            if (borrowed && !!actor.system.attributes.inspiration !== inspiration &&
                !await actor.update({"system.attributes.inspiration": inspiration})) throw new Error("Borrowed Luck update cancelled");
        } catch (error) {
            if (payment === "charge" && feature.system.uses.spent === spent + 1) await feature.update({"system.uses.spent": spent});
            throw error;
        }
        let replaced = effect.parent.effects.filter(other => {
            let previous = other.flags[cpr]?.sinner;
            return other.origin === feature.uuid && previous?.kind === state.kind && paid.get(previous.rollId) === other.uuid;
        }).map(other => other.uuid);
        paid.set(rollId, effect.uuid);
        if (paid.size > 256) paid.delete(paid.keys().next().value);
        return {replaced};
    });
    claims.set(actorUuid, claim);
    try {
        return await claim;
    } finally {
        if (claims.get(actorUuid) === claim) claims.delete(actorUuid);
    }
}

async function resolve({trigger, workflow}) {
    let pending = rolls.get(workflow);
    if (!pending || pending.feature !== trigger.entity || pending.resolved || !validHit(workflow, pending)) return;
    pending.resolved = true;
    let {actorUtils, itemUtils, effectUtils, genericUtils, tokenUtils} = chrisPremades.utils;
    let {total, feature, target} = pending;
    let phase = workflow.currentAction;
    let session = promptSession(workflow.actor, () => workflow.currentAction === phase && validHit(workflow, pending));
    let kind, payment;
    let borrowed = itemUtils.getItemByIdentifier(workflow.actor, "borrowedLuck");
    let charges = Number(trigger.entity.system.uses.value ?? 0);
    let inspired = Boolean(workflow.actor.system.attributes.inspiration);
    let free = pending.selection === "free";
    let payments = [];
    if (charges) payments.push(["Use Hex Slinger (" + charges + " remaining)", "charge"]);
    if (borrowed && inspired) payments.push(["Spend Heroic Inspiration instead", "inspiration"]);
    if (!free && !payments.length) return;
    payments.push(["Keep my luck - decline", "decline"]);
    let borrowedNote = borrowed ? "<p>Borrowed Luck: spending a charge grants Heroic Inspiration if you lack it. Spending Inspiration does not grant it back.</p>" : "";
    if (pending.selection) {
        let options = Object.keys(explanations).map(value => ({value, label: feature.effects.get(jinxes[value]).name.replace("Hex Slinger - ", "")}));
        let details = `<div style="max-height:34vh;overflow-y:auto;padding-right:8px;">` + options.map(({label, value}) =>
            "<p><strong>" + label + "</strong><br>" + explanations[value] + "</p>").join("") + "</div>";
        if (free) {
            let choices = options.map(({label, value}) => [label, value]);
            choices.push(["Let this opportunity pass", "decline"]);
            kind = await buttons(session, "Hex Slinger - A Critical Twist of Fate", sinnerPanel("Choose Your Free Jinx",
                "<p>Your natural Critical Hit dealt Sneak Attack damage. Choose any jinx <strong>without spending a Hex Slinger use or Heroic Inspiration</strong>.</p>"
                + (borrowed && !inspired ? "<p><strong>Borrowed Luck</strong> also grants you Heroic Inspiration when you accept.</p>" : "")
                + details), choices);
            payment = "free";
        } else {
            let selection = await ask(session, {
                title: "Hex Slinger",
                content: sinnerPanel("Choose Your Jinx", "<p>Your Sneak Attack dealt damage. Pick any jinx and choose how to pay for it.</p>" + borrowedNote + details),
                inputs: [["selectOption", [{label: "Jinx", name: "jinx", options: {options, currentValue: "cheap"}}]],
                    ["button", payments.map(([label, name]) => ({label, name})), {displayAsRows: true}]]
            });
            kind = selection?.jinx;
            payment = selection?.buttons;
        }
        if (!Object.hasOwn(explanations, kind)) return;
    } else {
        kind = total === 2 ? "snake" : total <= 4 ? "nightmare" : total <= 6 ? "whiskey" : total === 7 ? "cheap" : total <= 9 ? "withered" : total <= 11 ? "bad" : "deadMan";
        let name = feature.effects.get(jinxes[kind]).name;
        payment = await buttons(session, name, sinnerPanel(name,
            "<p>The first two Sneak Attack dice rolled <strong>" + pending.faces.join(" + ") + " = " + total + "</strong>.</p><p>" + explanations[kind] + "</p><p>Unleash this jinx?</p>"
            + borrowedNote), payments);
    }
    if (!session.valid() || !free && !payments.some(([, value]) => value === payment && value !== "decline")) return;
    if (!canPay(feature, payment, itemUtils.getItemByIdentifier(workflow.actor, "borrowedLuck"))) {
        ui.notifications.warn("The selected Hex Slinger resource is no longer available.");
        return;
    }
    let rollId = workflow.itemCardUuid || foundry.utils.randomID();
    let recipient = kind === "deadMan" ? workflow.actor : target.actor;
    let data = feature.effects.get(jinxes[kind]).toObject();
    delete data._id;
    data.origin = trigger.entity.uuid;
    data.flags["chris-premades"].sinner = {kind, rollId, started: false, sourceActorUuid: workflow.actor.uuid, sourceTokenUuid: workflow.token.document.uuid};
    let combat = (kind === "deadMan" ? workflow.token : target)?.combatant?.parent ?? game.combat;
    let tracked = combat?.started && combat.combatants.some(entry => entry.actor?.uuid === recipient.uuid);
    data.duration = tracked
        ? {startRound: combat.round, startTurn: combat.turn, combat: combat.id}
        : {seconds: 12, startTime: game.time.worldTime};
    data.flags.dae = {...data.flags.dae, stackable: "multi"};
    data.flags.dae.specialDuration = tracked ? ["turnEnd", "combatEnd"] : [];
    if (kind === "nightmare" && actorUtils.checkTrait(recipient, "ci", "frightened")) data.statuses = [];
    let matches = effect => effect.flags[cpr]?.sinner?.kind === kind && effect.origin === feature.uuid;
    let previous = new Set(recipient.effects.filter(matches).map(old => old.uuid));
    let effect = await effectUtils.createEffect(recipient, data, {animate: false});
    if (!effect) {
        ui.notifications.warn("The jinx could not be applied. No use was spent.");
        return;
    }
    let committed = false;
    try {
        if (session.valid() && itemUtils.getConfig(feature, "hexSlingerMode") === pending.mode) {
            committed = await requestUser(game.users.activeGM?.id ?? game.user.id, "sinnerPayment", {
                actorUuid: workflow.actor.uuid, itemId: feature.id, effectUuid: effect.uuid, payment, rollId
            });
        }
    } finally {
        if (!committed) {
            await genericUtils.remove(effect);
            ui.notifications.warn("Hex Slinger could not confirm payment. The new jinx was removed.");
        }
    }
    if (!committed) return;
    for (let uuid of committed.replaced) previous.add(uuid);
    for (let old of recipient.effects.filter(matches)) {
        if (previous.has(old.uuid)) await genericUtils.remove(old);
    }
    void animate(feature, kind === "deadMan" ? workflow.token : target, kind);
    let resultText = free
        ? "<p>A natural Critical Hit with Sneak Attack granted this <strong>free chosen jinx</strong>.</p>"
        : pending.selection ? "<p>Hex Slinger granted a <strong>chosen jinx</strong>.</p>"
            : "<p>The designated Sneak Attack dice rolled <strong>" + pending.faces.join(" + ") + " = " + total + "</strong>.</p>";
    let content = sinnerPanel(data.name, resultText + "<p>" + explanations[kind] + "</p>");
    await ChatMessage.implementation.create({speaker: ChatMessage.implementation.getSpeaker({token: workflow.token}), content});
    if (["nightmare", "whiskey", "snake"].includes(kind)) {
        let reactionNote = "";
        if (kind === "nightmare") {
            if (!actorUtils.hasUsedReaction(recipient) && !tokenUtils.checkIncapacitated(target)) {
                await actorUtils.setReactionUsed(recipient);
                reactionNote = "<p><strong>Reaction spent.</strong> Resolve the compulsory movement now.</p>";
            } else reactionNote = "<p>No Reaction is currently available; no compulsory Reaction movement was spent.</p>";
        }
        await buttons(promptSession(recipient), data.name, content + reactionNote, [["Understood", "close"]], {notice: true});
    }
}

async function turnStart({trigger}) {
    if (!trigger.entity.active) return;
    let kind = trigger.entity.flags["chris-premades"]?.sinner?.kind;
    if (!["snake", "whiskey"].includes(kind)) return;
    if (kind === "snake" && !trigger.entity.flags["chris-premades"].sinner.started)
        await chrisPremades.utils.genericUtils.update(trigger.entity, {"flags.chris-premades.sinner.started": true});
    let text = kind === "snake"
        ? "<p>This turn, choose only one: <strong>move, take an Action, or take a Bonus Action</strong>. Attacking the hex slinger or their allies triggers <strong>2d6 Psychic damage</strong>.</p>"
        : "<p>You have dropped what you were holding. Until this turn ends, each time you pick up an item, make a <strong>DC 15 Dexterity save</strong>; on failure, drop it immediately. Use <strong>Whiskey Bottle - Pick Up Item</strong> on your sheet.</p>";
    await buttons(promptSession(trigger.token.actor), trigger.entity.name, sinnerPanel("The House Collects", text), [["Understood", "close"]], {notice: true});
}

async function reprisal({trigger, workflow}) {
    let state = trigger.entity.flags["chris-premades"]?.sinner;
    if (!state?.started || !workflow.attackRoll || workflow.aborted || !trigger.entity.active) return;
    if (workflow.sinnerSnakePunished?.has(trigger.entity.uuid)) return;
    let source = await fromUuid(state.sourceTokenUuid);
    if (!source) return;
    let threatened = Array.from(workflow.targets).some(target => target.actor.uuid === state.sourceActorUuid
        || (source.disposition !== 0 && target.document.disposition === source.disposition));
    if (!threatened) return;
    workflow.sinnerSnakePunished ??= new Set();
    workflow.sinnerSnakePunished.add(trigger.entity.uuid);
    let data = {name: "Snake Eyes - Psychic Reprisal", type: "feat", img: trigger.entity.img, system: {description: {value: ""}, activities: {
        snakeReprisal001: {_id: "snakeReprisal001", type: "damage", activation: {type: "special", value: 0, override: true},
            consumption: {targets: [], spellSlot: false}, target: {affects: {type: "self"}, template: {}, override: true}, range: {units: "self", override: true},
            damage: {critical: {allow: false}, parts: [{number: 2, denomination: 6, types: ["psychic"], custom: {enabled: false}, scaling: {mode: ""}}]}, midiProperties: {confirmTargets: "never"}}
    }}};
    await chrisPremades.utils.workflowUtils.syntheticItemDataRoll(data, workflow.actor, [workflow.token], {options: {workflowOptions: {killAnim: true, allowIncapacitated: true, noProvokeReaction: true}}});
}

async function deadMan({trigger, workflow}) {
    let {workflowUtils, genericUtils} = chrisPremades.utils;
    if (workflow.aborted || !workflow.attackRoll || workflow.sinnerDeadMan || !trigger.entity.active ||
        !workflowUtils.isAttackType(workflow, "attack")) return;
    workflow.sinnerDeadMan = {triple: false};
    if (workflow.targets.size !== 1 || MidiQOL.configSettings().autoCheckHit === "none") {
        ui.notifications.warn("Dead Man consumed. Resolve the upgrade manually for multiple targets or manual hit checking.");
        await genericUtils.remove(trigger.entity);
        return;
    }
    let original = workflow.checkHits;
    let own = Object.hasOwn(workflow, "checkHits");
    workflow.checkHits = async function(options = {}) {
        if (own) workflow.checkHits = original;
        else delete workflow.checkHits;
        if (!trigger.entity.active || workflow.targets.size !== 1 || workflow.aborted) return original.call(workflow, options);
        await original.call(workflow, {...options, noTargetOnUseMacro: true});
        if (workflow.aborted) return;
        let target = workflow.targets.first();
        let alreadyHit = workflow.hitTargets.has(target) || workflow.hitTargetsEC.has(target);
        let natural20 = workflow.attackRoll.dice[0]?.results.some(result => result.active !== false && !result.discarded && result.result === 20);
        workflow.sinnerDeadMan.triple = natural20 && alreadyHit;
        workflow.isCritical = alreadyHit;
        workflow.isFumble = false;
        workflow.hitTargets = new Set([target]);
        workflow.hitTargetsEC = new Set();
        let display = workflow.hitDisplayData?.[target.document.uuid];
        if (display) Object.assign(display, {isHit: true, hitClass: "success", hitSymbol: alreadyHit ? "fa-check-double" : "fa-check",
            hitResultNumeric: alreadyHit ? "Critical: Dead Man" : "Hit: Dead Man"});
        workflow.persistAttackTracker();
        await genericUtils.remove(trigger.entity);
        if (MidiQOL.configSettings().allowUseMacro && !options.noTargetOnUseMacro)
            await workflow.triggerTargetMacros(["isHit"], new Set([target]));
        await ChatMessage.implementation.create({speaker: ChatMessage.implementation.getSpeaker({token: workflow.token}), content: sinnerPanel("Dead Man Collects", "<p>" + (natural20 && alreadyHit ? "Natural 20: this attack rolls three sets of its damage dice." : alreadyHit ? "Your hit becomes a Critical Hit." : "Your miss becomes a normal hit.") + "</p>")});
    };
}

async function thirdDice({workflow}) {
    if (!workflow.sinnerDeadMan?.triple || workflow.sinnerDeadMan.extraAdded || workflow.aborted) return;
    workflow.sinnerDeadMan.extraAdded = true;
    let extra = [];
    for (let roll of workflow.damageRolls) {
        let parts = [];
        for (let die of roll.dice) {
            let number = roll.options.isCritical ? die.options.baseNumber ?? die.number / 2 : die.number / 2;
            if (!Number.isInteger(number) || number <= 0) {
                ui.notifications.warn("Dead Man: a nonstandard critical formula needs manual verification of the third set of dice.");
                continue;
            }
            parts.push(number + "d" + die.faces);
        }
        if (!parts.length) continue;
        let added = await new CONFIG.Dice.DamageRoll(parts.join(" + "), workflow.activity.getRollData(), {
            type: roll.options.type ?? workflow.defaultDamageType, properties: roll.options.properties, isCritical: false
        }).evaluate();
        extra.push(added);
    }
    if (extra.length) await workflow.setDamageRolls([...workflow.damageRolls, ...extra]);
}

async function pickup({workflow}) {
    if (workflow.aborted || !workflow.saveDisplayData?.some(row => Number.isFinite(Number.parseFloat(row.rollTotal)))) return;
    let success = workflow.saves.has(workflow.token);
    if (!success && !workflow.failedSaves.has(workflow.token)) return;
    await buttons(promptSession(workflow.actor), "Whiskey Bottle", sinnerPanel(success ? "Steady Hands" : "Through Your Fingers",
        success ? "<p>You can keep hold of the item.</p>" : "<p>Drop the item immediately. Resolve the drop manually.</p>"),
        [["Understood", "close"]], {notice: true});
}

registerRequest("sinnerPayment", spend);
registerMedkitRule("hexSlinger", [], preserveSettings);
registerItemMacros({identifier: "mmmSinnerHexSlinger", name: "Hex Slinger", midi: {actor: [
    {pass: "damageRollComplete", priority: 214, macro: prepare},
    {pass: "damageRollComplete", priority: 216, macro: capture},
    {pass: "damageRollComplete", priority: 999, macro: thirdDice},
    {pass: "applyDamage", priority: 999, macro: trackDamage},
    {pass: "rollFinished", priority: 450, macro: resolve}
]}});
registerItemMacros({identifier: "mmmSinnerSnakeEyes", name: "Snake Eyes",
    combat: [{pass: "turnStart", priority: 50, macro: turnStart}],
    midi: {actor: [{pass: "postAttackRoll", priority: 50, macro: reprisal}]}});
registerItemMacros({identifier: "mmmSinnerWhiskeyBottle", name: "Whiskey Bottle",
    combat: [{pass: "turnStart", priority: 50, macro: turnStart}]});
registerItemMacros({identifier: "mmmSinnerWhiskeyPickup", name: "Whiskey Bottle - Pick Up Item",
    midi: {item: [{pass: "savesComplete", priority: 50, macro: pickup}]}});
registerItemMacros({identifier: "mmmSinnerDeadMan", name: "Dead Man",
    midi: {actor: [{pass: "postAttackRoll", priority: 90, macro: deadMan}]}});
