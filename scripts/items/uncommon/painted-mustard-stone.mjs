import {choose} from "../../lib/utilities/activity.mjs?mmm=2fbf96c57a942fd1079a";
import {stoneActivities} from "../shared/painted-stones.mjs?mmm=2fbf96c57a942fd1079a";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";

async function chooseAbilities(actor, item) {
    let options = Object.entries(CONFIG.DND5E.abilities).map(([key, ability]) => [game.i18n.localize(ability.label), key]);
    let first = await choose(actor, item.name, "Choose the first ability.", options);
    if (!options.some(([, key]) => key === first)) return;
    let remaining = options.filter(([, key]) => key !== first);
    let second = await choose(actor, item.name, "Choose a second ability.", remaining);
    if (remaining.some(([, key]) => key === second)) return [first, second];
}

function applyAbilities(effect, abilities) {
    let changes = abilities.flatMap(key => ["check", "skill"].map(type => ({
        key: `flags.midi-qol.advantage.${type}.${key}`, value: "1", mode: 0, priority: 20
    })));
    return chrisPremades.utils.genericUtils.update(effect, {changes});
}

registerItemMacros({
    identifier: "mmmUncommonPaintedMustardStone",
    name: "Painted Mustard Stone",
    midi: {
        item: stoneActivities({choose: chooseAbilities, apply: (effect, plan) => applyAbilities(effect, plan.abilities)})
    }
});
