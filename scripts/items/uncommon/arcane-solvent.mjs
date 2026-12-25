import {itemUse, selectDocument, failed} from "../../lib/utilities/activity.mjs?mmm=4f20b322f76d35425579";
import {selectAttunementItem, setItemAttuned} from "../../lib/utilities/item.mjs?mmm=4f20b322f76d35425579";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";

let applyToUnattendedItemId = "cdc4f37a473a614e";

async function selectGear(w, p) {
    p.gear = await selectAttunementItem(w.actor, p.item, p.target, false, selectDocument);
    return !p.gear;
}

async function releaseGear(w, {gear, target, id}) {
    if (target.items.get(gear.id) !== gear) return;
    if (id === applyToUnattendedItemId || failed(w).some(t => t.actor === target)) await setItemAttuned(gear, false);
}

registerItemMacros({
    identifier: "mmmUncommonArcaneSolvent",
    name: "Arcane Solvent",
    midi: {
        item: itemUse({recipient: true, preItemRoll: selectGear, rollFinished: releaseGear})
    }
});
