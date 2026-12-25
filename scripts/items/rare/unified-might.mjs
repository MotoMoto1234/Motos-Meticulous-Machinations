import {buttons, promptSession} from "../../lib/utilities/prompts.mjs?mmm=4f20b322f76d35425579";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {requireRecipient, takeRecipient} from "../../lib/utilities/recipient.mjs?mmm=4f20b322f76d35425579";

let choices = new WeakMap();

async function choose({workflow}) {
    if (requireRecipient({workflow})) return true;
    let actor = workflow.targets.first().actor;
    let options = Object.entries(CONFIG.DND5E.abilities).map(([key, data]) => [game.i18n.localize(data.label), key]);
    let session = promptSession(actor);
    let first = await buttons(session, workflow.item.name, "Choose the first ability to raise to 25.", options);
    if (!options.some(([, key]) => key === first)) return true;
    let remaining = options.filter(([, key]) => key !== first);
    let second = await buttons(session, workflow.item.name, "Choose a second ability.", remaining);
    if (!remaining.some(([, key]) => key === second)) return true;
    choices.set(workflow, {actor, abilities: [first, second]});
}

async function apply({workflow}) {
    let actor = takeRecipient(workflow);
    let plan = choices.get(workflow);
    choices.delete(workflow);
    if (!actor || actor !== plan?.actor) return;
    let {effectUtils, genericUtils, itemUtils} = chrisPremades.utils;
    let increaseHP = plan.abilities.includes("con") && itemUtils.getConfig(workflow.item, "increaseCurrentHP") !== false;
    let previousMax = actor.system.attributes.hp.effectiveMax;
    let effect = await effectUtils.createEffect(actor, {
        name: workflow.item.name, img: workflow.item.img, origin: workflow.item.uuid,
        transfer: false, duration: {seconds: 3600},
        changes: plan.abilities.map(key => ({key: "system.abilities." + key + ".value", mode: CONST.ACTIVE_EFFECT_MODES.UPGRADE, value: "25", priority: 20}))
    });
    if (!effect || !increaseHP) return;
    let hp = actor.system.attributes.hp;
    let gain = hp.effectiveMax - previousMax;
    if (gain > 0 && hp.value < hp.effectiveMax) {
        await genericUtils.update(actor, {"system.attributes.hp.value": Math.min(hp.effectiveMax, hp.value + gain)});
    }
}

registerItemMacros({
    identifier: "mmmRareUnifiedMight",
    name: "Unified Might",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: choose},
        {pass: "rollFinished", priority: 50, macro: apply}
    ]}
});
