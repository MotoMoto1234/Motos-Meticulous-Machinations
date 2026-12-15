import {itemUse} from "../../lib/utilities/activity.mjs?mmm=e2c636f045d744196ea5";
import {state, active, change, update, remove, resumeSuppressed, restoreAddiction, suppressUntilRest, timedEffect as effect} from "../../lib/utilities/effect.mjs?mmm=e2c636f045d744196ea5";
import {moduleId as mod} from "../../lib/utilities/item.mjs?mmm=e2c636f045d744196ea5";
import {registerItemMacros, registerEffectEnd} from "../shared/register-item-macros.mjs?mmm=e2c636f045d744196ea5";

async function extendedBenefitsMoon(w, p) {
    let {item} = p,
        actor = p.target ?? w.actor;

    let uses = (state(actor).moonDoses ?? 0) + 1,
        prior = actor.effects.find((e) => state(e).uncommonKind === "moonAddiction");
    await update(actor, {["flags." + mod + ".moonDoses"]: uses});
    await effect(actor, item, item.name, 3600, {
        changes: [
            change("system.abilities.str.value", 19, 4),
            change("flags.midi-qol.advantage.check.str", 1, 0),
            change("flags.midi-qol.advantage.skill.str", 1, 0),
            change("flags.midi-qol.advantage.save.str", 1, 0)
        ]
    });
    if (uses > Math.max(1, actor.system.abilities.con.mod)) {
        if (prior) await remove(prior);
        let changes = [
            change("flags.midi-qol.disadvantage.check.dex", 1, 0),
            change("flags.midi-qol.disadvantage.skill.dex", 1, 0),
            change("flags.midi-qol.disadvantage.save.dex", 1, 0),
            change("flags.midi-qol.grants.advantage.attack.all", 1)
        ];
        let addiction = await effect(actor, item, "Full Moon Extract Addiction", 2592000, {
            changes,
            macros: addictionMacros, flags: {uncommonKind: "moonAddiction"}
        });
        if (prior && addiction) {
            await suppressUntilRest(actor, item, addiction, {...resume, ...addictionMacros});
            let [test] = (await actor.rollSavingThrow({ability: "cha", target: 10})) ?? [];
            if (test && test.total < 10)
                await effect(actor, item, "Violent Urges", 60, {macros: {midi: {actor: ["mmmBlockViolentUrges"]}}, flags: {uncommonKind: "violentUrges"}});
        }
    }
}

registerItemMacros({
    identifier: "mmmUncommonFullMoonExtract",
    name: "Full Moon Extract",
    midi: {
        item: itemUse({rollFinished: extendedBenefitsMoon})
    }
});

registerItemMacros({
    identifier: "mmmMoonAddiction",
    name: "Moon Addiction",
    midi: {actor: [{pass: "targetRollFinished", priority: 50, macro: restoreAddiction}]}
});

let resume = registerEffectEnd("mmmEndMoonSuppression", "Full Moon Extract", resumeSuppressed);

let addictionMacros = {midi: {actor: ["mmmMoonAddiction"]}};

registerItemMacros({
    identifier: "mmmBlockViolentUrges",
    name: "Violent Urges",
    midi: {actor: [{pass: "preItemRoll", priority: 50, macro: ({workflow, trigger}) =>
        active(trigger.entity, workflow.actor) && ["bonus", "reaction"].includes(workflow.activity.activation.type)}]}
});
