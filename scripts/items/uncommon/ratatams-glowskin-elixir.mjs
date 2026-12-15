import {itemUse, failed, area, actionType, saveData} from "../../lib/utilities/activity.mjs?mmm=e2c636f045d744196ea5";
import {state, change, update, remove, timedEffect as effect} from "../../lib/utilities/effect.mjs?mmm=e2c636f045d744196ea5";
import {lightEffect, restoreLights} from "../../lib/utilities/token.mjs?mmm=e2c636f045d744196ea5";
import {grantAction, makeFeature, grantedAction, grantedActivity, moduleId as mod} from "../../lib/utilities/item.mjs?mmm=e2c636f045d744196ea5";
import {registerItemMacros, registerEffectEnd} from "../shared/register-item-macros.mjs?mmm=e2c636f045d744196ea5";

async function extendedBenefitsGlowskin(w, p) {
    let {item} = p;
    let actor = p.target ?? w.actor;
    let parent = await makeFeature(actor, item, 28800, "Intensify or Dim Glow", "glowskin", actionType("bonus"), "mmmGrantGlowskin");

    if (parent) {
        let light = await lightEffect(actor, item, "Glowskin Light", null, 0, 10, lightCleanup);
        if (light) await chrisPremades.utils.effectUtils.addDependent(parent, [light]);
        await grantAction(
            actor,
            item,
            parent,
            "Release Blinding Flare",
            {type: "save", ...area("sphere", 30), save: saveData("con", 16)},
            "mmmUseGlowskin"
        );
    }
}

async function useGlowskinGrant(w, parent) {
    let actor = w.actor;

    let old = actor.effects.find(
        (e) => (e.origin === parent.origin || e.origin === parent.uuid) && e.flags?.["chris-premades"]?.macros?.effect?.includes("mmmEndGlowskinLight")
    );
    let intensified = state(parent).intensified ?? false;
    if (old) await remove(old);
    let light = await lightEffect(
        actor,
        parent,
        "Glowskin Light",
        null,
        intensified ? 0 : 10,
        intensified ? 10 : 20,
        lightCleanup
    );
    if (light) {
        await chrisPremades.utils.effectUtils.addDependent(parent, [light]);
        await update(parent, {["flags." + mod + ".intensified"]: !intensified});
    }
}

async function applyFlare(w) {
    for (let t of failed(w)) {
        if (t.actor.uuid === w.actor.uuid) continue;
        await effect(t.actor, w.item, "Glowskin Flare", 60, {
            statuses: ["blinded"],
            changes: [
                change(
                    "flags.midi-qol.OverTime",
                    "turn=end,rollType=save,saveAbility=con,saveDC=16,saveRemove=true,label=Glowskin Flare",
                    0
                )
            ]
        });
    }
}

registerItemMacros({
    identifier: "mmmUncommonRatatamsGlowskinElixir",
    name: "Ratatam's Glowskin Elixir",
    midi: {
        item: itemUse({rollFinished: extendedBenefitsGlowskin})
    }
});

registerItemMacros({
    identifier: "mmmGrantGlowskin",
    name: "Intensify or Dim Glow",
    midi: {item: [{pass: "preItemRoll", priority: 50, macro: grantedAction(useGlowskinGrant)}]}
});

registerItemMacros({
    identifier: "mmmUseGlowskin",
    name: "Release Blinding Flare",
    midi: {item: grantedActivity({finish: applyFlare, consume: true})}
});

let lightCleanup = registerEffectEnd("mmmEndGlowskinLight", "Ratatam's Glowskin Elixir", e => restoreLights(state(e).commonEffect.lights, update));
