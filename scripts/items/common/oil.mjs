import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {workflowDamageReaction} from "../../lib/utilities/damage.mjs?mmm=4f20b322f76d35425579";
import {animate, exclusive, gear, inReach, remove, state, update, utils, warn} from "../shared/adventuring-gear.mjs?mmm=4f20b322f76d35425579";
import {place} from "../shared/gear-hazards.mjs?mmm=4f20b322f76d35425579";
import {pickLight} from "../shared/gear-lights.mjs?mmm=4f20b322f76d35425579";

let burn = workflowDamageReaction("mmmOiled", effect => effect.active && state(effect).oiled, ["fire"],
    (effect, hit) => exclusive(effect, async () => {
        let target = fromUuidSync(hit.targetUuid)?.object;
        if (!target || !hit.types.includes("fire") || effect.parent.effects.get(effect.id) !== effect) return;
        await remove(effect);
        await utils().workflowUtils.applyDamage([target], 5, "fire");
    }));

registerItemMacros({identifier: "mmmOiled", name: "Oil · Catch Fire", midi: {actor: [{
    pass: "targetApplyDamage", priority: 50, macro: ({workflow, ditem, trigger}) => burn(workflow, ditem, trigger.entity)
}]}});

gear("Oil", "blood", async w => {
    if (w.key === "pour") return place(w, 1);
    if (w.key !== "throw") return pickLight(w, w.key);
    if (w.targets.size !== 1 || w.item.system.quantity < 1) return;
    await update(w.item, {"system.quantity": w.item.system.quantity - 1});
    animate(w, [...w.targets][0]);
}, w => {
    if (["throw", "pour", "fuel"].includes(w.key) && !w.item.system.quantity) {
        warn("You need a flask of Oil.");
        return true;
    }
    if (w.key === "throw" && !inReach(w, 20)) {
        warn("Choose one creature or object within 20 feet.");
        return true;
    }
});
