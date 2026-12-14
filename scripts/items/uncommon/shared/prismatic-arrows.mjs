import {choose} from "../../../lib/utilities/activity.mjs?mmm=24370fded662eafe645f";
import {state, update, timedEffect as effect} from "../../../lib/utilities/effect.mjs?mmm=24370fded662eafe645f";
import {moduleId as mod} from "../../../lib/utilities/item.mjs?mmm=24370fded662eafe645f";
import {registerEffectEnd} from "../../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";

async function applyPrismaticHit(w, ammo, t, actor) {
    if (
        (await choose(w.actor, ammo.name, "Is " + t.name + " outside its home plane?", [
            ["Yes", "yes"],
            ["No", "no"]
        ])) === "yes"
    ) {
        let e = await effect(actor, ammo, "Banished to Home Plane", 6, {
            macros: cleanup, flags: {banishedToken: t.document.uuid, wasHidden: t.document.hidden}
        });
        if (e && !t.document.hidden)
            await update(t.document, {hidden: true, ["flags." + mod + ".banishedBy"]: e.uuid});
    }
}

async function returnBanishedToken(e, flags) {
    let token = await fromUuid(flags.banishedToken);
    if (token && state(token).banishedBy === e.uuid)
        await update(token, {hidden: false, ["flags." + mod + ".-=banishedBy"]: null});
}

export let prismaticAmmunition = {ranged: true, creature: true, postRollFinished: applyPrismaticHit};

let cleanup = registerEffectEnd("mmmEndBanishment", "Prismatic Arrows", e => {
    let flags = state(e);
    if (!flags.wasHidden) return returnBanishedToken(e, flags);
});
