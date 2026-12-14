let moduleId = "motos-meticulous-machinations";
let conditions = {
    shortTermMadness: {label: "Short-Term Madness", default: "Lesser Madness"},
    longTermMadness: {label: "Long-Term Madness", default: "Greater Madness"},
    mummyRot: {label: "Mummy Rot", default: "Mummy Rot"},
    maxHpDrain: {label: "Max HP drain", default: "HP Drained"},
    abilityDrain: {label: "Ability drain", default: "Ability Drained"}
};

function effectName(key) {
    return game.settings.get(moduleId, key).trim() || conditions[key].default;
}

export function isSpecialCondition(effect, key) {
    return effect.name?.trim().toLowerCase() === effectName(key).toLowerCase();
}

Hooks.once("init", () => {
    class SpecialConditions extends foundry.applications.api.ApplicationV2 {
        static DEFAULT_OPTIONS = {
            id: "mmm-special-conditions", tag: "form", window: {title: "Special Conditions"}, position: {width: 520},
            form: {
                closeOnSubmit: true,
                handler: async function (_event, form, formData) {
                    for (let [key, condition] of Object.entries(conditions)) {
                        let field = form.elements.namedItem(key);
                        if (field.value === field.defaultValue) continue;
                        let name = formData.object[key].trim() || condition.default;
                        if (name !== game.settings.get(moduleId, key)) await game.settings.set(moduleId, key, name);
                    }
                }
            }
        };

        async _renderHTML() {
            let content = document.createElement("div");
            content.className = "standard-form";
            content.innerHTML = `
                <p class="hint">Enter the Active Effect names used in this world. Matching ignores capitalization. Leave a field blank to use the grey default.</p>
                <fieldset><legend>Active Effect names</legend></fieldset>
                <footer class="form-footer">
                    <button type="button" data-reset><i class="fa-solid fa-rotate-left"></i> Restore Defaults</button>
                    <button type="submit"><i class="fa-solid fa-floppy-disk"></i> Save Changes</button>
                </footer>`;
            let fields = content.querySelector("fieldset");
            for (let [key, condition] of Object.entries(conditions)) {
                let row = document.createElement("div");
                row.className = "form-group";
                let label = document.createElement("label");
                label.htmlFor = "mmm-condition-" + key;
                label.textContent = condition.label;
                let input = document.createElement("input");
                input.type = "text";
                input.id = label.htmlFor;
                input.name = key;
                input.placeholder = condition.default;
                let name = effectName(key);
                input.defaultValue = name === condition.default ? "" : name;
                row.append(label, input);
                fields.append(row);
            }
            content.querySelector("[data-reset]").addEventListener("click", () => {
                for (let input of fields.querySelectorAll("input")) input.value = "";
            });
            return content;
        }

        _replaceHTML(result, content) {
            content.replaceChildren(result);
        }
    }

    for (let [key, condition] of Object.entries(conditions)) {
        game.settings.register(moduleId, key, {
            name: condition.label, scope: "world", config: false, type: String, default: condition.default
        });
    }
    game.settings.registerMenu(moduleId, "specialConditions", {
        name: "Special Conditions", label: "Configure Special Conditions", icon: "fa-solid fa-list-check",
        hint: "Choose the Active Effect names Machinations recognizes for custom conditions in this world.",
        type: SpecialConditions, restricted: true
    });
});
