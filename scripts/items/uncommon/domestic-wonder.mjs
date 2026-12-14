import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";
import {useWonder, turnKey} from "../shared/wound-wonders.mjs?mmm=2fbf96c57a942fd1079a";

registerItemMacros({
    identifier: "mmmUncommonDomesticWonder",
    name: "Domestic Wonder",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: useWonder},
        {pass: "rollFinished", priority: 50, macro: turnKey}
    ]}
});
