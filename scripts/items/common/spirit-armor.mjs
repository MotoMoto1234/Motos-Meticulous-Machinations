import {stageItemUse, takeItemUse} from "../../lib/utilities/recipient.mjs?mmm=4f20b322f76d35425579";
import {applyPreparedEffect, remove} from "../../lib/utilities/effect.mjs?mmm=4f20b322f76d35425579";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";

import {warn} from "../../lib/utilities/activity.mjs?mmm=4f20b322f76d35425579";

async function prepareArmor(w, p) {
    let {actor} = p;
    if (
        actor.items.some(
            (i) =>
                i.type === "equipment" &&
                i.system.equipped &&
                ["light", "medium", "heavy"].includes(i.system.type.value)
        )
    )
        return warn("Choose an unarmored creature.");
}

function armorEquipped({trigger}) {
    if (!trigger.updates.system?.equipped || !["light", "heavy", "medium"].includes(trigger.item.system.type?.value)) return;
    return remove(trigger.entity);
}

async function prepareUse(context) {
    return stageItemUse(context, prepareArmor);
}

async function finishUse({workflow}) {
    let use = takeItemUse(workflow);
    if (!use) return;
    await applyPreparedEffect(workflow, use, [{type: "item", macros: ["mmmSpiritArmorWorn"]}]);
}

registerItemMacros({
    identifier: "mmmCommonSpiritArmor",
    name: "Spirit Armor",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareUse},
        {pass: "rollFinished", priority: 50, macro: finishUse}
    ]}
});

registerItemMacros({
    identifier: "mmmSpiritArmorWorn",
    name: "Spirit Armor",
    item: [{pass: "actorUpdated", priority: 50, macro: armorEquipped}]
});
