import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";
import {prepareIntake} from "../../lib/utilities/recipient.mjs?mmm=24370fded662eafe645f";
import {grantDrinkerAction, checkGrantedAction} from "../../lib/utilities/item.mjs?mmm=24370fded662eafe645f";
import {pick, warn} from "../../lib/utilities/activity.mjs?mmm=24370fded662eafe645f";

function turn() {
    return game.combat?.started ? [game.combat.id, game.combat.round, game.combat.turn].join(".") : null;
}
async function useBenefit(context) {
    if (await checkGrantedAction(context)) return true;
    let {workflow} = context;
    if (turn() && (game.combat.combatant?.actor !== workflow.actor || workflow.item.getFlag("motos-meticulous-machinations", "lastTurn") === turn()))
        return warn("Use this recovery once on your own turn after defeating a hostile creature.");
    if (await pick(workflow, "Did you reduce a hostile creature other than a construct or undead to 0 HP this turn?",
        [["Recover hit points", "yes"], ["Cancel", "no"]]) !== "yes") return true;
}
async function markRecovery({workflow}) {
    if (!workflow.aborted && turn() && workflow.damageRolls?.length) await workflow.item.setFlag("motos-meticulous-machinations", "lastTurn", turn());
}

registerItemMacros({
    identifier: "mmmUncommonWispySour",
    name: "Wispy Sour (Uncommon)",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareIntake},
        {pass: "rollFinished", priority: 50, macro: grantDrinkerAction}
    ]}
});

registerItemMacros({
    identifier: "mmmWispySourUncommonAction",
    name: "Wispy Sour (Uncommon)",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: useBenefit},
        {pass: "rollFinished", priority: 50, macro: markRecovery}
    ]}
});
