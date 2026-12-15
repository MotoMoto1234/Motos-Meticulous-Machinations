import {itemUse} from "../../lib/utilities/activity.mjs?mmm=809d70322e7e450942f5";
import {state, kind, update, remove} from "../../lib/utilities/effect.mjs?mmm=809d70322e7e450942f5";
import {lightEffect, restoreLights} from "../../lib/utilities/token.mjs?mmm=809d70322e7e450942f5";
import {moduleId as mod} from "../../lib/utilities/item.mjs?mmm=809d70322e7e450942f5";
import {registerItemMacros, registerEffectEnd} from "../shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";

let toggleLightId = "saveGemOfBrigIII";

async function resolveGem(w, item) {
    let old = kind(w.actor, "gemLight");
    if (old) await remove(old);
    else {
        let light = await lightEffect(w.actor, item, "Gem of Brightness · Light", null, 30, 60, lightCleanup);
        if (light) await update(light, {["flags." + mod + ".uncommonKind"]: "gemLight"});
    }
}

registerItemMacros({
    identifier: "mmmUncommonGemOfBrightness",
    name: "Gem of Brightness",
    midi: {
        item: itemUse({recipient: false, rollFinished: (w, {item, id}) => id === toggleLightId && resolveGem(w, item)})
    }
});

let lightCleanup = registerEffectEnd("mmmEndGemLight", "Gem of Brightness", e => restoreLights(state(e).commonEffect.lights, update));
