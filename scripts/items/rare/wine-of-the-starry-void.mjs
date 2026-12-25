import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {requireRecipient, takeRecipient} from "../../lib/utilities/recipient.mjs?mmm=4f20b322f76d35425579";
import {registerD20Wrapper} from "../../lib/utilities/roll.mjs?mmm=4f20b322f76d35425579";
import {buttons, promptSession} from "../../lib/utilities/prompts.mjs?mmm=4f20b322f76d35425579";

async function resolve({workflow}) {
    let actor = takeRecipient(workflow);
    if (!actor) return;
    let roll = await new Roll("10d20").evaluate();
    let faces = roll.dice[0].results.map(entry => entry.result);
    let effect = await chrisPremades.utils.effectUtils.createEffect(actor, {
        name: workflow.item.name, img: workflow.item.img, origin: workflow.item.uuid,
        flags: {"motos-meticulous-machinations": {starryDice: faces}}
    });
    if (effect) await roll.toMessage({speaker: ChatMessage.getSpeaker({actor}), flavor: workflow.item.name});
}

registerItemMacros({
    identifier: "mmmRareStarryVoid",
    name: "Wine of the Starry Void",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: requireRecipient},
        {pass: "rollFinished", priority: 50, macro: resolve}
    ]}
});

let moduleId = "motos-meticulous-machinations";
let reviewing = new WeakSet();

export async function selectStoredDice(rolls, faces, choose) {
    let available = [...faces], selected = [];
    for (let roll of rolls.filter(roll => roll.validD20Roll && !roll._evaluated)) {
        if (!available.length) break;
        let answer = await choose(available);
        if (typeof answer !== "string" || !/^\d+$/.test(answer) || Number(answer) >= available.length) return;
        selected.push([roll.d20, available.splice(Number(answer), 1)[0]]);
    }
    return {available, selected};
}

async function useStoredDice(wrapped, rolls, config = {}, message = {}) {
    if (!rolls.length || config.evaluate === false || config.simulate || config.midiOptions?.simulate ||
        !config.hookNames?.some(key => ["attack", "abilityCheck", "AbilityCheck", "SavingThrow", "deathSave"].includes(key))) {
        return wrapped(rolls, config, message);
    }
    let actor = config.subject?.actor ?? config.subject;
    let effect = actor?.appliedEffects?.find(effect => effect.active && effect.flags[moduleId]?.starryDice?.length);
    if (!effect) return wrapped(rolls, config, message);
    let cancel = () => {
        rolls.length = 0;
        return wrapped(rolls, config, message);
    };
    if (reviewing.has(effect)) return cancel();
    reviewing.add(effect);
    try {
        let original = [...effect.flags[moduleId].starryDice];
        let plan = await selectStoredDice(rolls, original, available => {
            let session = promptSession(actor);
            session.rollMode = message.rollMode ?? rolls[0]?.options?.rollMode ?? game.settings.get("core", "rollMode");
            if (message.rollMode === "blindroll") session.userId = game.users.activeGM?.id;
            return buttons(session, effect.name, "Assign one stored d20 to this roll.", available.map((face, index) => [String(face), String(index)]));
        });
        if (!plan) return cancel();
        let {available, selected} = plan;
        if (!selected.length) return wrapped(rolls, config, message);
        if (!actor.effects.has(effect.id) || effect.flags[moduleId].starryDice.join() !== original.join()) return cancel();
        for (let [die, face] of selected) {
            die.results = [{result: face, active: true}];
            die._evaluated = true;
        }
        let result = await wrapped(rolls, config, message);
        if (rolls.some(roll => roll._evaluated)) {
            if (available.length) await chrisPremades.utils.genericUtils.update(effect, {["flags." + moduleId + ".starryDice"]: available});
            else await chrisPremades.utils.genericUtils.remove(effect);
        }
        return result;
    } finally { reviewing.delete(effect); }
}

Hooks.once("ready", () => registerD20Wrapper("starryVoid", useStoredDice));
