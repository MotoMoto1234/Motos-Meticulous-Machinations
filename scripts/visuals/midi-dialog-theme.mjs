import {imageSource} from "../lib/utilities/local-media.mjs?mmm=2fbf96c57a942fd1079a";

let moduleId = "motos-meticulous-machinations";
let setting = "enhancedMidiDialogs";
let enabled = false;

let dialogs = new Map([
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

let activityButton = "menu button[data-action=\"choose\"][data-activity-id]";
let rollButton = ".dialog-buttons button[type=\"submit\"][data-action]";
let dismissal = ["no", "none", "cancel", "decline"].map(value => `[data-button="${value}"]`).join(", ");

function activityIcon(activity) {
    for (let path of [activity._source?.img, activity.img, activity.metadata?.img]) {
        if (typeof path !== "string") continue;
        let src = imageSource(path);
        if (src) return src;
    }
    return "icons/svg/d20.svg";
}

function decorateActivityIcons(app, element) {
    let activities = app.item?.system?.activities;
    for (let button of element.querySelectorAll(activityButton)) {
        let slot = button.querySelector(":scope > .icon");
        if (!slot) continue;
        let image = slot.querySelector(":scope > .mmm-activity-icon");
        let activity = activities?.get(button.dataset.activityId);
        if (!activity) {
            image?.remove();
            continue;
        }
        let src = activityIcon(activity);
        if (!image) {
            image = element.ownerDocument.createElement("img");
            image.className = "mmm-activity-icon";
            image.alt = "";
            image.onerror = () => {
                if (image.getAttribute("src") !== "icons/svg/d20.svg") image.src = "icons/svg/d20.svg";
            };
            image.src = src;
            slot.append(image);
        } else if (image.getAttribute("src") !== src) image.src = src;
    }
}

function addDeclineButton(app, buttons) {
    let existing = buttons.querySelector(".mmm-midi-decline");
    if (buttons.querySelector(dismissal)) {
        existing?.remove();
        return;
    }
    if (existing) return;

    let decline = buttons.ownerDocument.createElement("button");
    decline.type = "button";
    decline.className = "mmm-midi-decline";
    decline.textContent = game.i18n.localize("MMM.MidiDialogs.Decline");
    decline.addEventListener("click", () => {
        if (!app.data?.completed) void app.close();
    });
    buttons.append(decline);
}

function clearAttackNotice(element) {
    let notice = element.querySelector(".mmm-midi-thrown-callout");
    if (!notice) return;
    let select = element.querySelector("select[name=\"attackMode\"]");
    let descriptions = select?.getAttribute("aria-describedby")?.split(/\s+/).filter(id => id && id !== notice.id);
    if (descriptions?.length) select.setAttribute("aria-describedby", descriptions.join(" "));
    else select?.removeAttribute("aria-describedby");
    notice.remove();
}

function highlightAttackMode(app, element) {
    let select = element.querySelector("select[name=\"attackMode\"]");
    let group = select?.closest(".form-group");
    if (!group) return clearAttackNotice(element);
    let options = [...select.options].filter(option => option.value && !option.disabled);
    let throws = options.filter(option => option.value === "thrown" || option.value === "thrown-offhand");
    if (!throws.length) return clearAttackNotice(element);

    let notice = group.querySelector(".mmm-midi-thrown-callout");
    if (!notice) {
        let doc = element.ownerDocument;
        notice = doc.createElement("p");
        notice.className = "mmm-midi-thrown-callout";
        notice.id = `${app.id}-mmm-thrown-mode`;
        notice.append(doc.createElement("strong"), doc.createElement("span"));
        group.prepend(notice);
    }
    let descriptions = select.getAttribute("aria-describedby")?.trim() || "";
    if (!descriptions.split(/\s+/).includes(notice.id)) {
        select.setAttribute("aria-describedby", `${descriptions} ${notice.id}`.trim());
    }
    notice.firstElementChild.textContent = game.i18n.localize("MMM.MidiDialogs.ThrownTitle");
    let variant = options.length === 1 ? "ThrownOnly" : throws.length === 1 ? "ThrownChoice" : "ThrownOffhandChoice";
    notice.lastElementChild.textContent = game.i18n.format(`MMM.MidiDialogs.${variant}`, {
        thrown: throws[0].label,
        offhand: throws[1]?.label
    });
}

function removeTheme(element, kind) {
    if (element.dataset.mmmMidiDialog !== kind) return;
    delete element.dataset.mmmMidiDialog;
    if (kind === "reaction") element.querySelector(".mmm-midi-decline")?.remove();
    if (kind === "attack") clearAttackNotice(element);
    if (kind === "activity") {
        for (let image of element.querySelectorAll(".mmm-activity-icon")) image.remove();
    }
}

function decorate(app, kind, element) {
    if (kind === "reaction" || kind === "optional") {
        let buttons = element.querySelector(`.midi-qol.dialog.${kind} .dialog-buttons`);
        if (!buttons?.querySelector(".dialog-button[data-button]")) return removeTheme(element, kind);
        if (kind === "reaction") addDeclineButton(app, buttons);
    } else if (kind === "activity") {
        if (!element.matches(".activity-choice") || !element.querySelector(activityButton)) return removeTheme(element, kind);
        decorateActivityIcons(app, element);
    } else {
        if (!element.matches(".roll-configuration") || !element.querySelector(rollButton)) return removeTheme(element, kind);
        if (kind === "attack") highlightAttackMode(app, element);
    }
    element.dataset.mmmMidiDialog = kind;
}

function configure(value) {
    if (value === enabled) return;
    enabled = value;
    for (let app of foundry.applications.instances.values()) {
        let kind = dialogs.get(app.constructor.name);
        if (!kind || !app.element) continue;
        if (enabled) decorate(app, kind, app.element);
        else removeTheme(app.element, kind);
    }
}

Hooks.once("init", () => {
    game.settings.register(moduleId, setting, {
        name: "Enhanced Dialogs",
        hint: "Theme reaction, optional bonus, activity choice, and roll configuration dialogs for everyone in this world.",
        scope: "world", config: true, type: Boolean, default: false, onChange: configure
    });
    for (let [name, kind] of dialogs) {
        Hooks.on(`render${name}`, (app, element) => {
            if (!enabled || app.constructor.name !== name) return;
            decorate(app, kind, element);
        });
    }
});

Hooks.once("ready", () => configure(game.settings.get(moduleId, setting)));
