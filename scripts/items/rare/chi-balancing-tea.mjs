import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";
import {requireRecipient, takeRecipient} from "../../lib/utilities/recipient.mjs?mmm=2fbf96c57a942fd1079a";
import {isSpecialCondition} from "../../game-mechanics/special-conditions.mjs?mmm=2fbf96c57a942fd1079a";

async function drink({workflow}) {
    let actor = takeRecipient(workflow);
    if (!actor) return;
    let {genericUtils, itemUtils} = chrisPremades.utils;
    for (let effect of Array.from(actor.effects)) {
        if (effect.transfer) continue;
        if (isSpecialCondition(effect, "shortTermMadness") && !isSpecialCondition(effect, "longTermMadness")) {
            await genericUtils.remove(effect);
            continue;
        }
        let statuses = [...effect.statuses].filter(id => id !== "charmed" && id !== "frightened");
        if (statuses.length === effect.statuses.size) continue;
        if (statuses.length || isSpecialCondition(effect, "longTermMadness")) await genericUtils.update(effect, {statuses});
        else await genericUtils.remove(effect);
    }
    if (!(actor.classes?.monk?.system.levels >= 2)) return;
    let ids = actor.classes.monk.system.source?.rules === "2024" ? ["monksFocus", "ki"] : ["ki", "monksFocus"];
    let pool = ids.map(id => itemUtils.getItemByIdentifier(actor, id)).find(Boolean) ??
        actor.items.find(item => ["ki", "monks-focus"].includes(item.system.identifier) && item.type === "feat");
    if (!pool) return ui.notifications.warn("Chi-Balancing Tea: apply the 1d4 + 1 recovery to this monk's Ki or Focus pool manually.");
    if (!pool.system.uses.spent) return;
    let roll = await new Roll("1d4 + 1").evaluate();
    await genericUtils.update(pool, {"system.uses.spent": Math.max(0, pool.system.uses.spent - roll.total)});
    await roll.toMessage({speaker: ChatMessage.getSpeaker({actor}), flavor: workflow.item.name + " · " + pool.name});
}

registerItemMacros({identifier: "mmmRareChiBalancingTea", name: "Chi-Balancing Tea",
    midi: {item: [{pass: "preItemRoll", priority: 50, macro: requireRecipient},
        {pass: "rollFinished", priority: 50, macro: drink}]}});
