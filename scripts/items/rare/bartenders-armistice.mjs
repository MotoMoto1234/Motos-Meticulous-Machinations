import {registerMedkitRule} from "../../lib/utilities/medkit.mjs?mmm=c2c558221e75cd487e16";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";
import {buttons, promptSession} from "../../lib/utilities/prompts.mjs?mmm=c2c558221e75cd487e16";

let mod = "motos-meticulous-machinations";
let placed = new WeakSet();
let pending = new Set();
let challenged = new WeakMap();

async function charm(region, token) {
    let state = region.flags[mod], actor = token?.actor;
    if (!actor || actor.statuses.has("dead") || actor.appliedEffects.some(effect => effect.flags[mod]?.coasterRegion === region.uuid)) return;
    let key = region.uuid + token.document.uuid;
    let turn = game.combat?.started ? [game.combat.id, game.combat.round, game.combat.turn].join("/") : undefined;
    if (pending.has(key) || (turn && state.saves?.[token.id] === turn)) return;
    pending.add(key);
    try {
        let {rollUtils, effectUtils, genericUtils} = chrisPremades.utils;
        if (turn) await genericUtils.update(region, {["flags." + mod + ".saves." + token.id]: turn});
        let choice = await buttons(promptSession(actor), region.name, "Accept the charm or attempt the DC 15 Charisma save?", [["Roll save", "save"], ["Accept charm", "accept"]]);
        if (choice !== "accept") {
            let result = await rollUtils.requestRoll(token, "save", "cha", {target: 15});
            let roll = result?.[0] ?? result;
            if (!Number.isFinite(roll?.total) || roll.total >= 15) return;
        }
        let controller = await fromUuid(state.controller);
        if (!controller?.active) return;
        await effectUtils.createEffect(actor, {name: "Bartender’s Armistice · Charmed", img: controller.img, origin: controller.origin,
            statuses: ["charmed"], flags: {[mod]: {coasterRegion: region.uuid}}}, {parentEntity: controller});
    } finally { pending.delete(key); }
}
async function leave({trigger}) {
    for (let effect of trigger.token?.actor?.effects ?? []) {
        if (effect.flags[mod]?.coasterRegion === trigger.entity.uuid) await chrisPremades.utils.genericUtils.remove(effect);
    }
}
function check({workflow}) {
    if (workflow.item.system.quantity !== 1 || workflow.item.flags[mod]?.coasterActive) {
        ui.notifications.warn("Separate one unused coaster before placing it."); return true;
    }
}
async function place({workflow}) {
    let template = workflow.template, item = workflow.actor.items.get(workflow.item.id);
    if (!item || !template || workflow.aborted || placed.has(workflow)) return;
    placed.add(workflow);
    let {effectUtils, regionUtils, genericUtils} = chrisPremades.utils;
    let parent = await effectUtils.createEffect(workflow.actor, {name: "Bartender’s Armistice · AC 15 · 25 HP", img: item.img, origin: item.uuid,
        duration: {seconds: 600}, flags: {"chris-premades": {macros: {midi: {actor: ["mmmCoasterField"]}, effect: ["mmmCoasterField"]}}}});
    if (!parent) return;
    let elevation = template.elevation ?? 0;
    let [region] = await regionUtils.createRegions([{name: "Bartender’s Armistice", shapes: [regionUtils.templateToRegionShape(template)],
        elevation: {bottom: elevation, top: elevation + dnd5e.utils.convertLength(15, "ft", template.parent.grid.units === "m" ? "m" : "ft")}, color: "#a3815d",
        flags: {"chris-premades": {macros: {region: ["mmmCoasterRegion"]}, castData: {castLevel: 1, saveDC: 15}}, [mod]: {controller: parent.uuid}}}], template.parent, {parentEntity: parent});
    if (!region) { await genericUtils.remove(parent); return; }
    await genericUtils.update(parent, {["flags." + mod + ".coasterRegion"]: region.uuid});
    await genericUtils.update(item, {["flags." + mod + ".coasterActive"]: parent.uuid});
    await genericUtils.remove(template);
    for (let token of regionUtils.tokensInRegion(region)) {
        if (token.actor?.statuses.has("unconscious") && token.actor.system.attributes.hp.value === 0 && !token.actor.statuses.has("dead") && token.actor.system.attributes.death) {
            await genericUtils.update(token.actor, {"system.attributes.death.success": 3, "system.attributes.death.failure": 0});
        }
        if (token.object) await charm(region, token.object);
    }
}
async function challenge({workflow, trigger}) {
    let uuid = trigger.entity.flags[mod]?.coasterRegion;
    if (!uuid) return;
    let region = await fromUuid(uuid);
    if (!region || !workflow.token || workflow.aborted || region.parent !== workflow.token.document.parent) return;
    let attack = workflow.activity.hasAttack, spell = workflow.item.type === "spell";
    if (!attack && !(spell && (workflow.activity.hasDamage || workflow.activity.hasSave))) return;
    let seen = challenged.get(workflow) ?? new Set();
    if (seen.has(region.uuid)) return;
    let {regionUtils, rollUtils} = chrisPremades.utils;
    let crosses = [...workflow.targets].some(target => regionUtils.tokenInRegion(region, target.document) ||
        regionUtils.rayIntersectsRegion(region, {A: workflow.token.center, B: target.center}));
    if (!crosses) return;
    seen.add(region.uuid); challenged.set(workflow, seen);
    if (!attack && await buttons(promptSession(workflow.actor), region.name, "Is this spell harmful?", [["Harmful", "yes"], ["Harmless", "no"]]) !== "yes") return;
    let result = await rollUtils.requestRoll(workflow.token, "save", "wis", {target: 15});
    let roll = result?.[0] ?? result;
    if (Number.isFinite(roll?.total) && roll.total < 15) {
        workflow.aborted = true;
        ui.notifications.info("The Armistice stops the attack or spell. The action and its resources are spent.");
    }
}
async function finish({trigger}) {
    let item = await fromUuid(trigger.entity.origin);
    if (!item || item.flags[mod]?.coasterActive !== trigger.entity.uuid) return;
    if (trigger.options?.["expiry-reason"] === "times-up:expired") {
        let roll = await new Roll("1d100").evaluate();
        await roll.toMessage({speaker: ChatMessage.getSpeaker({actor: item.actor}), flavor: "Bartender’s Armistice · reusable on 1–10"});
        if (roll.total <= 10) { await chrisPremades.utils.genericUtils.update(item, {["flags." + mod + ".-=coasterActive"]: null}); return; }
    }
    await chrisPremades.utils.genericUtils.remove(item);
}
registerItemMacros({identifier: "mmmRareBartendersArmistice", name: "Bartender's Armistice", midi: {item: [
    {pass: "preItemRoll", priority: 30, macro: check}, {pass: "rollFinished", priority: 50, macro: place}
]}});
registerItemMacros({identifier: "mmmCoasterRegion", name: "Bartender's Armistice", region: [
    {pass: "enter", priority: 50, macro: ({trigger}) => charm(trigger.entity, trigger.token)},
    {pass: "turnStart", priority: 50, macro: ({trigger}) => charm(trigger.entity, trigger.token)}, {pass: "left", priority: 50, macro: leave}
]});
registerItemMacros({identifier: "mmmCoasterField", name: "Bartender's Armistice", midi: {actor: [{pass: "scenePreambleComplete", priority: 20, macro: challenge}]},
    effect: [{pass: "deleted", priority: 50, macro: finish}]});

registerMedkitRule("bartendersArmistice", ["coasterActive"]);
