import {registerMedkitRule} from "../../lib/utilities/medkit.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {chat, dice, owned, warn} from "../../lib/utilities/activity.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {moduleId} from "../../lib/utilities/item.mjs?mmm=fcf2b8787cae4e4d8ac9";

let drinks = new WeakSet();

function prepareCoffee({workflow}) {
    let bottle = owned(workflow);
    if (!bottle || workflow.aborted) return true;
    if (bottle.flags[moduleId]?.cooldown > game.time.worldTime)
        return warn("The bottle is still refusing to dispense coffee.");
    drinks.add(workflow);
}

async function drinkCoffee({workflow}) {
    if (!drinks.delete(workflow) || workflow.aborted) return;
    let bottle = owned(workflow);
    if (bottle && await dice(workflow, "1d20") === 1) {
        await bottle.setFlag(moduleId, "cooldown", game.time.worldTime + 3600);
        await chat(workflow, "The stopper closes for one hour.");
    }
}

registerItemMacros({
    identifier: "mmmCommonBottleOfBoundlessCoffee",
    name: "Bottle of Boundless Coffee",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareCoffee},
        {pass: "rollFinished", priority: 50, macro: drinkCoffee}
    ]}
});

registerMedkitRule("bottleOfBoundlessCoffee", ["cooldown"]);
