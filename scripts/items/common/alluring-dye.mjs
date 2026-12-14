import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";
import {moduleId} from "../../lib/utilities/item.mjs?mmm=24370fded662eafe645f";
import {ask, promptSession} from "../../lib/utilities/prompts.mjs?mmm=24370fded662eafe645f";
import {dice} from "../../lib/utilities/activity.mjs?mmm=24370fded662eafe645f";

let colors = new WeakMap();

async function chooseColor({workflow}) {
    let response = await ask(promptSession(workflow.actor), {
        title: workflow.item.name,
        content: "Enter the color applied.",
        inputs: [["text", [{name: "color", label: "Dye color"}]]],
        buttons: "okCancel"
    });
    let color = String(response?.color ?? "").trim().toLowerCase();
    if (!response?.buttons || !color || workflow.aborted) return true;
    colors.set(workflow, color);
}

async function applyColor({workflow}) {
    let color = colors.get(workflow);
    colors.delete(workflow);
    if (!color || workflow.aborted) return;
    let {actor, item} = workflow;
    let last = actor.flags[moduleId]?.dye;
    let time = game.time.worldTime;
    let reapplied = (last?.reapplied ?? []).filter(t => time - t < 864000);
    if (last) reapplied.push(time);
    async function apply(id, seconds) {
        let data = item.effects.get(id).toObject();
        delete data._id;
        data.origin = item.uuid;
        if (seconds) data.duration.seconds = seconds;
        await chrisPremades.utils.effectUtils.createEffect(actor, data, {animate: false});
    }
    if (color !== last?.color) await apply("AlluringDyeSave1");
    if (reapplied.length > 1 && await dice(workflow, "1d4") === 1)
        await apply("AlluringDyeShock", 86400 * await dice(workflow, "1d6"));
    await actor.setFlag(moduleId, "dye", {time, color, reapplied});
}

registerItemMacros({
    identifier: "mmmCommonAlluringDye",
    name: "Alluring Dye",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: chooseColor},
        {pass: "rollFinished", priority: 50, macro: applyColor}
    ]}
});
