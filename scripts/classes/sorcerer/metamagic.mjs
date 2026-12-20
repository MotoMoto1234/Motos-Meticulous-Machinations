import {registerItemMacros} from "../../items/shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";
import {binding, bindingLabel, castingItem, moduleId, nextCast, pointsLine, preferences, remind, stampCast} from "./metamagic-preferences.mjs?mmm=c2c558221e75cd487e16";

Hooks.once("init", () => game.keybindings.register(moduleId, binding, {
    name: "Bypass Metamagic for this cast", hint: "Hold while starting a cast to skip the opening Metamagic chooser.",
    editable: [{key: "KeyB"}]
}));

Hooks.once("ready", () => {
    libWrapper.register(moduleId, "CONFIG.Item.documentClass.prototype.use", function (wrapped, config = {}, ...args) {
        if (!castingItem(this) && !this.system.activities?.some(a => a.type === "cast")) return wrapped(config, ...args);
        return wrapped(stampCast(config), ...args);
    }, "WRAPPER");
    for (let type of Object.keys(CONFIG.DND5E?.activityTypes ?? {})) {
        if (["attack", "damage", "cast"].includes(type)) continue;
        libWrapper.register(moduleId, `CONFIG.DND5E.activityTypes.${type}.documentClass.prototype.use`, async function (wrapped, config = {}, ...args) {
            if (type === "utility" && this.item.type === "feat" && this.actor?.isOwner && this.item.system.type?.subtype === "metamagic" &&
                !chrisPremades.utils.actorUtils.getFirstToken(this.actor)) {
                let id = this.item.flags["chris-premades"]?.info?.identifier;
                if (id === "mmmMetamagic" && this.id === "mmmMetamagicMenu") {
                    await settings({activity: this});
                    return false;
                }
                if (/^metamagic\w+Spell$/.test(id) && await remind(this)) return false;
            }
            return wrapped(castingItem(this.item) ? stampCast(config) : config, ...args);
        }, type === "utility" ? "MIXED" : "WRAPPER");
    }
});

async function settings({activity}) {
    let actor = activity.actor;
    if (!actor || activity.id !== "mmmMetamagicMenu") return;
    let controls = foundry.applications.sidebar.apps.ControlsConfig;
    let current = preferences(actor);
    let switches = [["prompt", "Prompt when casting"], ["seeking", "Offer Seeking Spell on a miss"], ["empowered", "Offer Empowered Spell on damage"]];
    let rows = switches.map(([key, label]) => `<label><input type="checkbox" name="${key}" ${current[key] === false ? "" : "checked"}> ${label}</label>`).join("");
    let result = await foundry.applications.api.DialogV2.wait({
        window: {title: "Metamagic · " + actor.name, icon: "fa-solid fa-wand-sparkles"}, classes: ["mmm-metamagic-dialog"],
        position: {width: 470}, modal: false, rejectClose: false,
        content: `<section>${pointsLine(actor)}<div class="mmm-meta-switches">${rows}</div>
            <button type="button" data-controls>Configure Controls · ${foundry.utils.escapeHTML(bindingLabel() || "Unbound")}</button></section>`,
        render: (_event, dialog) => dialog.element.querySelector("[data-controls]").addEventListener("click", () =>
            new controls().render({force: true})),
        buttons: ["save", "arm"].map(action => ({action, label: action === "save" ? "Save settings" : "Use on next spell", default: action === "save",
            callback: (_event, button) => ({action, values: Object.fromEntries(switches.map(([key]) => [key, button.form.elements[key].checked]))})}))
    });
    if (result) {
        await actor.setFlag(moduleId, "metamagicPreferences", result.values);
        if (result.action === "arm") {
            nextCast.add(actor.uuid);
            ui.notifications.info("Metamagic is ready for your next eligible spell.");
        }
    }
    return true;
}

registerItemMacros({identifier: "mmmMetamagic", name: "Metamagic", version: "1.0",
    midi: {item: [{pass: "preTargeting", priority: 1, macro: settings}]}});
