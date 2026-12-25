import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {identifier} from "../../lib/utilities/item.mjs?mmm=4f20b322f76d35425579";

let pending = new WeakSet();

function available(item) {
    return item?.system.equipped && item.system.quantity > 0 &&
        (!item.system.uses?.max || item.system.uses.value > 0);
}

export async function remindAboutAnkh(actor, userId) {
    if (!actor.system.attributes.death.failure) return true;
    let ankh = actor.items.find(item => available(item) &&
        (identifier(item) === "lifeTetherAnkh" || item.system.identifier === "life-tether-ankh" || item.name === "Life Tether Ankh"));
    if (!ankh) return true;
    let description = await foundry.applications.ux.TextEditor.implementation.enrichHTML(ankh.system.description.value,
        {relativeTo: ankh, secrets: game.users.get(userId)?.isGM === true});
    let answer = await chrisPremades.utils.dialogUtils.buttonDialog("Life Tether Ankh",
        `<div style="border:1px solid #b89450;border-radius:12px;padding:16px;background:#292015;color:#f2e9d7"><h3>${foundry.utils.escapeHTML(ankh.name)}</h3>${description}<p>Resolve use of the equipped Ankh manually with your GM before continuing.</p></div>`,
        [["Continue to Death Save", "continue"], ["Pause for Manual Resolution", "pause"]], {userId});
    return answer === "continue";
}

function prepareAnkh({workflow}) {
    if (workflow.aborted) return true;
    let item = workflow.actor.items.get(workflow.item.id);
    if (!available(item) || !workflow.actor.system.attributes.death?.failure) {
        ui.notifications.warn("Wear an available Life Tether Ankh and use it after a failed death save.");
        return true;
    }
    pending.add(workflow);
}

async function resolveAnkh({workflow}) {
    if (!pending.delete(workflow) || workflow.aborted) return;
    let death = workflow.actor.system.attributes.death;
    if (!death.failure) return;
    await chrisPremades.utils.genericUtils.update(workflow.actor, {
        "system.attributes.death.failure": death.failure - 1,
        "system.attributes.death.success": Math.min(3, death.success + 1)
    });
}

registerItemMacros({
    identifier: "mmmUncommonLifeTetherAnkh",
    name: "Life Tether Ankh",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareAnkh},
            {pass: "rollFinished", priority: 50, macro: resolveAnkh}
        ]
    }
});
