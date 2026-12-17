import {registerMedkitRule} from "../../lib/utilities/medkit.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {buttons, promptSession} from "../../lib/utilities/prompts.mjs?mmm=fcf2b8787cae4e4d8ac9";

let mod = "motos-meticulous-machinations";
let handled = new WeakSet();

async function collect({trigger, actor}) {
    let item = trigger.entity;
    if (item.system.quantity !== 1 || (item.flags[mod].nightmares ?? 0) >= 10 || (item.flags[mod].nightmareAt ?? -86400) + 86400 > game.time.worldTime) return;
    let choice = await buttons(promptSession(actor), item.name, "Did you sleep with this flask on your person?", [["Yes", "yes"], ["No", "no"]]);
    if (choice !== "yes") return;
    let roll = await new Roll("1d100").evaluate();
    await roll.toMessage({speaker: ChatMessage.getSpeaker({actor}), flavor: "Nightmare Flask · collect on 1–25"});
    if (roll.total <= 25) await chrisPremades.utils.genericUtils.update(item, {["flags." + mod + ".nightmares"]: Math.min(10, (item.flags[mod].nightmares ?? 0) + 1), ["flags." + mod + ".nightmareAt"]: game.time.worldTime});
}

function ready({workflow}) {
    if (workflow.item.system.quantity !== 1) { ui.notifications.warn("Separate one flask before using its stored nightmares."); return true; }
    if (workflow.activity.id === "RepelDreamSpell1" && workflow.targets.size !== 1) { ui.notifications.warn("Target the caster of Dream."); return true; }
}
async function resolve({workflow}) {
    if (workflow.aborted || handled.has(workflow)) return;
    handled.add(workflow);
    let n = workflow.item.flags[mod].nightmares ?? 0;
    let {effectUtils, genericUtils, workflowUtils} = chrisPremades.utils;
    if (workflow.activity.id === "RepelDreamSpell1") {
        let caster = workflow.failedSaves?.first();
        if (!caster) return;
        if (n) {
            let roll = await new Roll(String(n) + "d10").evaluate();
            await roll.toMessage({speaker: ChatMessage.getSpeaker({actor: workflow.actor}), flavor: "Nightmare Flask · Dream fails"});
            await workflowUtils.applyDamage([caster], roll.total, "psychic");
        }
        let flask = workflow.actor.items.get(workflow.item.id);
        if (flask) await genericUtils.remove(flask);
        return;
    }
    for (let token of workflow.failedSaves ?? []) {
        let effect = foundry.utils.deepClone(workflow.item.flags[mod].sleep);
        effect.flags[mod] = {nightmaresLeft: n};
        effect.origin = workflow.item.uuid;
        await effectUtils.createEffect(token.actor, effect);
    }
}
async function nightmare({trigger}) {
    let effect = trigger.entity, actor = effect.parent, left = effect.flags[mod].nightmaresLeft;
    if (!left || actor.system.attributes.hp.value < 1) return;
    await chrisPremades.utils.genericUtils.update(effect, {["flags." + mod + ".nightmaresLeft"]: left - 1});
    let roll = await new Roll("1d10").evaluate();
    await roll.toMessage({speaker: ChatMessage.getSpeaker({actor}), flavor: "Trapped Nightmare · psychic damage"});
    await actor.applyDamage([{type: "psychic", value: roll.total}], {mmmNightmare: true});
}
Hooks.on("dnd5e.preApplyDamage", (actor, amount, updates, options) => {
    if (options?.mmmNightmare && actor.system.attributes.hp.value >= 1) updates["system.attributes.hp.value"] = Math.max(1, updates["system.attributes.hp.value"]);
});
Hooks.on("midi-qol.preTargetSave", (target, workflow, details) => {
    if (workflow.item.flags[mod]?.nightmareFlask && workflow.activity.id !== "RepelDreamSpell1" &&
        target.actor.system.attributes.hp.value < target.actor.system.attributes.hp.effectiveMax / 2) details.disadvantage = true;
});

registerItemMacros({identifier: "mmmRareNightmareFlask", name: "Nightmare Flask", rest: [{pass: "long", priority: 50, macro: collect}],
    midi: {item: [{pass: "preItemRoll", priority: 30, macro: ready}, {pass: "rollFinished", priority: 50, macro: resolve}]}});
registerItemMacros({identifier: "mmmTrappedNightmare", name: "Trapped Nightmare", combat: [{pass: "turnStart", priority: 50, macro: nightmare}]});

registerMedkitRule("nightmareFlask", ["nightmares", "nightmareAt"]);
