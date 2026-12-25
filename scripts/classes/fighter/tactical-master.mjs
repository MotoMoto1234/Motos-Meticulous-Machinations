import {isHealingShot} from "../../items/uncommon/shared/healing-arrow.mjs?mmm=4f20b322f76d35425579";
import {registerOptionalFilter} from "../../lib/utilities/optional-choices.mjs?mmm=4f20b322f76d35425579";

let prefix = "flags.midi-qol.optional.mmmTacticalMaster";
let choice = "mmmTacticalMasterChoice";
let masteries = new Set(["push", "sap", "slow"]);

function eligible(mastery, workflow) {
    if (!masteries.has(mastery) || !workflow || workflow.aborted || workflow.isFumble ||
        !["mwak", "rwak"].includes(workflow.activity?.actionType) || isHealingShot(workflow)) return false;
    let {actor, item, attackRoll} = workflow;
    let target = workflow.targets?.first();
    let options = attackRoll?.options;
    let baseWeapon = item?.system?.type?.baseItem;
    if (item?.type !== "weapon" || !actor || actor.type === "npc" || !options?.mastery ||
        options[choice] || options.mmmScatterUsed || options.mastery === mastery || !baseWeapon ||
        !actor.system.traits?.weaponProf?.mastery?.value?.has(baseWeapon) ||
        !target?.actor || !workflow.hitTargets?.has(target)) return false;
    if (options.mmmBrutalCritical && workflow.isCritical && !workflow.attackRollModifierTracker.critical.isForced) return false;
    let {actorUtils, genericUtils} = chrisPremades.utils;
    let mode = genericUtils.getCPRSetting("weaponMastery");
    if (mode !== 1 && mode !== 3) return false;
    return mastery !== "push" || actorUtils.getSize(target.actor, false) <= 3;
}

async function updateChatMastery(workflow, attackRoll) {
    let card = workflow.chatCard;
    if (!card?.rolls?.[0]?.validD20Roll || !workflow.performThrottledUpdate) return;
    await workflow.performThrottledUpdate(card, {rolls: [attackRoll, ...card.rolls.slice(1)]});
}

function choose({workflow, args}) {
    let argument = args?.[0];
    let mastery = argument?.macroPass?.startsWith(prefix) &&
        argument.macroPass.slice(prefix.length).split(".")[0];
    if (!eligible(mastery, workflow)) return argument?.roll;

    let {attackRoll} = workflow;
    attackRoll.options.mastery = mastery;
    attackRoll.options[choice] = mastery;
    workflow.attackRoll = attackRoll;
    void updateChatMastery(workflow, attackRoll).catch(error =>
        console.warn("Machinations could not update Tactical Master on the attack card", error));
    return argument.roll;
}

function filterChoices(data) {
    if (data?.targetObject?.attackRoll?.options?.[choice]) {
        data.flags = data.flags.filter(flag => !flag.startsWith(prefix));
    }
}

Hooks.once("ready", () => {
    CONFIG.MachinationsTacticalMaster = {eligible, choose};
    registerOptionalFilter(filterChoices);
});
