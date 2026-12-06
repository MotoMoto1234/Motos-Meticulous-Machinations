import {installCommonHooks} from "./common-consumable-hooks.mjs";
import {
    prepare,
    resolve,
    excludeSource,
    state,
    mark,
    effect,
    update,
    remove,
    spendOne,
    stinkSave,
    countBag,
    setDomesticPower
} from "./items/shared/consumable-activity.mjs";

installCommonHooks({state, mark, effect, update, remove, spendOne, stinkSave, countBag, setDomesticPower});
Hooks.once("ready", () => {
    let m = game.modules.get("motos-meticulous-machinations");
    m.api = {...m.api, common: {prepare, resolve, excludeSource}};
});
