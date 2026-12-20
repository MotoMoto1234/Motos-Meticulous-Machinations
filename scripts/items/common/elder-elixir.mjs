import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";
import {prepareIntake, takeDrinker} from "../../lib/utilities/recipient.mjs?mmm=c2c558221e75cd487e16";
import {dice} from "../../lib/utilities/activity.mjs?mmm=c2c558221e75cd487e16";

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
