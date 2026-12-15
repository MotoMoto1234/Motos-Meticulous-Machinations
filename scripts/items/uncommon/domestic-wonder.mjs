import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";
import {useWonder, turnKey} from "../shared/wound-wonders.mjs?mmm=809d70322e7e450942f5";

registerItemMacros({
    identifier: "mmmUncommonDomesticWonder",
    name: "Domestic Wonder",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: useWonder},
        {pass: "rollFinished", priority: 50, macro: turnKey}
    ]}
});
