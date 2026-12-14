import {withinFeet, feetLabel} from "../lib/utilities/distance.mjs?mmm=24370fded662eafe645f";
import {registerItemMacros} from "../items/shared/register-item-macros.mjs?mmm=24370fded662eafe645f";
import {animate} from "./necromancy-animation.mjs?mmm=24370fded662eafe645f";
import {ask, promptSession} from "../lib/utilities/prompts.mjs?mmm=24370fded662eafe645f";
import {calculatedNecroticDamage} from "./drakkenheim-helpers.mjs?mmm=24370fded662eafe645f";

let damageRows = new WeakMap();

export async function guardMassLeech({activity, token, config}) {
    let caster = token ?? chrisPremades.utils.actorUtils.getFirstToken(activity.actor);
    let scene = caster?.document.parent;
    if (!scene || canvas.scene !== scene) {
        ui.notifications.warn("Mass Leech requires the caster's token on this scene.");
        return true;
    }
    let nearby = token => {
        if (!["character","npc"].includes(token?.actor?.type) || token === caster ||
            (!game.user.isGM && token.document.hidden) || token.actor.statuses.has("dead")) return false;
        let distance = MidiQOL.getDistance(caster,token,{wallsBlock:true,includeCover:true});
        return withinFeet(distance, 20);
    };
    let targets = canvas.tokens.placeables.filter(nearby);
    if (!targets.length) {
        ui.notifications.warn(`Mass Leech found no eligible creatures within ${feetLabel(20)}.`);
        return true;
    }
    let valid = () => canvas.scene === scene && scene.tokens.has(caster.id);
    let selected = await ask(promptSession(caster.actor,valid),{
        title:"Mass Leech",
        content:`<section style="padding:14px;border:1px solid #a089c9;border-radius:10px;background:#2a1e36;color:#f1e9fc;overflow-wrap:anywhere">
            <p>Choose which creatures within ${feetLabel(20)} to drain.</p>
            <p>Creatures of Small size or larger contribute to your healing.</p></section>`,
        inputs:[["checkbox",targets.map(token => ({name:token.id,label:token.name,
            options:{image:token.document.texture.src,isChecked:game.user.targets.has(token)}})),{displayAsRows:true}]],
        buttons:"okCancel"
    });
    if (!selected?.buttons || !valid()) return true;
    let chosen = targets.filter(token => selected[token.id] === true && scene.tokens.has(token.id) && nearby(token));
    if (!chosen.length) {
        ui.notifications.warn("Choose at least one creature for Mass Leech.");
        return true;
    }
    config.midiOptions ??= {};
    config.midiOptions.targetsToUse = new Set(chosen);
    config.midiOptions.ignoreUserTargets = true;
    config.midiOptions.workflowOptions ??= {};
    config.midiOptions.workflowOptions.targetConfirmation = "never";
}

export function recordMassLeechDamage({workflow, ditem}) {
    let rows = damageRows.get(workflow);
    if (rows === null || workflow.aborted || ditem?.damageSelector !== "combinedDamage") return;
    let actor = fromUuidSync(ditem.targetUuid)?.actor;
    if (!actor || !(chrisPremades.utils.actorUtils.getSize(actor) >= 1)) return;
    if (!rows) {
        rows = new Map();
        damageRows.set(workflow, rows);
    }
    rows.set(ditem.targetUuid, ditem);
}

export async function finishMassLeech(workflow) {
    let rows = damageRows.get(workflow);
    damageRows.set(workflow, null);
    if (!rows || workflow.aborted || !workflow.token) return;
    let total = 0;
    for (let row of rows.values()) {
        let damage = calculatedNecroticDamage(row);
        if (!(damage > 0)) continue;
        total += damage;
        let target = fromUuidSync(row.targetUuid)?.object;
        if (target) void animate(workflow.item, target, workflow.token, "beam", workflow.chatCard?.whisper);
    }
    let heal = Math.floor(total / 2);
    if (heal > 0) await MidiQOL.applyTokenDamageMany([{
        token: workflow.token, totalDamage: -heal, damageDetail: [{type: "healing", value: heal, properties: new Set()}]
    }], workflow.item, {workflow});
}

registerItemMacros({
    identifier: "mmmMassLeech", name: "Mass Leech",
    midi: {item: [{pass: "preTargeting", priority: 50, macro: guardMassLeech},
        {pass: "applyDamage", priority: 50, macro: recordMassLeechDamage},
        {pass: "rollFinished", priority: 50, macro: ({workflow}) => finishMassLeech(workflow)}]}
});
