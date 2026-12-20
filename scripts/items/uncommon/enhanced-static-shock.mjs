import {checkDischarge, finishDischarge} from "../../lib/utilities/damage.mjs?mmm=c2c558221e75cd487e16";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";
import {prepareIntake} from "../../lib/utilities/recipient.mjs?mmm=c2c558221e75cd487e16";
import {grantDrinkerAction} from "../../lib/utilities/item.mjs?mmm=c2c558221e75cd487e16";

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
