import {itemUse, selectDocument} from "../../lib/utilities/activity.mjs?mmm=4f20b322f76d35425579";
import {selectAttunementItem, setItemAttuned} from "../../lib/utilities/item.mjs?mmm=4f20b322f76d35425579";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";

async function selectGear(w, p) {
    p.gear = await selectAttunementItem(w.actor, p.item, p.target, true, selectDocument);
    return !p.gear;
}

async function attuneGear(w, {gear, target}) {
    if (target.items.get(gear.id) === gear) await setItemAttuned(gear, true);
}

registerItemMacros({
    identifier: "mmmUncommonPotionOfAttunement",
    name: "Potion of Attunement",
    midi: {
        item: itemUse({recipient: true, preItemRoll: selectGear, rollFinished: attuneGear})
    }
});
