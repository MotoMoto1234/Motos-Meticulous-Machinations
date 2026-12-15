import {registerMedkitRule, keepSummonProfiles} from "../../lib/utilities/medkit.mjs?mmm=809d70322e7e450942f5";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";
import {moduleId} from "../../lib/utilities/item.mjs?mmm=809d70322e7e450942f5";
import {owned, pick, warn} from "../../lib/utilities/activity.mjs?mmm=809d70322e7e450942f5";
import {dismissSummon, linkedSummons, openSummon} from "../../lib/utilities/token.mjs?mmm=809d70322e7e450942f5";

Hooks.on("updateItem", async (item, changes) => {
    if (game.user.id !== game.users.activeGM?.id || !item.flags[moduleId]?.companion?.ink ||
        changes.system?.attuned !== false || item.flags[moduleId].inkLost) return;
    await chrisPremades.utils.genericUtils.update(item, {
        ["flags." + moduleId + ".boundUncommon"]: false,
        ["flags." + moduleId + ".inkLost"]: true,
        "system.uses.spent": 1
    });
    for (let token of linkedSummons(item)) await chrisPremades.utils.genericUtils.remove(token);
});

async function bindTattoo(workflow, item, maximumCR) {
    let pack = game.packs.get(chrisPremades.utils.genericUtils.getCPRSetting("monsterCompendium"));
    if (!pack?.visible || pack.documentName !== "Actor") return warn("Choose an accessible CPR Monster Compendium.");
    let eligible = actor => actor?.type === "npc" && actor.system?.details?.cr != null &&
        Number.isFinite(Number(actor.system.details.cr)) && Number(actor.system.details.cr) <= maximumCR;
    let entries = (await pack.getIndex({fields: ["system.details.cr"]})).filter(eligible)
        .sort((a, b) => a.name.localeCompare(b.name));
    if (!entries.length) return warn("No accessible creatures of CR " + maximumCR + " or lower in " + pack.title + ".");
    let key = await pick(workflow, "Choose the tattoo creature.", entries.map(entry => [entry.name, entry._id]));
    if (!entries.some(entry => entry._id === key)) return true;
    let creature = await pack.getDocument(key);
    if (workflow.aborted || owned(workflow) !== item || !item.system.attuned || item.flags[moduleId].inkLost ||
        item.flags[moduleId].boundUncommon || !eligible(creature)) return true;
    let activity = item.system.activities.find(a => a.type === "summon");
    await item.update({
        ["flags." + moduleId + ".boundUncommon"]: true,
        ["system.activities." + activity.id + ".profiles"]: [{_id: foundry.utils.randomID(), name: creature.name, uuid: creature.uuid, count: "1"}]
    });
    return true;
}

export async function prepareTattoo({workflow}, maximumCR) {
    let item = owned(workflow);
    if (!item || workflow.aborted) return true;
    let action = workflow.activity;
    if (action.name === "Open Summon") return openSummon(workflow, item);
    if (action.name === "Dismiss Summon") return dismissSummon(workflow, item);
    let flags = item.flags[moduleId];
    if (!item.system.attuned || flags.inkLost) return warn("Attune the unspent tattoo first.");
    if (action.name === "Bind Tattoo") {
        if (flags.boundUncommon) return warn("The tattoo already has a bound creature.");
        return bindTattoo(workflow, item, maximumCR);
    }
    if (!flags.boundUncommon) return warn("Bind Tattoo before animating it.");
    if (!action.canSummon) return warn("Use a player who can create the summoned token.");
    if (flags.rechargeAt > game.time.worldTime) return warn("Three days must pass between animations.");
    if (linkedSummons(item).length) return warn("The tattoo's creature is already present.");
    let profile = action.profiles[0];
    let creature = profile?.uuid && await fromUuid(profile.uuid);
    if (!creature || creature.visible === false) return warn("The tattoo’s bound creature is unavailable.");
    if (item.system.uses.spent || flags.placedSummon) {
        await item.update({"system.uses.spent": 0, ["flags." + moduleId + ".-=placedSummon"]: null});
        if (workflow.item !== item) workflow.item.updateSource({"system.uses.spent": 0});
    }
}

registerItemMacros({
    identifier: "mmmUncommonAnimatedInks",
    name: "Animated Inks (Uncommon)",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: context => prepareTattoo(context, 1)}
    ]}
});

for (let identifier of ["animatedInksUncommon", "animatedInksRare"]) {
    registerMedkitRule(identifier, ["boundUncommon", "inkLost", "rechargeAt"], (item, changes, state) => {
        if (state.boundUncommon) keepSummonProfiles(item, changes);
    });
}
