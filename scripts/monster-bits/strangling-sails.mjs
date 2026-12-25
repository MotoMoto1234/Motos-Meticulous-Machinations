import {registerItemMacros} from "../items/shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {registerMedkitRule} from "../lib/utilities/medkit.mjs?mmm=4f20b322f76d35425579";
import {animationSource} from "../lib/utilities/local-media.mjs?mmm=4f20b322f76d35425579";
import {claim, remove, update} from "../lib/utilities/effect.mjs?mmm=4f20b322f76d35425579";
import {moduleId} from "../lib/utilities/item.mjs?mmm=4f20b322f76d35425579";

let cpr = "chris-premades";
let identifier = "massiveGargantuanMimicStranglingSails";
let macro = "mmmStranglingSails";
let releaseThreshold = 40;
let pending = new WeakSet();
let beforeDamage = new WeakMap();
let splitHits = new WeakMap();

registerMedkitRule(identifier, [], (item, changes) => {
    let old = item.flags[cpr].config ?? {};
    let next = changes.flags[cpr];
    for (let {value} of next.customConfig) next.config[value] = old[value] ?? next.config[value];
});

function bindings(item) {
    return dnd5e.registry.dependents.get(item.uuid).filter(effect =>
        effect.origin === item.uuid && effect.flags[cpr]?.sails?.source && effect.parent.effects.get(effect.id) === effect);
}

async function release(item) {
    await Promise.all(bindings(item).map(remove));
}

async function wrap(item, token, binding, tighten = false) {
    if (!globalThis.Sequence || item.flags.autoanimations?.isEnabled || token.document.hidden) return;
    try {
        let setting = key => chrisPremades.utils.itemUtils.getConfig(item, key);
        if (!setting("playAnimation")) return;
        let opacity = Math.clamp(Number(setting("opacity")) / 100, 0, 1);
        if (!opacity) return;
        let size = Math.max(token.w, token.h) * Math.clamp(Number(setting("bindingSize")) || 120, 50, 250) / 100;
        let file = animationSource(setting("bindingFile"));
        let sequence = new Sequence({softFail: true});
        let sail = sequence.effect().attachTo(token, {bindRotation: false}).opacity(opacity)
            .tieToDocuments([token.document, binding]).fadeIn(100).fadeOut(180);
        if (file) sail.file(file).size(size);
        else {
            for (let i of [-1, 0, 1]) {
                let band = (x, y) => [x * size, (y + i * 0.19 + (i ? -0.32 : 0.42) * x) * size];
                let top = [band(-0.46, -0.09), band(-0.24, -0.03), band(0.08, 0), band(0.42, -0.08)];
                sail.shape("polygon", {points: [...top, band(0.43, 0.05), band(0.1, 0.15), band(-0.21, 0.13), band(-0.44, 0.05)],
                    fillColor: i ? 0xe6d2ac : 0xffedce, fillAlpha: 1, lineColor: 0x65442c, lineSize: size * 0.016});
                sail.shape("polygon", {points: [...top, band(0.06, 0.055), band(-0.24, 0.01)],
                    fillColor: 0xb89c72, fillAlpha: 1, lineSize: 0});
            }
        }
        if (tighten) sail.duration(480);
        else sail.persist();
        for (let axis of ["scale.x", "scale.y"]) {
            sail.animateProperty("spriteContainer", axis, {
                from: tighten ? 1.25 : 1.6, to: tighten ? 0.78 : 1, duration: 400, ease: "easeOutQuad", absolute: true
            });
        }
        await sequence.play();
    } catch (error) {
        console.warn("Strangling Sails animation unavailable", error);
    }
}

function insideMimic(token, source) {
    for (let effect of token.actor.effects) {
        let hold = effect.flags[moduleId]?.swallowed;
        if (hold && effect.active && hold.source === source && hold.target === token.document.uuid) return true;
    }
    return false;
}

function otherCreature(workflow, token) {
    return token.actor?.system.isCreature && token.actor.uuid !== workflow.actor.uuid &&
        !insideMimic(token, workflow.token?.document.uuid);
}

function excludeSource({workflow}) {
    for (let token of workflow.targets) {
        if (!otherCreature(workflow, token)) workflow.targets.delete(token);
    }
}

async function capture({workflow}) {
    let item = workflow.actor.items.get(workflow.item.id);
    if (!item || workflow.aborted || !workflow.token || !claim(workflow, macro)) return;
    let rolls = workflow.tokenSaves;
    let hidden = Boolean(workflow.token.document.hidden || workflow.chatCard?.blind || workflow.chatCard?.whisper?.length);
    for (let target of workflow.failedSaves) {
        if (workflow.aborted || item.actor.statuses.has("dead")) return;
        if (!workflow.targets.has(target) || !otherCreature(workflow, target) || workflow.saves.has(target) ||
            !rolls?.[target.document.uuid] || chrisPremades.utils.actorUtils.checkTrait(target.actor, "ci", "restrained")) continue;
        if (bindings(item).some(effect => effect.parent === target.actor)) continue;
        let effect = await chrisPremades.utils.effectUtils.createEffect(target.actor, {
            name: "Strangling Sails", img: item.img, origin: item.uuid, transfer: false, statuses: ["restrained"],
            description: "<p>Restrained. At the end of each of your turns, the sail tightens for 2d10 bludgeoning damage.</p>",
            flags: {
                dae: {stackable: "multi"}, dnd5e: {dependentOn: item.uuid}, autoanimations: item.flags.autoanimations,
                [cpr]: {macros: {combat: [macro]}, sails: {source: workflow.token.document.uuid, hidden}}
            }
        }, {animate: false});
        if (!effect) continue;
        if (item.actor.statuses.has("dead") || insideMimic(target, workflow.token.document.uuid)) await remove(effect);
        else if (!hidden) void wrap(item, target, effect);
    }
}

async function tighten({trigger}) {
    let {token, previousRound, previousTurn, currentRound, currentTurn} = trigger;
    let combat = game.combat;
    if (!token || !combat?.started || trigger.entity.parent !== token.actor || previousRound < 1 ||
        currentRound < previousRound || (currentRound === previousRound && currentTurn <= previousTurn)) return;
    let turn = [combat.id, previousRound, previousTurn].join("/");
    for (let effect of token.actor.effects) {
        let state = effect.flags[cpr]?.sails;
        if (!state || state.lastTurn === turn || pending.has(effect)) continue;
        let item = fromUuidSync(effect.origin);
        let source = fromUuidSync(state.source)?.object;
        if (!item?.actor || item.actor.statuses.has("dead") || insideMimic(token, state.source)) {
            await remove(effect);
            continue;
        }
        if (!source || source.actor !== item.actor) continue;
        let active = () => token.actor.effects.get(effect.id) === effect && effect.active && effect.statuses.has("restrained") &&
            token.actor.statuses.has("restrained") && !item.actor.statuses.has("dead") && !insideMimic(token, state.source);
        if (!active()) continue;
        pending.add(effect);
        try {
            let {rollUtils, workflowUtils} = chrisPremades.utils;
            let roll = await rollUtils.damageRoll("2d10", item.actor, {type: "bludgeoning"});
            if (!active()) continue;
            await update(effect, {"flags.chris-premades.sails.lastTurn": turn});
            if (!active()) continue;
            if (!state.hidden && !source.document.hidden) void wrap(item, token, effect, true);
            workflowUtils.applyWorkflowDamage(source, roll, "bludgeoning", [token], {flavor: item.name, sourceItem: item});
        } finally {
            pending.delete(effect);
        }
    }
}

function markHit({trigger, workflow, ditem}) {
    let item = trigger.entity;
    if (workflow.aborted || !workflow.attackRoll || !ditem?.wasHit || !ditem.calcDamageOptions?.midi) return;
    let slashing = ditem.damageDetail.reduce((sum, part) => part.type === "slashing" &&
        !part.active?.absorption && !part.active?.type?.absorption ? sum + part.value : sum, 0);
    if (!(slashing > 0) || !bindings(item).length) return;
    workflow.mmmSailsHit ??= foundry.utils.randomID();
    ditem.calcDamageOptions.midi.mmmSails = {
        itemId: item.id, hit: workflow.mmmSailsHit, row: ditem.damageSelector, slashing,
        split: !MidiQOL.configSettings().singleConcentrationRoll &&
            ["combinedDamage", "otherDamage"].every(key => ditem.damageDetails?.[key]?.some(part => part.type === "slashing"))
    };
}

function health(actor) {
    let hp = actor.system.attributes.hp;
    return hp.value + (hp.temp ?? 0);
}

Hooks.on("dnd5e.preApplyDamage", (actor, amount, updates, options) => {
    if (options?.midi?.mmmSails) beforeDamage.set(options, health(actor));
});

Hooks.on("dnd5e.applyDamage", async (actor, amount, options) => {
    if (!beforeDamage.has(options)) return;
    let loss = beforeDamage.get(options) - health(actor);
    beforeDamage.delete(options);
    let mark = options.midi.mmmSails;
    let item = actor.items.get(mark.itemId);
    if (!(loss > 0) || item?.flags[cpr]?.info?.identifier !== identifier) return;
    let damage = Math.min(loss, mark.slashing);
    if (mark.split && damage < releaseThreshold) {
        let rows = splitHits.get(item);
        if (!rows) splitHits.set(item, rows = new Map());
        let prior = rows.get(mark.hit);
        if (!prior) {
            if (rows.size >= 32) rows.delete(rows.keys().next().value);
            rows.set(mark.hit, {row: mark.row, damage});
            return;
        }
        if (prior.row === mark.row) return;
        rows.delete(mark.hit);
        damage += prior.damage;
    }
    if (damage >= releaseThreshold) await release(item);
});

registerItemMacros({
    identifier: macro, name: "Strangling Sails", version: "1.1",
    midi: {
        item: [
            {pass: "preambleComplete", activities: ["sails"], priority: 20, macro: excludeSource},
            {pass: "rollFinished", activities: ["sails"], priority: 50, macro: capture}
        ],
        actor: [{pass: "targetApplyDamage", priority: 1000, macro: markHit}]
    },
    combat: [{pass: "turnEnd", priority: 50, macro: tighten}],
    death: [{pass: "dead", priority: 50, macro: ({trigger}) => release(trigger.entity)}]
});
