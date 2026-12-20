import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";

import {ask, promptSession} from "../../lib/utilities/prompts.mjs?mmm=c2c558221e75cd487e16";
import {dice, warn} from "../../lib/utilities/activity.mjs?mmm=c2c558221e75cd487e16";

let mod = "motos-meticulous-machinations";
let pending = new WeakSet();

function hitDice(actor) {
    let hd = actor.system.attributes.hd;
    let dice = actor.type === "npc" ? [`d${hd?.denomination}`] :
        Array.from(hd?.classes ?? [], cls => cls.system.hd.denomination);
    return [...new Set(dice)].filter(die => /^d[1-9]\d*$/.test(die));
}

async function heal(actor, die) {
    let hd = actor.system.attributes.hd;
    let available = actor.type === "npc" ? hd.value :
        hd.classes.some(cls => cls.system.hd.denomination === die && cls.system.hd.value > 0);
    if (available) return actor.rollHitDie({denomination: die, modifyHitDice: false});

    // Actor5e.rollHitDie refuses an exhausted denomination even when modifyHitDice is false.
    let minimum = game.settings.get("dnd5e", "rulesVersion") === "modern" ? 1 : 0;
    let rolls = await CONFIG.Dice.BasicRoll.build({
        subject: actor, hookNames: ["hitDie"], denomination: die, modifyHitDice: false,
        rolls: [{parts: [`max(${minimum}, 1${die} + @abilities.con.mod)`], data: actor.getRollData()}]
    }, {configure: false}, {data: {speaker: ChatMessage.getSpeaker({actor}),
        flavor: "Grandma's Turnip Soup", "flags.dnd5e.roll": {type: "hitDie"}}});
    if (rolls.length) await actor.applyDamage(-rolls[0].total);
}

async function chooseDice(workflow, count) {
    let {actor} = workflow;
    let dice = hitDice(actor);
    if (!dice.length || !Number.isInteger(count) || count < 1 || count > 4) return;
    let options = [...dice.map(value => ({label: value, value})), {label: "Skip this die", value: "skip"}];
    let fields = Array.from({length: count}, (_, i) => ({name: "die" + i, label: "Hit Die " + (i + 1),
        options: {currentValue: dice[0], options}}));
    let reply = await ask(promptSession(actor, () => !workflow.aborted), {
        title: "Grandma's Turnip Soup", content: "The soup is eaten. Choose your free Hit Dice for this short rest. Each adds your Constitution modifier. Closing skips the healing.",
        inputs: [["selectOption", fields]], buttons: "okCancel"
    });
    if (!reply?.buttons || reply.buttons === "cancel" || workflow.aborted) return;
    for (let field of fields) {
        let die = reply[field.name];
        if (dice.includes(die)) await heal(actor, die);
    }
}

function prepare(workflow) {
    if (workflow.aborted || workflow.item.flags?.[mod]?.soupActivity !== workflow.activity.id) return;
    if (!hitDice(workflow.actor).length) return warn("This creature has no Hit Die denomination to roll.");
    pending.add(workflow);
}

async function finish(workflow) {
    if (!pending.delete(workflow) || workflow.aborted) return;
    await chooseDice(workflow, workflow.utilityRoll?.total);
}

export async function applySoup(workflow) {
    await chooseDice(workflow, await dice(workflow, "1d4"));
    return true;
}

export let soupActivities = {rollFinished: applySoup};

Hooks.once("ready", () => {
    let module = game.modules.get(mod);
    module.api = {...module.api, grandmasTurnipSoup: {prepare, finish}};
});

async function onEatDuringShortRest({workflow}) {
    return await prepare(workflow);
}

async function onEatDuringShortRestEvent({workflow}) {
    return await finish(workflow);
}

registerItemMacros({
    identifier: "mmmCommonGrandmasTurnipSoup",
    name: "Grandma's Turnip Soup",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: onEatDuringShortRest, activities: ["mmmEatDuringShortRest"]},
            {pass: "rollFinished", priority: 50, macro: onEatDuringShortRestEvent, activities: ["mmmEatDuringShortRest"]}
        ]
    }
});
