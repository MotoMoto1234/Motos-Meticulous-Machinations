import {grantRolledAdvantage} from "../../feats/luck-feats.mjs?mmm=c2c558221e75cd487e16";
import {animate, choose, gear, state, update} from "../shared/adventuring-gear.mjs?mmm=c2c558221e75cd487e16";

let applied = new WeakSet();
let equipped = actor => actor.items.find(item => state(item).gear === "crowbar" && item.system.equipped && item.system.quantity > 0);

function eligible(message, skill) {
    let raw = message?.rolls?.[0];
    if (!raw || message.blind || message.flags?.["midi-qol"]?.obscureRoll) return false;
    try {
        let roll = typeof raw === "string" ? Roll.fromJSON(raw) : raw instanceof Roll ? raw : Roll.fromData(raw);
        let ability = roll.data?.abilityId ?? message.flags?.dnd5e?.roll?.abilityId;
        return !roll.hasAdvantage && (skill ? ability === "str" : !ability || ability === "str");
    } catch {
        return false;
    }
}

async function leverage({actor, args}) {
    let roll = args[0].roll;
    let item = equipped(actor);
    if (!item || applied.has(roll) || roll.hasAdvantage || (roll.data?.abilityId && roll.data.abilityId !== "str")) return roll;
    applied.add(roll);
    let granted = await grantRolledAdvantage(roll, () => equipped(actor) === item);
    if (granted) animate({actor, item, token: actor.getActiveTokens()[0], chatCard: args[0].messageData});
    return roll;
}

Hooks.once("ready", () => { CONFIG.MachinationsCrowbar = {eligible, leverage}; });

gear("Crowbar", "lever", async w => {
    let equipped = w.item.system.equipped;
    let action = await choose(w, "While equipped, choose leverage in the roll options when the crowbar can help a Strength check.",
        [[equipped ? "Stow crowbar" : "Ready crowbar", "toggle"]]);
    if (action === "toggle") await update(w.item, {"system.equipped": !equipped});
});
