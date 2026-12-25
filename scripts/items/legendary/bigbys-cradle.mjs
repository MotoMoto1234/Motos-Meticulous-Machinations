import {sceneFeet, feetLabel, pushInScene} from "../../lib/utilities/distance.mjs?mmm=4f20b322f76d35425579";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {prepareIntake, takeDrinker} from "../../lib/utilities/recipient.mjs?mmm=4f20b322f76d35425579";
import {createItemEffect} from "../../lib/utilities/effect.mjs?mmm=4f20b322f76d35425579";
import {grantFeature} from "../../lib/utilities/item.mjs?mmm=4f20b322f76d35425579";
import {utility} from "../../lib/utilities/activity.mjs?mmm=4f20b322f76d35425579";
import {buttons, promptSession} from "../../lib/utilities/prompts.mjs?mmm=4f20b322f76d35425579";

async function drink({workflow}) {
    let actor = takeDrinker(workflow);
    if (!actor) return;
    let parent = await createItemEffect(actor, workflow.item, {seconds: 60});
    let line = {
        ...utility("BigbyForceLine01", "Momentum Burst"),
        type: "save",
        target: {affects: {type: "creature"}, override: true},
        range: {units: "any", override: true},
        save: {ability: ["str"], dc: {calculation: "", formula: "19"}},
        damage: {onSave: "half", parts: [{number: 5, denomination: 10, types: ["force"]}]},
        midiProperties: {automationOnly: true}
    };
    await grantFeature(parent, [line], {midi: {actor: ["mmmBigbysCradleMomentum"]}});
}

function creaturesInLine(target, ray) {
    let unit = canvas.dimensions.distancePixels * sceneFeet(target.document.parent, 1);
    let origin = target.center;
    let dx = Math.cos(ray.angle);
    let dy = Math.sin(ray.angle);
    function inside(point) {
        let x = point.x - origin.x;
        let y = point.y - origin.y;
        let length = x * dx + y * dy;
        return length > 0 && length <= 60 * unit && Math.abs(y * dx - x * dy) <= 2.5 * unit;
    }
    return target.document.parent.tokens
        .filter(doc => doc.actor && doc.id !== target.id && chrisPremades.utils.tokenUtils.getTokenCenterPoints(doc).some(inside))
        .map(doc => doc.object)
        .filter(Boolean);
}

function pushChoices(token) {
    let distances = chrisPremades.utils.actorUtils.getSize(token.actor) >= 4 ? [0, 5] : [0, 5, 10, 15];
    return distances.map(feet => [feetLabel(feet, token.document.parent), String(feet)]);
}

let offeredMomentum = new WeakSet();

async function unleashMomentum({trigger: {entity: grant}, workflow}) {
    let {actorUtils, workflowUtils} = chrisPremades.utils;
    if (workflow.activity.type !== "attack" || !workflow.hitTargets.size || offeredMomentum.has(workflow)) return;
    let source = workflow.token;
    let available = () =>
        !workflow.aborted && workflow.actor.items.get(grant.id) &&
        (!game.combat?.started ||
            (game.combat.current.tokenId === source.id && !actorUtils.hasUsedBonusAction(workflow.actor)));
    if (!source || !available()) return;
    offeredMomentum.add(workflow);
    let session = promptSession(workflow.actor, available);
    let choices = [...workflow.hitTargets].map((t) => [t.name, t.document.uuid]);
    let pick = await buttons(
        session,
        grant.name,
        "Spend your bonus action to unleash momentum against a creature you hit?",
        [...choices, ["Decline", "no"]]
    );
    let target = [...workflow.hitTargets].find((t) => t.document.uuid === pick);
    if (!target) return;
    let ray = new foundry.canvas.geometry.Ray(source.center, target.center);
    if (!ray.distance) return;
    let distance = await buttons(
        session,
        grant.name,
        "How far do you push the target?",
        pushChoices(target)
    );
    if (!pushChoices(target).some(([, value]) => value === distance) || !available()) return;
    if (game.combat?.started) await actorUtils.setBonusActionUsed(workflow.actor);
    if (Number(distance)) await pushInScene(source, target, sceneFeet(source.document.parent, Number(distance)));
    let victims = creaturesInLine(target, ray);
    if (!victims.length) return;
    let result = await workflowUtils.syntheticActivityRoll(
        grant.system.activities.get("BigbyForceLine01"),
        victims
    );
    if (result?.aborted || !result?.saveResults?.length) return;
    for (let victim of victims) {
        if (
            !result.failedSaves?.has(victim) ||
            !result.saveDisplayData?.some(
                (d) => d.target?.id === victim.id && Number.isFinite(Number.parseFloat(d.rollTotal))
            )
        )
            continue;
        let amount = await buttons(
            promptSession(workflow.actor),
            grant.name,
            "Push " + foundry.utils.escapeHTML(victim.name) + " along the line.",
            pushChoices(victim)
        );
        if (Number(amount) && pushChoices(victim).some(([, value]) => value === amount)) {
            await pushInScene(target, victim, sceneFeet(victim.document.parent, Number(amount)), ray);
        }
    }
}

registerItemMacros({
    identifier: "mmmLegendaryBigbysCradle",
    name: "Bigby's Cradle",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareIntake},
            {pass: "rollFinished", priority: 50, macro: drink}
        ]
    }
});

registerItemMacros({
    identifier: "mmmBigbysCradleMomentum",
    name: "Unleash Momentum",
    midi: {actor: [{pass: "rollFinished", priority: 50, macro: unleashMomentum}]}
});
