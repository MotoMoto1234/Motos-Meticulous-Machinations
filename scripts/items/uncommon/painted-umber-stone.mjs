import {grantAction} from "../../lib/utilities/item.mjs?mmm=2fbf96c57a942fd1079a";
import {stoneActivities} from "../shared/painted-stones.mjs?mmm=2fbf96c57a942fd1079a";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";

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
