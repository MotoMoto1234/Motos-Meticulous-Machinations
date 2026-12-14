import {sceneFeet} from "../../lib/utilities/distance.mjs?mmm=24370fded662eafe645f";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";

async function requestDefenderHoneyProtection(
    workflow,
    workflowUtils,
    actorUtils,
    tokenUtils,
    genericUtils
) {
    let reactionApi = game.modules.get("motos-meticulous-machinations")?.api;
    let prompts = reactionApi?.prompts;
    if (!prompts) return;
    if (
        workflow.aborted ||
        workflow.defenderHoneyHandled ||
        !workflow.attackRoll ||
        !workflow.hitTargets.size ||
        !workflow.token
    )
        return;
    if (!workflowUtils.isAttackType(workflow, "attack")) return;
    workflow.defenderHoneyHandled = true;
    let phase = workflow.currentAction;
    let escape = (value) =>
        String(value).replace(/[&<>]/g, (character) => ({"&": "&amp;", "<": "&lt;", ">": "&gt;"})[character]);
    let honeyEffect = (defender) =>
        actorUtils
            .getEffects(defender.actor)
            .find(
                (effect) =>
                    effect.active &&
                    effect.flags["chris-premades"]?.info?.identifier === "defenderHoneyEffect" &&
                    effect.updateDuration().remaining > 0
            );
    let eligible = (defender, victim, honey) =>
        defender.actor.uuid !== victim.actor.uuid &&
        defender.actor.uuid !== workflow.actor.uuid &&
        !Array.from(workflow.targets).some((target) => target.actor.uuid === defender.actor.uuid) &&
        honey?.active &&
        defender.actor.effects.get(honey.id) === honey &&
        honey.updateDuration().remaining > 0 &&
        !actorUtils.hasUsedReaction(defender.actor) &&
        !tokenUtils.checkIncapacitated(defender) &&
        tokenUtils
            .findNearby(victim, sceneFeet(canvas.scene, 5), "ally", {includeIncapacitated: false})
            .some((token) => token.document.uuid === defender.document.uuid);
    for (let victim of Array.from(workflow.hitTargets)) {
        let defenders = tokenUtils
            .findNearby(victim, sceneFeet(canvas.scene, 5), "ally", {includeIncapacitated: false})
            .map((defender) => ({defender, honey: honeyEffect(defender)}))
            .filter(({defender, honey}) => eligible(defender, victim, honey));
        if (!defenders.length) continue;
        let valid = () => !workflow.aborted && workflow.currentAction === phase && workflow.hitTargets.has(victim);
        let content = `<p>An attack is about to hit <strong>${escape(victim.name)}</strong>. A nearby defender can <strong>take the attack instead</strong>. The same roll is checked against their AC.</p>
            <p>The defender decides whether to spend their Reaction.</p>`;
        let choice = await prompts.buttons(
            prompts.promptSession(victim.actor, valid),
            "Defender Honey - Request Protection",
            content,
            [
                ...defenders.map(({defender}) => [
                    "Ask " + defender.name,
                    defender.document.uuid, {image: defender.document.texture?.src}
                ]),
                ["Face the attack myself", "decline"]
            ], {reaction: {feature: "defenderHoney", stage: "request", img: defenders[0].honey.img}}
        );
        let selected = defenders.find(({defender}) => defender.document.uuid === choice);
        if (!selected || workflow.aborted || !workflow.hitTargets.has(victim)) continue;
        let {defender, honey} = selected;
        if (!eligible(defender, victim, honey)) continue;
        let ready = () => valid() && eligible(defender, victim, honey);
        let authorization = {action: "defenderHoneyEffect", actorUuid: defender.actor.uuid};
        let approval = await prompts.buttons(
            prompts.promptSession(defender.actor, ready),
            "Defender Honey - Answer the Call",
            `<p><strong>${escape(victim.name)}</strong> has asked for your protection.</p>
        <p>Spend <strong>your Reaction</strong> to make this attack target <strong>${escape(defender.name)}</strong> instead?</p>
        <p>The existing attack roll is checked against your AC. If it hits, you receive the attack's damage and effects. No new attack roll is made.</p>`,
            [
                ["Protect them - spend my Reaction", "protect"],
                ["I cannot intervene", "decline"]
            ], {spend: authorization, reaction: {feature: "defenderHoney", stage: "owner", img: honey.img}}
        );
        if (approval !== "protect" || !ready()) continue;
        let originalTargets = new Set(workflow.targets);
        let originalHits = new Set(workflow.hitTargets);
        let originalECHits = new Set(workflow.hitTargetsEC);
        let originalDisplay = {...workflow.hitDisplayData};
        let originalACModifiers = new Map(workflow.targetACModifiers);
        let previousNoReaction = workflow.workflowOptions.noProvokeReaction;
        let redirectedHits;
        let redirectedECHits;
        let redirectedDisplay;
        try {
            workflow.targets = new Set([defender]);
            workflow.hitTargetsEC = new Set();
            workflow.workflowOptions.noProvokeReaction = true;
            workflow.recordTargetACModifiers();
            await workflow.recordFlankingBonuses();
            await workflow.checkHits({noTargetOnUseMacro: true});
            redirectedHits = new Set(workflow.hitTargets);
            redirectedECHits = new Set(workflow.hitTargetsEC);
            redirectedDisplay = {...workflow.hitDisplayData};
        } finally {
            workflow.targets = originalTargets;
            workflow.hitTargets = originalHits;
            workflow.hitTargetsEC = originalECHits;
            workflow.hitDisplayData = originalDisplay;
            workflow.targetACModifiers = new Map([...originalACModifiers, ...workflow.targetACModifiers]);
            if (previousNoReaction === undefined) delete workflow.workflowOptions.noProvokeReaction;
            else workflow.workflowOptions.noProvokeReaction = previousNoReaction;
        }
        if (!ready() || !(await reactionApi.reactionCasts.spendReaction(defender.actor, "defenderHoneyEffect", authorization.proof)))
            return;
        workflow.targets.delete(victim);
        workflow.targets.add(defender);
        workflow.hitTargets.delete(victim);
        workflow.hitTargetsEC.delete(victim);
        for (let target of redirectedHits) workflow.hitTargets.add(target);
        for (let target of redirectedECHits) workflow.hitTargetsEC.add(target);
        workflow.failedSaves.delete(victim);
        workflow.failedSaves.add(defender);
        delete workflow.hitDisplayData[victim.document.uuid];
        Object.assign(workflow.hitDisplayData, redirectedDisplay);
        await workflow.triggerTargetMacros(
            [redirectedHits.has(defender) || redirectedECHits.has(defender) ? "isHit" : "isMissed"],
            new Set([defender])
        );
        await genericUtils.updateTargets(Array.from(workflow.targets));
        await workflow.displayHits(workflow.whisperAttackCard, true);
        await ChatMessage.implementation.create({
            speaker: ChatMessage.implementation.getSpeaker({token: defender}),
            content: `<p><strong>Defender Honey:</strong> ${escape(defender.name)} spends a Reaction to protect ${escape(victim.name)}. The attack is redirected using the same roll.</p>`
        });
        return;
    }
}

async function onRequestDefenderHoneyProtection({workflow}) {
    let {actorUtils, genericUtils, tokenUtils, workflowUtils} = chrisPremades.utils;
    return await requestDefenderHoneyProtection(workflow, workflowUtils, actorUtils, tokenUtils, genericUtils);
}

registerItemMacros({
    identifier: "mmmUncommonDefenderHoneyDefenderHoneyEffect",
    name: "Defender Honey",
    midi: {
        actor: [
            {pass: "sceneAttackRollComplete", priority: 100, macro: onRequestDefenderHoneyProtection}
        ]
    }
});
