import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";
import {onClaspOrRemove, onClaspOrRemoveEvent, onSpeakTheCommandWord} from "../uncommon/abjurers-bangle.mjs?mmm=c2c558221e75cd487e16";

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
