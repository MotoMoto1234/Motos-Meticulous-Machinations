import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";

let moduleId = "motos-meticulous-machinations";
let hits = new WeakMap();

async function wield({trigger}) {
    let enchantment = trigger.entity;
    let weapon = enchantment.parent;
    if (weapon.type !== "weapon" || !weapon.actor) return;
    await chrisPremades.utils.effectUtils.createEffect(weapon.actor, {name: "Hero's Blade · " + weapon.name, img: enchantment.img, origin: weapon.uuid,
        duration: {seconds: 60}, flags: {[moduleId]: {heroWeapon: weapon.uuid}, "chris-premades": {macros: {midi: {actor: ["mmmRareHeroBladeHit"]}}}}
    }, {parentEntity: enchantment});
}

async function mark({workflow, trigger}) {
    if (workflow.aborted || !workflow.activity.hasAttack || workflow.item.uuid !== trigger.entity.flags[moduleId].heroWeapon) return;
    let seen = hits.get(workflow) ?? new Set();
    hits.set(workflow, seen);
    for (let token of [...workflow.hitTargets ?? [], ...workflow.hitTargetsEC ?? []]) {
        let actor = token.actor;
        if (!actor || seen.has(actor.uuid)) continue;
        seen.add(actor.uuid);
        let effect = actor.appliedEffects.find(effect => effect.flags[moduleId]?.heroBladeMark);
        if (effect) await chrisPremades.utils.genericUtils.update(effect, {duration: {seconds: 60, startTime: game.time.worldTime, startRound: game.combat?.round, startTurn: game.combat?.turn}});
        else await chrisPremades.utils.effectUtils.createEffect(actor, {name: "Hero's Blade · Exposed", img: workflow.item.img, origin: workflow.item.uuid,
            duration: {seconds: 60}, flags: {[moduleId]: {heroBladeMark: true}}});
    }
}

Hooks.on("dnd5e.preCalculateDamage", (actor, parts, options) => {
    if (options.ignore === true || !actor.appliedEffects.some(effect => effect.active && effect.flags[moduleId]?.heroBladeMark)) return;
    options.ignore = {...options.ignore, immunity: true, resistance: true};
});

registerItemMacros({identifier: "mmmRareHeroBladeEnchantment", name: "Hero's Blade", effect: [{pass: "created", priority: 50, macro: wield}]});
registerItemMacros({identifier: "mmmRareHeroBladeHit", name: "Hero's Blade", midi: {actor: [
    {pass: "attackRollComplete", priority: 70, macro: mark}, {pass: "damageRollComplete", priority: 10, macro: mark}, {pass: "rollFinished", priority: 50, macro: mark}
]}});
