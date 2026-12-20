import {dice, chat} from "../../lib/utilities/activity.mjs?mmm=c2c558221e75cd487e16";
import {stageItemUse, takeItemUse} from "../../lib/utilities/recipient.mjs?mmm=c2c558221e75cd487e16";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";
import {registerD20Wrapper} from "../../lib/utilities/roll.mjs?mmm=c2c558221e75cd487e16";
import {buttons, promptSession} from "../../lib/utilities/prompts.mjs?mmm=c2c558221e75cd487e16";
import {spendOne} from "../../lib/utilities/item.mjs?mmm=c2c558221e75cd487e16";

let pending = new Set();
let used = new WeakSet();

function naturalOne(roll) {
    if (!roll?.validD20Roll || used.has(roll)) return;
    return roll.d20.results.find(die => die.active && !die.discarded && !die.rerolled && die.result === 1);
}

function availableFoot(actor) {
    return actor?.items.find(item => item.flags["chris-premades"]?.info?.identifier === "luckyFoot" &&
        item.system.quantity > 0 && item.system.uses.spent < Number(item.system.uses.max));
}

function eligible(message) {
    let raw = message?.rolls?.[0];
    if (!raw || message.flags?.["midi-qol"]?.obscureRoll || message.blind) return false;
    try {
        let roll = typeof raw === "string" ? Roll.fromJSON(raw) : raw instanceof Roll ? raw : Roll.fromData(raw);
        return !!naturalOne(roll) && !!availableFoot(ChatMessage.implementation.getSpeakerActor(message.speaker));
    } catch (error) {
        console.warn("Machinations could not read the Lucky Foot roll", error);
        return false;
    }
}

async function replaceDie(actor, roll, foot) {
    let old = naturalOne(roll);
    if (!old || !foot || pending.has(foot.uuid)) return roll;
    pending.add(foot.uuid);
    try {
        let die = await new CONFIG.Dice.D20Die({
            number: 1, modifiers: roll.d20.modifiers.filter(modifier => /^(min|max)/.test(modifier))
        }).evaluate();
        if (availableFoot(actor) !== foot || naturalOne(roll) !== old) return roll;
        await spendOne(foot);
        used.add(roll);
        old.rerolled = true;
        old.active = false;
        roll.d20.results.push(...die.results);
        roll.resetFormula();
        roll._total = await roll._evaluateASTAsync(CONFIG.Dice.parser.toAST(roll.terms));
        return roll;
    } finally {
        pending.delete(foot.uuid);
    }
}

async function offerOutsidePicker(wrapped, rolls, config = {}, message = {}) {
    let result = await wrapped(rolls, config, message);
    if (config.simulate || config.midiOptions?.simulate || config.evaluate === false) return result;
    let names = config.hookNames ?? [];
    if (!names.some(key => ["AbilityCheck", "abilityCheck", "SavingThrow", "deathSave"].includes(key))) return result;
    let blind = message.rollMode === "blindroll" || message.data?.flags?.["midi-qol"]?.obscureRoll;
    let outside = blind || names.includes("deathSave") || names.includes("initiativeDialog");
    if (!outside && rolls.length < 2) return result;
    let actor = config.subject?.actor ?? config.subject;
    for (let [index, roll] of rolls.entries()) {
        if ((!outside && index === 0) || !naturalOne(roll)) continue;
        let foot = availableFoot(actor);
        if (!foot || pending.has(foot.uuid)) continue;
        let valid = () => availableFoot(actor) === foot && !!naturalOne(roll);
        let session = promptSession(actor, valid);
        session.rollMode = blind ? "blindroll" : message.rollMode ?? roll.options.rollMode;
        if (session.rollMode === "blindroll") session.userId = game.users.activeGM?.id;
        let answer = await buttons(session, "Lucky Foot", "Use the foot to replace this natural 1?",
            [["Use Lucky Foot", "use"], ["Keep roll", "keep"]]);
        if (answer === "use" && valid()) await replaceDie(actor, roll, foot);
    }
    return result;
}

Hooks.once("ready", () => {
    CONFIG.MachinationsLuckyFoot = {
        eligible,
        reroll: ({actor, args}) => replaceDie(actor, args[0].roll, availableFoot(actor))
    };
    registerD20Wrapper("luckyFoot", offerOutsidePicker);
});

async function replaceOffSheetDie({workflow}) {
    if (!takeItemUse(workflow)) return;
    await dice(workflow, "1d20", "Lucky Foot · replacement die");
    await chat(workflow, "Apply the original check or save modifiers to this die.");
}

registerItemMacros({
    identifier: "mmmCommonLuckyFoot",
    name: "Lucky Foot",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: stageItemUse},
        {pass: "rollFinished", priority: 50, macro: replaceOffSheetDie}
    ]}
});
