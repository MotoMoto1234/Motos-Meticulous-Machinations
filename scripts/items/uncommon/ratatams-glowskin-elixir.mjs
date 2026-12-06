import {prepareUncommonTrigger, resolveUncommonTrigger} from "../../uncommon-consumables.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {
    actionType,
    area,
    change,
    effect,
    failed,
    grantAction,
    lightEffect,
    makeFeature,
    mod,
    remove,
    saveData,
    state,
    update,
    utils
} from "../../uncommon-consumables.mjs";

async function extendedBenefitsGlowskin(w, p) {
    let {item, r} = p,
        actor = p.target ?? w.actor,
        mode = r.special;
    {
        let [duration, feature, activation] = {
            dragonBreath: [60, "Exhale Dragon Breath", "special"],
            silence: [600, "Spit Ink", "bonus"],
            pumpkin: [60, "Illuminate Creatures in Cone", "special"],
            glowskin: [28800, "Intensify or Dim Glow", "bonus"],
            withdraw: [60, "Teleport after Hostile Damage", "reaction"],
            shifter: [3600, "Take 10 on Charisma Check", "special"]
        }[mode];
        let useNative = false;
        let parent = useNative
            ? await effect(actor, item, item.name, duration, {flags: {uncommonKind: mode}})
            : await makeFeature(actor, item, duration, feature, mode, {activity: actionType(activation)});

        if (parent) {
            let light = await lightEffect(actor, item, "Glowskin Light", null, 0, 10);
            if (light) await utils().effectUtils.addDependent(parent, [light]);
            await grantAction(
                actor,
                item,
                parent,
                "Release Blinding Flare",
                {type: "save", ...area("sphere", 30), save: saveData("con", 16)},
                null,
                "flare"
            );
        }
    }
}

export {extendedBenefitsGlowskin};

export async function useGlowskinGrant(w, parent) {
    let actor = w.actor;

    let old = actor.effects.find(
        (e) => (e.origin === parent.origin || e.origin === parent.uuid) && e.name === "Glowskin Light"
    );
    let intensified = state(parent).intensified ?? false;
    if (old) await remove(old);
    let light = await lightEffect(
        actor,
        parent,
        "Glowskin Light",
        null,
        intensified ? 0 : 10,
        intensified ? 10 : 20
    );
    if (light) {
        await utils().effectUtils.addDependent(parent, [light]);
        await update(parent, {["flags." + mod + ".intensified"]: !intensified});
    }
}

export async function applyFlare(w) {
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

export let glowskinActivities = {rollFinished: extendedBenefitsGlowskin};

registerItemMacros({
    identifier: "mmmUncommonRatatamsGlowskinElixir",
    name: "Ratatam's Glowskin Elixir",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareUncommonTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveUncommonTrigger}
        ]
    }
});
