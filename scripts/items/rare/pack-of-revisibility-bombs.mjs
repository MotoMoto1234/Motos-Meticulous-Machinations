import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";
import {restoreCondition, suppressCondition} from "../../lib/utilities/effect.mjs?mmm=c2c558221e75cd487e16";

registerItemMacros({identifier: "mmmRareRevisibilityEffect", name: "Revisibility",
    effect: [
        {pass: "created", priority: 50, macro: ({trigger}) => suppressCondition(trigger.entity, "invisible")},
        {pass: "deleted", priority: 50, macro: ({trigger}) => restoreCondition(trigger.entity, "invisible")}
    ]});
