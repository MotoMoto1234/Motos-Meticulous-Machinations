import {grantAction} from "../../lib/utilities/item.mjs?mmm=c2c558221e75cd487e16";
import {stoneActivities} from "../shared/painted-stones.mjs?mmm=c2c558221e75cd487e16";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";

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
