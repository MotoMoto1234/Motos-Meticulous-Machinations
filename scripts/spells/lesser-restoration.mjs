import {buttons, promptSession} from "../lib/utilities/prompts.mjs?mmm=c2c558221e75cd487e16";
import {animate, banner, cpr, escape, mod, registerSpell, single, utils} from "./spell-prompts.mjs?mmm=c2c558221e75cd487e16";

let choices = new WeakMap();
let conditions = ["blinded", "deafened", "paralyzed", "poisoned"];
let conditionKeys = new Set(["macro.CE", "macro.CUB", "macro.StatusEffect", "StatusEffect"]);
let label = status => CONFIG.DND5E.conditionTypes[status]?.label ?? status;
let applies = workflow => workflow?.item?.flags?.[mod]?.spell === "lesserRestoration";

function sources(actor, status) {
    return actor.effects.filter(effect => effect.active &&
        utils().effectUtils.getConditions(effect).has(status));
}

function valid(workflow, plan) {
    return !!plan && !workflow.aborted && single(workflow) === plan.target && plan.target.actor === plan.actor &&
        plan.effects.some(effect => sources(plan.actor, plan.status).includes(effect));
}

async function choose({workflow}) {
    if (!applies(workflow)) return;
    choices.delete(workflow);
    let target = single(workflow);
    let actor = target?.actor;
    let options = actor && conditions.filter(status => sources(actor, status).length);
    if (!options?.length) {
        ui.notifications.warn("Lesser Restoration needs one target with a removable condition.");
        return false;
    }
    let session = promptSession(actor, () => !workflow.aborted && single(workflow) === target && target.actor === actor);
    let status = await buttons(session, workflow.item.name, "<p>Lift one condition from <strong>" + escape(target.name) +
        "</strong>.</p>", [...options.map(key => [label(key), key]), ["Cancel", "cancel"]],
        {reaction: banner(workflow.item, "choose")});
    if (!options.includes(status)) return false;
    let plan = {actor, target, status, effects: sources(actor, status)};
    if (!valid(workflow, plan)) return false;
    choices.set(workflow, plan);
}

Hooks.on("midi-qol.preItemRollV2", choose);
Hooks.on("dnd5e.preActivityConsumption", (activity, {workflow}) => {
    if (applies(workflow) && workflow.activity.uuid === activity.uuid && !valid(workflow, choices.get(workflow))) return false;
});

async function cure(effect, status) {
    let remaining = utils().effectUtils.getConditions(effect);
    remaining.delete(status);
    let changes = effect.changes.filter(change => !conditionKeys.has(change.key) || change.value.toLowerCase() !== status);
    let riders = effect.flags.dnd5e?.riders?.statuses?.filter(key => key !== status);
    if (!remaining.size && !changes.length && !riders?.length && !effect.flags.dnd5e?.dependents?.length) {
        return utils().genericUtils.remove(effect);
    }
    let update = {statuses: [...effect.statuses].filter(key => key !== status), changes};
    if (effect.flags[cpr]?.conditions) update["flags.chris-premades.conditions"] =
        effect.flags[cpr].conditions.filter(key => key.toLowerCase() !== status);
    if (riders) update["flags.dnd5e.riders.statuses"] = riders;
    await utils().genericUtils.update(effect, update);
}

async function resolve({workflow}) {
    let plan = choices.get(workflow);
    choices.delete(workflow);
    if (!valid(workflow, plan)) return;
    for (let effect of plan.effects) {
        if (sources(plan.actor, plan.status).includes(effect)) await cure(effect, plan.status);
    }
    animate(workflow, plan.target, "#73f5d0");
    if (plan.actor.statuses.has(plan.status)) ui.notifications.info("Another source still grants " + label(plan.status) + ".");
}

registerSpell("lesserRestoration", "Lesser Restoration", "1.2", "regen", {rollFinished: resolve});
