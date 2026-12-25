import {moduleId as mod} from "../../../lib/utilities/item.mjs?mmm=4f20b322f76d35425579";
import {data, mealValue} from "./recipes.mjs?mmm=4f20b322f76d35425579";

let changedUses = new WeakSet();

Hooks.on("dnd5e.preUseActivity", activity => {
    let form = activity.actor?.effects.find(effect => !effect.disabled && !effect.isSuppressed && effect.flags[mod]?.furniture);
    if (!form) return;
    if (
        (activity.name === "Change Furniture Form" && activity.item.flags?.[mod]?.mealFeature === form.flags[mod].furniture) ||
        /^dash$/i.test(activity.name) ||
        /^dash$/i.test(activity.item.name)
    )
        return;
    ui.notifications.warn("Furniture form permits Dash and changing back.");
    return false;
});

export async function changeFurnitureForm(workflow, parent, child) {
    if (workflow.aborted || changedUses.has(workflow)) return;
    changedUses.add(workflow);
    let old = workflow.actor.effects.find((e) => e.flags[mod]?.furniture === parent.uuid);
    if (old) await chrisPremades.utils.genericUtils.remove(old);
    else
        await child(
            parent,
            "Furniture Form · Investigation DC " + (mealValue(data(parent), 13, 15, 17)),
            null,
            {furniture: parent.uuid},
            [{key: "system.attributes.movement.walk", value: "5", mode: 5, priority: 20}]
        );
}
