let moduleId = "motos-meticulous-machinations";
let setting = "customMedkitColors";
let enabled = false;
let checks;
let requests = new WeakMap();
let menuId = 0;
let tidyIcon = ".window-header .header-control.chris-premades-item";

export function shareMedkitCheck(item, check) {
    if (!enabled || item?.documentName !== "Item") return;
    if (!checks) {
        checks = new WeakMap();
        setTimeout(() => { checks = undefined; }, 0);
    }
    checks.set(item, check);
}

function appearance(item, app) {
    if (item?.documentName !== "Item") return;
    let source = chrisPremades.utils.itemUtils.getSource(item);
    if (source === "chris-premades") return;
    let mmm = source?.startsWith(moduleId + ".");
    let configurable = item.flags["chris-premades"]?.customConfig?.length || app?._macroConfigs?.length;
    if (mmm) return configurable ? "mmm-configurable" : "mmm";
    if (configurable) return "configurable";
}

function paint(icon, kind, status) {
    delete icon.dataset.mmmMedkit;
    if (!kind) return;
    if (status === 0) icon.dataset.mmmMedkit = "update";
    else if (status === 1 || status === 2) icon.dataset.mmmMedkit = kind;
}

function medkit(app, element) {
    if (!enabled || app.id !== "medkit-window-item") return;
    let icon = element.querySelector(".cpr-medkit-header [data-medkit-color]");
    if (icon) paint(icon, appearance(app.item, app), app.isUpToDate);
}

async function sheetIcon(item, icon) {
    if (!enabled || !icon) return;
    let kind = appearance(item);
    requests.delete(icon);
    delete icon.dataset.mmmMedkit;
    if (!kind) return;
    let request = {};
    requests.set(icon, request);
    try {
        let status = await (checks?.get(item) ?? chrisPremades.utils.itemUtils.isUpToDate(item));
        if (enabled && icon.isConnected && requests.get(icon) === request) paint(icon, kind, status);
    } catch (error) {
        console.warn(`${moduleId} | Could not check the Medkit color for ${item.name}.`, error);
    }
}

function tidy(app, element) {
    if (enabled) return sheetIcon(app.document, element.querySelector(tidyIcon));
}

function menu(app, controls) {
    if (!enabled || !appearance(app.document)) return;
    let control = controls.find(entry => entry.icon === "fa-solid fa-kit-medical" &&
        entry.label === game.i18n.localize("CHRISPREMADES.Medkit.Medkit"));
    if (!control) return;
    let marker = `mmm-medkit-${++menuId}`;
    control.icon += " " + marker;
    setTimeout(() => sheetIcon(app.document, document.querySelector(`nav#context-menu i.${marker}`)), 0);
}

function configure(value) {
    enabled = value;
    requests = new WeakMap();
    if (!enabled) {
        for (let icon of document.querySelectorAll("[data-mmm-medkit]")) delete icon.dataset.mmmMedkit;
        return;
    }
    for (let app of foundry.applications.instances.values()) {
        if (!app.element) continue;
        if (app.id === "medkit-window-item") medkit(app, app.element);
        else if (app.document?.documentName === "Item") tidy(app, app.element);
    }
}

Hooks.once("init", () => {
    game.settings.register(moduleId, setting, {
        name: "MMM.CustomMedkitColors.Name", hint: "MMM.CustomMedkitColors.Hint",
        scope: "world", config: true, type: Boolean, default: false, onChange: configure
    });
});

Hooks.once("cprReady", () => {
    enabled = game.settings.get(moduleId, setting);
    Hooks.on("renderApplicationV2", medkit);
    Hooks.on("renderTidy5eItemSheetClassic", tidy);
    Hooks.on("renderTidy5eItemSheetQuadrone", tidy);
    Hooks.on("getHeaderControlsItemSheet5e", menu);
});
