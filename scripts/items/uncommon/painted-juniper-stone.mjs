import {prepareStoneTrigger, resolveStoneTrigger} from "../../uncommon-consumables.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

let moduleId = "motos-meticulous-machinations";

export function initializeWard(effect) {
    return chrisPremades.utils.genericUtils.update(effect, {
        [`flags.${moduleId}.ward`]: 5 * effect.parent.system.attributes.prof
    });
}

export function wardOn(actor) {
    return actor?.effects.find(effect => !effect.disabled && !effect.isSuppressed && effect.flags?.[moduleId]?.stone === "juniper");
}

export function wardPoints(effect) {
    return effect?.flags?.[moduleId]?.ward ?? 0;
}

export function absorbWithWard(effect, damage) {
    return Math.min(Math.max(0, damage), wardPoints(effect));
}

export async function spendWard(effect, spent) {
    if (!effect || !spent) return;
    let remaining = wardPoints(effect) - spent;
    let {genericUtils} = chrisPremades.utils;
    if (remaining <= 0) await genericUtils.remove(effect);
    else await genericUtils.update(effect, {[`flags.${moduleId}.ward`]: remaining});
}

registerItemMacros({
    identifier: "mmmUncommonPaintedJuniperStone",
    name: "Painted Juniper Stone",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareStoneTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveStoneTrigger}
        ]
    }
});
