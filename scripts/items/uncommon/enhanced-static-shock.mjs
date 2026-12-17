import {checkDischarge, finishDischarge} from "../../lib/utilities/damage.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {prepareIntake} from "../../lib/utilities/recipient.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {grantDrinkerAction} from "../../lib/utilities/item.mjs?mmm=fcf2b8787cae4e4d8ac9";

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
