import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=e2c636f045d744196ea5";
import {requireRecipient} from "../../lib/utilities/recipient.mjs?mmm=e2c636f045d744196ea5";

let mod = "motos-meticulous-machinations";
let busy = new Set();
let time = () => game.time.worldTime;

async function initialize({trigger}) {
    let effect = trigger.entity;
    if (effect.parent.documentName !== "Actor") return;
    let feature = foundry.utils.deepClone(effect.flags[mod].recovery);
    feature.flags[mod] = {mushroomEffect: effect.uuid};
    await chrisPremades.utils.itemUtils.createItems(effect.parent, [feature], {parentEntity: effect});
}
async function wisdom({trigger}) {
    let effect = trigger.entity;
    if (effect.parent.documentName !== "Actor") return;
    await chrisPremades.utils.effectUtils.createEffect(effect.parent, {...foundry.utils.deepClone(effect.flags[mod].wisdom), origin: effect.origin});
}
async function turn({trigger}) {
    let table = await fromUuid("Compendium.dnd5e.tables24.RollTable.phbsplConfusionB");
    if (!table) return;
    let result = await table.draw({displayChat: false});
    await chrisPremades.utils.genericUtils.update(trigger.entity, {["flags." + mod + ".behavior"]: result.roll.total});
    await table.toMessage(result.results, {roll: result.roll, messageData: {speaker: ChatMessage.getSpeaker({actor: trigger.entity.parent})}});
}
function restrict({workflow, trigger}) {
    let type = workflow.activity.activation.type;
    let behavior = trigger.entity.flags[mod].behavior;
    if (!(type === "bonus" || type?.startsWith("reaction") || (type === "action" && (behavior <= 6 ||
        ([7, 8].includes(behavior) && workflow.activity.attack?.type?.value !== "melee"))))) return;
    ui.notifications.warn("The current Confusion result prevents this activity.");
    return true;
}
async function save({workflow}) {
    let effect = await fromUuid(workflow.item.flags[mod].mushroomEffect);
    if (!effect?.active || busy.has(effect.uuid)) return true;
    let start = effect.duration.startTime;
    let minute = Math.floor((time() - start) / 60);
    if (minute < 1 || minute <= (effect.flags[mod].attemptedMinute ?? 0)) { ui.notifications.warn("Attempt this save once at the end of each minute."); return true; }
    busy.add(effect.uuid);
    try {
        let [roll] = await workflow.actor.rollSavingThrow({ability: "con", target: 15});
        if (!roll) return true;
        if (roll.total >= 15) await chrisPremades.utils.genericUtils.remove(effect);
        else await chrisPremades.utils.genericUtils.update(effect, {["flags." + mod + ".attemptedMinute"]: minute});
    } finally { busy.delete(effect.uuid); }
    return true;
}

registerItemMacros({identifier: "mmmRareKwikitrippiae", name: "Psilocybin Kwikitrippiae", midi: {item: [{pass: "preItemRoll", priority: 30, macro: requireRecipient}]}});
registerItemMacros({identifier: "mmmKwikitrippiaeConfusion", name: "Psilocybin Kwikitrippiae", effect: [
    {pass: "created", priority: 50, macro: initialize}, {pass: "deleted", priority: 50, macro: wisdom}],
    combat: [{pass: "turnStart", priority: 50, macro: turn}], midi: {actor: [{pass: "preItemRoll", priority: 10, macro: restrict}]}});
registerItemMacros({identifier: "mmmKwikitrippiaeRecovery", name: "Resist Confusion", midi: {item: [{pass: "preItemRoll", priority: 10, macro: save}]}});
