import {registerMedkitRule} from "../../lib/utilities/medkit.mjs?mmm=809d70322e7e450942f5";
import {chat, owned, warn} from "../../lib/utilities/activity.mjs?mmm=809d70322e7e450942f5";
import {linkedSummons, openSummon, withinReach} from "../../lib/utilities/token.mjs?mmm=809d70322e7e450942f5";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";

import {remove, state, update} from "../../lib/utilities/effect.mjs?mmm=809d70322e7e450942f5";
import {moduleId as mod} from "../../lib/utilities/item.mjs?mmm=809d70322e7e450942f5";

export function prepareVox(r, config, a) {
    if (r.actorName === "Vox Seeker") {
        config.tokenUpdates["flags." + mod + ".clockworkItem"] = a.item.uuid;
        config.tokenUpdates["flags." + mod + ".summonExpires"] = state(a.item).woundUntil;
    }
}

async function windSeeker(w, r, item, deployed) {
    if (!deployed && r.retainSummon && item.system.uses.spent >= 1)
        return warn("The spent device has no Vox Seeker to wind.");
    if (deployed && !withinReach(w, deployed)) return warn("Move within reach of the Vox Seeker to wind it.");
    let until = Math.max(game.time.worldTime, state(item).woundUntil ?? 0);
    await item.setFlag(mod, "woundUntil", Math.min(game.time.worldTime + 600, until + 60));
    if (deployed) await update(deployed, {["flags." + mod + ".summonExpires"]: state(item).woundUntil});
    if (deployed && state(deployed).unwoundEffect) {
        let inactive = deployed.actor.effects.get(state(deployed).unwoundEffect);
        if (inactive) await remove(inactive);
        await update(deployed, {["flags." + mod + ".-=unwoundEffect"]: null});
    }
    await chat(w, "Wound for " + Math.ceil((state(item).woundUntil - game.time.worldTime) / 60) + " minutes.");
    return true;
}

async function prepareSummon({workflow}) {
    let item = owned(workflow);
    if (!item || workflow.aborted) return true;
    if (workflow.activity.name === "Open Summon") return openSummon(workflow, item);
    let deployed = linkedSummons(item)[0];
    if (workflow.activity.name === "Wind for One Minute") return windSeeker(workflow, state(item).companion, item, deployed);
    if (!(state(item).woundUntil > game.time.worldTime)) return warn("Wind the device first.");
    if (!workflow.activity.canSummon || item.system.uses.spent >= Number(item.system.uses.max)) return warn("The summon needs an available use and permission to place its token.");
    if (item.flags["motos-meticulous-machinations"]?.placedSummon || deployed) return warn("The creature is already deployed.");
}

registerItemMacros({
    identifier: "mmmCommonVoxSeeker",
    name: "Vox Seeker",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareSummon}
    ]}
});

registerMedkitRule("voxSeeker", ["woundUntil"]);

export async function unwindSeeker(token) {
    let actor = token.actor;
    let inactive = actor.effects.find(effect => !effect.disabled && state(effect).commonEffect?.kind === "unwoundVox");
    inactive ??= await chrisPremades.utils.effectUtils.createEffect(actor, {
        name: "Vox Seeker · Unwound",
        img: actor.img,
        origin: token.uuid,
        transfer: false,
        statuses: ["incapacitated"],
        changes: ["walk", "climb"].map(speed => ({
            key: "system.attributes.movement." + speed, mode: 5, value: "0", priority: 20
        })),
        flags: {[mod]: {commonEffect: {kind: "unwoundVox"}}, dae: {stackable: "noneName"}}
    }, {animate: false});
    if (inactive) await update(token, {
        ["flags." + mod + ".unwoundEffect"]: inactive.id,
        ["flags." + mod + ".summonExpires"]: 0
    });
}
