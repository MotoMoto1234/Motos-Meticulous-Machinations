import {prepareUncommonTrigger, resolveUncommonTrigger} from "../../../uncommon-consumables.mjs";
import {registerItemMacros} from "../../shared/register-item-macros.mjs";

import {change, choose, effect, grantAction, kind, remove} from "../../../uncommon-consumables.mjs";

async function itemPreparationSugar(w, p) {
    let {item} = p;
    if (item.name === "Shielding Turtle Sugarbombs") {
        p.choice = await choose(w.actor, item.name, "Trained with shields and wearing one on your back?", [
            ["Yes", "Shield on back"],
            ["No", "No shield bonus"]
        ]);
        if (!p.choice) return true;
    }
}

async function itemBenefitsSugar(w, p) {
    let {r, item} = p,
        actor = p.target ?? w.actor;

    let old = kind(actor, "sugar");
    if (old) await remove(old);
    let changes = [...(r.changes ?? [])];
    if (p.choice === "Shield on back") changes.push(change("system.attributes.ac.bonus", 1, 2));
    let parent = await effect(actor, item, item.name, r.seconds, {
        changes,
        flags: {uncommonKind: "sugar", peppermince: item.name === "Peppermince Sugarbomb"}
    });
    if (parent && item.name === "Peppermince Sugarbomb")
        await grantAction(
            actor,
            item,
            parent,
            "Crunch Candy",
            {activation: {type: "bonus", override: true}},
            "crunch"
        );
    if (old) {
        let [test] = (await actor.rollSavingThrow({ability: "con", target: 13})) ?? [];
        if (test && test.total < 13) await effect(actor, item, "Upset Stomach", 60, {statuses: ["poisoned"]});
    }
}

export {itemBenefitsSugar, itemPreparationSugar};

export let sugarActivities = {beforeTargetCheck: itemPreparationSugar, rollFinished: itemBenefitsSugar};

registerItemMacros({
    identifier: "mmmUncommonFrefilsTinyTastyTongueTwistySugarbombs",
    name: "Frefil's Tiny Tasty Tongue Twisty Sugarbombs",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareUncommonTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveUncommonTrigger}
        ]
    }
});
