import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";
import {castWithCrystal, exchangeCrystal} from "../shared/mind-crystal-casting.mjs?mmm=809d70322e7e450942f5";
import {buttons, promptSession} from "../../lib/utilities/prompts.mjs?mmm=809d70322e7e450942f5";

let pending = new WeakMap();

async function mark({workflow}) {
    if (workflow.aborted || workflow.mmmMindCrystalSpent) return;
    let targets = [...workflow.targets].filter(token => token.actor);
    if (!targets.length) { workflow.aborted = true; ui.notifications.warn("Choose the creature affected by Heightened Mind Crystal."); return; }
    let id = targets.length === 1 ? targets[0].document.uuid : await buttons(promptSession(workflow.actor), "Mind Crystal (Heightened)",
        "Choose the creature that has disadvantage on its first save.", targets.map(token => [token.name, token.document.uuid]));
    if (!targets.some(token => token.document.uuid === id)) { workflow.aborted = true; return; }
    await exchangeCrystal(workflow);
    if (workflow.mmmMindCrystalSpent) pending.set(workflow, id);
}

Hooks.on("midi-qol.preTargetSave", (target, workflow, details) => {
    if (!pending.has(workflow) || pending.get(workflow) !== target.document?.uuid) return;
    details.disadvantage = true;
    pending.delete(workflow);
});

registerItemMacros({identifier: "mmmRareHeightenedCrystal", name: "Mind Crystal (Heightened)",
    midi: {item: [{pass: "rollFinished", priority: 50, macro: ({workflow}) => castWithCrystal(workflow, "mmmHeightenedCrystalSpell", () => ({}))}]}});
registerItemMacros({identifier: "mmmHeightenedCrystalSpell", name: "Heightened Spell",
    midi: {item: [{pass: "preambleComplete", priority: 10, macro: mark}]}});
