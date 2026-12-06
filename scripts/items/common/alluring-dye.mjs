import {prepareConsumableTrigger, resolveConsumableTrigger} from "../shared/consumable-activity.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {ask, promptSession} from "../../prompts.mjs";
import {change, dice, effect, mod, owned, state, update} from "../shared/consumable-activity.mjs";

async function prepareDye(w, p) {
    let item = owned(w);

    let response = await ask(promptSession(w.actor), {
        title: item.name,
        content: "Enter the color applied.",
        inputs: [["text", [{name: "color", label: "Dye color"}]]],
        buttons: "okCancel"
    });
    p.color =
        response?.buttons &&
        String(response.color ?? "")
            .trim()
            .toLowerCase();
    if (!p.color) return true;
}

async function applyDye(w, p) {
    let {actor} = p;
    let item = w.item;
    let last = state(actor).dye,
        time = game.time.worldTime;
    let reapplied = (last?.reapplied ?? []).filter((t) => time - t < 864000);
    if (last) reapplied.push(time);
    if (last?.color === p.color) {
        p.changes = [];
        p.seconds = 0;
    }
    if (reapplied.length > 1 && (await dice(w, "1d4")) === 1) {
        await effect(actor, item, "Shocking yellow dye", 86400 * (await dice(w, "1d6")), [
            change("flags.midi-qol.disadvantage.check.cha", 1)
        ]);
    }
    await update(actor, {["flags." + mod + ".dye"]: {time, color: p.color, reapplied}});
}

export {applyDye, prepareDye};

export let dyeActivities = {preItemRoll: prepareDye, rollFinished: applyDye};

registerItemMacros({
    identifier: "mmmCommonAlluringDye",
    name: "Alluring Dye",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareConsumableTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveConsumableTrigger}
        ]
    }
});
