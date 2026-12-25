import {registerItemMacros} from "../items/shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {feetLabel, rangeInFeet, withinFeet} from "../lib/utilities/distance.mjs?mmm=4f20b322f76d35425579";
import {animationSource, imageSource} from "../lib/utilities/local-media.mjs?mmm=4f20b322f76d35425579";

let casts = new WeakMap();
let animated = new WeakSet();
let identifiers = new Set();

function recipient(caster, target, range, inside) {
    if (inside && !inside.has(target)) return;
    if (target !== caster && (!caster.document.disposition || target.document.disposition !== caster.document.disposition)) return;
    if (!["character", "npc"].includes(target.actor?.type) || target.actor.statuses.has("dead") ||
        !MidiQOL.isTargetable(target) || (!game.user.isGM && !target.isVisible)) return;
    let {tokenUtils} = chrisPremades.utils;
    if (inside) return caster === target ? 0 : tokenUtils.getDistance(caster, target, {wallsBlock: false});
    if ((caster === target || !caster.hasSight) && caster.actor.statuses.has("blinded")) return;
    if (caster === target) return 0;
    let distance = tokenUtils.getDistance(caster, target, {wallsBlock: true});
    if (withinFeet(distance, range) && tokenUtils.canSee(caster, target)) return distance;
}

function portrait({target, distance, hp}, caster, checked) {
    let escape = foundry.utils.escapeHTML;
    let src = imageSource(target.document.texture.src) ?? imageSource(target.actor.img);
    let detail = target === caster ? "You" : Number(distance.toFixed(1)) + " " + canvas.scene.grid.units;
    let color = dnd5e.documents.Actor5e.getHPColor(hp.pct, 100).css;
    detail += ` · ${hp.value}/${hp.effectiveMax} HP`;
    return `<label>
        <input type="checkbox" name="recipient" value="${escape(target.id)}"${checked ? " checked" : ""}>
        <span class="mhw-portrait"><i class="fa-solid fa-user"></i>${src ? `<img src="${escape(src)}" alt="">` : ""}</span>
        <span class="mhw-details">
            <strong>${escape(target.name)}</strong>
            <span class="mhw-hp${hp.value === 0 ? " is-empty" : ""}" aria-hidden="true"
                style="--hp-fill: ${hp.pct}%; --hp-color: ${color}"></span>
            <small>${escape(detail)}</small>
        </span>
    </label>`;
}

function choose(caster, choices, range, limit, title, area) {
    let injured = choices.filter(({hp}) => hp.value < hp.effectiveMax);
    let selected = new Set(injured.slice(0, limit));
    let scope = area ? "inside the template" : `you can see within ${foundry.utils.escapeHTML(feetLabel(range))}, including yourself`;
    let hint = injured.length > limit ? `<small>The ${limit} allies with the lowest HP percentages are checked. Uncheck one to swap.</small>` : "";
    return foundry.applications.api.DialogV2.wait({
        window: {title, icon: "fa-solid fa-heart-pulse"}, modal: false, position: {width: 540},
        content: `<section class="mmm-healing-word">
            <div class="mhw-heading"><div><strong>Who will you heal?</strong>
                <small>Choose up to ${limit} allies ${scope}.</small>${hint}</div>
                <b aria-live="polite">${selected.size} / ${limit}</b></div>
            <div class="mhw-list"><h4>Allies</h4><div class="mhw-grid">
                ${choices.map(row => portrait(row, caster, selected.has(row))).join("")}</div></div>
            <div class="mhw-tools"><button type="button" class="mhw-clear">Clear</button></div>
        </section>`,
        render(event, dialog) {
            let root = dialog.element;
            let inputs = [...root.querySelectorAll("input[name=recipient]")];
            let refresh = () => {
                let count = inputs.filter(input => input.checked).length;
                for (let input of inputs) input.disabled = !input.checked && count >= limit;
                root.querySelector(".mhw-heading b").textContent = `${count} / ${limit}`;
                root.querySelector("[data-action=heal]").disabled = !count || count > limit;
                root.querySelector(".mhw-clear").disabled = !count;
            };
            for (let img of root.querySelectorAll(".mhw-portrait img")) {
                img.onerror = () => img.remove();
                if (img.complete && !img.naturalWidth) img.remove();
            }
            for (let input of inputs) input.onchange = refresh;
            root.querySelector(".mhw-clear").onclick = () => {
                for (let input of inputs) input.checked = false;
                refresh();
            };
            refresh();
        },
        buttons: [
            {action: "heal", label: "Continue", icon: "fa-solid fa-heart", disabled: true,
                callback: (event, button) => [...button.form.querySelectorAll("input[name=recipient]:checked")].map(input => input.value)},
            {action: "cancel", label: "Cancel", callback: () => false}
        ]
    });
}

function stop(message) {
    ui.notifications.warn(message);
    return true;
}

async function prepare({activity, token, config, dialog}, cast, place) {
    let {workflow} = config;
    let scene = canvas.scene;
    if (!token || !canvas.ready || !scene || scene.tokens.get(token.id)?.object !== token) return stop("Place the caster on the active scene first.");
    let range = rangeInFeet(activity.range, 60);
    let limit = Math.min(6, Number(activity.target.affects.count) || 6);
    if (!place) return selectTargets(token, config, cast, scene, range, limit);
    let previous = [...game.user.targets].map(target => target.id);
    try {
        let area = await place(activity, token, scene, range);
        if (!area) return true;
        try {
            if (workflow.aborted || await selectTargets(token, config, cast, scene, range, limit, area)) return true;
        } finally {
            await area.remove();
        }
        workflow.expectedTemplateCount = 0;
        workflow.placedTemplateCount = 1;
        if (config.create !== false) config.create = {...config.create, measuredTemplate: false};
        foundry.utils.setProperty(dialog, "options.display.create.measuredTemplate", false);
        await chrisPremades.utils.workflowUtils.updateTargets(workflow, cast.chosen);
    } finally {
        if (!cast.chosen && canvas.scene === scene) canvas.tokens.setTargets(previous);
    }
}

async function selectTargets(token, config, cast, scene, range, limit, area) {
    let {workflow} = config;
    let present = target => canvas.ready && canvas.scene === scene && scene.tokens.get(target.id)?.object === target;
    if (!present(token) || (area && !area.valid())) return stop("Choose a visible point within " + feetLabel(range) + ".");
    let inside = area?.members();
    let choices = [];
    let actors = new Set();
    for (let target of [token, ...canvas.tokens.placeables]) {
        if (actors.has(target.actor)) continue;
        let distance = recipient(token, target, range, inside);
        if (distance === undefined) continue;
        actors.add(target.actor);
        choices.push({target, distance, hp: target.actor.system.attributes.hp});
    }
    if (!choices.length) return stop(area ? "There are no eligible allies inside the template." : "There are no visible allies in range to heal.");
    choices.sort((a, b) => a.hp.pct - b.hp.pct || a.distance - b.distance);
    let chosen = choices.map(row => row.target);
    cast.valid = () => {
        if (!present(token) || (area && !area.valid())) return false;
        let current = area?.members();
        return chosen.every(target => present(target) && recipient(token, target, range, current) !== undefined);
    };
    if (choices.length > limit) {
        let ids = await choose(token, choices, range, limit, cast.title, area);
        if (!ids || workflow.aborted) return true;
        chosen = chosen.filter(target => ids.includes(target.id));
        if (!chosen.length || chosen.length > limit || chosen.length !== ids.length) return stop(`Choose between 1 and ${limit} allies.`);
        if (!cast.valid()) return stop("A recipient is no longer available. Cast again to choose new targets.");
    }
    config.midiOptions.targetsToUse = new Set(chosen);
    config.midiOptions.workflowOptions.targetConfirmation = "never";
    workflow.workflowOptions = {...workflow.workflowOptions, ignoreUserTargets: true, targetConfirmation: "never"};
    cast.chosen = chosen;
}

function target(context, title, place) {
    let workflow = context.config.workflow;
    if (casts.has(workflow)) return casts.get(workflow).pending;
    let cast = {title, template: Boolean(place)};
    casts.set(workflow, cast);
    cast.pending = prepare(context, cast, place).catch(error => {
        console.error(title, error);
        return stop(`Could not select recipients. ${title} was cancelled.`);
    });
    return cast.pending;
}

Hooks.on("dnd5e.preActivityConsumption", (activity, {workflow}) => {
    let cast = casts.get(workflow);
    if (!cast) {
        if (workflow && activity.item.flags["chris-premades"]?.macros?.midi?.item?.some(id => identifiers.has(id))) {
            ui.notifications.warn(`${activity.item.name} needs a caster on the active scene and a completed recipient selection.`);
            return false;
        }
        return;
    }
    if (activity.uuid !== workflow.activity.uuid) return;
    if (!cast.chosen || workflow.aborted || !cast.valid() || workflow.targets.size !== cast.chosen.length ||
        !cast.chosen.every(target => workflow.targets.has(target))) {
        ui.notifications.warn(`${cast.title} targets changed. Cast again to choose new targets.`);
        return false;
    }
});

Hooks.on("midi-qol.preValidateRoll", async workflow => {
    let cast = casts.get(workflow);
    if (!cast?.template || !cast.chosen || workflow.aborted) return;
    if (workflow.targets.size === cast.chosen.length && cast.chosen.every(target => workflow.targets.has(target))) return;
    workflow.setTargets(new Set(cast.chosen));
    await workflow.activity.setupCanSeeSense({workflow});
});

function animate({workflow}) {
    let {item, chatCard} = workflow;
    if (animated.has(workflow) || workflow.aborted || !workflow.damageRolls?.length || !globalThis.Sequence ||
        item.flags.autoanimations?.isEnabled || workflow.token.document.hidden || chatCard?.blind || chatCard?.whisper?.length) return;
    let {itemUtils} = chrisPremades.utils;
    let setting = key => itemUtils.getConfig(item, key) ?? item.flags["chris-premades"].customConfig.find(option => option.value === key)?.default;
    if (!setting("playAnimation")) return;
    let file = animationSource(setting("healingAnimation"));
    let targets = [...workflow.targets].filter(target => !target.document.hidden && target.document.parent === canvas.scene);
    if (!file || !targets.length) return;
    animated.add(workflow);
    let sequence = new Sequence();
    for (let target of targets) sequence.effect().file(file).atLocation(target).scaleToObject(1.6);
    void sequence.play().catch(error => console.warn(`${item.name} animation unavailable`, error));
}

export function registerMassHealing(identifier, name, place) {
    identifiers.add(identifier);
    registerItemMacros({identifier, name, midi: {item: [
        {pass: "preTargeting", priority: 50, macro: context => target(context, name, place)},
        {pass: "damageRollComplete", priority: 50, macro: animate}
    ]}});
}

registerMassHealing("mmmMassHealingWord", "Mass Healing Word");
