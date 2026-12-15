import {itemUse} from "../../lib/utilities/activity.mjs?mmm=809d70322e7e450942f5";
import {change, timedEffect as effect} from "../../lib/utilities/effect.mjs?mmm=809d70322e7e450942f5";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";

async function itemBenefitsJoy(w, p) {
    let {item} = p,
        actor = p.target ?? w.actor;

    await effect(actor, item, item.name, 3600, {changes: [
        change("flags.midi-qol.advantage.check.cha", 1, 0),
        change("flags.midi-qol.advantage.skill.cha", 1, 0)
    ]});
    await actor.shortRest();
}

registerItemMacros({
    identifier: "mmmUncommonPhilterOfBoundlessJoy",
    name: "Philter of Boundless Joy",
    midi: {
        item: itemUse({rollFinished: itemBenefitsJoy})
    }
});
