import {buttons, promptSession} from "../../lib/utilities/prompts.mjs?mmm=809d70322e7e450942f5";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";
import {grantConsumableAction} from "../../lib/utilities/item.mjs?mmm=809d70322e7e450942f5";
import {requireRecipient, takeRecipient} from "../../lib/utilities/recipient.mjs?mmm=809d70322e7e450942f5";

let plans = new WeakMap();
let exploded = new WeakSet();

async function choose({workflow}) {
    if (requireRecipient({workflow})) return true;
    let choices = Object.entries(CONFIG.DND5E.damageTypes).map(([key, type]) => [game.i18n.localize(type.label), key]);
    let choice = await buttons(promptSession(workflow.actor), workflow.item.name, "Choose the troll’s damage type.", choices);
    if (!choices.some(([, key]) => key === choice)) return true;
    plans.set(workflow, choice);
}

async function drink({workflow}) {
    let actor = takeRecipient(workflow);
    let type = plans.get(workflow);
    plans.delete(workflow);
    if (!actor || !type) return;
    let feature = foundry.utils.deepClone(workflow.item.flags["motos-meticulous-machinations"].spittle);
    feature.system.activities.ElementalSpit001.damage.parts[0].types = [type];
    await grantConsumableAction(actor, workflow.item, feature);
}

async function backlash({workflow}) {
    if (workflow.aborted || exploded.has(workflow) || workflow.targets.size !== 1 || workflow.saveRolls?.length !== 1) return;
    let d20 = workflow.saveRolls[0].dice.find(die => die.faces === 20);
    if (!d20?.results.some(result => result.active && result.result === 20)) return;
    let parent = await fromUuid(workflow.item.flags["motos-meticulous-machinations"].grantEffect);
    if (!parent?.active || exploded.has(workflow)) return;
    exploded.add(workflow);
    let type = [...workflow.activity.damage.parts[0].types][0];
    await chrisPremades.utils.genericUtils.remove(parent);
    let roll = await new Roll("6d6").evaluate();
    await roll.toMessage({speaker: ChatMessage.getSpeaker({actor: workflow.actor}), flavor: "Elemental Spittle · " + type});
    await chrisPremades.utils.workflowUtils.applyDamage([workflow.token], roll.total, type);
}

registerItemMacros({identifier: "mmmRareElementalSpittle", name: "Elixir of Elemental Spittle",
    midi: {item: [{pass: "preItemRoll", priority: 50, macro: choose}, {pass: "rollFinished", priority: 50, macro: drink}]}});
registerItemMacros({identifier: "mmmRareElementalSpit", name: "Elemental Spit", midi: {item: [{pass: "rollFinished", priority: 50, macro: backlash}]}});
