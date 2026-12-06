const moduleId = "motos-meticulous-machinations";
const setting = "enhancedMidiDialogs";
const dialogs = new Map([
    ["ReactionDialog", "reaction"],
    ["RollModifyDialog", "optional"],
    ["ActivityChoiceDialog", "activity"],
    ["MidiActivityChoiceDialog", "activity"],
    ["AttackRollConfigurationDialog", "attack"],
    ["DamageRollConfigurationDialog", "damage"],
    ["D20RollConfigurationDialog", "d20"],
    ["SkillToolRollConfigurationDialog", "d20"],
    ["MidiRollChoiceDialog", "d20"]
]);
const rollSelectors = [".roll-configuration", '.dialog-buttons button[type="submit"][data-action]'];
const activityButton = 'menu button[data-action="choose"][data-activity-id]';
const systemDialogs = {
    activity: [".activity-choice", activityButton],
    attack: rollSelectors,
    damage: rollSelectors,
    d20: rollSelectors
};
const dismissal = '[data-button="no"], [data-button="none"], [data-button="cancel"], [data-button="decline"]';
const thrownModes = new Set(["thrown", "thrown-offhand"]);
let enabled = false;

function decorateActivityIcons(app, element, themed) {
    if (!themed) {
        for (const image of element.querySelectorAll(".mmm-activity-icon")) image.remove();
        return;
    }
    const activities = app.item?.system?.activities;
    for (const button of element.querySelectorAll(activityButton)) {
        const activity = activities?.get(button.dataset.activityId);
        const slot = button.querySelector(":scope > .icon");
        if (!activity || !slot) continue;
        // The activity editor uses metadata.img as its image placeholder in D&D 5e.
        const source = activity._source?.img?.trim() || activity.img?.trim() || activity.metadata?.img?.trim();
        let image = slot.querySelector(":scope > .mmm-activity-icon");
        if (!source) {
            image?.remove();
            continue;
        }
        if (!image) {
            image = element.ownerDocument.createElement("img");
            image.className = "mmm-activity-icon";
            image.alt = "";
            image.src = source;
            slot.append(image);
        } else if (image.getAttribute("src") !== source) image.src = source;
    }
}

function highlightAttackMode(app, element, themed) {
    const select = element.querySelector('select[name="attackMode"]');
    const group = select?.closest(".form-group");
    if (!group) return;
    let notice = group.querySelector(".mmm-midi-thrown-callout");
    const options = [...select.options].filter(option => option.value && !option.disabled);
    const throws = options.filter(option => thrownModes.has(option.value));
    if (!themed || !throws.length) {
        if (!notice) return;
        const descriptions = select.getAttribute("aria-describedby")?.split(/\s+/).filter(id => id && id !== notice.id);
        if (descriptions?.length) select.setAttribute("aria-describedby", descriptions.join(" "));
        else select.removeAttribute("aria-describedby");
        notice.remove();
        return;
    }

    if (!notice) {
        notice = element.ownerDocument.createElement("p");
        notice.className = "mmm-midi-thrown-callout";
        notice.id = `${app.id}-mmm-thrown-mode`;
        notice.append(element.ownerDocument.createElement("strong"), element.ownerDocument.createElement("span"));
        group.prepend(notice);
        const descriptions = select.getAttribute("aria-describedby")?.trim();
        select.setAttribute("aria-describedby", descriptions ? `${descriptions} ${notice.id}` : notice.id);
    }
    notice.firstElementChild.textContent = game.i18n.localize("MMM.MidiDialogs.ThrownTitle");
    const variant = options.length === 1 ? "ThrownOnly" : throws.length === 1 ? "ThrownChoice" : "ThrownOffhandChoice";
    notice.lastElementChild.textContent = game.i18n.format(`MMM.MidiDialogs.${variant}`, {
        thrown: throws[0].label,
        offhand: throws[1]?.label
    });
}

function decorate(app, kind, element = app.element) {
    if (!element?.querySelector) return;
    const systemDialog = systemDialogs[kind];
    if (systemDialog) {
        const [windowSelector, buttonSelector] = systemDialog;
        const themed = enabled && element.matches(windowSelector) && element.querySelector(buttonSelector);
        if (themed) {
            element.dataset.mmmMidiDialog = kind;
        } else {
            delete element.dataset.mmmMidiDialog;
        }
        if (kind === "activity") decorateActivityIcons(app, element, themed);
        if (kind === "attack") highlightAttackMode(app, element, themed);
        return;
    }

    const buttons = enabled ? element.querySelector(`.midi-qol.dialog.${kind} .dialog-buttons`) : null;
    if (!buttons?.querySelector(".dialog-button[data-button]")) {
        delete element.dataset.mmmMidiDialog;
        element.querySelector(".mmm-midi-decline")?.remove();
        return;
    }

    element.dataset.mmmMidiDialog = kind;
    if (kind !== "reaction") return;
    const existing = buttons.querySelector(".mmm-midi-decline");
    if (buttons.querySelector(dismissal)) {
        existing?.remove();
        return;
    }
    if (existing) return;

    // This version of Midi only offers the window's Close control for declining.
    const decline = element.ownerDocument.createElement("button");
    decline.type = "button";
    decline.className = "mmm-midi-decline";
    decline.textContent = game.i18n.localize("MMM.MidiDialogs.Decline");
    decline.addEventListener("click", () => {
        if (!app.data?.completed) void app.close();
    });
    buttons.append(decline);
}

function configure(value) {
    enabled = value;
    for (const app of foundry.applications.instances.values()) {
        const kind = dialogs.get(app.constructor.name);
        if (kind) decorate(app, kind);
    }
}

Hooks.once("init", () => {
    game.settings.register(moduleId, setting, {
        name: "Enhanced Dialogs",
        hint: "Theme reaction, optional bonus, activity choice, and roll configuration dialogs for everyone in this world.",
        scope: "world", config: true, type: Boolean, default: false, onChange: configure
    });
    for (const [name, kind] of dialogs) {
        Hooks.on(`render${name}`, (app, element) => {
            // ApplicationV2 also fires the render hooks for a subclass's parents.
            if (app.constructor.name === name) decorate(app, kind, element);
        });
    }
});

Hooks.once("ready", () => configure(game.settings.get(moduleId, setting)));
