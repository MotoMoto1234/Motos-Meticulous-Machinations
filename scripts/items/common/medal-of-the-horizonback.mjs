let mod = "motos-meticulous-machinations";

function isMedal(activity) {
    return !!activity?.id && activity.item?.flags?.[mod]?.horizonbackActivity === activity.id;
}

function ready(item) {
    return item?.system.equipped && item.system.properties.has("mgc") &&
        item.system.quantity > 0 && item.system.uses.value > 0;
}

Hooks.on("midi-qol.ReactionFilter", (activities, options, trigger, references) => {
    let blocked = new Set();
    for (let activity of activities.filter(isMedal)) {
        let attacker = options.workflow?.tokenUuid ?? options.workflowOptions?.horizonbackAttacker;
        if (trigger === "reaction" && attacker && ready(activity.actor.items.get(activity.item.id))) {
            options.workflowOptions ??= {};
            options.workflowOptions.horizonbackAttacker = attacker;
        } else blocked.add(activity.uuid);
    }
    if (!blocked.size) return;
    for (let list of [activities,references]) {
        for (let index = list.length - 1; index >= 0; index--) {
            if (blocked.has(list[index]?.uuid ?? list[index])) list.splice(index,1);
        }
    }
});

Hooks.on("dnd5e.activityConsumption", (activity, config, message, updates) => {
    if (!isMedal(activity)) return;
    let item = activity.actor.items.get(activity.item.id);
    let attacker = config.workflow?.workflowOptions?.horizonbackAttacker;
    let wearer = config.workflow?.token;
    let spend = updates.item.find(row => row._id === item?.id && row["system.uses.spent"] === 1);
    if (!ready(item) || !attacker || wearer?.actor?.uuid !== activity.actor.uuid || !spend ||
        !MidiQOL.canSee(wearer,attacker,{forceVision:true})) {
        ui.notifications.warn("Use a charged, worn medal from the hit reaction prompt against an attacker you can see. The reaction must spend its charge.");
        return false;
    }
    if (item.system.quantity > 1) {
        let reserve = item.toObject();
        reserve._id = foundry.utils.randomID();
        reserve.system.quantity--;
        reserve.system.equipped = false;
        updates.create.push(reserve);
        spend["system.quantity"] = 1;
    }
    spend["system.properties"] = [...item.system.properties].filter(property => property !== "mgc");
});

Hooks.on("preUpdateItem", (item, changes, options) => {
    if (!item.actor || options?.diff !== false || options.recursive !== false || !changes.system ||
        !changes.flags?.[mod]?.horizonbackActivity || item.flags?.["chris-premades"]?.info?.identifier !== "medalOfTheHorizonback") return;
    changes.system.equipped = item.system.equipped;
    if (item.system.uses.spent >= 1 && changes.system.properties)
        changes.system.properties = [...changes.system.properties].filter(property => property !== "mgc");
});
