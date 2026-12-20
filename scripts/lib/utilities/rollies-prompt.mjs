let rolliesWindow = ".application:has(.rollies-card)";
let rolliesButtons = `${rolliesWindow} .cpr-dialog .form-group button.form-button`;
let rolliesButtonStyles = `<style>
    ${rolliesWindow} {background:#171a21;color:#bbbcc5;}
    ${rolliesWindow} .window-header {background:#1b1d25;color:#bbbcc5;}
    ${rolliesButtons}, ${rolliesWindow} .cpr-dialog .row-display > label {
        min-width:0; min-height:42px; height:auto; padding:7px 12px;
        border:1px solid var(--rollies-button-edge, #595463); border-radius:10px;
        border-inline-start-width:var(--rollies-button-edge-width, 1px);
        background:linear-gradient(145deg, var(--rollies-button-top, #2d2b36), var(--rollies-button-bottom, #24232d));
        color:#c3c0c8;
        box-shadow:none;
        font-weight:600; line-height:1.25; white-space:normal; overflow-wrap:anywhere;
    }
    ${rolliesButtons}[name="roll"] {
        --rollies-button-edge:#746153; --rollies-button-top:#37313a; --rollies-button-bottom:#2c2732;
    }
    .application:has(.rollies-recipient-choice) .cpr-dialog .form-group .flex-col > button.form-button:not([name="back"]) {
        --rollies-button-edge:#596775; --rollies-button-top:#2c3440; --rollies-button-bottom:#242b36;
        padding-inline:8px;
    }
    .application:has(.rollies-recipient-choice) .cpr-dialog .flex-col > button.form-button:not([name="back"]) .button-text {
        white-space:pre-line;
    }
    ${rolliesButtons}:not(:disabled):hover, ${rolliesWindow} .cpr-dialog .row-display > label:hover {
        border-color:#8c7786;filter:brightness(1.08);
    }
    ${rolliesButtons}:focus, ${rolliesWindow} .cpr-dialog .row-display > input:is(:checked, :focus-visible) + label {
        outline:2px solid #9e887b; outline-offset:-2px;
    }
    ${rolliesButtons}:disabled {cursor:not-allowed; filter:saturate(.45); opacity:.8}
    ${rolliesWindow} .cpr-dialog .form-group button.form-button:has(.button-image) {
        display:grid; grid-template-columns:36px minmax(0,1fr); align-items:center; gap:9px; text-align:left;
    }
    ${rolliesWindow} .cpr-dialog .form-group img.button-image {
        width:36px !important; height:36px !important; margin:0;
        border-radius:8px; object-fit:cover; box-shadow:0 0 0 1px #39284255;
    }
    ${rolliesWindow} .cpr-dialog .form-group :is(.button-text,.label-text) {margin:0;padding:0;color:inherit;overflow-wrap:anywhere;}
    ${rolliesWindow} [data-mmm-prompt-timer] {color:#bca18f;font-variant-numeric:tabular-nums;text-align:center;margin:10px 0 0;font-weight:600;}
</style>`;
let card = (title, subtitle, body) => `${rolliesButtonStyles}<section class="rollies-card" style="background:#20252e;color:#bbbcc5;border:1px solid #575762;border-radius:10px;padding:16px;">
    <div style="text-align:center;color:#a79082;font-size:11px;letter-spacing:3px;text-transform:uppercase;">The Adventurers’ Share</div>
    <h2 style="text-align:center;font-family:Georgia,serif;color:#bfa592;border:0;margin:8px 0;font-size:24px;">${title}</h2>
    <p style="text-align:center;color:#aeb0bc;margin:0 0 12px;">${subtitle}</p>${body}
    <p class="rollies-countdown" data-mmm-prompt-timer hidden></p></section>`;

function rewardColorRules(options, radioScope) {
    return options.map((item, index) => {
        let color = item.options.color;
        if (typeof color !== "string" || /[;{}<>]/.test(color) || !CSS.supports("color", color)) return "";
        let selector = radioScope ? `${radioScope} .row-display > label[for="i0j${index}"]`
            : `.application:has(.rollies-draft-copy) .form-button[name="${CSS.escape(item.name)}"]`;
        return `${selector} {
            --rollies-button-edge:color-mix(in srgb, ${color} 50%, #464653); --rollies-button-edge-width:3px;
            --rollies-button-top:color-mix(in srgb, ${color} 10%, #2e2b36);
            --rollies-button-bottom:color-mix(in srgb, ${color} 8%, #22232c);
        }`;
    }).join("\n");
}

function expendableLayout(options) {
    let pickId = foundry.utils.randomID();
    let scope = `.application .cpr-dialog:has([data-rollies-expendable-pick="${pickId}"])`;
    let extraContent = `<div class="rollies-expendable-previews" data-rollies-expendable-pick="${pickId}">
        ${options.map(({label, options: {tooltip, reference}}, index) => `<span class="rollies-expendable-preview"
            style="grid-row:${index + 3}" aria-label="${escape(label)}"
            ${reference ? `data-reference-tooltip="${escape(reference)}"` : `data-tooltip="${escape(tooltip)}"`}>
            <i class="fa-solid fa-circle-info" aria-hidden="true"></i></span>`).join("")}</div>`;
    let styles = `
        .application:has([data-rollies-expendable-pick="${pickId}"]) {width:min(470px, calc(100vw - 24px)) !important}
        ${scope} {display:grid;grid-template-columns:18px minmax(0,1fr) auto;align-items:center;gap:5px 8px;max-height:72vh;overflow:auto}
        ${scope} > :is(aside,section,.form-group) {grid-column:1/-1}
        ${scope} > aside {grid-row:1}
        ${scope} > section {grid-row:2}
        ${scope} > p,
        ${scope} > .form-group:has(> .flex-col):not(:has(> .flex-col > button)) {display:none}
        ${scope} > .form-group:has(> .flex-col) {grid-row:${options.length + 3}}
        ${scope} > .form-group:last-child {grid-row:${options.length + 4}}
        ${scope} :is(.rollies-expendable-previews,.form-group:has(> .row-display),.form-group > .row-display) {display:contents}
        ${scope} .row-display > input[type="radio"] {
            grid-column:1;justify-self:center;position:static;box-sizing:border-box;
            appearance:none;width:16px;height:16px;margin:0;padding:0;
            border:1px solid #8c7882;border-radius:50%;background:#292832;
        }
        ${scope} .row-display > input[type="radio"]::before,
        ${scope} .row-display > input[type="radio"]::after {content:none}
        ${scope} .row-display > input[type="radio"]:checked {background:#a89080;box-shadow:inset 0 0 0 3px #292832}
        ${scope} .row-display > input[type="radio"]:focus-visible {outline:2px solid #a89080;outline-offset:2px}
        ${scope} .row-display > label {grid-column:2;cursor:pointer}
        ${scope} .rollies-expendable-preview {grid-column:3;padding:6px;cursor:help}
        ${options.map((_, index) => `${scope} .row-display > :is(#i0j${index},label[for="i0j${index}"]) {grid-row:${index + 3}}`).join("\n")}
        @media (min-width:520px) {
            ${scope}:has(.flex-col > button) {grid-template-columns:18px minmax(0,7fr) auto minmax(150px,6fr)}
            ${scope} > .form-group:has(> .flex-col > button) {grid-column:4;grid-row:3 / span ${options.length};align-self:start}
        }
        ${rewardColorRules(options, scope)}`;

    return {styles, extraContent};
}

function draftCard({kind, actor, pick, reward}, inputs) {
    let heading, copy, styles = "", extraContent = "";
    let empty = "No eligible owned characters are available for this seat. You can pass this category or turn.";
    if (kind === "expendable") {
        heading = "Choose an Expendable and Recipient";
        copy = inputs[1][1].length
            ? "Select one expendable, then click a character to award it. Hover over a character to see their expendables."
            : empty;
        ({styles, extraContent} = expendableLayout(inputs[0][1]));
    } else if (kind === "core") {
        heading = "Choose an Amber Core";
        copy = "Hover for item details.";
        styles = rewardColorRules(inputs[0][1]);
    } else {
        heading = "Choose a Recipient";
        copy = inputs[0][1].length > 1 ? `Assign <strong>${escape(reward)}</strong> to one of your characters.` : empty;
    }
    let copyClass = kind === "core" ? "rollies-draft-copy" : "rollies-draft-copy rollies-recipient-choice";
    return `<style>
            .application:has(.rollies-draft-copy) .form-group > .flex-col {
                max-height:44vh;overflow:auto;padding:4px;
            }
            #tooltip:has(> .rollies-tooltip) {background:none;border:0;box-shadow:none;padding:0}
            #tooltip > .rollies-tooltip {position:relative;max-width:min(300px,85vw);margin:0}
            #tooltip > .rollies-tooltip::after {display:none}
            #tooltip > .rollies-tooltip .description {max-height:min(450px,55vh);overflow:hidden}
            ${styles}
        </style>` + card(heading, `${actor} · Pick ${pick}`, `<p class="${copyClass}">${copy}</p>`) + extraContent;
}

function escape(value) {
    return foundry.utils.escapeHTML(String(value ?? ""));
}

export function rolliesPrompt(prompt, spec) {
    let {kind, actor, direction, score, proxy, pick, reward} = spec.rollies;
    let inputs = prompt.inputs;
    let banner = game.user.isGM ? spec.content ?? "" : "";
    if (kind === "roll" || kind === "tie") {
        let tie = kind === "tie";
        let copy = tie ? `Your claim stands at <strong>${escape(score)}</strong>. Roll another d20 to settle the tie.`
            : "The treasure awaits. Cast one plain d20 to determine your place in the picking order.";
        let content = card(tie ? "Fate calls again" : "Cast your lot", `${escape(actor)} · ${escape(direction)}`,
            `<p style="text-align:center;line-height:1.6;">${proxy ? "You’re rolling for this character. " : ""}${copy}</p>`);
        return {...prompt, content: banner + content};
    }
    if (!["core", "recipient", "expendable"].includes(kind) || !Number.isSafeInteger(pick)) throw new Error("Invalid Rollies pick");
    let [type, actions, settings] = inputs.at(-1);
    let buttons = actions.filter(action => ["pass-category", "pass-turn"].includes(action.name));
    if (game.user.isGM) {
        buttons.push({name: "pause", label: "Pause Draft"});
        let handBack = actions.find(action => action.name === "rollies-return-to-player");
        if (handBack) buttons.push(handBack);
    } else {
        for (let [i, [, fields]] of inputs.slice(0, -1).entries()) {
            for (let [j, field] of fields.entries()) {
                let {reference, tooltip, color} = spec.inputs[i][1][j].options ?? {};
                if (typeof reference === "string" && /^Actor\.[a-zA-Z0-9]+\.Item\.[a-zA-Z0-9]+$/.test(reference)) {
                    field.options.reference = reference;
                } else if (typeof tooltip === "string") field.options.tooltip = foundry.utils.cleanHTML(tooltip);
                if (i === 0) field.options.color = color;
            }
        }
    }
    inputs = [...inputs.slice(0, -1), [type, buttons, settings]];
    let content = draftCard({kind, actor: escape(actor), pick, reward}, inputs);
    return {...prompt, inputs, content: banner + content};
}
