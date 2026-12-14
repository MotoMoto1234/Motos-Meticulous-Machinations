import {coordinateAbsorption} from "../../lib/utilities/damage.mjs?mmm=2fbf96c57a942fd1079a";
import {stoneActivities} from "../shared/painted-stones.mjs?mmm=2fbf96c57a942fd1079a";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";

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
