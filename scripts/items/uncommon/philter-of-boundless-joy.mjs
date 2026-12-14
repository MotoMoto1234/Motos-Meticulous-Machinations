import {itemUse} from "../../lib/utilities/activity.mjs?mmm=24370fded662eafe645f";
import {change, timedEffect as effect} from "../../lib/utilities/effect.mjs?mmm=24370fded662eafe645f";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";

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
