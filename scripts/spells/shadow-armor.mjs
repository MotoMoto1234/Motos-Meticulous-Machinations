import {registerItemMacros} from "../items/shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {animate} from "./necromancy-animation.mjs?mmm=4f20b322f76d35425579";

function shroudCaster({workflow}) {
    if (workflow.aborted || workflow.activity.id !== "utilityShadoArmo") return;
    void animate(workflow.item, workflow.token, workflow.token);
}

registerItemMacros({
    identifier: "mmmShadowArmor",
    name: "Shadow Armor",
    midi: {item: [{pass: "rollFinished", priority: 50, macro: shroudCaster}]}
});
