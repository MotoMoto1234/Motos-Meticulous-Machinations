import {choose, effect, mod, state, update} from "../../../uncommon-consumables.mjs";

async function applyPrismaticHit(w, ammo, t, actor) {
    if (
        (await choose(w.actor, ammo.name, "Is " + t.name + " outside its home plane?", [
            ["Yes", "yes"],
            ["No", "no"]
        ])) === "yes"
    ) {
        let e = await effect(actor, ammo, "Banished to Home Plane", 6, {
            flags: {banishedToken: t.document.uuid, wasHidden: t.document.hidden}
        });
        if (e && !t.document.hidden)
            await update(t.document, {hidden: true, ["flags." + mod + ".banishedBy"]: e.uuid});
    }
}

export {applyPrismaticHit};

export async function returnBanishedToken(e, flags) {
    let token = await fromUuid(flags.banishedToken);
    if (token && state(token).banishedBy === e.uuid)
        await update(token, {hidden: false, ["flags." + mod + ".-=banishedBy"]: null});
}

export let prismaticAmmunition = {ranged: true, creature: true, postRollFinished: applyPrismaticHit};
