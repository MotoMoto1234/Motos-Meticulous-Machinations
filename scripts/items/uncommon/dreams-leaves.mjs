import {prepareUncommonTrigger, resolveUncommonTrigger} from "../../uncommon-consumables.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {
    actionType,
    change,
    effect,
    grantAction,
    remove,
    state,
    suppressUntilRest,
    update,
    warn
} from "../../uncommon-consumables.mjs";

async function extendedBenefitsDreams(w, p) {
    let {item} = p,
        actor = p.target ?? w.actor;

    let prior = actor.effects.find((e) => state(e).uncommonKind === "dreamAddiction");
    if (prior) {
        await update(prior, {"duration.startTime": game.time.worldTime});
        await suppressUntilRest(actor, item, prior);
    }
    await effect(actor, item, "Dreams Leaves Trance", 3600, {
        statuses: ["unconscious"],
        expires: ["isDamaged"],
        flags: {uncommonKind: "dreamTrance", finish: game.time.worldTime + 3600}
    });
}

export {extendedBenefitsDreams};

export async function useDreamReactionGrant(w, parent) {
    let actor = w.actor;

    if (MidiQOL.hasUsedReaction(actor)) return warn("The reaction has already been used.");
    await MidiQOL.setReactionUsed(actor);
    await remove(parent);
    await effect(actor, w.item, "Dreams Leaves Addiction", 2592000, {
        changes: [change("flags.midi-qol.disadvantage.ability.save.all", 1)],
        flags: {uncommonKind: "dreamAddiction"}
    });
    ui.notifications.info("Reroll the D20 Test and use the new result.");
}

export async function awakenDreamer(e, actor) {
    let parent = await effect(actor, e, "Foresight from Dreams Leaves", null, {expires: ["longRest"]});
    if (parent) await grantAction(actor, e, parent, "Reroll D20 Test", actionType("reaction"), "dreamReaction");
}

export let dreamsActivities = {rollFinished: extendedBenefitsDreams};

registerItemMacros({
    identifier: "mmmUncommonDreamsLeaves",
    name: "Dreams Leaves",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareUncommonTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveUncommonTrigger}
        ]
    }
});
