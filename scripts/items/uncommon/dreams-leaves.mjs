import {itemUse, actionType, warn} from "../../lib/utilities/activity.mjs?mmm=24370fded662eafe645f";
import {state, change, update, remove, resumeSuppressed, restoreAddiction, suppressUntilRest, timedEffect as effect} from "../../lib/utilities/effect.mjs?mmm=24370fded662eafe645f";
import {grantAction, grantedAction} from "../../lib/utilities/item.mjs?mmm=24370fded662eafe645f";
import {registerItemMacros, registerEffectEnd} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";

async function extendedBenefitsDreams(w, p) {
    let {item} = p,
        actor = p.target ?? w.actor;

    let prior = actor.effects.find((e) => state(e).uncommonKind === "dreamAddiction");
    if (prior) {
        await update(prior, {"duration.startTime": game.time.worldTime});
        await suppressUntilRest(actor, item, prior, {...resume, ...addictionMacros});
    }
    await effect(actor, item, "Dreams Leaves Trance", 3600, {
        statuses: ["unconscious"],
        expires: ["isDamaged"],
        macros: cleanup, flags: {uncommonKind: "dreamTrance", finish: game.time.worldTime + 3600}
    });
}

async function useDreamReactionGrant(w, parent) {
    let actor = w.actor;

    if (MidiQOL.hasUsedReaction(actor)) return warn("The reaction has already been used.");
    await MidiQOL.setReactionUsed(actor);
    await remove(parent);
    await effect(actor, w.item, "Dreams Leaves Addiction", 2592000, {
        changes: [change("flags.midi-qol.disadvantage.ability.save.all", 1)],
        macros: addictionMacros, flags: {uncommonKind: "dreamAddiction"}
    });
    ui.notifications.info("Reroll the D20 Test and use the new result.");
}

async function awakenDreamer(e, actor) {
    let parent = await effect(actor, e, "Foresight from Dreams Leaves", null, {expires: ["longRest"]});
    if (parent) await grantAction(actor, e, parent, "Reroll D20 Test", {
        ...actionType("reaction"), useConditionText: "false"
    }, "mmmGrantDreamReaction");
}

registerItemMacros({
    identifier: "mmmUncommonDreamsLeaves",
    name: "Dreams Leaves",
    midi: {
        item: itemUse({rollFinished: extendedBenefitsDreams})
    }
});

registerItemMacros({
    identifier: "mmmGrantDreamReaction",
    name: "Reroll D20 Test",
    midi: {item: [{pass: "preItemRoll", priority: 50, macro: grantedAction(useDreamReactionGrant)}]}
});

let cleanup = registerEffectEnd("mmmEndDreamTrance", "Dreams Leaves", e => {
    if (game.time.worldTime >= state(e).finish) return awakenDreamer(e, e.parent);
});

registerItemMacros({
    identifier: "mmmDreamAddiction",
    name: "Dream Addiction",
    midi: {actor: [{pass: "targetRollFinished", priority: 50, macro: restoreAddiction}]}
});

let resume = registerEffectEnd("mmmEndDreamSuppression", "Dreams Leaves", resumeSuppressed);

let addictionMacros = {midi: {actor: ["mmmDreamAddiction"]}};
