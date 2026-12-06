import {isHealingShot} from "./items/uncommon/shared/healing-arrow.mjs";

const moduleId = "motos-meticulous-machinations";
const prefix = "flags.midi-qol.optional.mmmTacticalMaster";
const choice = "mmmTacticalMasterChoice";
const masteries = new Set(["push", "sap", "slow"]);

function eligible(mastery, workflow) {
    if (!masteries.has(mastery) || !workflow || workflow.aborted || workflow.isFumble ||
        !["mwak", "rwak"].includes(workflow.activity?.actionType) || isHealingShot(workflow)) return false;
    const {actor, item, attackRoll} = workflow;
    const target = workflow.targets?.first();
    const options = attackRoll?.options;
    const baseWeapon = item?.system?.type?.baseItem;
    if (item?.type !== "weapon" || !actor || actor.type === "npc" || !options?.mastery ||
        options[choice] || options.mastery === mastery || !baseWeapon ||
        !actor.system.traits?.weaponProf?.mastery?.value?.has(baseWeapon) ||
        !target?.actor || !workflow.hitTargets?.has(target)) return false;
    const {actorUtils, genericUtils} = chrisPremades.utils;
    if (genericUtils.getCPRSetting("weaponMastery") === 2) return false;
    return mastery !== "push" || actorUtils.getSize(target.actor, false) <= 3;
}

async function updateChatMastery(workflow, attackRoll) {
    const card = workflow.chatCard;
    if (!card?.rolls?.[0]?.validD20Roll || !workflow.performThrottledUpdate) return;
    await workflow.performThrottledUpdate(card, {rolls: [attackRoll, ...card.rolls.slice(1)]});
}

function choose({workflow, args}) {
    const argument = args?.[0];
    const mastery = argument?.macroPass?.startsWith(prefix) &&
        argument.macroPass.slice(prefix.length).split(".")[0];
    if (!eligible(mastery, workflow)) return argument?.roll;

    const {attackRoll} = workflow;
    attackRoll.options.mastery = mastery;
    attackRoll.options[choice] = mastery;
    // The setter serializes the selected mastery for CPR and for Midi's card reconstruction.
    workflow.attackRoll = attackRoll;
    void updateChatMastery(workflow, attackRoll).catch(error =>
        console.warn("Machinations could not update Tactical Master on the attack card", error));
    return argument.roll;
}

function filterChoices(wrapped, ...args) {
    if (this.data?.targetObject?.attackRoll?.options?.[choice]) {
        // Midi can reinsert unseen options after a different bonus is picked. Leave only the unrelated choices each time.
        this.data.flags = this.data.flags.filter(flag => !flag.startsWith(prefix));
    }
    return wrapped(...args);
}

Hooks.once("ready", () => {
    CONFIG.MachinationsTacticalMaster = {eligible, choose};
    if (globalThis.libWrapper && MidiQOL.apps?.RollModifyDialog) {
        libWrapper.register(moduleId, "MidiQOL.apps.RollModifyDialog.prototype._prepareContext", filterChoices, "WRAPPER");
    }
});
