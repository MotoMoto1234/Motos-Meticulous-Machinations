import {buttons, promptSession} from "../../lib/utilities/prompts.mjs?mmm=2fbf96c57a942fd1079a";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";
import {requireRecipient, takeRecipient} from "../../lib/utilities/recipient.mjs?mmm=2fbf96c57a942fd1079a";

let choices = new WeakMap();

async function bless({workflow}) {
    let actor = takeRecipient(workflow);
    if (!actor) return;
    let roll = await new Roll("2d10").evaluate();
    await roll.toMessage({speaker: ChatMessage.getSpeaker({actor}), flavor: "Blessing of the Moon Spirit · permanent maximum HP"});
    let parent = await chrisPremades.utils.effectUtils.createEffect(actor, {name: workflow.item.name, img: workflow.item.img, origin: workflow.item.uuid,
        changes: [{key: "system.attributes.hp.tempmax", mode: 2, value: String(roll.total), priority: 20}]});
    if (parent) await chrisPremades.utils.itemUtils.createItems(actor, [foundry.utils.deepClone(workflow.item.flags["motos-meticulous-machinations"].moonlight)], {parentEntity: parent});
}

async function choose({workflow}) {
    let actor = workflow.actor;
    let hd = actor.system.attributes.hd;
    let dice = new Map();
    if (actor.type === "npc") dice.set("d" + hd.denomination, hd.value);
    else for (let cls of hd.classes ?? []) {
        let pool = cls.system.hd;
        dice.set(pool.denomination, (dice.get(pool.denomination) ?? 0) + pool.value);
    }
    if ([...dice.values()].reduce((sum, value) => sum + value, 0) < 3) {
        ui.notifications.warn("Three unspent Hit Dice are required.");
        return true;
    }
    let plan = [];
    for (let i = 0; i < 3; i++) {
        let options = [...dice].filter(([, count]) => count > 0);
        let answer = await buttons(promptSession(actor), workflow.item.name, "While in moonlight, choose Hit Die " + (i + 1) + " of 3.",
            options.map(([die, count]) => [die + " (" + count + " available)", die]));
        if (!options.some(([die]) => die === answer)) return true;
        plan.push(answer);
        dice.set(answer, dice.get(answer) - 1);
    }
    choices.set(workflow, plan);
}

async function spend({workflow}) {
    let plan = choices.get(workflow);
    choices.delete(workflow);
    if (workflow.aborted || !plan) return;
    for (let denomination of plan) {
        if (!(await workflow.actor.rollHitDie({denomination}, {configure: false}))?.length) break;
    }
}

registerItemMacros({identifier: "mmmRareMoonSpirit", name: "Blessing of the Moon Spirit",
    midi: {item: [{pass: "preItemRoll", priority: 20, macro: requireRecipient}, {pass: "rollFinished", priority: 50, macro: bless}]}});
registerItemMacros({identifier: "mmmRareMoonSpiritHitDice", name: "Spend Moonlit Hit Dice",
    midi: {item: [{pass: "preItemRoll", priority: 20, macro: choose}, {pass: "rollFinished", priority: 50, macro: spend}]}});
