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

export async function remind(activity) {
    if (activity.useConditionText !== "false" || !activity.useConditionReason) return false;
    let feature = activity.item;
    let escape = foundry.utils.escapeHTML;
    let label = bindingLabel();
    let hint = label ? `Hold <kbd>${escape(label)}</kbd> when starting a spell to skip the opening chooser.`
        : "Set a bypass key in Configure Controls to skip the opening chooser.";
    let art = feature.img ? `<img src="${escape(feature.img)}" alt="">` : "";
    await new foundry.applications.api.DialogV2({
        window: {title: "Metamagic · " + feature.actor.name, icon: "fa-solid fa-wand-sparkles"},
        classes: ["mmm-metamagic-dialog", "mmm-metamagic-help"], modal: false, position: {width: 480},
        content: `<section>
            <header>${art}<div><h2>${escape(activity.name)}</h2>${pointsLine(feature.actor, feature)}</div></header>
            <p>${escape(activity.useConditionReason)}</p>
            <aside><i class="fa-solid fa-keyboard" aria-hidden="true"></i><span>${hint}</span></aside>
        </section>`,
        buttons: [{action: "dismiss", label: "Close", default: true}]
    }).render({force: true});
    return true;
}

export function pointsLine(actor, feature) {
    if (feature?.type === "consumable" && feature.flags?.[moduleId]?.inscriptionCreator)
        return "<p class=\"mmm-point-balance\">Metamagic paid by the scribe</p>";
    let points = balance(actor, feature);
    return Number.isFinite(points) ? `<p class="mmm-point-balance">Sorcery Points available: <b>${points}</b></p>` : "";
}
