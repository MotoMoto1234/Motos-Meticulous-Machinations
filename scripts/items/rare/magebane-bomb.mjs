import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {buttons, promptSession} from "../../lib/utilities/prompts.mjs?mmm=4f20b322f76d35425579";

let choices = new WeakMap();

async function aim({workflow}) {
    let target = workflow.targets.first();
    if (workflow.targets.size !== 1 || !target?.actor) { ui.notifications.warn("Choose one creature wearing or wielding the target gear, or the spellcaster."); return true; }
    let kind = workflow.activity.name;
    if (kind === "Strike Spellcaster") { choices.set(workflow, {target}); return; }
    let gear = target.actor.items.filter(item => item.system.equipped && (kind === "Strike Weapon" ? item.type === "weapon" : item.type === "equipment" && item.system.armor?.value > 0));
    if (!gear.length) { ui.notifications.warn("The target has no matching equipped gear."); return true; }
    let id = gear.length === 1 ? gear[0].id : await buttons(promptSession(workflow.actor), workflow.item.name, "Choose the equipped item.", gear.map(item => [item.name, item.id]));
    let item = gear.find(item => item.id === id);
    if (!item) return true;
    choices.set(workflow, {target, item});
}

async function corrode({workflow}) {
    let plan = choices.get(workflow);
    choices.delete(workflow);
    if (!plan || workflow.aborted || !(workflow.hitTargets?.has(plan.target) || workflow.hitTargetsEC?.has(plan.target)) || !plan.item) return;
    if (plan.target.actor.items.get(plan.item.id) !== plan.item) return;
    let {effectUtils, genericUtils} = chrisPremades.utils;
    let marker = await effectUtils.createEffect(plan.target.actor, {name: "Magebane Corrosion · " + plan.item.name, img: workflow.item.img,
        origin: workflow.item.uuid, flags: {dae: {specialDuration: ["longRest"]}}});
    if (!marker) return;
    let enchantment = foundry.utils.deepClone(workflow.item.flags["motos-meticulous-machinations"][plan.item.type === "weapon" ? "weaponCorrosion" : "armorCorrosion"]);
    enchantment.origin = marker.uuid;
    try {
        let effect = await effectUtils.createEffect(plan.item, enchantment, {parentEntity: marker});
        if (!effect) await genericUtils.remove(marker);
    } catch (error) {
        await genericUtils.remove(marker);
        throw error;
    }
}

registerItemMacros({identifier: "mmmRareMagebaneBomb", name: "Magebane Bomb", midi: {item: [
    {pass: "preItemRoll", priority: 30, macro: aim}, {pass: "rollFinished", priority: 50, macro: corrode}
]}});
