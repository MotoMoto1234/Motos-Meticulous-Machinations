let used = new WeakSet();
let qualifiers = new Set();

export function registerSpellLevelIncrease(qualifies) {
    qualifiers.add(qualifies);
}

Hooks.on("dnd5e.preActivityConsumption", (activity, config, message) => {
    let actor = activity.actor, item = activity.item;
    if (!activity.isSpell || used.has(config) || !(item.system.level >= 1 && item.system.level < 9) ||
        !actor) return;
    let increase = [...qualifiers].filter(qualifies => qualifies(actor, config)).length;
    if (!increase) return;
    let base = item.system.level, delta = Number(config.scaling) || 0;
    if (base + delta >= 9 || actor.items.get(item.id) === item) return;
    let setting = CONFIG.DND5E.spellcasting[item.system.method];
    if (activity.requiresSpellSlot && !config.spell?.slot) {
        let slot = setting?.getSpellSlotKey?.(base + delta);
        if (!slot) return;
        (config.spell ??= {}).slot = slot;
    }
    used.add(config);
    config.scaling = Math.min(9 - base, delta + increase);
    foundry.utils.setProperty(message, "data.flags.dnd5e.scaling", config.scaling);
    foundry.utils.setProperty(message, "data.flags.dnd5e.use.spellLevel", base + config.scaling);
    let original = actor._embeddedPreparation;
    try {
        actor._embeddedPreparation = true;
        item.updateSource({"flags.dnd5e.scaling": config.scaling});
    } finally {
        if (original === undefined) delete actor._embeddedPreparation;
        else actor._embeddedPreparation = original;
    }
    item.prepareFinalAttributes();
});
