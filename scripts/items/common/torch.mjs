import {animate, gear, state, warn} from "../shared/adventuring-gear.mjs?mmm=4f20b322f76d35425579";
import {selectSquare} from "../shared/gear-hazards.mjs?mmm=4f20b322f76d35425579";
import {lit, tend} from "../shared/gear-lights.mjs?mmm=4f20b322f76d35425579";

Hooks.on("dnd5e.preRollAttackV2", config => {
    let item = config.subject?.item;
    if (!item?.flags || state(item).gear !== "torch" || item.system.prof?.multiplier) return;
    let proficiencies = item.actor.system.traits.weaponProf.value;
    if (proficiencies.has("sim") || proficiencies.has("simpleM")) {
        (config.rolls[0].parts ??= []).push(String(item.actor.system.attributes.prof));
    }
});

Hooks.on("midi-qol.preItemRollV2", ({workflow}) => {
    let item = workflow?.item;
    if (item?.flags && state(item).gear === "torch" && ["attack", "ignite"].some(key =>
        item.flags["chris-premades"].activityIdentifiers[key] === workflow.activity.id) && !lit(item)) {
        warn("Light the Torch first.");
        return false;
    }
});

gear("Torch", "fire", w => {
    if (w.key === "attack") {
        for (let target of w.hitTargets ?? []) animate(w, target);
    } else if (w.key === "ignite") {
        if (lit(w.item)) return selectSquare(w, "oil");
    } else return tend(w, w.item, w.key);
});
