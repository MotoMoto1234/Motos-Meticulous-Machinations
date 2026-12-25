import {identifier, moduleId, wearing} from "../../lib/utilities/item.mjs?mmm=4f20b322f76d35425579";
import {workflowDamageReaction} from "../../lib/utilities/damage.mjs?mmm=4f20b322f76d35425579";
import {registerMedkitRule} from "../../lib/utilities/medkit.mjs?mmm=4f20b322f76d35425579";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";

let updates = new WeakMap();
let turns = new WeakMap();

function isWornBelt(item) {
    return identifier(item) === "mosshideTrollBelt" && wearing(item);
}

registerMedkitRule("mosshideTrollBelt", ["regenerationUntil"], (item, changes) => {
    changes.system.attuned = item.system.attuned;
});

export function suppressUntilDawn(actor) {
    let belt = actor.itemTypes.equipment.find(isWornBelt);
    if (belt) return suppressBelt(belt, nextDawn(game.time.worldTime, game.time.calendar));
}

function nextDawn(time, calendar) {
    let hour = (calendar?.days?.minutesPerHour ?? 60) * (calendar?.days?.secondsPerMinute ?? 60);
    let day = (calendar?.days?.hoursPerDay ?? 24) * hour;
    let midnight = Math.floor(time / day) * day;
    let today = midnight + (calendar?.sunrise?.(time) ?? 6) * hour;
    return time < today ? today :
        midnight + day + (calendar?.sunrise?.(midnight + day) ?? 6) * hour;
}

function suppressBelt(item, until) {
    let previous = updates.get(item) ?? Promise.resolve();
    let update = previous.then(async () => {
        if (until > (item.flags[moduleId]?.regenerationUntil ?? 0))
            await chrisPremades.utils.genericUtils.setFlag(item, moduleId, "regenerationUntil", until);
    }).catch(error => console.warn("Machinations could not suppress Mosshide Troll Belt regeneration", error));
    updates.set(item, update);
    return update;
}

let suppress = workflowDamageReaction("mosshideTrollBelt", isWornBelt, ["fire", "acid"], belt => suppressBelt(belt, game.time.worldTime + 3600));

async function regenerate({entity: item, token}) {
    let combat = token?.document?.combatant?.combat;
    let actor = item.actor;
    if (!combat?.started || !actor) return;
    let turn = `${combat.uuid}:${combat.round}:${combat.turn}`;
    await updates.get(item);
    if (turn !== `${combat.uuid}:${combat.round}:${combat.turn}` ||
        combat.combatant?.tokenId !== token.id || !wearing(item)) return;
    let hp = actor.system.attributes.hp;
    if (hp.value <= 0 || hp.value * 2 >= (hp.effectiveMax ?? hp.max) ||
        game.time.worldTime < (item.flags[moduleId]?.regenerationUntil ?? 0)) return;
    let activity = item.system.activities.get("MosshideHeal0001");
    if (!activity) return;
    if (turns.get(item) === turn) return;
    turns.set(item, turn);
    return MidiQOL.completeActivityUse(activity, {consume: false, midiOptions: {
        configureDialog: false, ignoreUserTargets: true, targetUuids: [token.document.uuid],
        workflowOptions: {autoRollDamage: "always", autoFastDamage: true, noProvokeReaction: true}
    }}, {configure: false});
}

registerItemMacros({
    identifier: "mmmRareMosshideTrollBelt",
    name: "Mosshide Troll Belt",
    midi: {actor: [{pass: "targetApplyDamage", priority: 50, macro: ({workflow, ditem, trigger}) => suppress(workflow, ditem, trigger.entity)}]},
    combat: [{pass: "turnStart", priority: 50, macro: ({trigger}) => regenerate(trigger)}]
});
