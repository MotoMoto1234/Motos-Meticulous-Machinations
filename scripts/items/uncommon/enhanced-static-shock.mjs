import {checkDischarge, finishDischarge} from "../../lib/utilities/damage.mjs?mmm=4f20b322f76d35425579";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {prepareIntake} from "../../lib/utilities/recipient.mjs?mmm=4f20b322f76d35425579";
import {grantDrinkerAction} from "../../lib/utilities/item.mjs?mmm=4f20b322f76d35425579";

registerItemMacros({
    identifier: "mmmUncommonEnhancedStaticShock",
    name: "Enhanced Static Shock",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareIntake},
        {pass: "rollFinished", priority: 50, macro: grantDrinkerAction}
    ]}
});

registerItemMacros({
    identifier: "mmmEnhancedContactDischarge",
    name: "Enhanced Static Shock",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: checkDischarge},
        {pass: "rollFinished", priority: 50, macro: finishDischarge}
    ]}
});
