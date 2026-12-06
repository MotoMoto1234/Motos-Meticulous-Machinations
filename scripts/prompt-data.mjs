import {localMediaPath} from "./local-media.mjs";

let layout = new Set(["section", "aside", "div", "p", "h2", "h3", "h4", "strong", "em", "b", "i", "ul", "ol", "li", "br", "span", "small"]);
let images = ["png", "webp", "jpg", "jpeg", "gif", "svg", "avif"];
let fieldTypes = new Set(["button", "checkbox", "radio", "selectAmount", "selectOption", "text", "number"]);
let short = value => typeof value === "string" ? value.slice(0, 512) : "";
let escaped = value => foundry.utils.escapeHTML(value);

export function promptParts(content) {
    let template = document.createElement("template");
    template.innerHTML = content ?? "";
    function read(node) {
        if (node.nodeType === 3) return [node.textContent];
        if (node.nodeType !== 1 || ["script", "style", "template"].includes(node.localName)) return [];
        let children = Array.from(node.childNodes).flatMap(read);
        return layout.has(node.localName) ? [{tag: node.localName, children}] : children;
    }
    return Array.from(template.content.childNodes).flatMap(read);
}

function body(parts, countdown) {
    if (!Array.isArray(parts)) throw new Error("Invalid prompt body");
    let count = 0, length = 0;
    function render(part, depth) {
        if (++count > 4096 || depth > 32) throw new Error("Prompt body too large");
        if (typeof part === "string") {
            length += part.length;
            if (length > 65536) throw new Error("Prompt text too long");
            return escaped(part);
        }
        if (!layout.has(part?.tag) || !Array.isArray(part.children)) throw new Error("Invalid prompt body");
        if (part.tag === "br") return "<br>";
        return `<${part.tag}>${part.children.map(child => render(child, depth + 1)).join("")}</${part.tag}>`;
    }
    let html = parts.map(part => render(part, 0)).join("");
    let timer = countdown ? "<p data-mmm-prompt-timer hidden></p>" : "";
    return html || timer ? `<section class="mmm-remote-prompt">${html}${timer}</section>` : "";
}

function fieldName(value, choice = false) {
    if (typeof value !== "string" || !value || value.length > 512 || (!choice && !/^[\w-]+$/.test(value)) ||
        value.split(".").some(key => ["constructor", "prototype", "__proto__"].includes(key))) throw new Error("Invalid prompt field name");
    return value;
}

function inputs(groups = []) {
    if (!Array.isArray(groups) || groups.length > 64) throw new Error("Invalid prompt fields");
    return groups.map(([type, fields, group = {}]) => {
        if (!fieldTypes.has(type) || !Array.isArray(fields) || fields.length > 512) throw new Error("Invalid prompt field");
        let rows = fields.map(({name, label, options = {}}) => {
            let values = {image: localMediaPath(options.image, images), isChecked: options.isChecked === true};
            for (let key of ["minAmount", "maxAmount", "currentAmount", "weight"]) {
                if (Number.isInteger(options[key]) && options[key] >= 0 && options[key] <= 1000) values[key] = options[key];
            }
            if (Number.isFinite(options.currentValue) || typeof options.currentValue === "string")
                values.currentValue = typeof options.currentValue === "string" ? short(options.currentValue) : options.currentValue;
            if (type === "selectOption" && Array.isArray(options.options)) {
                values.options = options.options.slice(0, 2048).map(({label, value}) => ({
                    label: short(label), value: Number.isFinite(value) ? value : short(value)
                }));
            }
            return {name: fieldName(name, type === "button" || type === "radio"), label: short(label), options: values};
        });
        let settings = {displayAsRows: group.displayAsRows === true};
        if (Number.isFinite(group.totalMax)) settings.totalMax = group.totalMax;
        if (group.radioName) settings.radioName = fieldName(group.radioName);
        return [type, rows, settings];
    });
}

export function receivedPrompt(spec, sender, countdown) {
    let result = {
        title: `MMM · ${short(sender.name)} · ${short(spec.title)}`,
        content: body(spec.parts ?? [], countdown),
        inputs: inputs(spec.inputs),
        buttons: ["yesNo", "okCancel", "ok", "cancel"].includes(spec.buttons) ? spec.buttons : undefined,
        presentation: spec.presentation === "optional" ? "optional" : undefined
    };
    if (spec.requiredRadio) result.requiredRadio = {name: fieldName(spec.requiredRadio.name),
        buttons: spec.requiredRadio.buttons.slice(0, 512).map(name => fieldName(name, true))};
    if (spec.point) result.point = {sceneId: short(spec.point.sceneId), label: short(spec.point.label),
        size: canvas.scene?.grid?.distance, icon: localMediaPath(spec.point.icon, images)};
    return result;
}
