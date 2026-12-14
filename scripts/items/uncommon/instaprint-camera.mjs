import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";
import {checkStock} from "../../lib/utilities/stock.mjs?mmm=24370fded662eafe645f";

Hooks.on("dnd5e.activityConsumption", (activity, usage, message, updates) => {
    let camera = activity.item;
    if (camera?.flags["chris-premades"]?.info?.identifier !== "instaprintCamera" || camera.system.quantity <= 1) return;
    let cost = updates.item.find(update => update._id === camera.id);
    if (cost?.["system.uses.spent"] !== Number(camera.system.uses.max)) return;
    let empty = camera.toObject();
    empty._id = foundry.utils.randomID();
    empty.system.quantity = 1;
    empty.system.uses.spent = Number(camera.system.uses.max);
    updates.create.push(empty);
    cost["system.quantity"] = camera.system.quantity - 1;
    cost["system.uses.spent"] = 0;
});

registerItemMacros({
    identifier: "mmmUncommonInstaprintCamera",
    name: "Instaprint Camera",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: checkStock}
    ]}
});
