import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {workflowDamageReaction} from "../../lib/utilities/damage.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {pick} from "../../lib/utilities/activity.mjs?mmm=fcf2b8787cae4e4d8ac9";

let ending = new WeakSet();

async function prepareBird({workflow: w}) {
    if (
        (await pick(w, "Can the toy carry you and your gear within its 200 lb limit?", [
            ["Yes, concentrate", "yes"],
            ["Cancel", "no"]
        ])) !== "yes"
    )
        return true;
}

function toyFlight(effect) {
    return effect.active && effect.flags["motos-meticulous-machinations"]?.birdFlight;
}

async function endFlight(flight) {
    if (ending.has(flight)) return;
    ending.add(flight);
    try {
        let actor = flight.parent;
        let source = flight.flags.dnd5e?.dependentOn ?? flight.origin;
        let concentrations = actor.effects.filter(effect => effect.statuses.has("concentrating") &&
            effect.flags.dnd5e?.activity?.id === "utilityBirdOfAFC" &&
            (!source || source === effect.uuid || source === effect.origin || (effect.origin && source.startsWith(effect.origin + "."))));
        if (concentrations.length === 1) await actor.endConcentration(concentrations[0]);
        if (actor.effects.get(flight.id) === flight) await chrisPremades.utils.genericUtils.remove(flight);
    } finally {
        ending.delete(flight);
    }
}

let loseFlight = workflowDamageReaction("birdOfAFeather", toyFlight, null, endFlight);
registerItemMacros({
    identifier: "mmmBirdFlight",
    name: "Bird of a Feather · Flight",
    midi: {actor: [{pass: "targetApplyDamage", priority: 50, macro: ({workflow, ditem, trigger}) => loseFlight(workflow, ditem, trigger.entity)}]}
});

registerItemMacros({
    identifier: "mmmCommonBirdOfAFeather",
    name: "Bird of a Feather",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareBird}
    ]}
});
