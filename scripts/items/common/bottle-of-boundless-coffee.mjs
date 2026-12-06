import {prepareConsumableTrigger, resolveConsumableTrigger} from "../shared/consumable-activity.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {chat, dice, mod, owned, state, warn} from "../shared/consumable-activity.mjs";

async function prepareCoffee(w, p) {
    let item = owned(w);
    if ((state(item).cooldown ?? 0) > game.time.worldTime)
        return warn("The bottle is still refusing to dispense coffee.");
}

async function applyCoffee(w, p) {
    let source = owned(w);
    if ((await dice(w, "1d20")) === 1) {
        await source.setFlag(mod, "cooldown", game.time.worldTime + 3600);
        await chat(w, "The stopper closes for one hour.");
    }
}

export {applyCoffee, prepareCoffee};

export let coffeeActivities = {preItemRoll: prepareCoffee, rollFinished: applyCoffee};

registerItemMacros({
    identifier: "mmmCommonBottleOfBoundlessCoffee",
    name: "Bottle of Boundless Coffee",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareConsumableTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveConsumableTrigger}
        ]
    }
});
