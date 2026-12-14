import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";
import {prepareIntake, takeDrinker} from "../../lib/utilities/recipient.mjs?mmm=2fbf96c57a942fd1079a";
import {dice} from "../../lib/utilities/activity.mjs?mmm=2fbf96c57a942fd1079a";

async function ageDrinker({workflow}) {
    let actor = takeDrinker(workflow);
    if (!actor) return;
    let months = await dice(workflow, "1d12", "Elder Elixir (months)");
    let effect = workflow.item.effects.contents[0].toObject();
    delete effect._id;
    effect.origin = workflow.item.uuid;
    effect.duration = {seconds: months * 30 * 86400};
    await chrisPremades.utils.effectUtils.createEffect(actor, effect);
}

registerItemMacros({
    identifier: "mmmCommonElderElixir",
    name: "Elder Elixir",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareIntake},
        {pass: "rollFinished", priority: 50, macro: ageDrinker}
    ]}
});
