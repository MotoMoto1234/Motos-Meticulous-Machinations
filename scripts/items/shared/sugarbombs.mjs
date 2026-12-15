import {state, kind, remove, timedEffect as effect} from "../../lib/utilities/effect.mjs?mmm=809d70322e7e450942f5";

let plans = new WeakMap();

export async function prepareSugarbomb({workflow}, chooseChanges) {
    let item = workflow.actor.items.get(workflow.item.id);
    let rule = state(workflow.item).uncommon;
    if (!item || workflow.aborted || rule?.special !== "sugar") return true;
    let extra = chooseChanges ? await chooseChanges(workflow.actor, item) : [];
    if (!extra) return true;
    plans.set(workflow, {item, seconds: rule.seconds, changes: [...(rule.changes ?? []), ...extra]});
}

export async function resolveSugarbomb({workflow}, flags = {}, grantBenefit, macros) {
    let plan = plans.get(workflow);
    plans.delete(workflow);
    if (!plan || workflow.aborted) return;
    let {item, seconds, changes} = plan;
    let actor = workflow.actor;
    let previous = kind(actor, "sugar");
    if (previous) await remove(previous);
    let parent = await effect(actor, item, item.name, seconds, {
        changes, macros, flags: {uncommonKind: "sugar", ...flags}
    });
    if (parent && grantBenefit) await grantBenefit(actor, item, parent);
    if (previous) {
        let [save] = (await actor.rollSavingThrow({ability: "con", target: 13})) ?? [];
        if (save && save.total < 13) await effect(actor, item, "Upset Stomach", 60, {statuses: ["poisoned"]});
    }
}
