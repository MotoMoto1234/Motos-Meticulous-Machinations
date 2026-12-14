import {checkBreath, finishBreath} from "../../lib/utilities/damage.mjs?mmm=24370fded662eafe645f";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";
import {prepareIntake} from "../../lib/utilities/recipient.mjs?mmm=24370fded662eafe645f";
import {grantDrinkerAction} from "../../lib/utilities/item.mjs?mmm=24370fded662eafe645f";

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
