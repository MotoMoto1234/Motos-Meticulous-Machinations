import {prepareSugarbomb, resolveSugarbomb} from "../shared/sugarbombs.mjs?mmm=c2c558221e75cd487e16";
import {choose} from "../../lib/utilities/activity.mjs?mmm=c2c558221e75cd487e16";
import {change} from "../../lib/utilities/effect.mjs?mmm=c2c558221e75cd487e16";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";

async function chooseShieldBonus(actor, item) {
    let choice = await choose(actor, item.name, "Trained with shields and wearing one on your back?", [
        ["Yes", "Shield on back"], ["No", "No shield bonus"]
    ]);
    if (!choice) return;
    return choice === "Shield on back" ? [change("system.attributes.ac.bonus", 1, 2)] : [];
}

registerItemMacros({
    identifier: "mmmUncommonShieldingTurtleSugarbombs",
    name: "Shielding Turtle Sugarbombs",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: context => prepareSugarbomb(context, chooseShieldBonus)},
            {pass: "rollFinished", priority: 50, macro: resolveSugarbomb}
        ]
    }
});
