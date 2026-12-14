import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";
import {requireRecipient} from "../../lib/utilities/recipient.mjs?mmm=2fbf96c57a942fd1079a";

function protectedActor(actor) {
    return actor?.appliedEffects?.some(effect => effect.active && effect.flags["motos-meticulous-machinations"]?.lifeProtection);
}

function removesMaximum(actor, change) {
    let fields = ["system.attributes.hp.tempmax", "system.attributes.hp.max"];
    if (!fields.includes(change.key) || String(change.value).trim() === "") return false;
    let value = Number(change.value), current = foundry.utils.getProperty(actor, change.key);
    if (!Number.isFinite(value) || !Number.isFinite(current)) return false;
    let modes = CONST.ACTIVE_EFFECT_MODES;
    if (change.mode === modes.ADD) return value < 0;
    if (change.mode === modes.MULTIPLY) return current * value < current;
    return [modes.DOWNGRADE, modes.OVERRIDE].includes(change.mode) && value < current;
}

Hooks.on("preCreateActiveEffect", effect => {
    let actor = effect.parent;
    if (!protectedActor(actor) || effect.disabled) return;
    let retained = effect.toObject().changes.filter(change => !removesMaximum(actor, change));
    if (retained.length !== effect.changes.length) effect.updateSource({changes: retained});
});

Hooks.on("preUpdateActor", (actor, delta) => {
    if (!protectedActor(actor)) return;
    let key = "system.attributes.hp.tempmax";
    let next = foundry.utils.getProperty(delta, key);
    if (typeof next !== "number") return;
    let previous = actor._source.system.attributes.hp.tempmax ?? 0;
    if (next < Math.min(previous, 0)) foundry.utils.setProperty(delta, key, Math.min(previous, 0));
});

registerItemMacros({identifier: "mmmRareElixirLifeProtection", name: "Elixir of Life Protection",
    midi: {item: [{pass: "preItemRoll", priority: 30, macro: requireRecipient}]}});
