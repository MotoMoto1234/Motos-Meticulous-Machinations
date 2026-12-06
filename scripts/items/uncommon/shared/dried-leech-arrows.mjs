import {active, embedded, granted, mod, remove, roll, state, update, utils} from "../../../uncommon-consumables.mjs";

async function applyLeechHit(w, ammo, t, actor) {
    let e = await utils().effectUtils.createEffect(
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
                    embeddedMacros: [
                        embedded("combat", "turnStart", "leech", "trigger.entity"),
                        embedded("death", "dead", "leech", "trigger.entity, true")
                    ]
                }
            }
        },
        {animate: false}
    );
    if (e) await granted(actor, ammo, e, "Detach Leech", "detach");
}

let leechPending = new WeakSet();

let leechApplications = new WeakMap();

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
        let options = {};
        leechApplications.set(options, 0);
        await actor.applyDamage(parts, options);
        if (!actor.effects.has(e.id)) return;
        let damage = leechApplications.get(options),
            dealt = (state(e).dealt ?? 0) + damage;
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

export {applyLeechHit, leech, leechApplications};

export async function useDetachGrant(parent) {
    await remove(parent);
}

export let leechAmmunition = {ranged: true, creature: true, postRollFinished: applyLeechHit};
