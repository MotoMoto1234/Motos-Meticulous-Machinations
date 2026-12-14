import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";

let resolving = new WeakSet();

async function wake({trigger, actor}) {
    let effect = trigger.entity;
    if (resolving.has(effect) || !actor.effects.has(effect.id)) return;
    resolving.add(effect);
    try {
        let roll = await new Roll("1d10 + 5").evaluate();
        let {genericUtils} = chrisPremades.utils;
        let changes = {"system.attributes.hp.temp": Math.max(actor.system.attributes.hp.temp ?? 0, roll.total)};
        if (actor.system.attributes.exhaustion > 0) changes["system.attributes.exhaustion"] = actor.system.attributes.exhaustion - 1;
        await genericUtils.update(actor, changes);
        await genericUtils.remove(effect);
        await roll.toMessage({speaker: ChatMessage.getSpeaker({actor}), flavor: effect.name});
    } finally {
        resolving.delete(effect);
    }
}

registerItemMacros({
    identifier: "mmmRarePotionOfRest",
    name: "Potion of Rest",
    rest: [{pass: "short", priority: 50, macro: wake}]
});
