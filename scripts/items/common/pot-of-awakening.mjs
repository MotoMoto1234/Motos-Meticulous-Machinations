import {registerMedkitRule} from "../../lib/utilities/medkit.mjs?mmm=e2c636f045d744196ea5";
import {owned} from "../../lib/utilities/activity.mjs?mmm=e2c636f045d744196ea5";
import {linkedSummons, openSummon} from "../../lib/utilities/token.mjs?mmm=e2c636f045d744196ea5";
import {bindMonsterProfile} from "../../lib/utilities/compendium.mjs?mmm=e2c636f045d744196ea5";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=e2c636f045d744196ea5";

import {chat, warn} from "../../lib/utilities/activity.mjs?mmm=e2c636f045d744196ea5";
import {state} from "../../lib/utilities/effect.mjs?mmm=e2c636f045d744196ea5";
import {moduleId as mod} from "../../lib/utilities/item.mjs?mmm=e2c636f045d744196ea5";

async function plantShrub(w, item) {
    if (w.activity.name === "Plant Shrub") {
        if (state(item).plantedAt != null) return warn("A shrub is already growing in this pot.");
        await item.setFlag(mod, "plantedAt", game.time.worldTime);
        await chat(w, "The shrub can awaken after 30 days of growth.");
        return true;
    }
    if (state(item).plantedAt == null || game.time.worldTime - state(item).plantedAt < 30 * 86400)
        return warn("This shrub needs 30 days of growth in the planted pot.");
}

export {plantShrub};

async function prepareSummon({workflow}) {
    let item = owned(workflow);
    if (!item || workflow.aborted) return true;
    if (workflow.activity.name === "Open Summon") return openSummon(workflow, item);
    if (await plantShrub(workflow, item)) return true;
    if (!workflow.activity.canSummon || item.system.uses.spent >= Number(item.system.uses.max)) return warn("The summon needs an available use and permission to place its token.");
    if (item.flags["motos-meticulous-machinations"]?.placedSummon || linkedSummons(item).length) return warn("The creature is already deployed.");
    if (!await bindMonsterProfile(item, workflow.activity, "Awakened Shrub", "Compendium.dnd5e.actors24.Actor.mmAwakenedShrub0")) return true;
}

registerItemMacros({
    identifier: "mmmCommonPotOfAwakening",
    name: "Pot of Awakening",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareSummon}
    ]}
});

registerMedkitRule("potOfAwakening", ["plantedAt"]);
