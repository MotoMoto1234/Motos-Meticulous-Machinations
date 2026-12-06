import {boneTriggers} from "../painted-bone-stone.mjs";
import {initializeWard} from "../painted-juniper-stone.mjs";
import {applyAbilities, chooseAbilities} from "../painted-mustard-stone.mjs";
import {grantSpike} from "../painted-umber-stone.mjs";
import {shareProtection, willingTarget} from "../painted-violet-stone.mjs";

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

export function createPaintedStones({choose, grantAction, ...damageHelpers}) {
    let plans = new WeakMap();

    async function activationPlan(workflow) {
        let item = workflow.actor.items.get(workflow.item.id);
        if (!item || workflow.aborted || workflow.activity.midiProperties?.automationOnly) return;
        let color = item.flags[moduleId]?.paintedStone;
        if (!color || !(workflow.activity.effects?.length || workflow.activity.effects?.size)) return;
        let bearer = workflow.actor;
        let target = color === "violet" ? willingTarget(workflow) : bearer;
        if (!target) return;
        let abilities;
        if (color === "mustard") {
            abilities = await chooseAbilities(bearer, item, choose);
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
        let {target, color, item, abilities, previous} = plan;
        if (color === "violet" && ![...workflow.targets].some(token => token.actor === target)) return;
        let effect = target.effects.find(candidate => stoneColor(candidate) === color && !candidate.disabled
            && !previous.has(candidate) && (candidate.origin === item.uuid || candidate.origin?.startsWith(item.uuid + ".")));
        if (!effect) return;
        if (color === "mustard") await applyAbilities(effect, abilities);
        if (color === "juniper") await initializeWard(effect);
        if (color === "umber") await grantSpike(effect, item, grantAction);
        await replacePrevious(target, effect);
        if (color === "violet") await shareProtection(plan, createBenefit, replacePrevious);
    }

    return {prepare, resolve, ...boneTriggers(damageHelpers)};
}
