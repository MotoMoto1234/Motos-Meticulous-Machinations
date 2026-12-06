import {prepareConsumableTrigger, resolveConsumableTrigger} from "../shared/consumable-activity.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {owned, pick, utils, warn} from "../shared/consumable-activity.mjs";

async function prepareSugarbomb(w, p) {
    let {actor} = p;
    let item = owned(w);
    if (w.activity.name.includes("Bite")) {
        if (item.system.uses.spent >= Number(item.system.uses.max))
            return warn("The sugarbomb is already dissolved.");
        let ability = await pick(w, "Which ability will you use to bite through?", [
            ["Strength", "str"],
            ["Constitution", "con"]
        ]);
        if (!ability) return true;
        let [roll] = (await actor.rollAbilityCheck({ability, target: 25})) ?? [];
        if (!roll || roll.total < 25) return true;
        await item.update({"system.uses.spent": Number(item.system.uses.max)});
        let [save] = (await actor.rollSavingThrow({ability: "con", target: 16})) ?? [];
        if (save && save.total < 16)
            await utils().effectUtils.createEffect(
                actor,
                {
                    name: "Sugarbomb nausea",
                    img: item.img,
                    transfer: false,
                    statuses: ["poisoned"],
                    duration: {seconds: 60}
                },
                {animate: false}
            );
        return true;
    }
}

export {prepareSugarbomb};

export let sugarbombActivities = {preItemRoll: prepareSugarbomb};

registerItemMacros({
    identifier: "mmmCommonEverlastingSugarbomb",
    name: "Everlasting Sugarbomb",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareConsumableTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveConsumableTrigger}
        ]
    }
});
