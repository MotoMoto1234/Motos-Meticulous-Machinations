import {prepareUncommonTrigger, resolveUncommonTrigger} from "../../uncommon-consumables.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {kind, lightEffect, mod, remove, update} from "../../uncommon-consumables.mjs";

async function resolveGem(w, item) {
    let old = kind(w.actor, "gemLight");
    if (old) await remove(old);
    else {
        let light = await lightEffect(w.actor, item, "Gem of Brightness · Light", null, 30, 60);
        if (light) await update(light, {["flags." + mod + ".uncommonKind"]: "gemLight"});
    }
}

export {resolveGem};

registerItemMacros({
    identifier: "mmmUncommonGemOfBrightness",
    name: "Gem of Brightness",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareUncommonTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveUncommonTrigger}
        ]
    }
});
