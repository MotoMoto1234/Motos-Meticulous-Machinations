import {prepareUncommonTrigger, resolveUncommonTrigger} from "../../uncommon-consumables.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {
    actionType,
    area,
    change,
    effect,
    grantAction,
    makeFeature,
    remove,
    state,
    utils
} from "../../uncommon-consumables.mjs";

async function extendedBenefitsPumpkin(w, p) {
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
        let useNative = true;
        let parent = useNative
            ? await effect(actor, item, item.name, duration, {flags: {uncommonKind: mode}})
            : await makeFeature(actor, item, duration, feature, mode, {activity: actionType(activation)});

        if (parent)
            await grantAction(
                actor,
                item,
                parent,
                feature,
                {...actionType("special"), ...area("cone", 15)},
                null,
                mode
            );
    }
}

export {extendedBenefitsPumpkin};

export async function resolvePumpkin(w, parent) {
    for (let sceneActor of game.actors)
        for (let e of sceneActor.effects.filter((e) => state(e).pumpkinParent === parent.uuid)) await remove(e);
    for (let t of w.targets) {
        let e = await effect(t.actor, w.item, "Illuminated by Pumpkin Guard", 6, {
            changes: [change("flags.midi-qol.grants.advantage.attack.all", 1)],
            flags: {pumpkinParent: parent.uuid}
        });
        if (e) await utils().effectUtils.addDependent(parent, [e]);
    }
}

export let pumpkinActivities = {rollFinished: extendedBenefitsPumpkin};

registerItemMacros({
    identifier: "mmmUncommonPumpkinPatchGuard",
    name: "Pumpkin Patch Guard",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareUncommonTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveUncommonTrigger}
        ]
    }
});
