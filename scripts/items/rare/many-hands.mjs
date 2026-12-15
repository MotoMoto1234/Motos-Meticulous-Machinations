import {withinFeet} from "../../lib/utilities/distance.mjs?mmm=e2c636f045d744196ea5";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=e2c636f045d744196ea5";
import {requireRecipient, takeRecipient} from "../../lib/utilities/recipient.mjs?mmm=e2c636f045d744196ea5";

let moduleId = "motos-meticulous-machinations";
let busy = new Set();

async function drink({workflow}) {
    let actor = takeRecipient(workflow);
    if (!actor) return;
    let feature = foundry.utils.deepClone(workflow.item.flags[moduleId].manyHands);
    await chrisPremades.utils.itemUtils.createItems(actor, [feature]);
}

function requireScene({workflow}) {
    if (workflow.activity.id !== "CallUponManyHand") return;
    if (workflow.token?.document.parent && !busy.has(workflow.item.uuid)) return;
    ui.notifications.warn("Use Many Hands from its bearer’s token on the scene.");
    return true;
}

async function emerge({workflow}) {
    if (workflow.aborted || workflow.activity.id !== "CallUponManyHand") return;
    let item = workflow.actor.items.get(workflow.item.id);
    if (!item || busy.has(item.uuid)) return;
    busy.add(item.uuid);
    try {
        let {tokenUtils, workflowUtils, genericUtils} = chrisPremades.utils;
        let bearer = workflow.token;
        let others = bearer.document.parent.tokens.contents.map(doc => doc.object).filter(token => token?.actor && token !== bearer);
        let viewers = others.filter(token => tokenUtils.canSee(token, bearer));
        let nearby = others.filter(token => {
            let distance = tokenUtils.getDistance(bearer, token, {wallsBlock: true});
            return withinFeet(distance, 20);
        });
        for (let [id, targets] of [["saveManyHandsIII", viewers], ["ManyHandsClaws01", nearby]]) {
            if (!targets.length) continue;
            await workflowUtils.completeActivityUse(item.system.activities.get(id), {consume: false, midiOptions: {
                targetUuids: targets.map(token => token.document.uuid), workflowOptions: {targetConfirmation: "none"}
            }}, {configure: false});
        }
        await genericUtils.remove(item);
    } finally { busy.delete(item.uuid); }
}

Hooks.on("midi-qol.preTargetSave", (target, workflow, details) => {
    if (workflow.activity.id !== "saveManyHandsIII" || !workflow.item.flags[moduleId]?.manyHandsSpirit) return;
    let ally = workflow.token?.document.disposition;
    if (ally && ally === target.document.disposition) details.advantage = true;
});

Hooks.on("dnd5e.preApplyDamage", (actor, amount, updates) => {
    if (amount >= 0 || !actor.appliedEffects?.some(effect => effect.active && effect.flags[moduleId]?.manyHandsWound)) return;
    if (updates["system.attributes.hp.value"] > actor.system.attributes.hp.value) updates["system.attributes.hp.value"] = actor.system.attributes.hp.value;
});

registerItemMacros({identifier: "mmmRareManyHands", name: "Many Hands",
    midi: {item: [{pass: "preItemRoll", priority: 30, macro: requireRecipient}, {pass: "rollFinished", priority: 50, macro: drink}]}
});
registerItemMacros({identifier: "mmmRareManyHandsSpirit", name: "Call Upon Many Hands",
    midi: {item: [{pass: "preItemRoll", priority: 30, macro: requireScene}, {pass: "rollFinished", priority: 50, macro: emerge}]}
});
