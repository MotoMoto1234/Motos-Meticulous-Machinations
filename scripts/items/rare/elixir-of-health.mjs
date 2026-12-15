import {buttons, promptSession} from "../../lib/utilities/prompts.mjs?mmm=809d70322e7e450942f5";
import {requireRecipient} from "../../lib/utilities/recipient.mjs?mmm=809d70322e7e450942f5";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";

let cures = new Map([
    ["blinded", "Blinded"], ["deafened", "Deafened"], ["paralyzed", "Paralyzed"],
    ["poisoned", "Poisoned"], ["diseased", "Diseased"], ["disease", "Diseased"]
]);
let recipients = new WeakMap();

function matches(effect) {
    return [...effect.statuses].some(status => cures.has(status));
}

function concentration(effect) {
    return effect.statuses.has("concentrating") || /^concentrating:/i.test(effect.name);
}

function canEndSource(source, actor) {
    return source?.documentName === "ActiveEffect" && source.parent === actor && !concentration(source) &&
        [...source.statuses].every(status => cures.has(status)) &&
        source.getDependents().every(child => child.documentName === "ActiveEffect" && child.parent === actor &&
            child.statuses.size && [...child.statuses].every(status => cures.has(status)) && !concentration(child));
}

async function prepare({workflow}) {
    if (requireRecipient({workflow})) return true;
    let actor = workflow.targets.first().actor;
    let valid = () => !workflow.aborted && workflow.targets.size === 1 && workflow.targets.first()?.actor === actor;
    let names = new Set(actor.appliedEffects.flatMap(effect => [...effect.statuses].filter(s => cures.has(s)).map(s => cures.get(s))));
    let message = names.size ? "Use one dose to cure " + [...names].join(", ") + "?"
        : "No matching status is active. Use one dose for a disease tracked at the table?";
    let answer = await buttons(promptSession(actor, valid), workflow.item.name, message, [["Use elixir", "use"], ["Cancel", "cancel"]]);
    if (answer !== "use" || !valid()) return true;
    recipients.set(workflow, actor);
}

async function drink({workflow}) {
    let actor = recipients.get(workflow);
    recipients.delete(workflow);
    if (!actor || workflow.aborted || workflow.targets.size !== 1 || workflow.targets.first()?.actor !== actor) return;
    let {genericUtils} = chrisPremades.utils;
    let sources = new Set();
    for (let effect of actor.appliedEffects.filter(matches)) {
        if (!actor.appliedEffects.includes(effect)) continue;
        let remaining = [...effect.statuses].filter(status => !cures.has(status));
        if (remaining.length || concentration(effect)) {
            await genericUtils.update(effect, {statuses: remaining});
            continue;
        }
        if (effect.parent !== actor) {
            await genericUtils.update(effect, {disabled: true});
            continue;
        }
        if (effect.getDependents().length) {
            if (canEndSource(effect, actor)) sources.add(effect);
            await genericUtils.update(effect, {statuses: []});
            continue;
        }
        let source = effect.origin && await fromUuid(effect.origin);
        if (source !== effect && canEndSource(source, actor)) sources.add(source);
        await genericUtils.remove(effect);
    }
    for (let source of sources) {
        if (actor.effects.has(source.id) && canEndSource(source, actor)) await genericUtils.remove(source);
    }
}

registerItemMacros({identifier: "mmmRareElixirOfHealth", name: "Elixir of Health", midi: {item: [
    {pass: "preItemRoll", priority: 50, macro: prepare},
    {pass: "rollFinished", priority: 50, macro: drink}
]}});
