import {owned, warn} from "../../lib/utilities/activity.mjs?mmm=2fbf96c57a942fd1079a";
import {linkedSummons, openSummon, dismissSummon} from "../../lib/utilities/token.mjs?mmm=2fbf96c57a942fd1079a";
import {bindMonsterProfile} from "../../lib/utilities/compendium.mjs?mmm=2fbf96c57a942fd1079a";
import {checkStock} from "../../lib/utilities/stock.mjs?mmm=2fbf96c57a942fd1079a";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";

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
