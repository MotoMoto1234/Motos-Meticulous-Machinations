import {owned, warn} from "../../lib/utilities/activity.mjs?mmm=c2c558221e75cd487e16";
import {linkedSummons, openSummon, dismissSummon} from "../../lib/utilities/token.mjs?mmm=c2c558221e75cd487e16";
import {bindMonsterProfile} from "../../lib/utilities/compendium.mjs?mmm=c2c558221e75cd487e16";
import {checkStock} from "../../lib/utilities/stock.mjs?mmm=c2c558221e75cd487e16";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";

async function prepareSummon({workflow}) {
    let item = owned(workflow);
    if (!item || workflow.aborted) return true;
    if (workflow.activity.name === "Open Summon") return openSummon(workflow, item);
    if (workflow.activity.name === "Dismiss Summon") return dismissSummon(workflow, item);
    if (await checkStock({workflow})) return true;
    if (!workflow.activity.canSummon || item.system.uses.spent >= Number(item.system.uses.max)) return warn("The summon needs an available use and permission to place its token.");
    if (!await bindMonsterProfile(item, workflow.activity, "Giant Poisonous Snake", "Compendium.dnd5e.monsters.Actor.ZW39DE2zI3TXVYC9")) return true;
}

registerItemMacros({
    identifier: "mmmUncommonRobeOfSerpents",
    name: "Robe of Serpents",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareSummon}
    ]}
});
