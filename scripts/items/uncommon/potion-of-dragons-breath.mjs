import {registerMedkitRule} from "../../lib/utilities/medkit.mjs?mmm=e2c636f045d744196ea5";
import {itemUse, roll, area, actionType, saveData, warn} from "../../lib/utilities/activity.mjs?mmm=e2c636f045d744196ea5";
import {damagePart} from "../../lib/utilities/damage.mjs?mmm=e2c636f045d744196ea5";
import {state, timedEffect as effect} from "../../lib/utilities/effect.mjs?mmm=e2c636f045d744196ea5";
import {grantAction, grantedActivity, moduleId as mod} from "../../lib/utilities/item.mjs?mmm=e2c636f045d744196ea5";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=e2c636f045d744196ea5";

let determineAncestryId = "utilityPotioODBU";

async function extendedPreparationDragonBreath(w, p) {
    let {item, id} = p;
    let flags = state(item);

    if (id === determineAncestryId) {
        if (!flags.breathType)
            await item.setFlag(mod, "breathType", ancestries[(await roll("1d10", item.name, w.actor)) - 1]);
        ui.notifications.info("Breath type: " + state(item).breathType);
        return true;
    }
    if (!flags.breathType) return warn("Determine the ancestry before drinking.");
}

async function extendedBenefitsDragonBreath(w, p) {
    let {item} = p;
    let actor = p.target ?? w.actor;
    let f = state(item);
    let parent = await effect(actor, item, item.name, 60, {flags: {uncommonKind: "dragonBreath"}});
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
                "mmmUseDragonBreath"
            );
}

let ancestries = ["acid", "lightning", "fire", "lightning", "acid", "fire", "poison", "fire", "cold", "cold"];

registerItemMacros({
    identifier: "mmmUncommonPotionOfDragonsBreath",
    name: "Potion of Dragon's Breath",
    midi: {
        item: itemUse({
            preItemRoll: extendedPreparationDragonBreath,
            rollFinished: extendedBenefitsDragonBreath
        })
    }
});

registerMedkitRule("potionOfDragonsBreathUncommon", ["breathType"]);

registerItemMacros({
    identifier: "mmmUseDragonBreath",
    name: "Exhale Dragon Breath",
    midi: {item: grantedActivity({consume: true})}
});
