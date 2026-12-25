let moduleId = "motos-meticulous-machinations";
let setting = "castActivitySpellTooltips";
let renders = new WeakMap();

function normalize(name) {
    return String(name ?? "").trim().toLowerCase().replace(/\s+/g, " ");
}

function visibleSpell(doc) {
    return doc?.documentName === "Item" && doc.type === "spell" && doc.visible;
}

async function indexSpells() {
    let spells = new Map();
    let id = chrisPremades.utils.genericUtils.getCPRSetting("spellCompendium");
    let pack = game.packs.get(id);
    if (!pack?.visible || pack.documentName !== "Item") return spells;
    try {
        let index = await pack.getIndex({fields: ["type"]});
        for (let entry of index.values()) {
            if (entry.type !== "spell") continue;
            let name = normalize(entry.name);
            spells.set(name, spells.has(name) ? null : pack.getUuid(entry._id));
        }
    } catch (error) {
        console.warn(`${moduleId} | Could not index ${id} for spell tooltips.`, error);
    }
    return spells;
}

function addTooltip(button, spell) {
    let {tooltipHtml, tooltipDirection} = button.dataset;
    let loading = button.ownerDocument.createElement("section");
    loading.className = "loading";
    loading.dataset.uuid = spell.uuid;
    loading.innerHTML = `<i class="fas fa-spinner fa-spin-pulse" inert></i>`;
    let html = loading.outerHTML;
    button.dataset.tooltipHtml = html;
    button.dataset.tooltipDirection = "RIGHT";
    return () => {
        if (button.dataset.tooltipHtml !== html) return;
        if (tooltipHtml === undefined) delete button.dataset.tooltipHtml;
        else button.dataset.tooltipHtml = tooltipHtml;
        if (button.dataset.tooltipDirection !== "RIGHT") return;
        if (tooltipDirection === undefined) delete button.dataset.tooltipDirection;
        else button.dataset.tooltipDirection = tooltipDirection;
    };
}

async function renderTooltips(app, element, enabled) {
    for (let restore of renders.get(app) ?? []) restore();
    renders.delete(app);
    if (!enabled || !element) return;
    let activities = app.item?.system?.activities;
    if (!activities) return;
    let restores = [];
    renders.set(app, restores);
    let resolved = new Map();
    let fallbackIndex;
    function resolveSpell(uuid) {
        if (!uuid) return null;
        if (!resolved.has(uuid)) {
            resolved.set(uuid, Promise.resolve().then(() => fromUuid(uuid)).catch(() => null));
        }
        return resolved.get(uuid);
    }

    let buttons = element.querySelectorAll("button[data-activity-id]");
    await Promise.all([...buttons].map(async button => {
        let activity = activities.get(button.dataset.activityId);
        if (activity?.type !== "cast") return;
        let current = () => renders.get(app) === restores && app.element === element && button.isConnected;
        try {
            let spell = await resolveSpell(activity.spell?.uuid);
            if (!current()) return;
            if (!visibleSpell(spell)) spell = activity.cachedSpell;
            if (!visibleSpell(spell)) {
                let name = normalize(activity.name);
                if (!name) return;
                fallbackIndex ??= indexSpells();
                let uuid = (await fallbackIndex).get(name);
                if (!uuid || !current()) return;
                spell = await resolveSpell(uuid);
            }
            if (visibleSpell(spell) && current()) restores.push(addTooltip(button, spell));
        } catch (error) {
            console.warn(`${moduleId} | Could not prepare a spell tooltip for ${activity.name}.`, error);
        }
    }));
}

Hooks.once("init", () => {
    game.settings.register(moduleId, setting, {
        name: "MMM.CastActivitySpellTooltips.Name",
        hint: "MMM.CastActivitySpellTooltips.Hint",
        scope: "world", config: true, type: Boolean, default: false,
        onChange(enabled) {
            for (let app of foundry.applications.instances.values()) {
                if (app instanceof dnd5e.applications.activity.ActivityChoiceDialog) renderTooltips(app, app.element, enabled);
            }
        }
    });
    Hooks.on("renderActivityChoiceDialog", (app, element) => renderTooltips(app, element, game.settings.get(moduleId, setting)));
});
