import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=e2c636f045d744196ea5";
import {onClaspOrRemove, onClaspOrRemoveEvent, onSpeakTheCommandWord} from "../uncommon/abjurers-bangle.mjs?mmm=e2c636f045d744196ea5";

registerItemMacros({
    identifier: "mmmRareAbjurersBangle",
    name: "Abjurer's Bangle (Rare)",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: onClaspOrRemove, activities: ["mmmClaspOrRemove"]},
            {pass: "rollFinished", priority: 50, macro: onClaspOrRemoveEvent, activities: ["mmmClaspOrRemove"]}
        ],
        actor: [{pass: "targetApplyDamage", priority: 240, macro: onSpeakTheCommandWord}]
    }
});
