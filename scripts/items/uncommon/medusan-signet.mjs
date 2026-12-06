import {prepareUncommonTrigger, resolveUncommonTrigger} from "../../uncommon-consumables.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {effect, kind, remove, roll, tempHP, update, warn} from "../../uncommon-consumables.mjs";

async function extendedPreparationSignet(w, p) {
    let {name, target} = p;
    let actor = target ?? w.actor;
    if (
        name.startsWith("Turn")
            ? actor.system.attributes.hp.value !== 0 || kind(actor, "signet")
            : !kind(actor, "signet") || actor.system.attributes.hp.value < 1
    )
        return warn("Use the ring at zero HP, then awaken after regaining hit points.");
}

async function extendedBenefitsSignet(w, p) {
    let {item, name} = p,
        actor = p.target ?? w.actor;

    if (name.startsWith("Turn"))
        await effect(actor, item, "Stone Form", null, {
            statuses: ["petrified"],
            flags: {uncommonKind: "signet"}
        });
    else {
        await remove(kind(actor, "signet"));
        let value = await roll("2d6+3", item.name, actor);
        await tempHP(actor, value);
        await effect(actor, item, "Lingering Stone Protection", 60, {
            flags: {uncommonKind: "stoneTemp", value}
        });
    }
}

export {extendedBenefitsSignet, extendedPreparationSignet};

export async function endStoneTempHP(actor) {
    await update(actor, {"system.attributes.hp.temp": 0});
}

export let signetActivities = {preItemRoll: extendedPreparationSignet, rollFinished: extendedBenefitsSignet};

registerItemMacros({
    identifier: "mmmUncommonMedusanSignet",
    name: "Medusan Signet",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareUncommonTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveUncommonTrigger}
        ]
    }
});
