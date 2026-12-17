import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {onClaspOrRemove, onClaspOrRemoveEvent, onSpeakTheCommandWord} from "../uncommon/abjurers-bangle.mjs?mmm=fcf2b8787cae4e4d8ac9";

registerItemMacros({
    identifier: "mmmVeryRareAbjurersBangle",
    name: "Abjurer's Bangle (Very Rare)",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: onClaspOrRemove, activities: ["mmmClaspOrRemove"]},
            {pass: "rollFinished", priority: 50, macro: onClaspOrRemoveEvent, activities: ["mmmClaspOrRemove"]}
        ],
        actor: [{pass: "targetApplyDamage", priority: 240, macro: onSpeakTheCommandWord}]
    }
});
