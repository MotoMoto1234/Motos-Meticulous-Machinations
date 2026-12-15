import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";
import {onClaspOrRemove, onClaspOrRemoveEvent, onSpeakTheCommandWord} from "../uncommon/abjurers-bangle.mjs?mmm=809d70322e7e450942f5";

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
