import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";
import {requireRecipient} from "../../lib/utilities/recipient.mjs?mmm=809d70322e7e450942f5";
import {moduleId} from "../../lib/utilities/item.mjs?mmm=809d70322e7e450942f5";
import {isSpecialCondition} from "../../game-mechanics/special-conditions.mjs?mmm=809d70322e7e450942f5";

function protectMaximum(_speaker, actor, _token, _character, scope) {
    let hp = scope.lastArgValue.updates.system.attributes.hp;
    let floor = Math.min(actor._source.system.attributes.hp.tempmax ?? 0, 0);
    if (typeof hp.tempmax === "number" && hp.tempmax < floor) hp.tempmax = floor;
}

Hooks.once("init", () => {
    let module = game.modules.get(moduleId);
    module.api = {...module.api, protectMaximum};
});

function maximumChange(change) {
    return change.key === "system.attributes.hp.tempmax" || change.key === "system.attributes.hp.max";
}

function protectedActor(actor) {
    return actor.effects.some(entry => entry.active && entry.flags[moduleId]?.lifeProtection);
}

function reducesMaximum(effect, change, previous) {
    if (String(change.value).trim() === "" || change.value === previous?.value) return false;
    let value = Number(change.value);
    if (!Number.isFinite(value)) return isSpecialCondition(effect, "maxHpDrain");
    let modes = CONST.ACTIVE_EFFECT_MODES;
    let before = Number(previous?.value);
    if (change.mode === modes.ADD) return value < (Number.isFinite(before) ? Math.min(before, 0) : 0);
    let current = foundry.utils.getProperty(effect.parent, change.key) ?? 0;
    if (change.mode === modes.MULTIPLY) {
        let factor = Number.isFinite(before) ? before : 1;
        return current * value < current * factor;
    }
    return [modes.DOWNGRADE, modes.OVERRIDE].includes(change.mode) && value < current;
}

function protectEffect(effect, update) {
    let actor = effect.parent;
    if (actor?.documentName !== "Actor" || (update?.disabled ?? effect.disabled)) return;
    let enabling = effect.disabled && update?.disabled === false;
    if (update && !update.changes && !enabling) return;
    let changes = update?.changes ?? effect._source.changes;
    if (!changes.length) {
        if ((!update || enabling) && isSpecialCondition(effect, "maxHpDrain") && protectedActor(actor)) return false;
        return;
    }
    if (!changes.some(maximumChange)) return;

    let prior = update && !enabling ? effect._source.changes.filter(maximumChange) : [];
    let retained = [];
    let blocked = false;
    for (let change of changes) {
        if (!maximumChange(change)) {
            retained.push(change);
            continue;
        }
        let index = prior.findIndex(row => row.key === change.key && row.mode === change.mode);
        let previous = index < 0 ? undefined : prior.splice(index, 1)[0];
        if (!reducesMaximum(effect, change, previous)) retained.push(change);
        else {
            blocked = true;
            if (previous) retained.push(previous);
        }
    }
    if (!blocked || !protectedActor(actor)) return;
    if (!retained.length && !effect.statuses.size) return false;
    if (update) update.changes = retained;
    else effect.updateSource({changes: retained});
}

Hooks.on("preCreateActiveEffect", effect => protectEffect(effect));
Hooks.on("preUpdateActiveEffect", protectEffect);

registerItemMacros({identifier: "mmmRareElixirLifeProtection", name: "Elixir of Life Protection",
    midi: {item: [{pass: "preItemRoll", priority: 30, macro: requireRecipient}]}});
