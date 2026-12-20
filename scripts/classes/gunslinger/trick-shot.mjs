import {registerItemMacros} from "../../items/shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";
import {buttons, promptSession} from "../../lib/utilities/prompts.mjs?mmm=c2c558221e75cd487e16";
import {claim} from "../../lib/utilities/effect.mjs?mmm=c2c558221e75cd487e16";
import {registerOptionalFilter} from "../../lib/utilities/optional-choices.mjs?mmm=c2c558221e75cd487e16";
import {animate, changeRisk, cpr, faces, feature, held, ownTurn, rangedAttack, risk, turn} from "./risk.mjs?mmm=c2c558221e75cd487e16";

let ricochetKey = "flags.midi-qol.optional.mmmRicochet";
let grazingKey = "flags.midi-qol.optional.mmmGrazingShot";

function canRicochet(workflow, roll = workflow?.attackRoll) {
    if (!roll || workflow.aborted || workflow.mmmRicochet || workflow.mmmGraze || !rangedAttack(workflow) ||
        workflow.targets.size !== 1 || roll.isCritical || workflow.isCritical) return false;
    let actor = workflow.actor;
    return !!feature(actor, "ricochetManeuver") && ownTurn(actor) && faces(actor) > 1 &&
        risk(actor)?.system.uses.value > 0 && !chrisPremades.utils.actorUtils.hasUsedBonusAction(actor) &&
        !MidiQOL.checkIncapacitated(actor, false, false);
}

function canGraze(workflow, roll) {
    if (!canRicochet(workflow, roll)) return false;
    let key = turn();
    return !key || risk(workflow.actor).flags[cpr].riskGrazingTurn !== key;
}

function missed(workflow, roll) {
    let target = workflow.targets.first();
    let ac = workflow.targetDescriptors?.find(row => row.uuid === target?.actor?.uuid)?.ac ?? target?.actor?.system.attributes.ac.value;
    return roll.isFumble || roll.total < ac;
}

function filterManeuvers(data) {
    let workflow = data?.workflow;
    if (!workflow || !data.flagSelector?.startsWith("attack.fail.")) return;
    if (data.flags.includes(grazingKey)) workflow.mmmGrazeOffered = true;
    data.flags = data.flags.filter(key => {
        if (key !== ricochetKey && key !== grazingKey) return true;
        let eligible = key === ricochetKey ? canRicochet : canGraze;
        return eligible(workflow, data.currentRoll) && missed(workflow, data.currentRoll);
    });
}

function rollGrazingShot({workflow, args}) {
    let roll = args[0].roll;
    if (canGraze(workflow, roll) && missed(workflow, roll) && claim(workflow, "missManeuver")) workflow.mmmGraze = true;
    return roll;
}

async function reroll({workflow, args}) {
    let roll = args[0].roll;
    let actor = workflow.actor;
    let target = workflow.targets.first();
    let valid = () => canRicochet(workflow, roll) && workflow.targets.has(target) && missed(workflow, roll);
    if (!valid() || !claim(workflow, "missManeuver")) return roll;
    let item = feature(actor, "ricochetManeuver");
    let die = faces(actor);
    if (!await changeRisk(actor, 1, valid)) return roll;
    workflow.mmmRicochet = true;
    await chrisPremades.utils.actorUtils.setBonusActionUsed(actor);
    let result = await chrisPremades.utils.rollUtils.addToRoll(await roll.reroll(), "1d" + die + "[Ricochet]");
    if (roll.flags) result.flags = foundry.utils.deepClone(roll.flags);
    void animate(item, workflow.token, target, workflow);
    await MidiQOL.displayDSNForRoll?.(result, "attackRollD20", roll.options.rollMode, undefined, actor);
    return result;
}

let skills = {prf: "cha", slt: "dex"};

Hooks.on("dnd5e.postSkillRollConfiguration", (rolls, config) => {
    if (!skills[config.skill] || !feature(config.subject, "fancyGunplay")) return;
    for (let roll of rolls) roll.options.mmmGunSpinningAbility = roll.data.abilityId ?? config.ability;
});

function canSpin(actor, skill, ability) {
    let item = actor && feature(actor, "fancyGunplay");
    return !!item && !!skills[skill] && skills[skill] === ability && held(actor) && faces(actor) > 1 &&
        (!turn() || item.flags[cpr].spinTurn !== turn());
}

function spinEligible(message) {
    let actor = message?.speaker && ChatMessage.implementation.getSpeakerActor(message.speaker);
    let skill = message?.flags?.dnd5e?.roll?.skillId;
    let raw = message?.rolls?.[0];
    let roll = typeof raw === "string" ? JSON.parse(raw) : raw;
    return canSpin(actor, skill, roll?.options?.mmmGunSpinningAbility ?? roll?.data?.abilityId ?? actor?.system.skills[skill]?.ability);
}

async function spin({actor, args}) {
    let {macroPass, roll} = args[0];
    let skill = macroPass.split(".").at(-1);
    let ability = roll.options.mmmGunSpinningAbility ?? roll.data.abilityId ?? actor.system.skills[skill]?.ability;
    if (!canSpin(actor, skill, ability) || !claim(roll, "gunSpinning")) return "0";
    let key = turn();
    if (key) await feature(actor, "fancyGunplay").setFlag(cpr, "spinTurn", key);
    return "1d" + faces(actor) + "[Gun Spinning]";
}

function reloads(actor) {
    return actor.items.filter(item => item.type === "weapon" && item.system.equipped && item.system.properties.has("rel"))
        .flatMap(item => [...item.system.activities].filter(activity => /\breload\b/i.test(activity.name)));
}

async function reload({workflow}) {
    let {actor} = workflow;
    if (workflow.aborted || !ownTurn(actor) || !claim(workflow, "speedLoader")) return;
    let list = reloads(actor);
    if (!list.length) {
        ui.notifications.info("Speed Loader lets you reload manually. No equipped Reload weapon has a Reload activity.");
        return;
    }
    let valid = () => !workflow.aborted && ownTurn(actor) && !!feature(actor, "fancyGunplay");
    let choice = list.length === 1 ? list[0].uuid : await buttons(promptSession(actor, valid), "Speed Loader",
        "<p>Choose a weapon to reload for free.</p>",
        [...list.map(a => [a.item.name + " · " + a.name, a.uuid, {image: a.item.img}]), ["Cancel", "cancel"]],
        {reaction: {feature: "fancyGunplay", stage: "reload", img: workflow.item.img}});
    let activity = reloads(actor).find(a => a.uuid === choice);
    if (!activity || !valid()) return;
    await chrisPremades.utils.workflowUtils.syntheticActivityRoll(activity, [], {
        consumeUsage: true, consumeResources: true, options: {workflowOptions: {notBonusAction: true, notReaction: true}}
    });
}

Hooks.once("ready", () => {
    CONFIG.MachinationsGunslinger = {canRicochet, canGraze, reroll, rollGrazingShot, spinEligible, spin, rangedAttack};
    registerOptionalFilter(filterManeuvers);
});

registerItemMacros({identifier: "fancyGunplay", name: "Fancy Gunplay", version: "1.0",
    midi: {item: [{pass: "rollFinished", priority: 50, macro: reload}]}});
