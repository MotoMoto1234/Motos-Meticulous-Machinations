import {itemUse, choose} from "../../lib/utilities/activity.mjs?mmm=24370fded662eafe645f";
import {state, change, timedEffect as effect} from "../../lib/utilities/effect.mjs?mmm=24370fded662eafe645f";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";

async function chooseAbility(w, p) {
    let {question, choices} = state(p.item).uncommon.prompt;
    p.choice = await choose(w.actor, p.item.name, question, choices.map(x => [x, x]));
    return !p.choice;
}

async function itemBenefitsMind(w, p) {
    let {item} = p,
        actor = p.target ?? w.actor;

    let ability = p.choice === "Wisdom" ? "wis" : "int",
        changes = [];
    for (let s of ["ath", "acr"])
        changes.push(
            change("system.skills." + s + ".value", 1, 4),
            change("system.skills." + s + ".ability", ability)
        );
    await effect(actor, item, item.name, 86400, {changes});
}

registerItemMacros({
    identifier: "mmmUncommonMindOverMight",
    name: "Mind Over Might",
    midi: {
        item: itemUse({beforeTargetCheck: chooseAbility, rollFinished: itemBenefitsMind})
    }
});
