import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";
import {restoreCondition, suppressCondition} from "../../lib/utilities/effect.mjs?mmm=809d70322e7e450942f5";

registerItemMacros({identifier: "mmmRareRevisibilityEffect", name: "Revisibility",
    effect: [
        {pass: "created", priority: 50, macro: ({trigger}) => suppressCondition(trigger.entity, "invisible")},
        {pass: "deleted", priority: 50, macro: ({trigger}) => restoreCondition(trigger.entity, "invisible")}
    ]});
