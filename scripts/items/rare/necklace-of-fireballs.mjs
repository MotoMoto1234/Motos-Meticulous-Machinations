Hooks.on("dnd5e.activityConsumption", (activity, usage, message, updates) => {
    for (let row of updates.item) {
        let remaining = row["system.quantity"] ?? row.system?.quantity;
        if (!(remaining > 0) || (row["system.uses.spent"] ?? row.system?.uses?.spent) !== 0) continue;
        let necklace = activity.actor.items.get(row._id);
        if (necklace?.flags["chris-premades"]?.info?.identifier !== "necklaceOfFireballs" ||
            remaining !== necklace.system.quantity - 1) continue;
        if (row.system?.uses) row.system.uses.spent = necklace.system.uses.max;
        else row["system.uses.spent"] = necklace.system.uses.max;
        row["system.activities.EhXO2nrkALoZagWG.uses.spent"] = 0;
    }
});
