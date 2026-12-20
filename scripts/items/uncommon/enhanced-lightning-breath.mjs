import {checkBreath, finishBreath} from "../../lib/utilities/damage.mjs?mmm=c2c558221e75cd487e16";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";
import {prepareIntake} from "../../lib/utilities/recipient.mjs?mmm=c2c558221e75cd487e16";
import {grantDrinkerAction} from "../../lib/utilities/item.mjs?mmm=c2c558221e75cd487e16";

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
