import {qualifiedDamageTotal, reduceCalculatedDamage} from "../../lib/utilities/damage.mjs?mmm=4f20b322f76d35425579";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";

let types = ["bludgeoning"];
let handled = new WeakSet();

function active(effect) {
    return effect.flags["motos-meticulous-machinations"]?.stoutmilk && effect.active &&
        (effect.duration.remaining == null || effect.duration.remaining > 0);
}

function rollReduction(actor) {
    let roll = 1 + Math.floor(CONFIG.Dice.randomUniform() * 4);
    void ChatMessage.create({speaker: ChatMessage.getSpeaker({actor}), content: "Phial of Stoutmilk · 1d4 damage reduction: " + roll});
    return roll;
}

function reduceHit({workflow, trigger, ditem: row}) {
    if (workflow.aborted || !row?.wasHit || handled.has(row) || !active(trigger.entity)) return;
    let total = qualifiedDamageTotal(row.damageDetail, types);
    if (!total) return;
    handled.add(row);
    let actor = trigger.token.actor;
    let reduction = Math.min(rollReduction(actor), total);
    reduceCalculatedDamage(actor, row, reduction, "Phial of Stoutmilk");
}

registerItemMacros({identifier: "mmmRareStoutmilkEffect", name: "Phial of Stoutmilk",
    midi: {actor: [{pass: "targetApplyDamage", priority: 45, macro: reduceHit}]}});
