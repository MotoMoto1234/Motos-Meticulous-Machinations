import {data, mealValue} from "./recipes.mjs?mmm=2fbf96c57a942fd1079a";
import {registerItemMacros} from "../register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";

let adjustedUses = new WeakSet();

export function ramenReach(activity, token, effect, config) {
    if (activity.actionType !== "mwak" || (game.combat?.started && (!token || game.combat.current.tokenId !== token.id)))
        return;
    if (config && adjustedUses.has(config)) return;
    let range = activity.range;
    let units = range.units === "touch" || !CONFIG.DND5E.movementUnits[range.units] ? "ft" : range.units;
    let bonus = dnd5e.utils.convertLength(mealValue(data(effect), 5, 5, 10), "ft", units);
    let base =
        range.value ||
        range.reach ||
        activity.item.system.range?.reach ||
        dnd5e.utils.convertLength(5, "ft", units);
    if (config) adjustedUses.add(config);
    activity.updateSource({"range.override": true, "range.units": units, "range.value": Number(base) + bonus});
}

registerItemMacros({
    identifier: "mmmRamenReach",
    name: "Aboleth Ramen",
    midi: {
        actor: [
            {pass: "preTargeting", priority: 50, macro: async ({activity, token, trigger, config}) => ramenReach(activity, token, trigger.entity, config)}
        ]
    }
});
