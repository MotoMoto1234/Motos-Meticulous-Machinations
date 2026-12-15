import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";

let moduleId = "motos-meticulous-machinations";
let breaking = new WeakSet();

function roseType(item) {
    return item.system.equipped && item.system.quantity > 0 && item.flags[moduleId]?.chromaticRose;
}

function recordSource(actor, parts, options) {
    if (!options) return;
    delete options.mmmRoseSource;
    for (let item of actor.items) {
        let type = roseType(item);
        if (!type || breaking.has(item)) continue;
        let total = parts.filter(part => part.type === type && part.value > 0).reduce((sum, part) => sum + part.value, 0);
        if (Math.floor(total) <= 10) continue;
        let healing = parts.filter(part => part.type === "healing").reduce((sum, part) => sum + Math.abs(part.value), 0);
        options.mmmRoseSource = {id: item.id, healing: Math.floor(healing)};
        return;
    }
}

function protect({workflow, trigger, ditem}) {
    if (workflow.aborted || !ditem?.damageDetail || !roseType(trigger.entity)) return;
    ditem.calcDamageOptions = {...ditem.calcDamageOptions};
    recordSource(trigger.token.actor, ditem.damageDetail, ditem.calcDamageOptions);
}

function hold({workflow}) {
    if (roseType(workflow.item)) return;
    ui.notifications.warn("Equip the rose to hold it before blowing its petals.");
    return true;
}

Hooks.on("dnd5e.calculateDamage", recordSource);
Hooks.on("dnd5e.preApplyDamage", (actor, amount, updates, options) => {
    let source = options?.mmmRoseSource;
    let rose = source && actor.items.get(source.id);
    if (!rose || !roseType(rose) || breaking.has(rose) || amount <= 0) return;
    let hp = actor.system.attributes.hp;
    updates["system.attributes.hp.value"] = Math.min(hp.effectiveMax, hp.value + source.healing);
    updates["system.attributes.hp.temp"] = Math.max(hp.temp ?? 0, updates["system.attributes.hp.temp"] ?? 0);
    options.mmmRoseBroken = rose.id;
});
Hooks.on("dnd5e.applyDamage", async (actor, amount, options) => {
    let id = options?.mmmRoseBroken;
    if (!id) return;
    delete options.mmmRoseBroken;
    let rose = actor.items.get(id);
    if (!rose || !roseType(rose) || breaking.has(rose)) return;
    breaking.add(rose);
    try {
        if (rose.system.quantity === 1) await chrisPremades.utils.genericUtils.remove(rose);
        else await chrisPremades.utils.genericUtils.update(rose, {"system.quantity": rose.system.quantity - 1, "system.equipped": false});
    } finally { breaking.delete(rose); }
});

registerItemMacros({
    identifier: "mmmRareChromaticRose", name: "Chromatic Rose",
    midi: {item: [{pass: "preItemRoll", priority: 10, macro: hold}], actor: [{pass: "targetApplyDamage", priority: 40, macro: protect}]}
});
