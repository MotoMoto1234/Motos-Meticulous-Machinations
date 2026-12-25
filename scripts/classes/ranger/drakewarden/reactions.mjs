import {withinFeet} from "../../../lib/utilities/distance.mjs?mmm=4f20b322f76d35425579";
import {itemBy, localToken} from "../../shared/permanent-companions.mjs?mmm=4f20b322f76d35425579";
import {registerItemMacros} from "../../../items/shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {flag, escape, level, living, pair, choose, syncResistance, refresh, drakeTurn} from "./drake-companion.mjs?mmm=4f20b322f76d35425579";
import {useFeature} from "./abilities.mjs?mmm=4f20b322f76d35425579";

async function infuse(drake, workflow, drakeToken) {
    if (!drakeToken || !workflow.token || workflow.actor.uuid === drake.uuid || workflow.persistentDrakeInfused?.has(drake.uuid) ||
        !chrisPremades.utils.workflowUtils.isAttackType(workflow, "weaponAttack")) return;
    let reactionApi = game.modules.get("motos-meticulous-machinations")?.api;
    let prompts = reactionApi?.prompts;
    if (!prompts) return;
    let phase = workflow.currentAction;
    let eligible = () => {
        if (workflow.aborted || workflow.currentAction !== phase || !workflow.hitTargets.size || !living(drake) ||
            !flag(drake).summoned || chrisPremades.utils.actorUtils.hasUsedReaction(drake) ||
            workflow.token.document.disposition * drakeToken.document.disposition < 0 ||
            chrisPremades.utils.tokenUtils.checkIncapacitated(drakeToken)) return false;
        let distance = chrisPremades.utils.tokenUtils.getDistance(drakeToken, workflow.token);
        return withinFeet(distance, 30) && chrisPremades.utils.tokenUtils.canSee(drakeToken, workflow.token);
    };
    if (!eligible()) return;
    let {ranger} = await pair(drake);
    if (!ranger || ranger.statuses.has("dead")) return;
    workflow.persistentDrakeInfused ??= new Set();
    if (workflow.persistentDrakeInfused.has(drake.uuid)) return;
    workflow.persistentDrakeInfused.add(drake.uuid);
    let ready = () => !ranger.statuses.has("dead") && eligible();
    let img = itemBy(drake, "persistentDrakeInfusedStrikes")?.img;
    let request = await prompts.buttons(prompts.promptSession(workflow.actor, ready), "Ask for Infused Strikes",
        `<p><strong>${escape(drake.name)}</strong> can add <strong>1d6 ${escape(flag(drake).essence)} damage</strong> to your weapon hit.</p><p>The drake’s owner decides whether to spend the drake’s Reaction.</p>`,
        [[`Ask ${ranger.name} for Help`, "ask", {image: drakeToken.document.texture?.src}], ["Continue Without Asking", "no"]],
        {reaction: {feature: "persistentDrakeInfusedStrikes", stage: "request", img}});
    if (request !== "ask" || !ready()) return;
    let authorization = {actorUuid: drake.uuid, action: "persistentDrakeInfusedStrikes"};
    let choice = await prompts.buttons(prompts.promptSession(drake, ready), "Infused Strikes — Help Requested",
        `<p><strong>${escape(workflow.actor.name)}</strong> requests help with a weapon hit. Spend <strong>${escape(drake.name)}’s Reaction</strong> to add <strong>1d6 ${escape(flag(drake).essence)} damage</strong>?</p>`,
        [["Approve and Infuse", "yes"], ["Decline — Keep Reaction", "no"]],
        {spend: authorization, reaction: {feature: "persistentDrakeInfusedStrikes", stage: "owner", img}});
    if (choice !== "yes" || !ready() || !await reactionApi.reactionCasts.spendReaction(drake, authorization.action, authorization.proof)) return;
    await chrisPremades.utils.workflowUtils.bonusDamage(workflow, "1d6", {damageType: flag(drake).essence});
}

async function resistance(actor, workflow, targetToken) {
    if (workflow.aborted || !targetToken || !(workflow.damageTotal > 0)) return;
    if (workflow.activity.attack && !workflow.hitTargets.has(targetToken)) return;
    if (workflow.hasSave && workflow.saves?.has(targetToken) && workflow.activity.damage?.onSave === "none") return;
    let {ranger, drake} = await pair(actor);
    if (!ranger || level(ranger) < 15 || !living(drake) || !flag(drake).summoned) return;
    let item = itemBy(ranger, "perfectedBond");
    if (!item?.system.uses.value || chrisPremades.utils.actorUtils.hasUsedReaction(ranger)) return;
    let rangerToken = localToken(ranger, targetToken.document.parent);
    let drakeToken = localToken(drake, targetToken.document.parent);
    if (!rangerToken || !drakeToken || chrisPremades.utils.tokenUtils.checkIncapacitated(rangerToken)) return;
    let near = () => localToken(ranger, targetToken.document.parent) === rangerToken && localToken(drake, targetToken.document.parent) === drakeToken &&
        withinFeet(chrisPremades.utils.tokenUtils.getDistance(rangerToken, drakeToken), 30, targetToken.document.parent);
    if (!near()) return;
    workflow.persistentDrakeResistanceOffered ??= new Set();
    if (workflow.persistentDrakeResistanceOffered.has(targetToken.document.uuid)) return;
    workflow.persistentDrakeResistanceOffered.add(targetToken.document.uuid);
    let choice = await choose(ranger, "Reflexive Resistance", `<p>${escape(targetToken.name)} is about to take damage. Spend <strong>your Reaction</strong> and one Perfected Bond use to grant resistance to this instance of damage?</p><p>Uses remaining: <strong>${item.system.uses.value}</strong>. Existing resistance does not stack.</p>`, [["Shield Our Bond", "yes"], ["Keep Reaction", "no"]]);
    if (choice !== "yes" || workflow.aborted || !near() || chrisPremades.utils.actorUtils.hasUsedReaction(ranger) || !item.system.uses.value) return;
    let effect = await chrisPremades.utils.effectUtils.createEffect(targetToken.actor, {name: "Reflexive Resistance", img: item.img, origin: item.uuid,
        changes: [{key: "system.traits.dr.all", mode: 0, value: "1", priority: 20}], duration: {seconds: 6},
        flags: {dae: {specialDuration: ["isDamaged"]}, world: {drakeResistanceWorkflow: workflow.id}}});
    workflow.persistentDrakeResistanceEffects ??= [];
    workflow.persistentDrakeResistanceEffects.push(effect.uuid);
    await chrisPremades.utils.actorUtils.setReactionUsed(ranger);
    await chrisPremades.utils.genericUtils.update(item, {"system.uses.spent": Number(item.system.uses.spent ?? 0) + 1});
}

async function finishResistance(workflow) {
    if (!workflow.persistentDrakeResistanceEffects?.length) return;
    for (let uuid of workflow.persistentDrakeResistanceEffects.splice(0)) {
        let effect = await fromUuid(uuid);
        if (effect) await chrisPremades.utils.genericUtils.remove(effect);
    }
}

async function finishDamage({workflow, trigger}) {
    await finishResistance(workflow);
    let {ranger, drake} = await pair(trigger.token.actor);
    if (drake) await syncResistance(ranger, drake);
}

function refreshClass({trigger}) {
    if (trigger.item.type === "class" && trigger.updates.system?.levels !== undefined)
        return refresh(trigger.actor);
}

function refreshCombat({trigger}) {
    if (chrisPremades.utils.socketUtils.isTheGM()) return refresh(trigger.token.actor);
}

let damageEvents = [
    {pass: "targetDamageRollComplete", priority: 1000, macro: ({workflow, trigger}) => {
        if (!workflow.hasSave) return resistance(trigger.token.actor, workflow, trigger.token);
    }},
    {pass: "targetSavesComplete", priority: 1000, macro: ({workflow, trigger}) => resistance(trigger.token.actor, workflow, trigger.token)},
    {pass: "targetRollFinished", priority: 1000, macro: finishDamage},
    {pass: "sceneRollFinished", priority: 1000, macro: ({workflow}) => finishResistance(workflow)}
];

registerItemMacros({
    identifier: "mmmPersistentDrakeEssence", name: "Draconic Essence",
    combat: [
        {pass: "combatStart", priority: 50, macro: refreshCombat},
        {pass: "turnStart", priority: 50, macro: ({trigger}) => drakeTurn(trigger.token.actor, trigger.token)}
    ],
    midi: {actor: damageEvents}
});

registerItemMacros({
    identifier: "mmmPersistentDrakeCompanion", name: "Drake Companion",
    item: [
        {pass: "actorUpdated", priority: 50, macro: refreshClass}
    ],
    combat: [
        {pass: "combatStart", priority: 50, macro: refreshCombat},
        {pass: "turnStart", priority: 50, macro: refreshCombat}
    ],
    midi: {item: [
        {pass: "rollFinished", priority: 50, macro: ({workflow}) => useFeature(workflow)}
    ], actor: damageEvents}
});

registerItemMacros({
    identifier: "mmmPersistentDrakeInfusedStrikes", name: "Infused Strikes",
    midi: {actor: [
        {pass: "sceneDamageRollComplete", priority: 350, macro: ({trigger, workflow}) => infuse(trigger.token.actor, workflow, trigger.token)}
    ]}
});
