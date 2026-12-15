import {roll} from "../../../lib/utilities/activity.mjs?mmm=809d70322e7e450942f5";
import {applyTrackedDamage} from "../../../lib/utilities/damage.mjs?mmm=809d70322e7e450942f5";
import {state, active, update, remove} from "../../../lib/utilities/effect.mjs?mmm=809d70322e7e450942f5";
import {grantAction, grantedAction, moduleId as mod} from "../../../lib/utilities/item.mjs?mmm=809d70322e7e450942f5";
import {registerItemMacros} from "../../shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";

async function applyLeechHit(w, ammo, t, actor) {
    let e = await chrisPremades.utils.effectUtils.createEffect(
        actor,
        {
            name: "Attached Dried Leech",
            img: ammo.img,
            origin: ammo.uuid,
            transfer: false,
            flags: {
                dae: {stackable: "multi"},
                [mod]: {uncommonKind: "leech", dealt: 0},
                ["chris-premades"]: {
                    macros: {combat: ["mmmAttachedLeech"], death: ["mmmAttachedLeech"]}
                }
            }
        },
        {animate: false}
    );
    if (e) await grantAction(actor, ammo, e, "Detach Leech", {}, "mmmGrantDetach");
}

let leechPending = new WeakSet();

function dead(actor) {
    return (
        actor.statuses?.has("dead") ||
        (actor.system.attributes.hp.value === 0 && actor.system.attributes.death?.failure >= 3)
    );
}

async function leech(e, died = false) {
    if (!e.parent?.effects.has(e.id) || !active(e, e.parent)) return;
    for (let attached of e.parent.effects.filter(
        (other) => active(other, e.parent) && state(other).uncommonKind === "leech"
    )) {
        if (died || dead(e.parent)) await remove(attached);
        else await bite(attached);
    }
}

async function bite(e) {
    if (leechPending.has(e) || !e.parent.effects.has(e.id)) return;
    let combat = game.combat;
    let turn = combat?.started ? [combat.id, combat.round, combat.turn].join(".") : null;
    if (turn && state(e).lastBite === turn) return;
    leechPending.add(e);
    try {
        let actor = e.parent;
        let raw = await roll("1d4", e.name, actor),
            parts = [{type: "piercing", value: raw}];
        let damage = await applyTrackedDamage(actor, parts);
        if (!actor.effects.has(e.id)) return;
        let dealt = (state(e).dealt ?? 0) + damage;
        if (dealt >= 10 || dead(actor)) await remove(e);
        else if (damage || turn)
            await update(e, {
                ["flags." + mod + ".dealt"]: dealt,
                ...(turn ? {["flags." + mod + ".lastBite"]: turn} : {})
            });
    } finally {
        leechPending.delete(e);
    }
}

async function useDetachGrant(w, parent) {
    await remove(parent);
}

export let leechAmmunition = {ranged: true, creature: true, postRollFinished: applyLeechHit};

registerItemMacros({
    identifier: "mmmAttachedLeech",
    name: "Attached Dried Leech",
    combat: [{pass: "turnStart", priority: 50, macro: ({trigger}) => leech(trigger.entity)}],
    death: [{pass: "dead", priority: 50, macro: ({trigger}) => leech(trigger.entity, true)}]
});

registerItemMacros({
    identifier: "mmmGrantDetach",
    name: "Detach Leech",
    midi: {item: [{pass: "preItemRoll", priority: 50, macro: grantedAction(useDetachGrant)}]}
});
