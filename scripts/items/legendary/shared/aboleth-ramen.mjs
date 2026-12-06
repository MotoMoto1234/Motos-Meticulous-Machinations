import {prepareMealTrigger, serveMealTrigger} from "../../shared/monster-meals.mjs";
import {registerItemMacros} from "../../shared/register-item-macros.mjs";

import {data} from "../../shared/monster-meals.mjs";

let abolethRamenLegendary = {flesh: "psychic"};

let abolethRamenLegendaryTrigger = "mmmRamenReach";

export function ramenReach(activity, token, effect) {
    if (activity.actionType !== "mwak" || (game.combat?.started && game.combat.current.tokenId !== token.id))
        return;
    let range = activity.range;
    let units = range.units === "touch" || !CONFIG.DND5E.movementUnits[range.units] ? "ft" : range.units;
    let bonus = dnd5e.utils.convertLength(data(effect)?.uncommon ? 5 : 10, "ft", units);
    let base =
        range.value ||
        range.reach ||
        activity.item.system.range?.reach ||
        dnd5e.utils.convertLength(5, "ft", units);
    activity.updateSource({"range.override": true, "range.units": units, "range.value": Number(base) + bonus});
}

export {abolethRamenLegendary, abolethRamenLegendaryTrigger};

registerItemMacros({
    identifier: "mmmLegendaryAbolethRamen",
    name: "Aboleth Ramen",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareMealTrigger},
            {pass: "rollFinished", priority: 50, macro: serveMealTrigger}
        ]
    }
});

registerItemMacros({
    identifier: "mmmRamenReach",
    name: "Aboleth Ramen",
    midi: {
        actor: [
            {pass: "preTargeting", priority: 50, macro: async ({activity, token, trigger}) => { await ramenReach(activity, token, trigger.entity); }}
        ]
    }
});
