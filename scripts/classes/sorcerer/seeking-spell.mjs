import {pointsLine, preferences} from "./metamagic-preferences.mjs?mmm=4f20b322f76d35425579";
import {prepaid, registerMetamagic} from "./metamagic-chooser.mjs?mmm=4f20b322f76d35425579";

let armed = new WeakSet();
let payments = new WeakMap();
let reactionChecks = new WeakMap();

Hooks.on("midi-qol.ReactionFilter", (activities, {workflow}, type, uuids) => {
    let check = reactionChecks.get(workflow);
    if (!check || !["reactionattacked", "reaction", "reactionmissed"].includes(type)) return;
    if (!check.rechecking && type === "reactionmissed" && uuids.length) {
        check.deferredMiss = true;
        return false;
    }
    let prior = check.offered.get(type);
    if (check.rechecking && prior) {
        if (type === "reactionattacked" || uuids.every(uuid => prior.has(uuid))) return false;
        for (let i = uuids.length - 1; i >= 0; i--) if (prior.has(uuids[i])) uuids.splice(i, 1);
        for (let i = activities.length - 1; i >= 0; i--) if (prior.has(activities[i].uuid)) activities.splice(i, 1);
    }
    check.offered.set(type, new Set(uuids));
});

function costActivity(feature) {
    if (prepaid(feature)) return feature;
    let activity = feature.system.activities.get("utilityMeSSclass");
    let cost = activity?.consumption.targets[0];
    if (cost?.type !== "itemUses") return;
    let pool = feature.actor.items.get(cost.target);
    if (pool) return pool.system.uses.value >= 1 ? activity : undefined;
    if (cost.target !== "sorcery-points") return;
    pool = feature.actor.itemTypes.feat.find(item => item.system.identifier === cost.target);
    if (pool?.system.uses.value >= 1)
        return activity.clone({consumption: {targets: [{...cost.toObject(), target: pool.id}]}});
}

function dieChoices(roll) {
    let die = roll.terms[0];
    if (die?.faces !== 20) return [];
    let keep = die.modifiers.some(modifier => /^k[hl]1?$/i.test(modifier));
    return die.results.flatMap((result, i) => !result.rerolled && (result.active || (keep && result.discarded)) ? [i] : []);
}

async function chooseDie(workflow, target, roll, choices, feature) {
    let escape = foundry.utils.escapeHTML;
    let mode = roll.options.rollMode ?? game.settings.get("core", "rollMode");
    let user = mode === "blindroll" ? game.users.activeGM?.id : game.user.isGM ?
        chrisPremades.utils.socketUtils.firstOwner(workflow.actor, true) : game.user.id;
    if (!user) return;
    let config = {
        window: {title: "Seeking Spell", icon: "fa-solid fa-compass"}, classes: ["mmm-seeking-dialog"],
        modal: false, rejectClose: false, position: {width: 435},
        content: `<section>${pointsLine(workflow.actor, feature)}<strong>${escape(workflow.item.name)}</strong><p>Your attack total of <b>${roll.total}</b> missed ${escape(target.name)}.</p>
            <p>${prepaid(feature) ? "Reroll one d20 with the scroll." : "Spend 1 Sorcery Point to reroll one d20."} ${choices.length > 1 ? "Choose a die. The original keep rule still applies." : "You must use the new roll."}</p></section>`,
        buttons: [{action: "skip", label: "Keep the miss", default: true},
            ...choices.map(i => ({action: "die" + i, icon: "fa-solid fa-dice-d20",
                label: `Reroll ${roll.terms[0].results[i].result}${choices.length > 1 && roll.terms[0].results[i].active ? " (kept)" : ""}`}))]};
    let Dialog = foundry.applications.api.DialogV2;
    let answer = user === game.user.id ? await Dialog.wait(config) : await Dialog.query(user, "wait", config);
    return choices.find(i => answer === "die" + i);
}

async function replaceDie(snapshot, index, feature) {
    let revised = Roll.fromJSON(snapshot);
    if (revised.options.attributions) revised.options.attributions = revised.options.attributions.filter(entry =>
        !["naturalCrit", "naturalFumble"].includes(entry.source));
    let die = revised.terms[0];
    let keep = die.modifiers.find(modifier => /^k[hl]1?$/i.test(modifier));
    let modifiers = die.modifiers.filter(modifier => modifier !== keep).join("");
    let replacement = await chrisPremades.utils.rollUtils.rollDice("1d20" + modifiers, {entity: feature});
    for (let i of dieChoices(revised)) {
        die.results[i].active = i !== index;
        die.results[i].discarded = false;
    }
    die.results[index].rerolled = true;
    die.results.push(...replacement.dice[0].results);
    if (keep) die.keep(keep);
    revised._total = revised._evaluateTotal();
    return revised;
}

async function redirect(workflow, target, feature) {
    try {
        let {itemUtils} = chrisPremades.utils;
        if (!workflow.token || !itemUtils.getConfig(feature, "playAnimation") || !globalThis.Sequence) return;
        let file = itemUtils.getConfig(feature, "redirectAnimation")?.trim();
        let opacity = Math.clamp(Number(itemUtils.getConfig(feature, "animationOpacity")) / 100, 0, 1);
        if (!file || !opacity || (file.startsWith("jb2a.") && !Sequencer.Database.entryExists(file))) return;
        let from = workflow.token.center, to = target.center;
        let dx = to.x - from.x, dy = to.y - from.y;
        let bend = canvas.grid.size * 0.7 / (Math.hypot(dx, dy) || 1);
        let start = {x: to.x - dx * .3 - dy * bend, y: to.y - dy * .3 + dx * bend};
        let sequence = new Sequence();
        let effect = sequence.effect().file(file).atLocation(start).stretchTo(target)
            .missed(!workflow.hitTargets.has(target) && !workflow.hitTargetsEC.has(target)).duration(650).opacity(opacity);
        let mode = workflow.attackRoll.options.rollMode ?? game.settings.get("core", "rollMode");
        if (mode === "selfroll") effect.forUsers([game.user.id]);
        if (["blindroll", "gmroll"].includes(mode)) effect.forUsers(game.users.filter(user =>
            user.isGM || (mode === "gmroll" && user === game.user)).map(user => user.id));
        await sequence.play();
    } catch (error) {
        console.warn("Seeking Spell animation could not play", error);
    }
}

async function offer(workflow, feature, target, original, seen) {
    let phase = workflow.currentAction;
    let snapshot = JSON.stringify(original);
    let targetAC = target.actor.system.attributes.ac.value;
    let valid = () => !workflow.aborted && MidiQOL.Workflow.getWorkflow(workflow.id) === workflow &&
        workflow.currentAction === phase && workflow.attackRoll === original && JSON.stringify(original) === snapshot &&
        workflow.targets.size === 1 && workflow.targets.has(target) && !workflow.hitTargets.size && !workflow.hitTargetsEC.size &&
        target.actor?.system.attributes.ac.value === targetAC &&
        (prepaid(feature) || workflow.actor.items.get(feature.id) === feature);
    let choices = dieChoices(original);
    if (!choices.length || !valid() || !costActivity(feature)) return false;
    let index = await chooseDie(workflow, target, original, choices, feature);
    if (index === undefined || !valid()) return false;
    if (!payments.has(workflow.actor)) payments.set(workflow.actor, new foundry.utils.Semaphore(1));
    return payments.get(workflow.actor).add(async () => {
        if (!valid() || !costActivity(feature)) return false;
        let revised = await replaceDie(snapshot, index, feature);
        let cost = costActivity(feature);
        if (!valid() || !cost) return false;
        let card = {};
        let paid = prepaid(feature) || await cost.consume({consume: {resources: true}}, card);
        let receipt = card.data?.flags?.dnd5e?.use?.consumed;
        if (!paid || !valid()) {
            if (receipt) await cost.refund(receipt);
            return false;
        }
        try {
            revised.data = original.data;
            await workflow.setAttackRoll(revised);
        } catch (error) {
            await workflow.setAttackRoll(original);
            if (receipt) await cost.refund(receipt);
            throw error;
        }
        seen.add(revised);
        return true;
    });
}

async function checkAttack(workflow, feature, checkHits, options, seen) {
    let original = workflow.attackRoll;
    if ((!prepaid(feature) && preferences(workflow.actor).seeking === false) || !original || seen.has(original) || options.noTargetOnUseMacro || workflow.targets.size !== 1 ||
        workflow.useActiveDefence || !costActivity(feature)) return checkHits(options);
    seen.add(original);
    let target = workflow.targets.first();
    let actor = target.actor;
    if (!actor) return checkHits(options);
    // Midi rolls defender-granted attack formulas inside each hit check and exposes no replay of that die.
    let grants = actor.flags["midi-qol"]?.grants?.attack?.bonus;
    if (!workflow.isFumble && grants && [grants.all, grants[workflow.activity.actionType]].some(value =>
        value && !Number.isNumeric(value) && !new Roll(String(value), actor.getRollData()).isDeterministic))
        return checkHits(options);
    let beforeAC = actor.system.attributes.ac.value;
    let quiet = {...options, noTargetOnUseMacro: true};
    let check = {offered: new Map(), rechecking: false};
    reactionChecks.set(workflow, check);
    let tracker = workflow.attackRollModifierTracker;
    let critical = tracker.critical.get, fumble = tracker.fumble.get;
    try {
        await checkHits(quiet);
        let missed = workflow.hitDisplayData[target.document.uuid];
        let accepted = false;
        if (missed && !workflow.hitTargets.size && !workflow.hitTargetsEC.size) {
            try {
                accepted = await offer(workflow, feature, target, original, seen);
            } catch (error) {
                console.error("Seeking Spell could not complete the reroll", error);
                ui.notifications.warn("Seeking Spell could not complete the reroll.");
            }
        }
        if (accepted) {
            tracker.critical.restore({...critical, natural: false});
            tracker.fumble.restore({...fumble, natural: false});
            delete tracker.attribution.CRIT?.naturalCrit;
            delete tracker.attribution.FUMBLE?.naturalFumble;
            await workflow.processAttackRoll();
        }
        if (accepted || (check.deferredMiss && !workflow.aborted && MidiQOL.Workflow.getWorkflow(workflow.id) === workflow &&
            workflow.targets.has(target) && !workflow.hitTargets.size && !workflow.hitTargetsEC.size)) {
            check.rechecking = true;
            let modifier = workflow.targetACModifiers.get(actor.uuid);
            // Midi reports temporary reaction AC on its hit row. Persistent AC is already on the defender.
            let icon = missed.acIcons.find(icon => icon.img === "modules/midi-qol/icons/reaction.svg");
            let delta = icon ? parseInt(icon.tooltip, 10) - (missed.baseAc - beforeAC) : 0;
            if (delta) workflow.targetACModifiers.set(actor.uuid, (modifier ?? 0) + delta);
            try {
                await checkHits(quiet);
                if (accepted) void redirect(workflow, target, feature);
            } finally {
                if (delta && modifier === undefined) workflow.targetACModifiers.delete(actor.uuid);
                else if (delta) workflow.targetACModifiers.set(actor.uuid, modifier);
            }
        }
    } finally {
        reactionChecks.delete(workflow);
        if (MidiQOL.configSettings().allowUseMacro && !workflow.aborted && MidiQOL.Workflow.getWorkflow(workflow.id) === workflow &&
            workflow.hitDisplayData?.[target.document.uuid]) {
            let hits = new Set([...workflow.hitTargets, ...workflow.hitTargetsEC]);
            await workflow.triggerTargetMacros(["isHit"], hits);
            await workflow.triggerTargetMacros(["isMissed"], workflow.targets.difference(hits));
        }
    }
}

function prepare({config: {workflow}, activity, trigger: {entity: feature}}) {
    if (!activity.hasAttack || (activity.item.type !== "spell" && !["rsak", "msak"].includes(activity.actionType)) ||
        armed.has(workflow)) return;
    armed.add(workflow);
    let seen = new WeakSet();
    let pending = new WeakMap();
    let checkHits = workflow.checkHits.bind(workflow);
    workflow.checkHits = (options = {}) => {
        let roll = workflow.attackRoll;
        if (!roll || options.noTargetOnUseMacro) return checkHits(options);
        if (!pending.has(roll)) {
            let task = checkAttack(workflow, feature, checkHits, options, seen);
            pending.set(roll, task.finally(() => pending.delete(roll)));
        }
        return pending.get(roll);
    };
}

registerMetamagic({identifier: "metamagicSeekingSpell", name: "Metamagic: Seeking Spell", version: "1.0",
    midi: {actor: [{pass: "preTargeting", priority: 5, macro: prepare}]}});
