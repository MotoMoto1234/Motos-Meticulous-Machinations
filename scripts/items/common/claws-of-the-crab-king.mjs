import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {checkIntake} from "../../lib/utilities/recipient.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {unarmed} from "../../lib/utilities/damage.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {grantRolledAdvantage} from "../../feats/luck-feats.mjs?mmm=fcf2b8787cae4e4d8ac9";

function structureStrike(workflow) {
    if (!workflow || workflow.aborted || !unarmed(workflow)) return false;
    if (!workflow.targets.size) return true;
    if (!workflow.hitTargets.size) return false;
    return [...workflow.hitTargets].every(token => {
        let actor = token.actor;
        let kind = actor?.system.details?.type;
        return actor?.type === "vehicle" || [actor?.type, kind?.value, kind?.custom].some(value =>
            ["object", "structure"].includes(String(value).toLowerCase()));
    });
}

function doubleStrike({workflow, args}) {
    let roll = args[0].roll;
    return structureStrike(workflow) ? roll.total : roll;
}

async function grapple({actor, args}) {
    let roll = args[0].roll;
    if (roll?.validD20Roll && !roll.hasAdvantage && !roll.options.mmmLuckCancelledDisadvantage &&
        !(roll.options.advantage && roll.options.disadvantage))
        await grantRolledAdvantage(roll, () => Boolean(actor.flags["midi-qol"]?.optional?.mmmCrabGrapple));
    return roll;
}

Hooks.once("ready", () => { CONFIG.MMMCrabClaws = {structureStrike, doubleStrike, grapple}; });

registerItemMacros({
    identifier: "mmmCommonClawsOfTheCrabKing",
    name: "Claws of the Crab King",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: checkIntake}
    ]}
});
