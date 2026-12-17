import {registerMedkitRule, keepSummonProfiles} from "../../lib/utilities/medkit.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {moduleId} from "../../lib/utilities/item.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {owned, pick, warn} from "../../lib/utilities/activity.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {dismissSummon, linkedSummons, openSummon} from "../../lib/utilities/token.mjs?mmm=fcf2b8787cae4e4d8ac9";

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

async function bindTattoo(workflow, item, maximumCR, choose) {
    let configuredPack = () => game.packs.get(chrisPremades.utils.genericUtils.getCPRSetting("monsterCompendium"));
    let pack = configuredPack();
    if (!pack?.visible || pack.documentName !== "Actor") return warn("Choose an accessible CPR Monster Compendium.");
    let eligible = actor => {
        let cr = actor?.system?.details?.cr;
        return actor?.type === "npc" && cr != null && cr !== "" && Number(cr) >= 0 && Number(cr) <= maximumCR;
    };
    let entries = (await pack.getIndex({fields: ["system.details.cr"]})).filter(eligible)
        .sort((a, b) => a.name.localeCompare(b.name));
    if (!entries.length) return warn("No accessible creatures of CR " + maximumCR + " or lower in " + pack.title + ".");
    let key = choose ? await choose(entries) : await pick(workflow, "Choose the tattoo creature.", entries.map(entry => [entry.name, entry._id]));
    if (!entries.some(entry => entry._id === key)) return true;
    if (pack !== configuredPack() || !pack.visible) return warn("The CPR Monster Compendium changed. Choose the tattoo again.");
    let creature = await pack.getDocument(key);
    if (!eligible(creature) || creature.visible === false || pack !== configuredPack() || !pack.visible)
        return warn("That creature is no longer available in the CPR Monster Compendium. Choose again.");
    let ready = () => !workflow.aborted && owned(workflow) === item && item.system.attuned &&
        !item.flags[moduleId].inkLost && !item.flags[moduleId].boundUncommon;
    if (!ready()) return true;
    let activity = item.system.activities.find(a => a.type === "summon");
    let patch = {
        ["flags." + moduleId + ".boundUncommon"]: true,
        ["system.activities." + activity.id + ".profiles"]: [{_id: foundry.utils.randomID(), name: creature.name, uuid: creature.uuid, count: "1"}]
    };
    let quantity = item.system.quantity;
    if (!item.flags[moduleId].companion?.spendOnPlacement || !(quantity > 1)) {
        await item.update(patch);
        return true;
    }
    let remainder = item.toObject();
    delete remainder._id;
    remainder.system.quantity = quantity - 1;
    remainder.system.attuned = false;
    let [copy] = await chrisPremades.utils.itemUtils.createItems(item.actor, [remainder]);
    if (!copy) return true;
    if (!ready() || item.system.quantity !== quantity) {
        await copy.delete();
        return true;
    }
    let bound;
    try {
        bound = await item.update({...patch, "system.quantity": 1});
    } finally {
        if (!bound) await copy.delete();
    }
    return true;
}

export async function prepareTattoo({workflow}, maximumCR, choose) {
    let item = owned(workflow);
    if (!item || workflow.aborted) return true;
    let action = workflow.activity;
    if (action.name === "Open Summon") return openSummon(workflow, item);
    if (action.name === "Dismiss Summon") return dismissSummon(workflow, item);
    let flags = item.flags[moduleId];
    if (!item.system.attuned || flags.inkLost) return warn("Attune the unspent tattoo first.");
    if (action.name === "Bind Tattoo") {
        if (flags.boundUncommon) return warn("The tattoo already has a bound creature.");
        return bindTattoo(workflow, item, maximumCR, choose);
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

for (let identifier of ["animatedInksUncommon", "animatedInksRare", "animatedInksVeryRare"]) {
    registerMedkitRule(identifier, ["boundUncommon", "inkLost", "rechargeAt"], (item, changes, state) => {
        if (state.boundUncommon) keepSummonProfiles(item, changes);
    });
}
