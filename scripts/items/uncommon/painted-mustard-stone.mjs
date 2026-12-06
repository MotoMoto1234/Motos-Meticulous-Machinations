import {prepareStoneTrigger, resolveStoneTrigger} from "../../uncommon-consumables.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

export async function chooseAbilities(actor, item, choose) {
    let options = Object.entries(CONFIG.DND5E.abilities).map(([key, ability]) => [game.i18n.localize(ability.label), key]);
    let first = await choose(actor, item.name, "Choose the first ability.", options);
    if (!options.some(([, key]) => key === first)) return;
    let remaining = options.filter(([, key]) => key !== first);
    let second = await choose(actor, item.name, "Choose a second ability.", remaining);
    if (remaining.some(([, key]) => key === second)) return [first, second];
}

export function applyAbilities(effect, abilities) {
    let changes = abilities.map(key => ({
        key: `system.abilities.${key}.check.roll.mode`, value: "1", mode: 5, priority: 20
    }));
    return chrisPremades.utils.genericUtils.update(effect, {changes});
}

registerItemMacros({
    identifier: "mmmUncommonPaintedMustardStone",
    name: "Painted Mustard Stone",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareStoneTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveStoneTrigger}
        ]
    }
});
