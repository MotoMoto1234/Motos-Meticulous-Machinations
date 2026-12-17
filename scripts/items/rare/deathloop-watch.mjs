import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";

let reversing = new WeakSet();

async function reverse({trigger}) {
    let watch = trigger.entity;
    let actor = watch.actor;
    if (!actor?.statuses.has("dead") || reversing.has(actor) || watch.system.uses.spent >= 3) return;
    reversing.add(actor);
    try {
        let cracked = watch.system.uses.spent;
        if (cracked) {
            let roll = await new Roll("1d100").evaluate();
            await roll.toMessage({speaker: ChatMessage.getSpeaker({actor}), flavor: watch.name + " · failure on 1–" + (25 * cracked)});
            if (roll.total <= 25 * cracked) return;
        }
        let {genericUtils} = chrisPremades.utils;
        await genericUtils.update(watch, {"system.uses.spent": cracked + 1});
        await genericUtils.update(actor, {"system.attributes.hp.value": 1, "system.attributes.death.success": 0, "system.attributes.death.failure": 0});
        for (let status of ["dead", "unconscious"]) {
            if (actor.statuses.has(status)) await actor.toggleStatusEffect(status, {active: false});
        }
        ui.notifications.info(actor.name + " returns to life at 1 HP and can immediately stand.");
    } finally { reversing.delete(actor); }
}

registerItemMacros({
    identifier: "mmmRareDeathloopWatch", name: "Deathloop Watch",
    death: [{pass: "dead", priority: 50, macro: reverse}]
});
