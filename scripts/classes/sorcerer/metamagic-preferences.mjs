export let moduleId = "motos-meticulous-machinations";
export let binding = "bypassMetamagic";
export let nextCast = new Set();

export function preferences(actor) {
    return actor?.flags?.[moduleId]?.metamagicPreferences ?? {};
}

export function held() {
    return game.keybindings?.get?.(moduleId, binding)?.some(({key, modifiers}) =>
        game.keyboard.downKeys.has(key) && (modifiers ?? []).every(mod => game.keyboard.isModifierActive(mod))) ?? false;
}

export function stampCast(config) {
    if (typeof config.mmmBypassMetamagic === "boolean") return config;
    return {...config, mmmBypassMetamagic: held()};
}

export function castingItem(item) {
    return item?.type === "spell" || item?.flags?.dnd5e?.spellLevel?.value != null;
}

export function bindingLabel() {
    let controls = foundry.applications.sidebar.apps.ControlsConfig;
    return game.keybindings.get(moduleId, binding).map(key => controls.humanizeBinding(key)).join(" / ");
}

export function balance(actor, feature) {
    let targets = feature && Array.from(feature.system.activities.values()).flatMap(a => a.consumption?.targets ?? []);
    let cost = targets?.find(t => t.type === "itemUses");
    let pool = actor?.items?.get(cost?.target) ?? actor?.itemTypes?.feat?.find(i => i.system.identifier === "sorcery-points");
    return pool?.system.uses?.value ?? 0;
}

export function remind(activity) {
    if (activity.useConditionText !== "false" || !activity.useConditionReason) return false;
    let label = bindingLabel();
    let hint = label ? "Hold " + label + " when starting a spell to skip the opening chooser." : "Set a bypass key in Configure Controls.";
    ui.notifications.info(activity.useConditionReason + " " + hint + " Sorcery Points available: " + balance(activity.item.actor, activity.item) + ".");
    return true;
}

export function pointsLine(actor, feature) {
    let points = balance(actor, feature);
    return Number.isFinite(points) ? `<p class="mmm-point-balance">Sorcery Points available: <b>${points}</b></p>` : "";
}
