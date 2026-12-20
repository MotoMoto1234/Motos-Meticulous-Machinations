let choices = ["mmmCarefulSpellTargets", "mmmDistantSpell", "mmmExtendedSpell", "mmmHeightenedSpell", "mmmQuickenedSpell", "mmmSubtleSpell", "mmmTransmutedSpell", "mmmTwinnedSpell"];
let refunded = new WeakSet();

export function canChooseMetamagic(workflow, choice, {alreadySelected = false} = {}) {
    let options = workflow.workflowOptions;
    if (options[choice] && !alreadySelected) return false;
    return choices.filter(key => key !== choice && options[key]).length < metamagicLimit(workflow);
}

export function metamagicLimit(workflow) {
    let actor = workflow.actor;
    let feats = actor?.itemTypes?.feat ?? [];
    if (!feats.some(item => item.system.identifier === "sorcery-incarnate")) return 1;
    return actor.appliedEffects.some(effect => isInnateSorcery(actor, effect)) ? 2 : 1;
}

export function isInnateSorcery(actor, effect) {
    return actor.itemTypes.feat.some(item => item.system.identifier === "innate-sorcery" &&
        (effect.parent === item || effect.origin === item.uuid || effect.origin?.startsWith(item.uuid + ".") ||
            (effect.name === item.name && !effect.origin)));
}

export function remainingMetamagic(workflow) {
    return metamagicLimit(workflow) - choices.filter(key => workflow.workflowOptions[key]).length;
}

export function reservedDistantPoint(workflow) {
    let options = workflow.workflowOptions;
    return options.mmmDistantSpell && !options.mmmDistantSpellPaid ? 1 : 0;
}

export function addMetamagicCost(updates, pool, amount, reserve) {
    let update = updates.item.find(entry => entry._id === pool.id);
    let spent = foundry.utils.getProperty(update ?? {}, "system.uses.spent") ?? update?.["system.uses.spent"] ?? pool.system.uses.spent;
    if (updates.delete.includes(pool.id) || spent + amount + reserve > pool.system.uses.max) return false;
    if (!update) updates.item.push({_id: pool.id, "system.uses.spent": spent + amount});
    else if (update.system?.uses) update.system.uses.spent = spent + amount;
    else update["system.uses.spent"] = spent + amount;
    return true;
}

export async function refundRejectedCast(activity, message, previous) {
    let receipt = message.data?.flags?.dnd5e?.use?.consumed;
    if (!receipt || receipt === previous || refunded.has(receipt)) return;
    refunded.add(receipt);
    await activity.refund(receipt);
}
