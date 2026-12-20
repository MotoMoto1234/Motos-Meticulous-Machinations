import {itemUse} from "../../lib/utilities/activity.mjs?mmm=c2c558221e75cd487e16";
import {change, timedEffect as effect} from "../../lib/utilities/effect.mjs?mmm=c2c558221e75cd487e16";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";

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
