import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";

let moduleId = "motos-meticulous-machinations";
let reviewed = new WeakSet();
let pending = new WeakMap();

async function countRoll(rolls, {subject}) {
    let roll = rolls?.[0];
    let actor = subject?.documentName === "Actor" ? subject : subject?.actor;
    let effect = actor?.appliedEffects.find(effect => effect.active && effect.flags[moduleId]?.fortuneRolls > 0);
    if (!effect || !roll || reviewed.has(roll)) return;
    reviewed.add(roll);
    let previous = pending.get(effect) ?? Promise.resolve();
    let spend = async () => {
        if (!actor.effects.has(effect.id)) return;
        let remaining = effect.flags[moduleId].fortuneRolls;
        if (remaining > 1) await chrisPremades.utils.genericUtils.update(effect, {["flags." + moduleId + ".fortuneRolls"]: remaining - 1});
        else await chrisPremades.utils.genericUtils.remove(effect);
    };
    let next = previous.then(spend, spend);
    pending.set(effect, next);
    try { await next; } finally { if (pending.get(effect) === next) pending.delete(effect); }
}

for (let event of ["rollAbilityCheck", "rollSkill", "rollToolCheck", "rollSavingThrow", "postRollAttack"]) Hooks.on("dnd5e." + event, countRoll);

registerItemMacros({identifier: "mmmRareEnchantedFortune", name: "Philter of Enchanted Fortune",
    midi: {item: [{pass: "preItemRoll", priority: 20, macro: ({workflow}) => {
        if (workflow.targets.size === 1 && workflow.targets.first()?.actor) return;
        ui.notifications.warn("Choose one creature to drink this philter.");
        return true;
    }}]}});
