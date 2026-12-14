import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";
import {checkIntake} from "../../lib/utilities/recipient.mjs?mmm=24370fded662eafe645f";

registerItemMacros({
    identifier: "mmmUncommonGargoyleHooch",
    name: "Gargoyle Hooch",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: checkIntake}
    ]}
});
