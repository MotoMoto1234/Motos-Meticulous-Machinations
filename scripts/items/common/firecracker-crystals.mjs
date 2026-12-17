import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {checkStock, countBag} from "../../lib/utilities/stock.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {chat, dice, owned, pick, warn} from "../../lib/utilities/activity.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {moduleId} from "../../lib/utilities/item.mjs?mmm=fcf2b8787cae4e4d8ac9";

let throws = new WeakMap();

async function chooseCrystal(context) {
    if (await checkStock(context)) return true;
    let {workflow} = context;
    let item = owned(workflow);
    let contents = item.flags[moduleId].crystals;
    if (!contents?.length) return warn("There are no crystals left in this bag.");
    let choices = [...new Set(contents)].map(n => [crystalResults[n - 1] ?? "Black mystery crystal", String(n)]);
    let color = Number(await pick(workflow, "Choose one remaining crystal.", choices));
    if (!contents.includes(color)) return true;
    throws.set(workflow, {color, quantity: item.system.quantity, spent: item.system.uses.spent});
}

Hooks.on("dnd5e.activityConsumption", (activity, usage, message, updates) => {
    let plan = throws.get(usage.workflow);
    if (!plan || activity.id !== usage.workflow.activity.id) return;
    let item = owned(usage.workflow);
    let contents = [...item?.flags[moduleId]?.crystals ?? []];
    let index = contents.indexOf(plan.color);
    if (!item || index < 0 || item.system.quantity !== plan.quantity || item.system.uses.spent !== plan.spent) return false;
    let row = updates.item.find(entry => entry._id === item.id);
    if (!row && !updates.delete.includes(item.id)) return false;
    if (row && (row["system.uses.spent"] ?? row.system?.uses?.spent) === undefined) return false;
    let remaining = row?.["system.quantity"] ?? row?.system?.quantity;
    if (remaining > 0 && remaining === plan.quantity - 1) {
        Object.assign(row, countBag(item, {stock: item.flags[moduleId].stockFormula}));
    } else if (row && plan.spent + 1 < Number(item.system.uses.max)) {
        contents.splice(index, 1);
        row["flags." + moduleId + ".crystals"] = contents;
    }
    plan.paid = true;
});

async function releaseCrystal({workflow}) {
    let plan = throws.get(workflow);
    throws.delete(workflow);
    if (!plan?.paid || workflow.aborted) return;
    let color = plan.color;
    while (color === 8) color = await dice(workflow, "1d8");
    await chat(workflow, crystalResults[color - 1] + " until end of turn.");
}

let crystalResults = [
    "Red flame",
    "Orange flash and citrus scent",
    "Yellow sparks",
    "Green smoke",
    "Blue bubbles",
    "Purple music",
    "White glitter"
];

registerItemMacros({
    identifier: "mmmCommonFirecrackerCrystals",
    name: "Firecracker Crystals",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: chooseCrystal},
        {pass: "rollFinished", priority: 50, macro: releaseCrystal}
    ]}
});
