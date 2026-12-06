import {prepareUncommonTrigger, resolveUncommonTrigger} from "../../uncommon-consumables.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {effect, mod, remove, update, utils} from "../../uncommon-consumables.mjs";

async function resolveSunlight(w, item) {
    let template =
        (w.templateUuid && (await fromUuid(w.templateUuid))) || canvas.scene?.templates.get(w.templateId);
    if (template) {
        let [light] = await utils().genericUtils.createEmbeddedDocuments(template.parent, "AmbientLight", [
            {x: template.x, y: template.y, config: {bright: 5, dim: 0, color: "#ffe49e"}}
        ]);
        let parent = await effect(w.actor, item, item.name + " · Sunlight", 6, {
            flags: {sunlight: {template: template.uuid, light: light?.uuid}},
            expires: ["turnStart"]
        });
        if (parent) await update(template, {["flags." + mod + ".sunlightParent"]: parent.uuid});
    }
}

export {resolveSunlight};

export async function removeSunlight(flags) {
    for (let uuid of Object.values(flags.sunlight).filter(Boolean)) {
        let doc = await fromUuid(uuid);
        if (doc) await remove(doc);
    }
}

registerItemMacros({
    identifier: "mmmUncommonBagOfSundrops",
    name: "Bag of Sundrops",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareUncommonTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveUncommonTrigger}
        ]
    }
});
