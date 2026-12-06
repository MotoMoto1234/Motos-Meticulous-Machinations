import {configureVexVisuals, sequencerAvailable} from "./vex-visuals.mjs";

const moduleId = "motos-meticulous-machinations";
const setting = "weaponMasteryEnhancements";
const defaults = {vexVisuals: "paired"};
const localize = key => game.i18n.localize("MMM.WeaponMastery." + key);

class WeaponMasterySettings extends foundry.applications.api.ApplicationV2 {
    static DEFAULT_OPTIONS = {
        id: "mmm-weapon-mastery-settings",
        tag: "form",
        window: {title: "MMM.WeaponMastery.Title"},
        position: {width: 480},
        form: {
            closeOnSubmit: true,
            handler: async function (_event, _form, formData) {
                const current = game.settings.get(moduleId, setting);
                await game.settings.set(moduleId, setting, {...current, vexVisuals: formData.object.vexVisuals});
            }
        }
    };

    async _renderHTML() {
        const settings = {...defaults, ...game.settings.get(moduleId, setting)};
        const modes = {paired: "VexPaired", private: "VexPrivate", off: "VexOff"};
        const options = Object.entries(modes).map(([value, label]) =>
            `<option value="${value}" ${settings.vexVisuals === value ? "selected" : ""}>${localize(label)}</option>`);
        const content = document.createElement("div");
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
            <footer class="form-footer">
                <button type="submit"><i class="fa-solid fa-floppy-disk"></i> ${localize("Save")}</button>
            </footer>`;
        return content;
    }

    _replaceHTML(result, content) {
        content.replaceChildren(result);
    }
}

function configure(settings) {
    configureVexVisuals(settings?.vexVisuals ?? defaults.vexVisuals);
}

Hooks.once("init", () => {
    game.settings.register(moduleId, setting, {
        scope: "world", config: false, type: Object, default: defaults,
        onChange: settings => { if (game.ready) configure(settings); }
    });
    game.settings.registerMenu(moduleId, "weaponMasteryEnhancementsMenu", {
        name: "MMM.WeaponMastery.Title", label: "MMM.WeaponMastery.Button",
        hint: "MMM.WeaponMastery.Hint", icon: "fa-solid fa-crosshairs",
        type: WeaponMasterySettings, restricted: true
    });
});

Hooks.once("ready", () => configure(game.settings.get(moduleId, setting)));
