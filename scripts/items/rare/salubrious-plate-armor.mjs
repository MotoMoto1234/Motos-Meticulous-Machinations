import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {registerMedkitRule} from "../../lib/utilities/medkit.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {identifier, wearing} from "../../lib/utilities/item.mjs?mmm=fcf2b8787cae4e4d8ac9";

let plateId = "salubriousPlateArmor";
let effectName = "Salubrious Plate: Invigorated";
let pending = new WeakMap();

registerMedkitRule(plateId, [], (item, changes) => {
    changes.system.attuned = item.system.attuned;
});

function armorEffect(item) {
    return item.actor.effects.find(effect => effect.origin === item.uuid && effect.name === effectName);
}

function durationFor(actor, tokenUuid) {
    let token = tokenUuid && fromUuidSync(tokenUuid);
    let combat = (token?.actor === actor && token.combatant?.combat) || game.combat;
    let startTime = game.time.worldTime;
    if (combat?.started && combat.combatants.some(combatant => combatant.actor === actor)) {
        return {startTime, combat: combat.id, startRound: combat.round, startTurn: combat.turn, seconds: null};
    }
    return {startTime, combat: null, startRound: null, startTurn: null, seconds: 2 * CONFIG.time.roundTime};
}

function schedule(actor, task) {
    let previous = pending.get(actor) ?? Promise.resolve();
    let next = previous.then(task).catch(error => console.warn("Machinations could not update Salubrious Plate Armor", error));
    pending.set(actor, next);
    return next;
}

export function invigorate(actor, tokenUuid) {
    let item = actor.itemTypes.equipment.find(gear => wearing(gear) && identifier(gear) === plateId);
    if (!item) return;
    let duration = durationFor(actor, tokenUuid);
    return schedule(actor, async () => {
        if (actor.items.get(item.id) !== item || !wearing(item)) return;
        let existing = armorEffect(item);
        let {genericUtils, effectUtils} = chrisPremades.utils;
        if (existing) {
            if (!existing.disabled && Object.entries(duration).every(([key, value]) => existing.duration[key] === value)) return;
            return genericUtils.update(existing, {duration, disabled: false});
        }
        let changes = [{key: "system.attributes.ac.bonus", mode: 2, priority: 20, value: "1"}];
        if (game.modules.get("ATL")?.active) {
            changes.push({key: "ATL.texture.tint", mode: 5, priority: 20, value: "#e19090"});
        }
        await effectUtils.createEffect(actor, {
            name: effectName, img: item.img, transfer: false, origin: item.uuid, changes, duration,
            flags: {dae: {specialDuration: ["turnEnd", "combatEnd"], showIcon: true, stackable: "noneNameOnly"}}
        }, {animate: false});
    });
}

function removeWard({trigger}) {
    let item = trigger.entity;
    return schedule(item.actor, async () => {
        let effect = armorEffect(item);
        if (effect) await chrisPremades.utils.genericUtils.remove(effect);
    });
}

registerItemMacros({
    identifier: "mmmRareSalubriousPlateArmor",
    name: "Salubrious Plate Armor",
    item: [
        {pass: "updated", priority: 50, macro: context => {
            if (!wearing(context.trigger.entity)) return removeWard(context);
        }},
        {pass: "deleted", priority: 50, macro: removeWard}
    ]
});
