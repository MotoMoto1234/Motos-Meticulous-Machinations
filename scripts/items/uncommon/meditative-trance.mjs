import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";

import {buttons, promptSession} from "../../lib/utilities/prompts.mjs?mmm=fcf2b8787cae4e4d8ac9";

let moduleId = "motos-meticulous-machinations";
let confirmed = new WeakSet();
let reminders = new WeakSet();
let prompting = new Set();

function available(item) {
    return item?.flags[moduleId]?.meditativeTrance && item.system.quantity > 0 && item.system.uses.spent === 0;
}

function canStartRest(actor) {
    return actor.isOwner && actor.type !== "vehicle" && (game.user.isGM || game.settings.get("dnd5e", "allowRests"));
}

async function ask(actor, valid, reminder) {
    if (prompting.has(actor.uuid)) return false;
    prompting.add(actor.uuid);
    try {
        let permitted = canStartRest(actor);
        let body = reminder
            ? "Your short rest is complete. Ask the GM if you can drink Meditative Trance to gain the benefits of a long rest as well."
            : "Ask the GM before drinking. One potion grants the benefits of a long rest in the time of a short rest, even if you have already taken a long rest in the past 24 hours.";
        let instructions = permitted
            ? "Choosing to drink expends one potion and opens the long-rest window. Closing that window leaves the potion spent."
            : "Your world restricts rests. Ask the GM to use the potion from your sheet.";
        let content = '<section style="padding:12px 16px;border-left:3px solid #b899d6;background:#30223b;color:#fcf5ff"><p><i>A scent of lavender and citrus rises from the violet potion.</i></p><p>'
            + body + "</p><p><strong>" + instructions + "</strong></p></section>";
        let choices = [["Keep the potion", "keep"]];
        if (permitted) choices.push(["GM approved · Expend 1 potion and start long rest", "drink"]);
        let choice = await buttons(promptSession(actor, valid), "Meditative Trance", content, choices, {notice: reminder});
        return choice === "drink" && permitted && valid();
    } finally {
        prompting.delete(actor.uuid);
    }
}

async function remind(workflow) {
    if (reminders.has(workflow)) return true;
    reminders.add(workflow);
    let actor = workflow.actor;
    let item = actor.items.get(workflow.item.id);
    let valid = () => !workflow.aborted && available(item) && actor.items.get(item.id) === item && item.system.equipped;
    if (!valid()) return true;
    let potions = actor.items.filter(i => available(i) && i.system.equipped && (i.system.attunement !== "required" || i.system.attuned));
    if (potions.at(-1) !== item || !await ask(actor, valid, true)) return true;
    let drink = item.system.activities.get(item.flags[moduleId].meditativeTrance);
    await MidiQOL.completeActivityUse(drink, {midiOptions: {workflowOptions: {meditativeTranceApproved: true}}}, {configure: false});
    return true;
}

async function confirmDrink(workflow) {
    let actor = workflow.actor;
    let item = actor.items.get(workflow.item.id);
    let valid = () => !workflow.aborted && available(item) && actor.items.get(item.id) === item;
    if (!valid()) return true;
    if (!workflow.workflowOptions?.meditativeTranceApproved && !await ask(actor, valid, false)) return true;
    if (!valid() || !canStartRest(actor)) return true;
    confirmed.add(workflow);
}

async function rest(workflow) {
    if (!confirmed.delete(workflow) || workflow.aborted) return;
    let card = workflow.chatCard;
    let spent = card?.system?.deltas ?? card?.getFlag("dnd5e", "use.consumed");
    let id = workflow.item.id;
    let paid = spent?.deleted?.some(item => item._id === id) || spent?.item?.[id]?.some(change =>
        (change.keyPath === "system.quantity" && change.delta === -1) || (change.keyPath === "system.uses.spent" && change.delta === 1));
    if (!paid) {
        ui.notifications.warn("Meditative Trance could not verify a spent potion. Check the item card and inventory before starting a long rest.");
        return;
    }
    let duration = CONFIG.DND5E.restTypes.short.duration[game.settings.get("dnd5e", "restVariant")];
    await workflow.actor.longRest({dialog: true, chat: true, duration, newDay: false, advanceTime: false, advanceBastionTurn: false});
}

Hooks.once("ready", () => {
    let module = game.modules.get(moduleId);
    module.api = {...module.api, meditativeTrance: {remind, confirmDrink, rest}};
});

async function onShortRestReminder({workflow}) {
    return await remind(workflow);
}

async function onDrinkForAMeditativeRest({workflow}) {
    return await confirmDrink(workflow);
}

async function onDrinkForAMeditativeRestEvent({workflow}) {
    return await rest(workflow);
}

registerItemMacros({
    identifier: "mmmUncommonMeditativeTrance",
    name: "Meditative Trance",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: onShortRestReminder, activities: ["mmmShortRestReminder"]},
            {pass: "preItemRoll", priority: 50, macro: onDrinkForAMeditativeRest, activities: ["mmmDrinkForAMeditativeRest"]},
            {pass: "rollFinished", priority: 50, macro: onDrinkForAMeditativeRestEvent, activities: ["mmmDrinkForAMeditativeRest"]}
        ]
    }
});
