import {prepareStoneTrigger, resolveStoneTrigger} from "../../uncommon-consumables.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

export async function grantSpike(effect, item, grantAction) {
    let activity = item.system.activities.get?.("mmmUmberSpike001") ?? item.system.activities.mmmUmberSpike001;
    let data = activity.toObject ? activity.toObject() : structuredClone(activity);
    delete data._id;
    data.activation = {type: "reaction", value: 1, override: true};
    delete data.midiProperties.automationOnly;
    await grantAction(effect.parent, item, effect, data.name, data);
}

registerItemMacros({
    identifier: "mmmUncommonPaintedUmberStone",
    name: "Painted Umber Stone",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareStoneTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveStoneTrigger}
        ]
    }
});
