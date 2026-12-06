import {prepareConsumableTrigger, resolveConsumableTrigger} from "../shared/consumable-activity.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {mark, mod, plans, remove, update, utils, warn, withinReach} from "../shared/consumable-activity.mjs";
import {linkedSummons} from "../../common-consumable-hooks.mjs";

async function windWonder(w, p, r, source) {
    if (
        source &&
        linkedSummons(source).includes(p.keyTarget) &&
        withinReach(w, p.keyTarget) &&
        p.keyTarget.actor.system.attributes.hp.value > 0
    )
        await setDomesticPower(
            p.keyTarget,
            w.activity.name === "Wind with Key" ? game.time.worldTime + r.windDays * 86400 : 0
        );
    return;
}

async function setDomesticPower(token, until) {
    let inactive = token.actor.effects.find((e) => mark(e).kind === "domesticUnwound");
    if (until && inactive) await remove(inactive);
    if (!until && !inactive)
        await utils().effectUtils.createEffect(
            token.actor,
            {
                name: "Domestic Wonder · Unwound",
                img: token.actor.img,
                origin: token.uuid,
                transfer: false,
                statuses: ["unconscious"],
                flags: {[mod]: {commonEffect: {kind: "domesticUnwound"}}, dae: {stackable: "noneName"}}
            },
            {animate: false}
        );
    await update(token, {["flags." + mod + ".summonExpires"]: until});
}

export {setDomesticPower, windWonder};

export async function turnWonderKey(w, r, p, deployed) {
    if (!withinReach(w, deployed)) return warn("Use the wonder’s key within reach of its token.");
    let stop = w.activity.name === "Deactivate with Key";
    if (r.windDays) {
        p.keyTarget = deployed;
        plans.set(w, p);
        return;
    }
    await deployed.actor.toggleStatusEffect("unconscious", {active: stop});
    await update(deployed, {["flags." + mod + ".summonExpires"]: stop ? 0 : game.time.worldTime + 86400});
    return true;
}

registerItemMacros({
    identifier: "mmmUncommonDomesticWonder",
    name: "Domestic Wonder",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareConsumableTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveConsumableTrigger}
        ]
    }
});
