import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";
import {chat, dice} from "../../lib/utilities/activity.mjs?mmm=24370fded662eafe645f";
import {moduleId} from "../../lib/utilities/item.mjs?mmm=24370fded662eafe645f";
import {findConfiguredSpell} from "../../lib/utilities/compendium.mjs?mmm=24370fded662eafe645f";

let plucks = new WeakMap();

async function checkFlower({workflow}) {
    if (workflow.aborted) return true;
    let spell = await findConfiguredSpell(workflow.item, "Augury");
    if (!spell) return true;
    plucks.set(workflow, spell.uuid);
}

async function dropPetal({workflow}) {
    let uuid = plucks.get(workflow);
    plucks.delete(workflow);
    if (!uuid || workflow.aborted || await dice(workflow, "1d20") !== 1) return;
    let count = await dice(workflow, "1d6", "New fortune's flowers");
    let calendar = game.time.calendar;
    let date = calendar.format(calendar.add(game.time.worldTime, {day: 30}));
    await chat(workflow, count + " new flowers grow on " + date + " if the ground is suitable.");
    let petal = foundry.utils.deepClone(workflow.item.flags[moduleId].omenPetal);
    let [cast] = Object.values(petal.system.activities);
    cast.spell.uuid = uuid;
    let [item] = await chrisPremades.utils.itemUtils.createItems(workflow.actor, [petal]);
    if (item) await item.system.activities.get(cast._id).use();
}

registerItemMacros({
    identifier: "mmmCommonFortunesFlower",
    name: "Fortune's Flower",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: checkFlower},
        {pass: "rollFinished", priority: 50, macro: dropPetal}
    ]}
});
