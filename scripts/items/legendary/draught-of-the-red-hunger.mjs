import {sceneFeet} from "../../lib/utilities/distance.mjs?mmm=24370fded662eafe645f";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";
import {prepareIntake, takeDrinker} from "../../lib/utilities/recipient.mjs?mmm=24370fded662eafe645f";
import {change, createItemEffect, remove, findItemEffect, state} from "../../lib/utilities/effect.mjs?mmm=24370fded662eafe645f";
import {grantFeature, moduleId} from "../../lib/utilities/item.mjs?mmm=24370fded662eafe645f";
import {action, utility, warn} from "../../lib/utilities/activity.mjs?mmm=24370fded662eafe645f";
import {buttons, promptSession} from "../../lib/utilities/prompts.mjs?mmm=24370fded662eafe645f";

function currentTurn() {
    if (game.combat?.started) return [game.combat.id, game.combat.round, game.combat.turn].join(".");
}

async function drink({workflow}) {
    let actor = takeDrinker(workflow);
    if (!actor) return;
    let item = workflow.item;
    let parent = await createItemEffect(actor, item, {
        seconds: 60, flags: {redHunger: true, firstTurn: currentTurn() ?? null}
    });
    let attack = {
        ...utility("RedHungerTouch01", "Vampiric Touch"),
        type: "attack",
        activation: {type: "bonus", value: 1, override: true},
        range: {units: "touch", override: true},
        target: {affects: {type: "creature", count: "1"}, prompt: true, override: true},
        attack: {ability: "spellcasting", type: {value: "melee", classification: "spell"}},
        damage: {includeBase: false, parts: [{number: 6, denomination: 6, types: ["necrotic"]}]}
    };
    let initial = {
        ...attack,
        _id: "RedHungerFirst01",
        name: "Initial Vampiric Touch",
        activation: {type: "special", override: true},
        midiProperties: {automationOnly: true}
    };
    let grant = await grantFeature(
        parent,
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
    if (!drinker || !grant) return;
    let nearby = () => MidiQOL.findNearby(null, drinker, sceneFeet(canvas.scene, 5), {includeIncapacitated: true});
    let choices = nearby().map(t => [t.name, t.document.uuid]);
    if (!choices.length) return;
    let pick = await buttons(promptSession(actor), item.name, "Make the initial Vampiric Touch attack?", [
        ...choices,
        ["Skip", "skip"]
    ]);
    let target = nearby().find(t => t.document.uuid === pick);
    if (target && actor.items.get(grant.id)) {
        await chrisPremades.utils.workflowUtils.syntheticActivityRoll(grant.system.activities.get("RedHungerFirst01"), [target]);
    }
}

async function becomeGaseous(actor, item, parent) {
    let changes = Object.keys(CONFIG.DND5E.movementTypes)
        .filter((k) => k !== "fly")
        .map((k) => change("system.attributes.movement." + k, 0));
    changes.push(change("system.attributes.movement.fly", 10), change("system.attributes.movement.hover", 1));
    for (let ability of ["str", "dex", "con"])
        changes.push(change("flags.midi-qol.advantage.ability.save." + ability, 1));
    for (let type of ["bludgeoning", "piercing", "slashing"])
        changes.push(change("system.traits.dr.value", type, 2));
    changes.push(change("system.traits.ci.value", "prone", 2));
    await chrisPremades.utils.effectUtils.createEffect(actor, {
        name: "Gaseous Form", img: item.img, origin: item.uuid,
        transfer: false, changes,
        flags: {[moduleId]: {hungerMist: true}, dae: {specialDuration: ["zeroHP"]}}
    }, {animate: false, parentEntity: parent});
}

async function healFromTouch(workflow) {
    if (workflow.hitTargets.size !== 1) return;
    let damage = workflow.damageList?.find(
        (d) => (d.targetUuid ?? d.tokenUuid) === workflow.hitTargets.first().document.uuid
    );
    let amount = damage?.damageDetail
        ?.filter((d) => d.type === "necrotic")
        .reduce((sum, d) => sum + Math.max(0, d.value ?? d.damage ?? 0), 0);
    if (amount >= 2)
        await chrisPremades.utils.workflowUtils.applyDamage([workflow.token], Math.floor(amount / 2), "healing");
}

async function useHunger({workflow}) {
    if (workflow.aborted) return;
    let {actor, activity, item} = workflow;
    let parent = await fromUuid(item.flags[moduleId].grantEffect);
    if (!parent || parent.disabled || parent.parent !== actor) return;
    if (["RedHungerTouch01", "RedHungerFirst01"].includes(activity.id)) return healFromTouch(workflow);
    let gas = findItemEffect(actor, "hungerMist");
    if (activity.id === "RedHungerRevert1" && gas) await remove(gas);
    if (activity.id === "RedHungerMists01" && !gas) await becomeGaseous(actor, item, parent);
}

Hooks.on("dnd5e.preUseActivity", activity => {
    let {actor} = activity;
    if (activity.id === "RedHungerTouch01" && game.combat?.started) {
        if (state(findItemEffect(actor, "redHunger")).firstTurn === currentTurn()) {
            warn("The repeat Vampiric Touch attack starts on subsequent turns.");
            return false;
        }
    }
    let restricted = activity.type === "attack" ||
        ["spell", "weapon", "equipment", "tool", "consumable"].includes(activity.item?.type);
    if (restricted && findItemEffect(actor, "hungerMist")) {
        warn("This form prevents that activity.");
        return false;
    }
});

registerItemMacros({
    identifier: "mmmLegendaryDraughtOfTheRedHunger",
    name: "Draught of the Red Hunger",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareIntake},
            {pass: "rollFinished", priority: 50, macro: drink}
        ]
    }
});

registerItemMacros({
    identifier: "mmmUseHunger",
    name: "Red Hunger",
    midi: {
        item: [
            {pass: "rollFinished", priority: 50, macro: useHunger}
        ]
    }
});
