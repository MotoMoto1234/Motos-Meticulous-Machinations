import {prepareUncommonTrigger, resolveUncommonTrigger} from "../../uncommon-consumables.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {
    actionType,
    area,
    damagePart,
    effect,
    grantAction,
    makeFeature,
    mod,
    roll,
    saveData,
    state,
    warn
} from "../../uncommon-consumables.mjs";

async function extendedPreparationDragonBreath(w, p) {
    let {item, name} = p;
    let flags = state(item);

    if (name.startsWith("Determine")) {
        if (!flags.breathType)
            await item.setFlag(mod, "breathType", ancestries[(await roll("1d10", item.name, w.actor)) - 1]);
        ui.notifications.info("Breath type: " + state(item).breathType);
        return true;
    }
    if (!flags.breathType) return warn("Determine the ancestry before drinking.");
}

async function extendedBenefitsDragonBreath(w, p) {
    let {item, r} = p,
        actor = p.target ?? w.actor,
        mode = r.special,
        f = state(item);
    {
        let [duration, feature, activation] = {
            dragonBreath: [60, "Exhale Dragon Breath", "special"],
            silence: [600, "Spit Ink", "bonus"],
            pumpkin: [60, "Illuminate Creatures in Cone", "special"],
            glowskin: [28800, "Intensify or Dim Glow", "bonus"],
            withdraw: [60, "Teleport after Hostile Damage", "reaction"],
            shifter: [3600, "Take 10 on Charisma Check", "special"]
        }[mode];
        let useNative = true;
        let parent = useNative
            ? await effect(actor, item, item.name, duration, {flags: {uncommonKind: mode}})
            : await makeFeature(actor, item, duration, feature, mode, {activity: actionType(activation)});
        if (parent)
            for (let shape of ["line", "cone"])
                await grantAction(
                    actor,
                    item,
                    parent,
                    "Exhale " + f.breathType + " " + shape,
                    {
                        type: "save",
                        ...actionType("special"),
                        ...area(shape, shape === "line" ? 30 : 15),
                        save: saveData("dex", 13),
                        damage: {onSave: "half", parts: [damagePart("2d10", f.breathType)]}
                    },
                    null,
                    mode
                );
    }
}

let ancestries = ["acid", "lightning", "fire", "lightning", "acid", "fire", "poison", "fire", "cold", "cold"];

export {extendedBenefitsDragonBreath, extendedPreparationDragonBreath};

export let dragonBreathActivities = {
    preItemRoll: extendedPreparationDragonBreath,
    rollFinished: extendedBenefitsDragonBreath
};

registerItemMacros({
    identifier: "mmmUncommonPotionOfDragonsBreath",
    name: "Potion of Dragon's Breath",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareUncommonTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveUncommonTrigger}
        ]
    }
});
