import {itemUse} from "../../lib/utilities/activity.mjs?mmm=24370fded662eafe645f";
import {state, update, remove, timedEffect as effect} from "../../lib/utilities/effect.mjs?mmm=24370fded662eafe645f";
import {manualStock} from "../../lib/utilities/stock.mjs?mmm=24370fded662eafe645f";
import {moduleId as mod} from "../../lib/utilities/item.mjs?mmm=24370fded662eafe645f";
import {registerItemMacros, registerEffectEnd} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";

async function resolveSunlight(w, item) {
    let template =
        (w.templateUuid && (await fromUuid(w.templateUuid))) || canvas.scene?.templates.get(w.templateId);
    if (template) {
        let [light] = await chrisPremades.utils.genericUtils.createEmbeddedDocuments(template.parent, "AmbientLight", [
            {x: template.x, y: template.y, config: {bright: 5, dim: 0, color: "#ffe49e"}}
        ]);
        let parent = await effect(w.actor, item, item.name + " · Sunlight", 6, {
            macros: cleanup, flags: {sunlight: {template: template.uuid, light: light?.uuid}},
            expires: ["turnStart"]
        });
        if (parent) await update(template, {["flags." + mod + ".sunlightParent"]: parent.uuid});
    }
}

async function removeSunlight(flags) {
    for (let uuid of Object.values(flags.sunlight).filter(Boolean)) {
        let doc = await fromUuid(uuid);
        if (doc) await remove(doc);
    }
}

registerItemMacros({
    identifier: "mmmUncommonBagOfSundrops",
    name: "Bag of Sundrops",
    midi: {
        item: itemUse({
            stock: manualStock("d087f676e8f5490e"),
            rollFinished: (w, {item}) => resolveSunlight(w, item)
        })
    }
});

let cleanup = registerEffectEnd("mmmEndSunlight", "Bag of Sundrops", e => removeSunlight(state(e)));

Hooks.on("deleteMeasuredTemplate", async (template) => {
    if (game.users.activeGM?.id === game.user.id && state(template).sunlightParent) {
        let parent = await fromUuid(state(template).sunlightParent);
        if (parent) await remove(parent);
    }
});
