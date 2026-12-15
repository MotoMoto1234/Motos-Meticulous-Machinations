import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=e2c636f045d744196ea5";
import {requireRecipient} from "../../lib/utilities/recipient.mjs?mmm=e2c636f045d744196ea5";

Hooks.on("dnd5e.activityConsumption", (activity, usage, message, updates) => {
    let pots = activity.item;
    if (pots?.flags?.["chris-premades"]?.info?.identifier !== "glowrunePigment") return;
    let row = updates.item.find(change => change._id === pots.id);
    let remaining = row?.["system.quantity"] ?? row?.system?.quantity;
    if (remaining > 0 && remaining === pots.system.quantity - 1) {
        if (row.system?.uses) row.system.uses.spent = pots.system.uses.max;
        else row["system.uses.spent"] = pots.system.uses.max;
        row["system.activities.CountGlowrunePot.uses.spent"] = 0;
    }
});

function cleanSkin({workflow}) {
    if (workflow.activity.id === "CountGlowrunePot") return;
    if (requireRecipient({workflow})) return true;
    let actor = workflow.targets.first().actor;
    if (!actor.appliedEffects.some(effect => effect.flags["motos-meticulous-machinations"]?.paintedRune)) return;
    ui.notifications.warn("Wipe away the existing rune before painting another.");
    return true;
}

registerItemMacros({
    identifier: "mmmRareGlowrunePigment", name: "Glowrune Pigment",
    midi: {item: [{pass: "preItemRoll", priority: 20, macro: cleanSkin}]}
});
