let moduleId = "motos-meticulous-machinations";
let setting = "medkitShortcuts";
let pending = new WeakMap();
let listeners;

function shortcutError(error) {
    console.error(`${moduleId} | Medkit shortcut failed.`, error);
    ui.notifications.error(game.i18n.localize("MMM.MedkitShortcuts.Error"));
}

function enableDevTools(app) {
    if (app.constants._isDev) return;
    app.constants._isDev = true;
    Object.defineProperty(app, "tabsData", {
        configurable: true,
        get() {
            let tabs = Reflect.get(Object.getPrototypeOf(this), "tabsData", this);
            tabs.devTools ??= {
                icon: "fa-solid fa-wand-magic-sparkles",
                label: "CHRISPREMADES.Medkit.Tabs.DevTools.Label",
                tooltip: "CHRISPREMADES.Medkit.Tabs.DevTools.Tooltip",
                cssClass: this.activeTab === "devTools" ? "active" : ""
            };
            return tabs;
        }
    });
}

async function openTab(app, element, context, options) {
    if (app.id !== "medkit-window-item" || !options.isFirstRender) return;
    let request = pending.get(app.item);
    if (!request) return;
    pending.delete(app.item);
    if (Date.now() > request.expires) return;
    try {
        if (request.tab === "devTools") enableDevTools(app);
        else if (!app.hasGenericFeaturesOptions) {
            ui.notifications.info(game.i18n.localize("MMM.MedkitShortcuts.NoGenericFeatures"));
            return;
        }
        app.activeTab = request.tab;
        await app.render(true);
    } catch (error) {
        shortcutError(error);
    }
}

function itemForControl(control) {
    let header = control.closest(".window-header, .controls-dropdown");
    if (control.matches(".context-item")) {
        if (!ui.context?.element?.contains(control)) return;
        header = ui.context.target?.closest(".window-header");
    }
    let frame = header?.closest(".application, .window-app");
    if (!frame) return;
    let sheet = foundry.applications.instances.get(frame.id) ?? ui.windows?.[frame.dataset.appid];
    if (sheet?.document?.documentName !== "Item") return;
    if (control.matches(".chris-premades-item") || control.querySelector(".chris-premades-item")) return sheet.document;
    if (control.querySelector(".fa-kit-medical") &&
        control.textContent.trim() === game.i18n.localize("CHRISPREMADES.Medkit.Medkit")) return sheet.document;
}

async function handleShortcut(event) {
    let click = event.type === "click";
    if (click && (!event.shiftKey || event.button !== 0)) return;
    if (!game.user.isGM || !(event.target instanceof Element) || !globalThis.chrisPremades?.EmbeddedMacros) return;
    let control = event.target.closest("button, a, .context-item");
    if (!control) return;
    let item = itemForControl(control);
    if (!item) return;
    if (!click) {
        event.preventDefault();
        event.stopImmediatePropagation();
    }
    if (event.shiftKey) {
        pending.set(item, {tab: click ? "devTools" : "genericFeatures", expires: Date.now() + 30000});
        if (!click) control.click();
        return;
    }
    try {
        if (control.matches(".context-item")) ui.context.close();
        await new chrisPremades.EmbeddedMacros(item).render(true);
    } catch (error) {
        shortcutError(error);
    }
}

function configure(enabled) {
    listeners?.abort();
    if (!enabled || !game.user.isGM) return;
    listeners = new AbortController();
    let options = {capture: true, signal: listeners.signal};
    document.addEventListener("click", handleShortcut, options);
    document.addEventListener("contextmenu", handleShortcut, options);
    let hook = Hooks.on("renderApplicationV2", openTab);
    listeners.signal.addEventListener("abort", () => {
        Hooks.off("renderApplicationV2", hook);
        pending = new WeakMap();
    }, {once: true});
}

Hooks.once("init", () => {
    game.settings.register(moduleId, setting, {
        name: "MMM.MedkitShortcuts.Name", hint: "MMM.MedkitShortcuts.Hint",
        scope: "world", config: true, type: Boolean, default: false, onChange: configure
    });
});

Hooks.once("cprReady", () => configure(game.settings.get(moduleId, setting)));
