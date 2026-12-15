import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=e2c636f045d744196ea5";
import {requireRecipient, takeRecipient} from "../../lib/utilities/recipient.mjs?mmm=e2c636f045d744196ea5";
import {buttons, promptSession} from "../../lib/utilities/prompts.mjs?mmm=e2c636f045d744196ea5";

async function resolve({workflow}) {
    let actor = takeRecipient(workflow);
    if (!actor) return;
    let exhaustion = actor.system.attributes.exhaustion;
    if (exhaustion > 0) await chrisPremades.utils.genericUtils.update(actor, {"system.attributes.exhaustion": exhaustion - 1});
    let session = promptSession(actor);
    while (true) {
        let hd = actor.system.attributes.hd;
        let dice = actor.type === "npc" ? (hd.value ? ["d" + hd.denomination] : []) : [...new Set((hd.classes ?? []).filter(cls => cls.system.hd.value > 0).map(cls => cls.system.hd.denomination))];
        if (!dice.length) break;
        let choice = await buttons(session, workflow.item.name, "Spend a Hit Die to recover hit points?", [...dice.map(die => [die, die]), ["Finish", "done"]]);
        if (!dice.includes(choice) || !await actor.rollHitDie({denomination: choice})) break;
    }
}

registerItemMacros({
    identifier: "mmmRareOrnithogalumDragonElixir",
    name: "Ornithogalum Dragon Elixir",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: requireRecipient},
        {pass: "rollFinished", priority: 50, macro: resolve}
    ]}
});
