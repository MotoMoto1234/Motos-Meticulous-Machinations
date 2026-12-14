import {checkDischarge, finishDischarge} from "../../lib/utilities/damage.mjs?mmm=24370fded662eafe645f";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";
import {prepareIntake} from "../../lib/utilities/recipient.mjs?mmm=24370fded662eafe645f";
import {grantDrinkerAction} from "../../lib/utilities/item.mjs?mmm=24370fded662eafe645f";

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
