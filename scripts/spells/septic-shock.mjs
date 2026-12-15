import {registerItemMacros} from "../items/shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";
import {animate} from "./necromancy-animation.mjs?mmm=809d70322e7e450942f5";
import {visibleTarget} from "./drakkenheim-helpers.mjs?mmm=809d70322e7e450942f5";

let hp = actor => actor.system.attributes.hp;
let maximumHP = actor => hp(actor).effectiveMax ?? hp(actor).max;

export function guardSeptic(context) {
    let target = visibleTarget(context);
    if (!target) return true;
    if (hp(target.actor).value < maximumHP(target.actor)) return;
    ui.notifications.warn("Septic Shock requires a creature missing Hit Points.");
    return true;
}

function septicSave(target, workflow, details) {
    if (workflow.item?.flags?.["chris-premades"]?.info?.identifier !== "septicShock" || !target.actor ||
        hp(target.actor).value >= maximumHP(target.actor) / 2) return;
    details.disadvantage = true;
    let choice = details.advantageByChoice?.con;
    if (choice) choice.disadvantage = true;
    for (let tracker of new Set([choice?.tracker,details.modifierTracker])) {
        tracker?.disadvantage?.add("septicShock","Septic Shock: below half Hit Points");
    }
}

let resolved = new WeakSet();
export async function finishSeptic(workflow) {
    if (workflow.aborted || resolved.has(workflow)) return;
    resolved.add(workflow);
    let hit = new Set([...(workflow.hitTargets ?? []), ...(workflow.hitTargetsEC ?? [])]);
    let viewers = workflow.chatCard?.whisper;
    let {actorUtils,genericUtils} = chrisPremades.utils;
    for (let target of hit) void animate(workflow.item,workflow.token,target,"impact",viewers);
    for (let target of workflow.failedSaves ?? []) {
        let actor = target.actor;
        if (!workflow.tokenSaves?.[target.document.uuid] || !actor || actorUtils.checkTrait(actor,"ci","exhaustion")) continue;
        let current = Number(actor.system.attributes.exhaustion) || 0;
        if (current < 6) await genericUtils.update(actor,{"system.attributes.exhaustion":current + 1});
    }

}

Hooks.on("midi-qol.preTargetSave", septicSave);
registerItemMacros({
    identifier: "mmmSepticShock", name: "Septic Shock",
    midi: {item: [{pass: "preTargeting", priority: 50, macro: guardSeptic},
        {pass: "rollFinished", priority: 50, macro: ({workflow}) => finishSeptic(workflow)}]}
});
