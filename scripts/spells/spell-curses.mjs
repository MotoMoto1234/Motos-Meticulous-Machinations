import {applySpellCurse, spellCurseEnabled} from "../lib/utilities/effect.mjs?mmm=4f20b322f76d35425579";

let mod = "motos-meticulous-machinations";
let cpr = "chris-premades";
let marked = effect => !!effect.flags?.[mod]?.spellCurse;
let saveActivities = new Set(["saveAngrboFuryII", "saveWeaveDetonaI", "saveRayOfEnfeIII",
    "saveSiphonTimeII", "ddbContagionSave"]);

Hooks.once("init", () => {
    game.settings.register(mod, "forceSpellCurses", {
        name: "MMM.SpellCurses.Name", hint: "MMM.SpellCurses.Hint",
        scope: "world", config: true, type: Boolean, default: false
    });
});

Hooks.on("renderApplicationV2", app => {
    if (app.id !== "medkit-window-item" || app.flags?.info?.identifier !== "wiltingSmite" ||
        !app.flags.customConfig?.some(field => field.value === "applyCurse") ||
        app._macroConfigs?.some(field => field.value === "applyCurse")) return;
    Object.defineProperty(app, "_macroConfigs", {
        configurable: true,
        get() {
            let fields = this._macro?.config ?? [];
            let custom = this.flags?.customConfig ?? [];
            return [...fields, ...custom.filter(field => !fields.some(other => other.value === field.value))];
        }
    });
    return app.render();
});

Hooks.on("preCreateActiveEffect", effect => {
    if (effect.parent?.documentName !== "Actor" || !effect.origin?.endsWith(".ActiveEffect.grievousWoundsE1")) return;
    let item = effect.flags.dae?.itemData ?? fromUuidSync(effect.origin, {strict: false})?.parent;
    if (item?.flags?.[cpr]?.info?.identifier !== "grievousWounds") return;
    let data = {statuses: effect.statuses};
    applySpellCurse(item, data);
    if (marked(data)) effect.updateSource(data);
});

async function removeCurses(actor, effects = actor.effects.filter(marked)) {
    let ids = effects.filter(effect => actor.effects.has(effect.id)).map(effect => effect.id);
    if (!ids.length) return;
    await chrisPremades.utils.genericUtils.deleteEmbeddedDocuments(actor, "ActiveEffect", ids, {mmmRemoveCurse: true});
}

Hooks.on("midi-qol.RollComplete", async workflow => {
    let item = workflow.item;
    if (workflow.aborted || item?.type !== "spell" || workflow.workflowOptions?.isOverTime) return;
    if (item.system.identifier !== "remove-curse" && item.flags?.[cpr]?.info?.identifier !== "removeCurse" &&
        item.name?.trim().toLowerCase() !== "remove curse") return;
    let actors = new Set(Array.from(workflow.targets ?? [], target => target.actor).filter(Boolean));
    for (let actor of actors) await removeCurses(actor);
});

Hooks.on("updateActiveEffect", (effect, changes, options, userId) => {
    if (userId !== game.user.id || options.isUndo || !changes.statuses || !marked(effect) ||
        effect.statuses.has("cursed") || effect.parent?.documentName !== "Actor") return;
    return removeCurses(effect.parent, [effect]);
});

Hooks.once("ready", () => {
    libWrapper.register(mod, "chrisPremades.utils.activityUtils.getConditions", function(wrapped, activity) {
        let conditions = wrapped(activity);
        if ((saveActivities.has(activity.id) && spellCurseEnabled(activity.item)) ||
            activity.item?.flags?.[mod]?.spellCurseSave) conditions.add("cursed");
        return conditions;
    }, "WRAPPER");
    libWrapper.register(mod, "CONFIG.Actor.documentClass.prototype.toggleStatusEffect", async function(wrapped, status, options = {}) {
        if (status !== "cursed" || options.active || !this.effects.some(marked)) return wrapped(status, options);
        await removeCurses(this);
        return wrapped(status, {...options, active: false});
    }, "WRAPPER");
});
