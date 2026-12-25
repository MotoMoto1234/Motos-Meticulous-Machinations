import {pointsLine} from "./metamagic-preferences.mjs?mmm=4f20b322f76d35425579";
import {prepaid, registerMetamagic, selected} from "./metamagic-chooser.mjs?mmm=4f20b322f76d35425579";
import {canChooseMetamagic, reservedDistantPoint} from "./metamagic-options.mjs?mmm=4f20b322f76d35425579";

let offered = new WeakSet();
let spending;

async function excludeProtected(workflow) {
    let ids = workflow.workflowOptions.mmmCarefulSpellTargets;
    if (!ids?.length) return;
    let allowed = token => !ids.includes(token.document.uuid);
    for (let field of ["targets", "hitTargets", "hitTargetsEC", "saves", "failedSaves", "effectTargets"]) {
        let current = workflow[field];
        if (!current?.size) continue;
        let remaining = [...current].filter(allowed);
        if (remaining.length !== current.size) workflow[field] = new Set(remaining);
    }
    let current = game.user.targets;
    let remaining = [...current].filter(allowed);
    if (remaining.length !== current.size) await chrisPremades.utils.genericUtils.updateTargets(remaining);
}

for (let pass of ["preWaitForAttackRoll", "preDamageRollStarted", "preWaitForSaves", "postWaitForSaves", "preSavesComplete",
    "preAllRollsComplete", "preApplyDynamicEffects"]) {
    Hooks.on("midi-qol.premades." + pass, excludeProtected);
}
Hooks.on("midi-qol.preCheckSaves", excludeProtected);

export async function resolveCarefulSave(workflow, target, roll, dc) {
    if (!workflow.workflowOptions?.mmmCarefulSpellTargets?.includes(target.document.uuid)) return false;
    await excludeProtected(workflow);
    await workflow.buildSaveDisplayEntry(target, roll, true, dc);
    return true;
}

function costActivity(feature, workflow) {
    if (prepaid(feature)) return feature;
    let activity = feature.system.activities.get("utilityMeCSclass");
    let cost = activity?.consumption.targets[0];
    let pool = feature.actor.items.get(cost?.target);
    if (cost?.type === "itemUses" && pool?.system.uses?.value >= 1 + reservedDistantPoint(workflow)) return activity;
}

async function chooseWards(title, spell, candidates, max, feature) {
    let escape = foundry.utils.escapeHTML;
    let {genericUtils} = chrisPremades.utils;
    let hideNames = genericUtils.getCPRSetting("hideNames");
    let unknown = 0;
    let cards = candidates.map(({document: token}, i) => {
        let name = hideNames && token.disposition <= 0
            ? `${genericUtils.translate("CHRISPREMADES.UnknownTarget")} (${++unknown})` : token.name;
        let portrait = token.texture.src ? `<img alt="" src="${escape(token.texture.src)}">` : "";
        return `<label class="ward-choice"><input type="checkbox" name="ward" value="${i}">
            <span class="ward-card"><span class="ward-portrait" aria-hidden="true">
                <i class="fa-solid fa-user"></i>${portrait}</span>
                <span class="ward-name">${escape(name)}</span><i class="ward-mark fa-solid fa-shield-halved" aria-hidden="true"></i>
            </span></label>`;
    });
    let content = document.createElement("div");
    content.innerHTML = `<section class="ward-panel">${pointsLine(feature.actor, feature)}<header><strong>${escape(spell)}</strong>
        <output aria-live="polite">0 of ${max} selected</output></header>
        <p>Choose the creatures to shield from this spell.</p>
        <div class="ward-grid" role="group" aria-label="Creatures to protect">${cards.join("")}</div></section>`;
    return foundry.applications.api.DialogV2.wait({
        window: {title, icon: "fa-solid fa-shield-halved"}, classes: ["mmm-careful-dialog"],
        position: {width: 480}, modal: false, rejectClose: false, content,
        buttons: [
            {action: "skip", label: "Skip", default: true, callback: () => []},
            {action: "protect", label: prepaid(feature) ? "Protect" : "Protect · 1 Sorcery Point", disabled: true,
                callback: (_event, button) => Array.from(button.form.querySelectorAll("input[name=ward]:checked"), input => candidates[Number(input.value)])}
        ],
        render: (_event, dialog) => {
            let inputs = [...dialog.element.querySelectorAll("input[name=ward]")];
            let counter = dialog.element.querySelector("output");
            let confirm = dialog.element.querySelector("button[data-action=protect]");
            let update = () => {
                let count = inputs.filter(input => input.checked).length;
                counter.textContent = `${count} of ${max} selected`;
                confirm.disabled = !count || count > max;
                for (let input of inputs) input.disabled = !input.checked && count >= max;
            };
            for (let input of inputs) input.addEventListener("change", update);
            for (let image of dialog.element.querySelectorAll(".ward-portrait img")) {
                image.addEventListener("error", () => image.remove(), {once: true});
                if (image.complete && !image.naturalWidth) image.remove();
            }
            update();
        }
    });
}

async function protect({workflow, trigger: {entity: feature}}) {
    if (workflow.item.type !== "spell" || !workflow.saveActivity?.save || workflow.workflowOptions.isOverTime ||
        workflow.activity.isOverTimeFlag || workflow.aborted || offered.has(workflow) ||
        !canChooseMetamagic(workflow, "mmmCarefulSpellTargets") || !costActivity(feature, workflow)) return;

    let choice = selected(workflow, "Careful");
    if (choice === false) return;
    let eligible = token => token.actor?.system.isCreature && token.actor !== workflow.actor;
    let candidates = [...workflow.targets].filter(eligible);
    if (!candidates.length) return;
    offered.add(workflow);

    let limit = () => Math.max(1, workflow.actor.system.abilities.cha.mod);
    let phase = workflow.currentAction;
    let picked = candidates.filter(t => choice?.targets?.includes(t.document.uuid));
    let wards = picked.length && picked.length === choice.targets.length ? picked : await chooseWards(feature.name, workflow.item.name, candidates, limit(), feature);
    if (!wards?.length) return;

    spending ??= new foundry.utils.Semaphore(1);
    await spending.add(async () => {
        if (workflow.aborted || workflow.currentAction !== phase || (!prepaid(feature) && workflow.actor.items.get(feature.id) !== feature) ||
            wards.length > limit() || !wards.every(token => workflow.targets.has(token) && eligible(token) &&
                token.document.parent.tokens.has(token.id))) return;
        if (!canChooseMetamagic(workflow, "mmmCarefulSpellTargets")) return;
        let activity = costActivity(feature, workflow);
        if (!activity) return;
        let message = {};
        let paid = prepaid(feature) || await activity.consume({consume: {resources: true}}, message);
        if (!paid && !message.data?.flags?.dnd5e?.use?.consumed) return;
        workflow.workflowOptions = {...workflow.workflowOptions,
            mmmCarefulSpellTargets: wards.map(token => token.document.uuid)};
        await excludeProtected(workflow);
    });
}

registerMetamagic({
    identifier: "metamagicCarefulSpell",
    name: "Metamagic: Careful Spell",
    version: "1.1",
    midi: {actor: [{pass: "preambleComplete", priority: 10, macro: protect}]}
}, ({activity, config, trigger: {entity}}) => (config.workflow.saveActivity?.save || activity.save) && costActivity(entity, config.workflow) && {targets: true, detail: "Choose the creatures to protect now or after targeting."});
