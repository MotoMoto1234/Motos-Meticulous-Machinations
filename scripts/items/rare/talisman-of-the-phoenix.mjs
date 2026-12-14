import {registerMedkitRule} from "../../lib/utilities/medkit.mjs?mmm=24370fded662eafe645f";
import {keepStockMaximum} from "../../lib/utilities/stock.mjs?mmm=24370fded662eafe645f";
import {registerD20Wrapper} from "../../lib/utilities/roll.mjs?mmm=24370fded662eafe645f";
import {buttons, promptSession} from "../../lib/utilities/prompts.mjs?mmm=24370fded662eafe645f";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";

let moduleId = "motos-meticulous-machinations";
let offered = new WeakSet();
let spending = new WeakSet();
let initializing = new WeakMap();

async function count(item) {
    if (item.flags[moduleId]?.counted) return;
    if (initializing.has(item)) return initializing.get(item);
    let init = async () => {
        let roll = await new Roll("1d4").evaluate();
        await chrisPremades.utils.genericUtils.update(item, {"system.uses.max": String(roll.total), "system.uses.spent": 0, ["flags." + moduleId + ".counted"]: true});
    };
    let task = init();
    initializing.set(item, task);
    try { await task; } finally { initializing.delete(item); }
}

async function inspect({workflow}) {
    await count(workflow.item);
    ui.notifications.info(workflow.item.name + " · " + workflow.item.system.uses.value + " charges.");
    return true;
}

async function review(wrapped, rolls, config = {}, message = {}) {
    let result = await wrapped(rolls, config, message);
    if (!config.hookNames?.includes("deathSave") || config.simulate || config.midiOptions?.simulate || config.evaluate === false) return result;
    let actor = config.subject;
    let roll = rolls[0];
    if (!roll?._evaluated || roll.isCritical || (!roll.isFumble && roll.total >= (roll.options.target ?? 10)) || offered.has(roll)) return result;
    let item = actor?.items.find(doc => doc.flags["chris-premades"]?.info?.identifier === "talismanOfThePhoenix" && doc.system.quantity > 0);
    if (!item) return result;
    offered.add(roll);
    await count(item);
    let valid = () => actor.items.has(item.id) && item.system.uses.value > 0 && actor.system.attributes.hp.value === 0;
    if (!valid()) return result;
    let session = promptSession(actor, valid);
    let mode = message.rollMode ?? roll.options.rollMode;
    session.rollMode = mode ?? game.settings.get("core", "rollMode");
    if (mode === "blindroll") session.userId = game.users.activeGM?.id;
    else if (mode === "selfroll") session.userId = game.user.id;
    let choice = await buttons(session, item.name, "Spend a charge to turn this failed death save into a success?", [["Spend one charge", "yes"], ["Keep the failure", "no"]]);
    if (choice !== "yes" || !valid() || spending.has(item)) return result;
    spending.add(item);
    try {
        let {genericUtils} = chrisPremades.utils;
        if (item.system.uses.value > 1) await genericUtils.update(item, {"system.uses.spent": item.system.uses.spent + 1});
        else if (item.system.quantity > 1) await genericUtils.update(item, {"system.quantity": item.system.quantity - 1, "system.uses.spent": 0, ["flags." + moduleId + ".counted"]: false});
        else await genericUtils.remove(item);
        roll.options.mmmPhoenixSave = true;
    } finally { spending.delete(item); }
    return result;
}

Hooks.on("dnd5e.rollDeathSave", (rolls, details) => {
    if (!rolls[0]?.options.mmmPhoenixSave) return;
    let successes = details.subject.system.attributes.death.success + 1;
    details.updates = successes >= 3 ? {"system.attributes.death.failure": 0, "system.attributes.death.success": 0} : {"system.attributes.death.success": successes};
    details.chatString = successes >= 3 ? "DND5E.DeathSaveSuccess" : undefined;
});
Hooks.once("ready", () => registerD20Wrapper("phoenixTalisman", review));
registerItemMacros({identifier: "mmmRarePhoenixTalisman", name: "Talisman of the Phoenix",
    midi: {item: [{pass: "preItemRoll", priority: 20, macro: inspect}]}});

registerMedkitRule("talismanOfThePhoenix", ["counted"], keepStockMaximum);
