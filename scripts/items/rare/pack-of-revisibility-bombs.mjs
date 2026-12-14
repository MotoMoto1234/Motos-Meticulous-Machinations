import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";
import {restoreCondition, suppressCondition} from "../../lib/utilities/effect.mjs?mmm=2fbf96c57a942fd1079a";

registerItemMacros({identifier: "mmmRareRevisibilityEffect", name: "Revisibility",
    effect: [
        {pass: "created", priority: 50, macro: ({trigger}) => suppressCondition(trigger.entity, "invisible")},
        {pass: "deleted", priority: 50, macro: ({trigger}) => restoreCondition(trigger.entity, "invisible")}
    ]});
