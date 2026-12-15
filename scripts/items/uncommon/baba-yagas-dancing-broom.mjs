import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=e2c636f045d744196ea5";
import {moduleId} from "../../lib/utilities/item.mjs?mmm=e2c636f045d744196ea5";
import {ask, promptSession} from "../../lib/utilities/prompts.mjs?mmm=e2c636f045d744196ea5";
import {linkedSummons, openSummon} from "../../lib/utilities/token.mjs?mmm=e2c636f045d744196ea5";

import {owned, warn} from "../../lib/utilities/activity.mjs?mmm=e2c636f045d744196ea5";

let plans = new WeakMap();

async function prepareBroom({workflow: w}) {
    let item = owned(w);
    if (!item || w.aborted) return true;
    if (w.activity.name === "Open Summon") return openSummon(w, item);
    if (w.activity.type === "summon") {
        if (!w.activity.canSummon || !w.activity.getUsageToken()) return warn("Place the holder’s token and use a player who can summon.");
        if (item.system.uses.spent || linkedSummons(item).length) return warn("The broom is already animated.");
        return;
    }
    let p = {};
    p.broom = linkedSummons(item)[0];
    if (w.activity.name === "Revert Broom") {
        if (!p.broom && !item.system.uses.spent) return warn("The broom is already inanimate.");
        if (p.broom?.actor.system.attributes.hp.value <= 0) return warn("The broom has shattered.");
    } else {
        if (!canCommandBroom(w, p.broom))
            return warn("Command a living broom on your turn, within 30 feet, while able to act.");
        let response = await ask(promptSession(w.actor), {
            title: item.name,
            content: "What do you mentally command the broom to do?",
            inputs: [["text", [{name: "order", label: "Command"}]]],
            buttons: "okCancel"
        });
        if (!response?.buttons || !response.order?.trim()) return true;
        p.order = response.order.trim();
    }
    plans.set(w, p);
    return;
}

async function useBroom({workflow: w}) {
    let p = plans.get(w);
    plans.delete(w);
    if (!p || w.aborted) return;
    let source = owned(w);
    if (!source || linkedSummons(source)[0]?.uuid !== p.broom?.uuid) return;
    if (p.order) {
        if (!canCommandBroom(w, p.broom)) return;
        await chrisPremades.utils.genericUtils.update(p.broom, {["flags." + moduleId + ".broomOrder"]: p.order});
        let whisper = game.users.filter((u) => u.isGM || w.actor.testUserPermission(u, "OWNER")).map((u) => u.id);
        if (whisper.length)
            await ChatMessage.create({
                speaker: ChatMessage.getSpeaker({actor: w.actor}),
                whisper,
                content: "Broom command: " + foundry.utils.escapeHTML(p.order)
            });
    } else {
        if (p.broom) {
            if (p.broom.actor.system.attributes.hp.value <= 0) return;
            await chrisPremades.utils.genericUtils.remove(p.broom);
        }
        await chrisPremades.utils.genericUtils.update(source, {"system.uses.spent": 0, ["flags." + moduleId + ".-=placedSummon"]: null});
    }
    return;
}

function canCommandBroom(w, broom) {
    if (
        !w.token ||
        !broom?.object ||
        w.token.document.parent !== broom.parent ||
        broom.actor.system.attributes.hp.value <= 0
    )
        return false;
    let combat = w.token.combatant?.parent ?? (game.combat?.scene?.id === broom.parent.id ? game.combat : null);
    if ((combat?.started && combat.combatant?.tokenId !== w.token.id) || MidiQOL.checkIncapacitated(w.actor))
        return false;
    let distance = chrisPremades.utils.tokenUtils.getDistance(w.token, broom.object, {wallsBlock: false});
    let units = String(broom.parent.grid.units).toLowerCase().replace(/\.$/, "");
    units = {feet: "ft", foot: "ft", meters: "m", metres: "m"}[units] ?? units;
    return (
        distance >= 0 &&
        CONFIG.DND5E.movementUnits[units] &&
        dnd5e.utils.convertLength(distance, units, "ft") <= 30
    );
}

registerItemMacros({
    identifier: "mmmUncommonBabaYagasDancingBroom",
    name: "Baba Yaga's Dancing Broom",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareBroom},
        {pass: "rollFinished", priority: 50, macro: useBroom}
    ]}
});
