import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {requireRecipient, takeRecipient} from "../../lib/utilities/recipient.mjs?mmm=fcf2b8787cae4e4d8ac9";

async function resolve({workflow}) {
    let actor = takeRecipient(workflow);
    if (!actor) return;
    let {genericUtils, effectUtils} = chrisPremades.utils;
    let hp = actor.system.attributes.hp;
    if (hp.value === 0) {
        let death = actor.system.attributes.death;
        if (!death || death.failure >= 3 || actor.statuses.has("dead")) return;
        let stable = effectUtils.getEffectByStatusID(actor, "stable");
        if (stable) await genericUtils.remove(stable);
        let changes = {"system.attributes.death.failure": Math.min(3, death.failure + 1)};
        if (stable || death.success >= 3) changes["system.attributes.death.success"] = 0;
        await genericUtils.update(actor, changes);
        return;
    }
    let roll = await new Roll("1d4").evaluate();
    await roll.toMessage({speaker: ChatMessage.getSpeaker({actor}), flavor: workflow.item.name});
    await genericUtils.update(actor, {"system.attributes.hp.value": Math.min(roll.total, hp.effectiveMax)});
}

registerItemMacros({
    identifier: "mmmRarePotionOfHarm",
    name: "Potion of Harm",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: requireRecipient},
        {pass: "rollFinished", priority: 50, macro: resolve}
    ]}
});
