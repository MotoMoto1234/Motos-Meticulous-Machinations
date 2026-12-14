let moduleId = "motos-meticulous-machinations";
let stoneColor = effect => effect.flags?.[moduleId]?.stone;

async function replacePrevious(actor, current) {
    for (let previous of actor.effects.filter(effect => effect.id !== current.id && stoneColor(effect) && !effect.disabled && !effect.isSuppressed
        && effect.flags[moduleId].uncommonKind === "paintedStone")) {
        await chrisPremades.utils.genericUtils.remove(previous);
    }
}

function createBenefit(plan, actor) {
    let base = plan.item.effects.find(effect => stoneColor(effect) === plan.color);
    let data = base.toObject ? base.toObject() : structuredClone(base);
    delete data._id;
    data.name = plan.item.name;
    data.img = plan.item.img;
    data.origin = plan.item.uuid;
    return chrisPremades.utils.effectUtils.createEffect(actor, data, {animate: false});
}

export function stoneActivities({targetFor, choose, apply, share} = {}) {
    let plans = new WeakMap();

    async function activationPlan(workflow) {
        let item = workflow.actor.items.get(workflow.item.id);
        if (!item || workflow.aborted || workflow.activity.midiProperties?.automationOnly) return;
        let color = item.flags[moduleId]?.paintedStone;
        if (!color || !(workflow.activity.effects?.length || workflow.activity.effects?.size)) return;
        let bearer = workflow.actor;
        let target = targetFor ? targetFor(workflow) : bearer;
        if (!target) return;
        let abilities;
        if (choose) {
            abilities = await choose(bearer, item);
            if (!abilities) return;
        }
        return {bearer, target, color, item, abilities,
            previous: new Set(target.effects.filter(effect => stoneColor(effect) === color))};
    }

    async function prepare(workflow) {
        if (!plans.has(workflow)) plans.set(workflow, activationPlan(workflow));
        return !(await plans.get(workflow));
    }

    async function resolve(workflow) {
        let prepared = plans.get(workflow);
        plans.delete(workflow);
        let plan = await prepared;
        if (!plan || workflow.aborted) return;
        let {target, color, item, previous} = plan;
        if (targetFor && ![...workflow.targets].some(token => token.actor === target)) return;
        let effect = target.effects.find(candidate => stoneColor(candidate) === color && !candidate.disabled
            && !previous.has(candidate) && (candidate.origin === item.uuid || candidate.origin?.startsWith(item.uuid + ".")));
        if (!effect) return;
        await apply?.(effect, plan);
        await replacePrevious(target, effect);
        await share?.(plan, createBenefit, replacePrevious);
    }

    return [
        {pass: "preItemRoll", priority: 50, macro: ({workflow}) => prepare(workflow)},
        {pass: "rollFinished", priority: 50, macro: ({workflow}) => resolve(workflow)}
    ];
}
