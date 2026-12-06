import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {
    action,
    active,
    change,
    effect,
    feature,
    macro,
    moduleId,
    state,
    utils,
    warn
} from "../../legendary-consumables.mjs";
import {buttons, promptSession} from "../../prompts.mjs";

async function drinkDraughtOfTheRedHunger(workflow, plan) {
    let {actor} = plan;
    let item = workflow.item;
    let firstTurn = game.combat?.started ? [game.combat.id, game.combat.round, game.combat.turn].join(".") : null;
    let parent = await effect(actor, item, item.name, 60, {redHunger: true, firstTurn});
    let attack = action("RedHungerTouch01", "Vampiric Touch", "attack");
    Object.assign(attack, {
        activation: {type: "bonus", value: 1, override: true},
        range: {units: "touch", override: true},
        target: {affects: {type: "creature", count: "1"}, prompt: true, override: true},
        attack: {ability: "spellcasting", type: {value: "melee", classification: "spell"}},
        damage: {includeBase: false, parts: [{number: 6, denomination: 6, types: ["necrotic"]}]}
    });
    let initial = {
        ...attack,
        _id: "RedHungerFirst01",
        name: "Initial Vampiric Touch",
        activation: {type: "special", override: true},
        midiProperties: {automationOnly: true}
    };
    let [grant] = await feature(
        actor,
        item,
        parent,
        item.name,
        [
            attack,
            initial,
            action("RedHungerMists01", "Become Gaseous (Out of Sunlight)"),
            action("RedHungerRevert1", "Revert to Normal Form")
        ],
        {midi: {item: ["mmmUseHunger"]}}
    );
    let drinker =
        workflow.targets.find((t) => t.actor?.uuid === actor.uuid) ??
        (workflow.token?.actor?.uuid === actor.uuid ? workflow.token : null);
    if (drinker && grant) {
        let nearby = () => MidiQOL.findNearby(null, drinker, 5, {includeIncapacitated: true});
        let choices = nearby().map((t) => [t.name, t.document.uuid]);
        if (choices.length) {
            let pick = await buttons(promptSession(actor), item.name, "Make the initial Vampiric Touch attack?", [
                ...choices,
                ["Skip", "skip"]
            ]);
            let target = nearby().find((t) => t.document.uuid === pick);
            if (target) {
                await utils().workflowUtils.syntheticActivityRoll(
                    grant.system.activities.get("RedHungerFirst01"),
                    [target]
                );
            }
        }
    }
}

async function useHunger(workflow) {
    let actor = workflow.actor;
    let parent = await fromUuid(workflow.item.flags[moduleId].parent);
    if (!parent || parent.disabled) return;
    let gas = active(actor, "hungerMist");
    if (workflow.activity.id === "RedHungerRevert1") {
        if (gas) await utils().genericUtils.remove(gas);
    } else if (workflow.activity.id === "RedHungerMists01") {
        if (gas) return;
        let changes = Object.keys(CONFIG.DND5E.movementTypes)
            .filter((k) => k !== "fly")
            .map((k) => change("system.attributes.movement." + k, 0));
        changes.push(change("system.attributes.movement.fly", 10), change("system.attributes.movement.hover", 1));
        for (let ability of ["str", "dex", "con"])
            changes.push(change("flags.midi-qol.advantage.ability.save." + ability, 1));
        for (let type of ["bludgeoning", "piercing", "slashing"])
            changes.push(change("system.traits.dr.value", type, 2));
        changes.push(change("system.traits.ci.value", "prone", 2));
        let mist = await effect(actor, workflow.item, "Gaseous Form", null, {hungerMist: true}, changes);
        await utils().effectUtils.addDependent(parent, [mist]);
    } else if (
        ["RedHungerTouch01", "RedHungerFirst01"].includes(workflow.activity.id) &&
        workflow.hitTargets.size === 1
    ) {
        let damage = workflow.damageList?.find(
            (d) => (d.targetUuid ?? d.tokenUuid) === workflow.hitTargets.first().document.uuid
        );
        let amount = damage?.damageDetail
            ?.filter((d) => d.type === "necrotic")
            .reduce((sum, d) => sum + Math.max(0, d.value ?? d.damage ?? 0), 0);
        if (amount >= 2)
            await utils().workflowUtils.applyDamage([workflow.token], Math.floor(amount / 2), "healing");
    }
}

export {drinkDraughtOfTheRedHunger, useHunger};

export function restrictHungerForm(actor, activity) {
    let hunger = active(actor, "redHunger");
    if (
        hunger &&
        activity.id === "RedHungerTouch01" &&
        game.combat?.started &&
        state(hunger).firstTurn === [game.combat.id, game.combat.round, game.combat.turn].join(".")
    ) {
        warn("The repeat Vampiric Touch attack starts on subsequent turns.");
        return false;
    }
}

export function restrictMistForm(actor, activity) {
    if (
        active(actor, "hungerMist") &&
        (activity.type === "attack" ||
            ["spell", "weapon", "equipment", "tool", "consumable"].includes(activity.item.type))
    ) {
        warn("This form prevents that activity.");
        return false;
    }
}

export async function endMistAtZero(actor) {
    let gas = active(actor, "hungerMist");
    if (gas) await gas.delete();
}

export let draughtOfTheRedHungerActivities = {rollFinished: drinkDraughtOfTheRedHunger};

async function onPreparepotion({workflow}) {
    return await game.modules.get("motos-meticulous-machinations").api.legendary.preparePotion(workflow);
}

async function onDrinkpotion({workflow}) {
    return await game.modules.get("motos-meticulous-machinations").api.legendary.drinkPotion(workflow);
}

registerItemMacros({
    identifier: "mmmLegendaryDraughtOfTheRedHunger",
    name: "Draught of the Red Hunger",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: onPreparepotion},
            {pass: "rollFinished", priority: 50, macro: onDrinkpotion}
        ]
    }
});

registerItemMacros({
    identifier: "mmmUseHunger",
    name: "Red Hunger",
    midi: {
        item: [
            {pass: "rollFinished", priority: 50, macro: async ({workflow}) => { await useHunger(workflow); }}
        ]
    }
});
