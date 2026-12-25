import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {restoreCondition, suppressCondition} from "../../lib/utilities/effect.mjs?mmm=4f20b322f76d35425579";

registerItemMacros({identifier: "mmmRareRevisibilityEffect", name: "Revisibility",
    effect: [
        {pass: "created", priority: 50, macro: ({trigger}) => suppressCondition(trigger.entity, "invisible")},
        {pass: "deleted", priority: 50, macro: ({trigger}) => restoreCondition(trigger.entity, "invisible")}
    ]});
