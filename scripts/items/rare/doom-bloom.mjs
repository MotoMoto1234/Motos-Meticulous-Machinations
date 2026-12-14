Hooks.on("dnd5e.activityConsumption", (activity, usage, message, updates) => {
    if (activity.id !== "6cab88f7126a77c8" || activity.item.flags["chris-premades"]?.info?.identifier !== "doomBloom") return;
    let flower = activity.item;
    let row = updates.item.find(change => change._id === flower.id);
    let remaining = row?.["system.quantity"] ?? row?.system?.quantity;
    if (remaining > 0 && remaining === flower.system.quantity - 1) {
        row["system.activities.f68655be79ac62c9.uses.spent"] = 0;
    }
});
