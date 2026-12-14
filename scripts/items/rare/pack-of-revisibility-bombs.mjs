import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";
import {restoreCondition, suppressCondition} from "../../lib/utilities/effect.mjs?mmm=24370fded662eafe645f";

registerItemMacros({identifier: "mmmRareRevisibilityEffect", name: "Revisibility",
    effect: [
        {pass: "created", priority: 50, macro: ({trigger}) => suppressCondition(trigger.entity, "invisible")},
        {pass: "deleted", priority: 50, macro: ({trigger}) => restoreCondition(trigger.entity, "invisible")}
    ]});
