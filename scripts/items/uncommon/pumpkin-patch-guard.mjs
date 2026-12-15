import {itemUse, area, actionType} from "../../lib/utilities/activity.mjs?mmm=e2c636f045d744196ea5";
import {state, change, remove, timedEffect as effect} from "../../lib/utilities/effect.mjs?mmm=e2c636f045d744196ea5";
import {grantAction, grantedActivity} from "../../lib/utilities/item.mjs?mmm=e2c636f045d744196ea5";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=e2c636f045d744196ea5";

async function extendedBenefitsPumpkin(w, p) {
    let {item} = p;
    let actor = p.target ?? w.actor;
    let parent = await effect(actor, item, item.name, 60, {flags: {uncommonKind: "pumpkin"}});

    if (parent)
        await grantAction(
            actor,
            item,
            parent,
            "Illuminate Creatures in Cone",
            {...actionType("special"), ...area("cone", 15)},
            "mmmUsePumpkin"
        );
}

async function resolvePumpkin(w, parent) {
    for (let sceneActor of game.actors)
        for (let e of sceneActor.effects.filter((e) => state(e).pumpkinParent === parent.uuid)) await remove(e);
    for (let t of w.targets) {
        let e = await effect(t.actor, w.item, "Illuminated by Pumpkin Guard", 6, {
            changes: [change("flags.midi-qol.grants.advantage.attack.all", 1)],
            flags: {pumpkinParent: parent.uuid}
        });
        if (e) await chrisPremades.utils.effectUtils.addDependent(parent, [e]);
    }
}

registerItemMacros({
    identifier: "mmmUncommonPumpkinPatchGuard",
    name: "Pumpkin Patch Guard",
    midi: {
        item: itemUse({rollFinished: extendedBenefitsPumpkin})
    }
});

registerItemMacros({
    identifier: "mmmUsePumpkin",
    name: "Illuminate Creatures in Cone",
    midi: {item: grantedActivity({finish: resolvePumpkin})}
});
