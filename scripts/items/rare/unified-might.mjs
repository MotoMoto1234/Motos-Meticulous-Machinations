import {buttons, promptSession} from "../../lib/utilities/prompts.mjs?mmm=24370fded662eafe645f";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";
import {requireRecipient, takeRecipient} from "../../lib/utilities/recipient.mjs?mmm=24370fded662eafe645f";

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
    await chrisPremades.utils.effectUtils.createEffect(actor, {
        name: workflow.item.name, img: workflow.item.img, origin: workflow.item.uuid,
        transfer: false, duration: {seconds: 3600},
        changes: plan.abilities.map(key => ({key: "system.abilities." + key + ".value", mode: CONST.ACTIVE_EFFECT_MODES.UPGRADE, value: "25", priority: 20}))
    });
}

registerItemMacros({
    identifier: "mmmRareUnifiedMight",
    name: "Unified Might",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: choose},
        {pass: "rollFinished", priority: 50, macro: apply}
    ]}
});
