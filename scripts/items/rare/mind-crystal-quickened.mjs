import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";
import {castWithCrystal, exchangeCrystal} from "../shared/mind-crystal-casting.mjs?mmm=c2c558221e75cd487e16";

function quicken({workflow}) {
    return castWithCrystal(workflow, "mmmQuickenedCrystalSpell", id => ({
        ["system.activities." + id + ".activation"]: {type: "bonus", value: 1, override: true}
    }));
}

registerItemMacros({identifier: "mmmRareQuickenedCrystal", name: "Mind Crystal (Quickened)",
    midi: {item: [{pass: "rollFinished", priority: 50, macro: quicken}]}});
registerItemMacros({identifier: "mmmQuickenedCrystalSpell", name: "Quickened Spell",
    midi: {item: [{pass: "preambleComplete", priority: 10, macro: ({workflow}) => exchangeCrystal(workflow)}]}});
