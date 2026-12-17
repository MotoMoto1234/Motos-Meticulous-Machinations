import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {checkIntake} from "../../lib/utilities/recipient.mjs?mmm=fcf2b8787cae4e4d8ac9";

async function prepare(context) {
    if (!game.users.activeGM || !(await fromUuid("Compendium.motos-meticulous-machinations.machinations-granted-items.Item.MMMFireBreath001"))) {
        ui.notifications.warn("Fire Breath needs an active GM and its Granted Items template.");
        return true;
    }
    return checkIntake(context);
}

async function favorite({trigger}) {
    let grant = trigger.entity;
    if (grant.flags.dae?.DAECreated && game.modules.get("tidy5e-sheet")?.active && trigger.actor.items.has(grant.id))
        await chrisPremades.utils.actorUtils.addFavorites(trigger.actor, [grant]);
}

async function end({trigger}) {
    let timer = trigger.actor.effects.find(effect => effect.flags["motos-meticulous-machinations"]?.fireBreathTimer &&
        effect.flags.dae?.itemsToDelete?.includes(trigger.entity.uuid));
    if (timer) await chrisPremades.utils.genericUtils.remove(timer);
}

registerItemMacros({
    identifier: "mmmPotionOfFireBreath",
    name: "Potion of Fire Breath",
    midi: {item: [{pass: "preItemRoll", priority: 50, macro: prepare}]}
});

registerItemMacros({
    identifier: "mmmFireBreathGrant",
    name: "Fire Breath",
    item: [{pass: "created", priority: 50, macro: favorite}, {pass: "deleted", priority: 50, macro: end}]
});
