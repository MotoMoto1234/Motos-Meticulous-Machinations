import {registerMedkitRule} from "../../lib/utilities/medkit.mjs?mmm=4f20b322f76d35425579";
import {buttons, promptSession} from "../../lib/utilities/prompts.mjs?mmm=4f20b322f76d35425579";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {requireRecipient, takeRecipient} from "../../lib/utilities/recipient.mjs?mmm=4f20b322f76d35425579";

let moduleId = "motos-meticulous-machinations";
let ancestry = ["acid", "lightning", "fire", "lightning", "acid", "fire", "poison", "fire", "cold", "cold"];

async function prepare({workflow}) {
    let item = workflow.item;
    if (workflow.activity.id === "SetBreathType001") {
        if (item.flags[moduleId]?.breathType) {
            ui.notifications.info("This batch has " + item.flags[moduleId].breathType + " breath.");
            return true;
        }
        let types = [...new Set(ancestry)];
        let choice = await buttons(promptSession(workflow.actor), item.name, "Determine the ancestry for this batch, or select the harvested dragon’s damage type.",
            [["Roll ancestry", "roll"], ...types.map(type => [type, type])]);
        if (choice === "roll") {
            let result = await new Roll("1d10").evaluate();
            choice = ancestry[result.total - 1];
            await result.toMessage({flavor: item.name + " · " + choice});
        }
        if (types.includes(choice)) await item.setFlag(moduleId, "breathType", choice);
        return true;
    }
    if (!ancestry.includes(item.flags[moduleId]?.breathType)) {
        ui.notifications.warn("Determine the batch’s dragon ancestry before drinking.");
        return true;
    }
    return requireRecipient({workflow});
}

async function grant({workflow}) {
    if (workflow.activity.id === "SetBreathType001") return;
    let actor = takeRecipient(workflow);
    if (!actor) return;
    let item = workflow.item;
    let type = item.flags[moduleId].breathType;
    let effect = item.effects.contents[0].toObject();
    delete effect._id;
    effect.origin = item.uuid;
    let parent = await chrisPremades.utils.effectUtils.createEffect(actor, effect);
    if (!parent) return;
    let activities = foundry.utils.deepClone(item.flags[moduleId].exhalations);
    for (let activity of Object.values(activities)) activity.damage.parts[0].types = [type];
    await chrisPremades.utils.itemUtils.createItems(actor, [{
        type: "feat", name: "Exhale " + type + " breath", img: item.img,
        system: {uses: {max: "1", spent: 0, recovery: []}, activities}
    }], {parentEntity: parent});
}

registerItemMacros({
    identifier: "mmmRarePotionOfDragonsBreath", name: "Potion of Dragon's Breath (Rare)",
    midi: {item: [{pass: "preItemRoll", priority: 50, macro: prepare}, {pass: "rollFinished", priority: 50, macro: grant}]}
});

registerMedkitRule("potionOfDragonsBreathRare", ["breathType"]);
