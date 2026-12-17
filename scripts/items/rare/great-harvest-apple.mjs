import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";

let meals = new WeakMap();
let id = "greatHarvestAppleDiner";

async function table({workflow}) {
    let diners = [...new Set([...workflow.targets].map(token => token.actor).filter(Boolean))];
    if (!diners.length || diners.length > 10 || diners.length !== workflow.targets.size) {
        ui.notifications.warn("Choose one to ten distinct diners.");
        return true;
    }
    if (diners.some(actor => actor.appliedEffects.some(effect => effect.flags["chris-premades"]?.info?.identifier === id))) {
        ui.notifications.warn("A diner has already benefited from a Great Harvest Apple in the last 24 hours.");
        return true;
    }
    meals.set(workflow, diners);
}

async function serve({workflow}) {
    let diners = meals.get(workflow);
    meals.delete(workflow);
    if (workflow.aborted || !diners) return;
    let {effectUtils, genericUtils} = chrisPremades.utils;
    let template = workflow.item.effects.contents[0].toObject();
    delete template._id;
    template.origin = workflow.item.uuid;
    for (let actor of diners) {
        await effectUtils.createEffect(actor, foundry.utils.deepClone(template), {identifier: id});
        if (diners.length - 1 > actor.system.attributes.hp.temp) await genericUtils.update(actor, {"system.attributes.hp.temp": diners.length - 1});
    }
}

registerItemMacros({
    identifier: "mmmRareGreatHarvestApple", name: "Great Harvest Apple",
    midi: {item: [{pass: "preItemRoll", priority: 10, macro: table}, {pass: "rollFinished", priority: 50, macro: serve}]}
});
