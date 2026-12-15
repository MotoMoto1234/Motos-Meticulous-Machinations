import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";
import {requireRecipient} from "../../lib/utilities/recipient.mjs?mmm=809d70322e7e450942f5";

let moduleId = "motos-meticulous-machinations";
let resolved = new WeakMap();

async function gainReaction({trigger}) {
    let effect = trigger.entity;
    if (effect.parent.documentName !== "Actor") return;
    let feature = foundry.utils.deepClone(effect.flags[moduleId].reaperReaction);
    await chrisPremades.utils.itemUtils.createItems(effect.parent, [feature], {parentEntity: effect});
}

async function strike({workflow}) {
    if (workflow.aborted || !workflow.activity?.hasAttack || !workflow.damageList?.length) return;
    let seen = resolved.get(workflow) ?? new Set();
    resolved.set(workflow, seen);
    for (let target of [...workflow.hitTargets ?? [], ...workflow.hitTargetsEC ?? []]) {
        let row = workflow.damageList.find(entry => entry.tokenUuid === target.document.uuid || entry.actorUuid === target.actor?.uuid);
        if (!row || seen.has(target.document.uuid) || !(row.hpDamage > 0 || row.tempDamage > 0) ||
            !(row.oldHP > 0 && row.oldHP <= target.actor.system.attributes.hp.effectiveMax / 2)) continue;
        seen.add(target.document.uuid);
        let roll = await new Roll(workflow.isCritical ? "2d8" : "1d8").evaluate();
        await roll.toMessage({speaker: ChatMessage.getSpeaker({actor: workflow.actor}), flavor: "Reaper’s Revenge · necrotic damage"});
        await chrisPremades.utils.workflowUtils.applyDamage([target], roll.total, "necrotic");
    }
}

registerItemMacros({identifier: "mmmRareReapersRevenge", name: "Reaper's Revenge",
    midi: {item: [{pass: "preItemRoll", priority: 30, macro: requireRecipient}]}});
registerItemMacros({identifier: "mmmReapersVigor", name: "Reaper's Revenge",
    effect: [{pass: "created", priority: 50, macro: gainReaction}],
    midi: {actor: [{pass: "rollFinished", priority: 50, macro: strike}]}});
