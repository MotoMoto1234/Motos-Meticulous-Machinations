import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {requireRecipient} from "../../lib/utilities/recipient.mjs?mmm=4f20b322f76d35425579";

let casts = new WeakMap();
let claiming = new WeakSet();
let option = "mmmMaximumPower";
let nonDamage = new Set(["healing", "temphp", "midi-none", "none"]);

function dealsDamage(activity) {
    return activity?.hasDamage && activity.actionType !== "heal" && activity.damage.parts.some(part =>
        !part.types?.size || [...part.types].some(type => !nonDamage.has(type)));
}

function damageDice(roll) {
    return roll?.dice?.length > 0 && !nonDamage.has(roll.options?.type);
}

function maximize(roll) {
    return damageDice(roll) ? roll.reroll({maximize: true}) : roll;
}

async function choose({workflow, args}) {
    let state = casts.get(workflow);
    let first = args[0].roll;
    if (!state?.group || state.decided || workflow.aborted) return first;
    state.decided = true;
    let [result, ...remaining] = await Promise.all([first, ...state.group.slice(1)].map(maximize));
    state.group.splice(1, remaining.length, ...remaining);
    state.accepted = true;
    return result;
}

Hooks.once("ready", () => { CONFIG.MachinationsMaximumPower = {choose}; });

function offerOnCast(workflow, effect) {
    let state = {group: null, decided: false, accepted: false};
    casts.set(workflow, state);
    let collect = workflow.collectOptionalFlagSources.bind(workflow);
    let process = workflow.processDamageRollBonusFlags.bind(workflow);
    let setOther = workflow.setOtherDamageRolls.bind(workflow);

    workflow.collectOptionalFlagSources = function() {
        let sources = state.otherOnly ? {keys: [], owners: {}} : collect();
        if (state.group && !state.decided) {
            sources.keys.push(option);
            sources.owners["flags.midi-qol.optional." + option] = effect;
        }
        return sources;
    };
    workflow.processDamageRollBonusFlags = async function(rolls, ...args) {
        if (!rolls?.some(damageDice) || workflow.aborted) return process(rolls, ...args);
        if (state.accepted) return process(await Promise.all(rolls.map(maximize)), ...args);
        if (state.decided) return process(rolls, ...args);
        state.group = rolls;
        try {
            return await process(rolls, ...args);
        } finally {
            state.group = null;
            state.decided = true;
        }
    };
    workflow.setOtherDamageRolls = async function(rolls, ...args) {
        if (rolls instanceof Roll) rolls = [rolls];
        if (workflow.aborted || !dealsDamage(workflow.otherActivity) || !rolls?.some(damageDice)) return setOther(rolls, ...args);
        if (state.accepted) return setOther(await Promise.all(rolls.map(maximize)), ...args);
        if (state.decided) return setOther(rolls, ...args);
        state.otherOnly = true;
        try {
            return await setOther(await workflow.processDamageRollBonusFlags(rolls), ...args);
        } finally {
            state.otherOnly = false;
        }
    };
}

async function firstCast({workflow, trigger: {entity: effect}}) {
    if (workflow.aborted || workflow.item.type !== "spell" || !(workflow.spellLevel >= 0 && workflow.spellLevel <= 4) ||
        !(dealsDamage(workflow.activity) || dealsDamage(workflow.otherActivity))) return;
    if (!effect.active || !workflow.actor.effects.has(effect.id) || claiming.has(effect)) return;
    claiming.add(effect);
    try {
        let removed = await chrisPremades.utils.genericUtils.deleteEmbeddedDocuments(workflow.actor, "ActiveEffect", [effect.id]);
        if (removed.length && !casts.has(workflow)) offerOnCast(workflow, effect);
    } finally {
        claiming.delete(effect);
    }
}

registerItemMacros({identifier: "mmmRareMaximumPower", name: "Potion of Maximum Power",
    midi: {item: [{pass: "preItemRoll", priority: 50, macro: requireRecipient}]}});
registerItemMacros({identifier: "mmmRareMaximumPowerCast", name: "Potion of Maximum Power",
    midi: {actor: [{pass: "preambleComplete", priority: 50, macro: firstCast}]}});
