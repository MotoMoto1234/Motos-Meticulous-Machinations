import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";
import {requireRecipient} from "../../lib/utilities/recipient.mjs?mmm=24370fded662eafe645f";

async function prepare(context) {
    if (requireRecipient(context)) return true;
    if (game.users.activeGM && await fromUuid("Compendium.motos-meticulous-machinations.machinations-granted-items.Item.MMMHaintDamage01")) return;
    ui.notifications.warn("Haint Hooch needs an active GM and its End Turn Inside an Object grant. The dose is still available.");
    return true;
}

async function favorite({trigger}) {
    if (trigger.entity.flags.dae?.DAECreated && trigger.actor.items.has(trigger.entity.id))
        await chrisPremades.utils.actorUtils.addFavorites(trigger.actor, [trigger.entity]);
}

registerItemMacros({identifier: "mmmRareHaintHooch", name: "Haint Hooch",
    midi: {item: [{pass: "preItemRoll", priority: 50, macro: prepare}]}});
registerItemMacros({identifier: "mmmHaintHoochGrant", name: "End Turn Inside an Object",
    item: [{pass: "created", priority: 50, macro: favorite}]});
