import {itemUse, selectDocument, failed} from "../../lib/utilities/activity.mjs?mmm=c2c558221e75cd487e16";
import {selectAttunementItem, setItemAttuned} from "../../lib/utilities/item.mjs?mmm=c2c558221e75cd487e16";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";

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
