import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";
import {useWonder, turnKey} from "../shared/wound-wonders.mjs?mmm=c2c558221e75cd487e16";

registerItemMacros({
    identifier: "mmmUncommonDomesticWonder",
    name: "Domestic Wonder",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: useWonder},
        {pass: "rollFinished", priority: 50, macro: turnKey}
    ]}
});
