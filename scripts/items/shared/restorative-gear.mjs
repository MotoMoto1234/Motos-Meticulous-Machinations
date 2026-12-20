import {suppressUntilDawn} from "../rare/mosshide-troll-belt.mjs?mmm=c2c558221e75cd487e16";
import {invigorate} from "../rare/salubrious-plate-armor.mjs?mmm=c2c558221e75cd487e16";

Hooks.on("preUpdateActor", (actor, changes, options) => {
    if (changes.system?.attributes?.hp?.value === undefined) return;
    (options.mmmRestorativeGear ??= {})[actor.uuid] = actor.system.attributes.hp.value;
});

Hooks.on("updateActor", (actor, changes, options, userId) => {
    if (changes.system?.attributes?.hp?.value === undefined || (game.users.activeGM?.id ?? userId) !== game.user.id) return;
    let before = options.mmmRestorativeGear?.[actor.uuid];
    if (!Number.isFinite(before)) return;
    let current = actor.system.attributes.hp.value;
    if (current > before) return invigorate(actor, options.midi?.targetUuid);
    if (current === 0 && before > 0) return suppressUntilDawn(actor);
});
