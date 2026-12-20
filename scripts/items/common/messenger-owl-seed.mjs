import {owned, warn} from "../../lib/utilities/activity.mjs?mmm=c2c558221e75cd487e16";
import {linkedSummons, openSummon} from "../../lib/utilities/token.mjs?mmm=c2c558221e75cd487e16";
import {bindMonsterProfile} from "../../lib/utilities/compendium.mjs?mmm=c2c558221e75cd487e16";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";

async function prepareSummon({workflow}) {
    let item = owned(workflow);
    if (!item || workflow.aborted) return true;
    if (workflow.activity.name === "Open Summon") return openSummon(workflow, item);
    if (!workflow.activity.canSummon || item.system.uses.spent >= Number(item.system.uses.max)) return warn("The summon needs an available use and permission to place its token.");
    if (item.flags["motos-meticulous-machinations"]?.placedSummon || linkedSummons(item).length) return warn("The creature is already deployed.");
    if (!await bindMonsterProfile(item, workflow.activity, "Owl", "Compendium.dnd5e.actors24.Actor.mmOwl00000000000")) return true;
}

registerItemMacros({
    identifier: "mmmCommonMessengerOwlSeed",
    name: "Messenger Owl Seed",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareSummon}
    ]}
});
