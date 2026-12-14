import {registerRequest, requestUser} from "../../lib/utilities/user-requests.mjs?mmm=24370fded662eafe645f";
import {qualifiedDamageTotal, reduceCalculatedDamage} from "../../lib/utilities/damage.mjs?mmm=24370fded662eafe645f";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";

let moduleId = "motos-meticulous-machinations";
let queues = new WeakMap();
let hits = new WeakMap();

function available(effect) {
    return effect?.active && (effect.duration.remaining == null || effect.duration.remaining > 0) &&
        effect.flags[moduleId]?.meadRemaining > 0;
}

function spend(_sender, {effectUuid, amount}) {
    let effect = fromUuidSync(effectUuid);
    if (!effect?.parent?.appliedEffects?.includes(effect) || !available(effect) ||
        !Number.isSafeInteger(amount) || amount < 1) return 0;
    let queue = queues.get(effect);
    if (!queue) {
        queue = new foundry.utils.Semaphore(1);
        queues.set(effect, queue);
    }
    return queue.add(async () => {
        if (!available(effect) || effect.parent?.effects.get(effect.id) !== effect) return 0;
        let left = effect.flags[moduleId].meadRemaining;
        let blocked = Math.min(left, amount);
        if (blocked === left) await chrisPremades.utils.genericUtils.remove(effect);
        else await chrisPremades.utils.genericUtils.update(effect, {["flags." + moduleId + ".meadRemaining"]: left - blocked});
        return blocked;
    });
}

registerRequest("spendBerserkersMead", spend);

function reserve(effect, amount) {
    let data = {effectUuid: effect.uuid, amount};
    let gm = game.users.activeGM;
    return gm && !gm.isSelf ? requestUser(gm.id, "spendBerserkersMead", data) : spend(game.user, data);
}

async function protect({workflow, trigger, ditem: row}) {
    if (workflow.aborted || !row?.wasHit) return;
    if (hits.has(row)) return hits.get(row);
    let effect = trigger.entity;
    if (!available(effect)) return;
    let amount = Math.floor(qualifiedDamageTotal(row.damageDetail));
    if (!amount) return;
    let task = Promise.resolve(reserve(effect, amount)).then(blocked => {
        if (blocked) reduceCalculatedDamage(trigger.token.actor, row, blocked, "Berserker's Mead");
    });
    hits.set(row, task);
    try {
        await task;
    } catch (error) {
        hits.delete(row);
        throw error;
    }
}

registerItemMacros({identifier: "mmmRareBerserkersMeadEffect", name: "Berserker's Mead",
    midi: {actor: [{pass: "targetApplyDamage", priority: 250, macro: protect}]}});
