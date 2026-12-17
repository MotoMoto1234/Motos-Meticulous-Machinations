import {coordinateAbsorption} from "../../lib/utilities/damage.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {stoneActivities} from "../shared/painted-stones.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";

let moduleId = "motos-meticulous-machinations";

function initializeWard(effect) {
    return chrisPremades.utils.genericUtils.update(effect, {
        [`flags.${moduleId}.ward`]: 5 * effect.parent.system.attributes.prof
    });
}

async function spendWard(effect, spent) {
    if (!effect || !spent) return;
    let remaining = effect.flags[moduleId].ward - spent;
    let {genericUtils} = chrisPremades.utils;
    if (remaining <= 0) await genericUtils.remove(effect);
    else await genericUtils.update(effect, {[`flags.${moduleId}.ward`]: remaining});
}

registerItemMacros({
    identifier: "mmmUncommonPaintedJuniperStone",
    name: "Painted Juniper Stone",
    midi: {
        item: stoneActivities({apply: initializeWard})
    }
});

coordinateAbsorption(spendWard);
