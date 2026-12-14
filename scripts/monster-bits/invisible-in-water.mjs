import {registerItemMacros} from "../items/shared/register-item-macros.mjs?mmm=24370fded662eafe645f";
import {claim, remove, state, update} from "../lib/utilities/effect.mjs?mmm=24370fded662eafe645f";

async function setImmersion(workflow, immersed) {
    if (workflow.aborted || !claim(workflow, "mmmInvisibleInWater")) return;
    let {actor, item} = workflow;
    let effect = actor.effects.find(e => e.origin === item.uuid && state(e).waterMonsterEffect === "immersed");
    if (!immersed) {
        if (effect) await remove(effect);
        return;
    }
    if (effect) {
        if (effect.disabled) await update(effect, {disabled: false});
        return;
    }
    await chrisPremades.utils.effectUtils.createEffect(actor, {
        name: "Invisible in Water", img: item.img, origin: item.uuid, transfer: false, statuses: ["invisible"],
        flags: {dae: {stackable: "multi"}, "motos-meticulous-machinations": {waterMonsterEffect: "immersed"}}
    }, {animate: false});
}

registerItemMacros({
    identifier: "mmmInvisibleInWater", name: "Invisible in Water",
    midi: {item: ["immerse", "emerge"].map(action => ({
        pass: "rollFinished", activities: [action], priority: 50,
        macro: ({workflow}) => setImmersion(workflow, action === "immerse")
    }))}
});
