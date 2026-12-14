import {prepareSugarbomb, resolveSugarbomb} from "../shared/sugarbombs.mjs?mmm=24370fded662eafe645f";
import {roll} from "../../lib/utilities/activity.mjs?mmm=24370fded662eafe645f";
import {strikeDamage, unarmed} from "../../lib/utilities/damage.mjs?mmm=24370fded662eafe645f";
import {update, remove} from "../../lib/utilities/effect.mjs?mmm=24370fded662eafe645f";
import {grantAction, grantedAction, moduleId as mod} from "../../lib/utilities/item.mjs?mmm=24370fded662eafe645f";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";

function grantCrunchCandy(actor, item, parent) {
    return grantAction(actor, item, parent, "Crunch Candy", {activation: {type: "bonus", override: true}}, "mmmGrantCrunch");
}

async function useCrunchGrant(w, parent) {
    let actor = w.actor;

    await actor.applyDamage([{type: "piercing", value: await roll("1d6", w.item.name, actor)}]);
    await update(parent, {
        "duration.startTime": game.time.worldTime,
        "duration.seconds": 60,
        ["flags." + mod + ".crunched"]: true
    });
    await remove(w.item);
}

async function applyCrunchedDamage(w, e, base, f) {
    if (
        !f.crunched ||
        (w.item.type !== "weapon" && !unarmed(w)) ||
        !["piercing", "slashing"].includes(base.options.type)
    )
        return;
    await chrisPremades.utils.workflowUtils.bonusDamage(w, "2", {damageType: base.options.type});
}

registerItemMacros({
    identifier: "mmmUncommonPepperminceSugarbomb",
    name: "Peppermince Sugarbomb",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareSugarbomb},
            {pass: "rollFinished", priority: 50, macro: context => resolveSugarbomb(context, {peppermince: true}, grantCrunchCandy, {midi: {actor: ["mmmEffectStrikeDamage"]}})}
        ]
    }
});

registerItemMacros({
    identifier: "mmmEffectStrikeDamage",
    name: "Peppermince Sugarbomb",
    midi: {
        actor: [
            {pass: "damageRollComplete", priority: 50, macro: ({workflow, trigger}) => strikeDamage(workflow, trigger.entity, applyCrunchedDamage)}
        ]
    }
});

registerItemMacros({
    identifier: "mmmGrantCrunch",
    name: "Crunch Candy",
    midi: {item: [{pass: "preItemRoll", priority: 50, macro: grantedAction(useCrunchGrant)}]}
});
