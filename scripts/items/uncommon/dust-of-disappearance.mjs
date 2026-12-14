import {itemUse, roll} from "../../lib/utilities/activity.mjs?mmm=24370fded662eafe645f";
import {timedEffect as effect} from "../../lib/utilities/effect.mjs?mmm=24370fded662eafe645f";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";

async function resolveDust(item, w) {
    let seconds = 60 * (await roll("2d4", item.name, w.actor));
    for (let actor of new Set([w.actor, ...[...w.targets].map((t) => t.actor).filter(Boolean)]))
        await effect(actor, item, item.name, seconds, {
            statuses: ["invisible"],
            expires: ["1Attack", "1Spell", "DamageDealt"]
        });
}

registerItemMacros({
    identifier: "mmmUncommonDustOfDisappearance",
    name: "Dust of Disappearance",
    midi: {
        item: itemUse({rollFinished: (w, {item}) => resolveDust(item, w)})
    }
});
