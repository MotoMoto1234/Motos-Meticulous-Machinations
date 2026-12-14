import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";
import {useWonder, turnKey} from "../shared/wound-wonders.mjs?mmm=24370fded662eafe645f";

registerItemMacros({
    identifier: "mmmUncommonDomesticWonder",
    name: "Domestic Wonder",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: useWonder},
        {pass: "rollFinished", priority: 50, macro: turnKey}
    ]}
});
