import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";
import {requireRecipient} from "../../lib/utilities/recipient.mjs?mmm=24370fded662eafe645f";

function addHealing(actor, updates) {
    if (!actor?.appliedEffects?.some(effect => effect.active && effect.flags["motos-meticulous-machinations"]?.harvestBrew) || !updates) return;
    let key = "system.attributes.hp.value";
    let hp = actor.system.attributes.hp;
    if (!(updates[key] > hp.value) || hp.value >= hp.effectiveMax) return;
    let level = actor.system.details.level ?? actor.system.details.cr ?? 0;
    updates[key] = Math.min(hp.effectiveMax, updates[key] + Math.max(2, Math.floor(level / 2)));
}

Hooks.on("dnd5e.preApplyDamage", (actor, amount, updates) => addHealing(actor, updates));
Hooks.on("dnd5e.rollHitDie", (rolls, {subject, updates}) => addHealing(subject, updates.actor));

registerItemMacros({identifier: "mmmRareHarvestBrew", name: "Harvest Brew",
    midi: {item: [{pass: "preItemRoll", priority: 20, macro: requireRecipient}]}});
