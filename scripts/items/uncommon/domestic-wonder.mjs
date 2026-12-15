import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=e2c636f045d744196ea5";
import {useWonder, turnKey} from "../shared/wound-wonders.mjs?mmm=e2c636f045d744196ea5";

registerItemMacros({
    identifier: "mmmUncommonDomesticWonder",
    name: "Domestic Wonder",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: useWonder},
        {pass: "rollFinished", priority: 50, macro: turnKey}
    ]}
});
