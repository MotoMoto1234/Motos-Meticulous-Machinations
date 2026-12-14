import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";
import {checkStock} from "../../lib/utilities/stock.mjs?mmm=2fbf96c57a942fd1079a";
import {chat, dice, pick} from "../../lib/utilities/activity.mjs?mmm=2fbf96c57a942fd1079a";

let pieces = new WeakSet();

async function prepare(context) {
    if (await checkStock(context)) return true;
    pieces.add(context.workflow);
}

async function eat({workflow}) {
    if (!pieces.delete(workflow) || workflow.aborted) return;
    if (await dice(workflow, "1d20") === 1) {
        let gem = await dice(workflow, "1d10");
        return chat(workflow, gem <= 4 ? "Eye agate · 10 gp" : gem <= 8 ? "Tiger’s eye · 10 gp" : "Amber · 100 gp");
    }
    let color = await pick(workflow, "Choose your eye color for one minute.", [["Orange", "Orange"], ["Yellow", "Yellow"]]);
    let data = workflow.item.effects.contents[0].toObject();
    delete data._id;
    data.name = "Candy Xorn · " + (color || "Orange or yellow") + " eyes";
    data.origin = workflow.item.uuid;
    await chrisPremades.utils.effectUtils.createEffect(workflow.actor, data);
}

registerItemMacros({
    identifier: "mmmCommonCandyXorn",
    name: "Candy Xorn",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepare},
        {pass: "rollFinished", priority: 50, macro: eat}
    ]}
});
