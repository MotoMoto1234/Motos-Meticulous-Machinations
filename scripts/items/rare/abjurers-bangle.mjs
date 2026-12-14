import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";
import {onClaspOrRemove, onClaspOrRemoveEvent, onSpeakTheCommandWord} from "../uncommon/abjurers-bangle.mjs?mmm=24370fded662eafe645f";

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
