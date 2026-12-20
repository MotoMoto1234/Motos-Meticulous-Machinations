import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";
import {prepareIntake, takeDrinker} from "../../lib/utilities/recipient.mjs?mmm=c2c558221e75cd487e16";
import {moduleId} from "../../lib/utilities/item.mjs?mmm=c2c558221e75cd487e16";

async function darkvision({workflow}) {
    let actor = takeDrinker(workflow);
    if (!actor) return;
    let previous = actor.effects.find(effect => !effect.disabled && effect.flags[moduleId]?.catEyes);
    if (previous) {
        await chrisPremades.utils.genericUtils.update(previous, {"duration.startTime": game.time.worldTime,
            "duration.startRound": game.combat?.round ?? null, "duration.startTurn": game.combat?.turn ?? null});
        return;
    }
    let range = Number(actor.system.attributes.senses.darkvision) || 0;
    let data = workflow.item.effects.contents[0].toObject();
    delete data._id;
    data.origin = workflow.item.uuid;
    data.changes[0].value = String(range ? range + 30 : 60);
    await chrisPremades.utils.effectUtils.createEffect(actor, data);
}

registerItemMacros({
    identifier: "mmmCommonCatsEye",
    name: "Cat's Eye",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareIntake},
        {pass: "rollFinished", priority: 50, macro: darkvision}
    ]}
});
