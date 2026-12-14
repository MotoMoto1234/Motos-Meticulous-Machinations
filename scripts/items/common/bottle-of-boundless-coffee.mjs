import {registerMedkitRule} from "../../lib/utilities/medkit.mjs?mmm=2fbf96c57a942fd1079a";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";
import {chat, dice, owned, warn} from "../../lib/utilities/activity.mjs?mmm=2fbf96c57a942fd1079a";
import {moduleId} from "../../lib/utilities/item.mjs?mmm=2fbf96c57a942fd1079a";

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
