import {buttons, promptSession} from "./prompts.mjs?mmm=fcf2b8787cae4e4d8ac9";

export let owned = workflow => workflow.actor.items.get(workflow.item.id);

export let labels = options => Object.entries(options).map(([id, option]) => [game.i18n.localize(option.label ?? option), id]);

export function warn(message) {
    ui.notifications.warn(message);
    return true;
}

export let chat = (workflow, text) =>
    ChatMessage.create({
        speaker: ChatMessage.getSpeaker({actor: workflow.actor}),
        content: foundry.utils.escapeHTML(workflow.item.name + " · " + text)
    });

export async function dice(workflow, formula, label) {
    return roll(formula, label ?? workflow.item.name, workflow.actor);
}

export function pick(workflow, text, choices) {
    return buttons(promptSession(workflow.actor, () => !workflow.aborted), workflow.item.name, text, choices);
}

export function utility(id, name) {
    return {
        _id: id,
        name,
        type: "utility",
        activation: {type: "special", override: true},
        target: {affects: {type: "self"}, override: true},
        consumption: {targets: [], spellSlot: false}
    };
}

export function action(id, name) {
    return {
        ...utility(id, name),
        activation: {type: "action", value: 1, override: true},
        range: {units: "self", override: true}
    };
}

export async function roll(formula, label, actor) {
    let value = await new Roll(formula, actor?.getRollData() ?? {}).evaluate();
    await value.toMessage({speaker: ChatMessage.getSpeaker({actor}), flavor: foundry.utils.escapeHTML(label)});
    return value.total;
}

export let choose = (actor, title, question, list) => buttons(promptSession(actor), title, question, list);

export async function selectDocument(actor, item, title, docs) {
    if (!docs.length) return;
    let id = await choose(
        actor,
        item.name,
        title,
        docs.map((d) => [d.name, d.id])
    );
    return docs.find((d) => d.id === id);
}

export let failed = (w) =>
    [...(w.failedSaves ?? [])].filter((t) =>
        w.saveDisplayData?.some((d) => d.target?.id === t.id && Number.isFinite(Number.parseFloat(d.rollTotal)))
    );

export let useRange = (feet) => ({
    range: {value: feet, units: "ft", override: true},
    target: {affects: {type: "creature", count: "1"}, prompt: true, override: true}
});

export let saveData = (ability, dc) => ({ability: [ability], dc: {calculation: "", formula: String(dc)}});

export let area = (shape, size) => ({
    target: {
        override: true,
        prompt: true,
        affects: {type: "creature"},
        template: {
            type: shape,
            size: String(size),
            count: "1",
            units: "ft",
            ...(shape === "line" ? {width: "5"} : {})
        }
    }
});

export let actionType = (type) => ({activation: {type, value: 1, override: true}});

export function itemUse({stock, recipient, beforeTargetCheck, preItemRoll, rollFinished, plans = new WeakMap()}) {
    async function prepare({workflow}) {
        let item = owned(workflow);
        if (!item || workflow.aborted) return true;
        let id = workflow.activity.id;
        if (stock && await stock(item, id)) return true;
        let affects = workflow.activity.target.affects;
        let target = affects?.type === "self" ? workflow.actor :
            workflow.targets.size === 1 ? workflow.targets.first()?.actor : null;
        let plan = {item, id, target};
        if (await beforeTargetCheck?.(workflow, plan)) return true;
        if (!target && recipient) return warn("Choose one recipient.");
        if (!target && recipient !== false && affects?.count === "1" && affects.type === "creature")
            return warn("Target one creature before using this item.");
        if (await preItemRoll?.(workflow, plan)) return true;
        if (rollFinished) plans.set(workflow, plan);
    }

    async function resolve({workflow}) {
        let plan = plans.get(workflow);
        plans.delete(workflow);
        if (!plan || workflow.aborted) return;
        let target = plan.target;
        if (target && target !== workflow.actor && ![...workflow.targets].some(t => t.actor?.uuid === target.uuid)) return;
        await rollFinished(workflow, plan);
    }

    let passes = [{pass: "preItemRoll", priority: 50, macro: prepare}];
    if (rollFinished) passes.push({pass: "rollFinished", priority: 50, macro: resolve});
    return passes;
}
