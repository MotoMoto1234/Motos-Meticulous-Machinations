import {configureVexVisuals, sequencerAvailable} from "../visuals/vex-visuals.mjs?mmm=c2c558221e75cd487e16";
import {configureAttrition} from "./weapon-masteries/attrition.mjs?mmm=c2c558221e75cd487e16";
import {configureBrutal} from "./weapon-masteries/brutal.mjs?mmm=c2c558221e75cd487e16";
import {configureEthereal} from "./weapon-masteries/ethereal.mjs?mmm=c2c558221e75cd487e16";
import {configureScatter} from "./weapon-masteries/scatter.mjs?mmm=c2c558221e75cd487e16";

let moduleId = "motos-meticulous-machinations";
let setting = "weaponMasteryEnhancements";
let groups = {homebrew: ["attrition", "ethereal"], thirdParty: ["brutal", "scatter"]};
let defaults = {vexVisuals: "paired", homebrewEnabled: false, thirdPartyEnabled: false,
    attrition: true, ethereal: true, brutal: true, scatter: true};
let localize = key => game.i18n.localize("MMM.WeaponMastery." + key);

function settings() {
    return {...defaults, ...game.settings.get(moduleId, setting)};
}

function configure(current) {
    configureVexVisuals(current.vexVisuals);
    configureAttrition(current.homebrewEnabled && current.attrition);
    configureBrutal(current.thirdPartyEnabled && current.brutal);
    configureEthereal(current.homebrewEnabled && current.ethereal);
    configureScatter(current.thirdPartyEnabled && current.scatter);
}

async function saveSettings(_event, form, formData) {
    let current = settings();
    let changes = {};
    let mode = form.elements.namedItem("vexVisuals");
    let selected = formData.object.vexVisuals;
    if (!mode.selectedOptions[0].defaultSelected && current.vexVisuals !== selected) changes.vexVisuals = selected;
    for (let field of form.querySelectorAll("input[type=checkbox]")) {
        let key = field.name;
        if (field.checked !== field.defaultChecked && field.checked !== current[key]) changes[key] = field.checked;
    }
    if (Object.keys(changes).length) await game.settings.set(moduleId, setting, {...current, ...changes});
}

class WeaponMasterySettings extends foundry.applications.api.ApplicationV2 {
    static DEFAULT_OPTIONS = {
        id: "mmm-weapon-mastery-settings",
        tag: "form",
        window: {title: "MMM.WeaponMastery.Title"},
        position: {width: 480},
        form: {closeOnSubmit: true, handler: saveSettings}
    };

    async _renderHTML() {
        let current = settings();
        let modes = {paired: "VexPaired", private: "VexPrivate", off: "VexOff"};
        let options = Object.entries(modes).map(([value, label]) =>
            `<option value="${value}" ${current.vexVisuals === value ? "selected" : ""}>${localize(label)}</option>`);
        let checkbox = key => `<label class="checkbox">
            <input type="checkbox" name="${key}" ${current[key] ? "checked" : ""}> ${localize(key)}
        </label>`;
        let content = document.createElement("div");
        content.className = "standard-form";
        content.innerHTML = `
            <fieldset>
                <legend>${localize("VexLegend")}</legend>
                <div class="form-group stacked">
                    <label for="mmm-vex-mode">${localize("VexMode")}</label>
                    <div class="form-fields"><select id="mmm-vex-mode" name="vexVisuals">${options.join("")}</select></div>
                    <p class="hint">${localize("VexHint")}</p>
                    ${sequencerAvailable() ? "" : `<p class="hint">${localize("SequencerInactive")}</p>`}
                </div>
            </fieldset>
            ${Object.entries(groups).map(([key, choices]) => `
                <fieldset data-group="${key}">
                    <legend>${localize(key + "Legend")}</legend>
                    ${checkbox(key + "Enabled")}
                    <div class="grid grid-2col" data-masteries>${choices.map(checkbox).join("")}</div>
                    <p class="hint">${localize(key + "Hint")}</p>
                </fieldset>`).join("")}
            <footer class="form-footer">
                <button type="submit"><i class="fa-solid fa-floppy-disk"></i> ${localize("Save")}</button>
            </footer>`;
        for (let group of content.querySelectorAll("[data-group]")) {
            let enabled = group.querySelector(`[name=${group.dataset.group}Enabled]`);
            let choices = group.querySelectorAll("[data-masteries] input");
            function refresh() {
                for (let field of choices) field.disabled = !enabled.checked;
            }
            enabled.addEventListener("change", refresh);
            refresh();
        }
        return content;
    }

    _replaceHTML(result, content) {
        content.replaceChildren(result);
    }
}

Hooks.once("init", () => {
    game.settings.register(moduleId, setting, {
        scope: "world", config: false, type: Object, default: defaults,
        onChange: value => { if (game.ready) configure({...defaults, ...value}); }
    });
    game.settings.registerMenu(moduleId, "weaponMasteryEnhancementsMenu", {
        name: "MMM.WeaponMastery.Title", label: "MMM.WeaponMastery.Button",
        hint: "MMM.WeaponMastery.Hint", icon: "fa-solid fa-crosshairs",
        type: WeaponMasterySettings, restricted: true
    });
});

Hooks.once("ready", () => configure(settings()));
