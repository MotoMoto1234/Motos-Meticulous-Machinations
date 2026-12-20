import {registerItemMacros} from "../items/shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";
import {animate} from "./necromancy-animation.mjs?mmm=c2c558221e75cd487e16";

function shroudCaster({workflow}) {
    if (workflow.aborted || workflow.activity.id !== "utilityShadoArmo") return;
    void animate(workflow.item, workflow.token, workflow.token);
}

registerItemMacros({
    identifier: "mmmShadowArmor",
    name: "Shadow Armor",
    midi: {item: [{pass: "rollFinished", priority: 50, macro: shroudCaster}]}
});
