import {checkBreath, finishBreath} from "../../lib/utilities/damage.mjs?mmm=e2c636f045d744196ea5";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=e2c636f045d744196ea5";
import {prepareIntake} from "../../lib/utilities/recipient.mjs?mmm=e2c636f045d744196ea5";
import {grantDrinkerAction} from "../../lib/utilities/item.mjs?mmm=e2c636f045d744196ea5";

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
