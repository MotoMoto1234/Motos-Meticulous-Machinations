import {checkBreath, finishBreath} from "../../lib/utilities/damage.mjs?mmm=809d70322e7e450942f5";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";
import {prepareIntake} from "../../lib/utilities/recipient.mjs?mmm=809d70322e7e450942f5";
import {grantDrinkerAction} from "../../lib/utilities/item.mjs?mmm=809d70322e7e450942f5";

registerItemMacros({
    identifier: "mmmUncommonEnhancedLightningBreath",
    name: "Enhanced Lightning Breath",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareIntake},
        {pass: "rollFinished", priority: 50, macro: grantDrinkerAction}
    ]}
});

registerItemMacros({
    identifier: "mmmEnhancedExhaleLightning",
    name: "Enhanced Lightning Breath",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: checkBreath},
        {pass: "rollFinished", priority: 50, macro: finishBreath}
    ]}
});
