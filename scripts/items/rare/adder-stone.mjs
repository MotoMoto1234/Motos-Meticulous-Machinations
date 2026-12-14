import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";

let handled = new WeakSet();
let pending = new WeakMap();

async function shatter({trigger}) {
    let actor = trigger.entity.actor;
    let effect = trigger.target;
    if (effect.parent !== actor || !effect.statuses.has("paralyzed") || handled.has(effect)) return;
    handled.add(effect);
    let resolve = async () => {
        let stone = actor.items.find(item => item.flags["chris-premades"]?.info?.identifier === "adderStone" && item.system.quantity > 0);
        if (!stone || !actor.effects.has(effect.id) || effect.disabled || effect.isSuppressed) return;
        let {genericUtils} = chrisPremades.utils;
        let statuses = [...effect.statuses].filter(status => status !== "paralyzed");
        if (statuses.length || effect.changes.length) await genericUtils.update(effect, {statuses});
        else await genericUtils.remove(effect);
        if (stone.system.quantity === 1) await genericUtils.remove(stone);
        else await genericUtils.update(stone, {"system.quantity": stone.system.quantity - 1});
    };
    let next = (pending.get(actor) ?? Promise.resolve()).then(resolve, resolve);
    pending.set(actor, next);
    try { await next; } finally { if (pending.get(actor) === next) pending.delete(actor); }
}

registerItemMacros({
    identifier: "mmmRareAdderStone", name: "Adder Stone",
    effect: [{pass: "actorCreated", priority: 5, macro: shatter}]
});
