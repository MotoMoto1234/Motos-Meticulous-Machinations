import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";
import {checkIntake} from "../../lib/utilities/recipient.mjs?mmm=24370fded662eafe645f";
import {startPotionLight, endPotionLight} from "../../lib/utilities/token.mjs?mmm=24370fded662eafe645f";
import {moduleId, checkGrantedAction, endGrantedAction} from "../../lib/utilities/item.mjs?mmm=24370fded662eafe645f";
import {unarmed} from "../../lib/utilities/damage.mjs?mmm=24370fded662eafe645f";

let headStrikes = new WeakSet();
let growing = new WeakSet();

function headHit(workflow) {
    return Boolean(workflow && !workflow.aborted && workflow.hitTargets?.size && unarmed(workflow) &&
        (!game.combat?.started || game.combat.combatant?.actor?.uuid === workflow.actor.uuid));
}

function chooseHeadStrike({workflow, args}) {
    if (headHit(workflow)) headStrikes.add(workflow);
    return args[0].roll;
}

async function burn({workflow}) {
    if (!headStrikes.delete(workflow) || !headHit(workflow)) return;
    let damage = await new CONFIG.Dice.DamageRoll("1d4", workflow.actor.getRollData(), {
        type: "fire", isCritical: workflow.isCritical
    }).evaluate();
    await workflow.setDamageRolls([...workflow.damageRolls, damage]);
}

async function growFlames(context) {
    let effect = context.trigger.entity;
    if (effect.parent?.documentName !== "Actor" || growing.has(effect) ||
        effect.parent.items.some(item => item.flags[moduleId]?.grantEffect === effect.uuid)) return;
    growing.add(effect);
    let feature = foundry.utils.deepClone(effect.flags[moduleId].flare);
    feature.flags[moduleId] = {grantEffect: effect.uuid};
    try {
        await chrisPremades.utils.itemUtils.createItems(effect.parent, [feature], {parentEntity: effect});
        await startPotionLight(context);
    } finally {
        growing.delete(effect);
    }
}

function excludeDrinker({workflow}) {
    for (let token of workflow.targets) if (token.actor?.uuid === workflow.actor.uuid) workflow.targets.delete(token);
}

Hooks.once("ready", () => { CONFIG.MMMCandlecap = {headHit, chooseHeadStrike}; });

registerItemMacros({
    identifier: "mmmCommonCandlecap",
    name: "Candlecap",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: checkIntake}
    ]}
});

registerItemMacros({
    identifier: "mmmCandlecapFlames", name: "Candlecap · Flaming Locks",
    effect: [
        {pass: "created", priority: 50, macro: growFlames},
        {pass: "deleted", priority: 50, macro: endPotionLight}
    ],
    midi: {actor: [{pass: "damageRollComplete", priority: 50, macro: burn}]}
});

registerItemMacros({
    identifier: "mmmCandlecapFlare",
    name: "Candlecap · Flare",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: checkGrantedAction},
        {pass: "preambleComplete", priority: 50, macro: excludeDrinker},
        {pass: "rollFinished", priority: 50, macro: endGrantedAction}
    ]}
});
