import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {action, effect, feature, utils} from "../../legendary-consumables.mjs";
import {buttons, promptSession} from "../../prompts.mjs";

async function drinkBigbysCradle(workflow, plan) {
    let {actor} = plan;
    let item = workflow.item;
    let parent = await effect(actor, item, item.name, 60, {cradle: true});
    let line = action("BigbyForceLine01", "Momentum Burst", "save");
    Object.assign(line, {
        activation: {type: "special", override: true},
        target: {affects: {type: "creature"}, override: true},
        range: {units: "any", override: true},
        save: {ability: ["str"], dc: {calculation: "", formula: "19"}},
        damage: {onSave: "half", parts: [{number: 5, denomination: 10, types: ["force"]}]},
        midiProperties: {automationOnly: true}
    });
    await feature(
        actor,
        item,
        parent,
        item.name,
        [line],
        [
            {
                name: "Unleash Momentum",
                type: "midi-actor",
                pass: "rollFinished",
                priority: 50,
                macro: 'await game.modules.get("motos-meticulous-machinations").api.legendary.cradle(trigger.entity,workflow);'
            }
        ]
    );
}

let offeredMomentum = new WeakSet();

async function cradle(grant, workflow) {
    if (workflow.activity.type !== "attack" || !workflow.hitTargets.size || offeredMomentum.has(workflow)) return;
    let source = workflow.token;
    let available = () =>
        !game.combat?.started ||
        (game.combat.current.tokenId === source.id && !utils().actorUtils.hasUsedBonusAction(workflow.actor));
    if (!source || !available()) return;
    offeredMomentum.add(workflow);
    let session = promptSession(workflow.actor, () => available() && !!workflow.actor.items.get(grant.id));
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
    let distances = (t) => (utils().actorUtils.getSize(t.actor) >= 4 ? [0, 5] : [0, 5, 10, 15]);
    let distance = await buttons(
        session,
        grant.name,
        "How far do you push the target?",
        distances(target).map((n) => [n + " ft", String(n)])
    );
    if (distance == null || !available()) return;
    if (game.combat?.started) await utils().actorUtils.setBonusActionUsed(workflow.actor);
    if (Number(distance)) await utils().tokenUtils.pushToken(source, target, Number(distance));
    let unit = canvas.dimensions.distancePixels;
    let origin = target.center;
    let dx = Math.cos(ray.angle),
        dy = Math.sin(ray.angle);
    let victims = target.document.parent.tokens
        .filter(
            (doc) =>
                doc.actor &&
                doc.id !== target.id &&
                utils()
                    .tokenUtils.getTokenCenterPoints(doc)
                    .some((p) => {
                        let x = p.x - origin.x,
                            y = p.y - origin.y,
                            length = x * dx + y * dy;
                        return length > 0 && length <= 60 * unit && Math.abs(y * dx - x * dy) <= 2.5 * unit;
                    })
        )
        .map((doc) => doc.object)
        .filter(Boolean);
    if (!victims.length) return;
    let result = await utils().workflowUtils.syntheticActivityRoll(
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
            distances(victim).map((n) => [n + " ft", String(n)])
        );
        if (Number(amount)) await utils().tokenUtils.moveTokenAlongRay(victim, ray, Number(amount));
    }
}

export {cradle, drinkBigbysCradle};

export let bigbysCradleActivities = {rollFinished: drinkBigbysCradle};

async function onPreparepotion({workflow}) {
    return await game.modules.get("motos-meticulous-machinations").api.legendary.preparePotion(workflow);
}

async function onDrinkpotion({workflow}) {
    return await game.modules.get("motos-meticulous-machinations").api.legendary.drinkPotion(workflow);
}

registerItemMacros({
    identifier: "mmmLegendaryBigbysCradle",
    name: "Bigby's Cradle",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: onPreparepotion},
            {pass: "rollFinished", priority: 50, macro: onDrinkpotion}
        ]
    }
});
