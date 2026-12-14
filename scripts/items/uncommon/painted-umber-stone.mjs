import {grantAction} from "../../lib/utilities/item.mjs?mmm=24370fded662eafe645f";
import {stoneActivities} from "../shared/painted-stones.mjs?mmm=24370fded662eafe645f";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";

async function grantSpike(effect, {item}) {
    let activity = item.system.activities.get?.("mmmUmberSpike001") ?? item.system.activities.mmmUmberSpike001;
    let data = activity.toObject ? activity.toObject() : structuredClone(activity);
    delete data._id;
    data.activation = {type: "reaction", value: 1, override: true};
    data.useConditionText = "false";
    delete data.midiProperties.automationOnly;
    await grantAction(effect.parent, item, effect, data.name, data);
}

registerItemMacros({
    identifier: "mmmUncommonPaintedUmberStone",
    name: "Painted Umber Stone",
    midi: {
        item: stoneActivities({apply: grantSpike})
    }
});
