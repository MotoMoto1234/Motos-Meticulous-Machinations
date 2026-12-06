import {prepareUncommonTrigger, resolveUncommonTrigger} from "../../uncommon-consumables.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {change, effect, mod, remove, state, suppressUntilRest, update} from "../../uncommon-consumables.mjs";

async function extendedBenefitsMoon(w, p) {
    let {item} = p,
        actor = p.target ?? w.actor;

    let uses = (state(actor).moonDoses ?? 0) + 1,
        prior = actor.effects.find((e) => state(e).uncommonKind === "moonAddiction");
    await update(actor, {["flags." + mod + ".moonDoses"]: uses});
    await effect(actor, item, item.name, 3600, {
        changes: [
            change("system.abilities.str.value", 19, 4),
            change("system.abilities.str.check.roll.mode", 1),
            change("flags.midi-qol.advantage.ability.save.str", 1)
        ]
    });
    if (uses > Math.max(1, actor.system.abilities.con.mod)) {
        if (prior) await remove(prior);
        let changes = [
            change("system.abilities.dex.check.roll.mode", -1),
            change("flags.midi-qol.disadvantage.ability.save.dex", 1),
            change("flags.midi-qol.grants.advantage.attack.all", 1)
        ];
        let addiction = await effect(actor, item, "Full Moon Extract Addiction", 2592000, {
            changes,
            flags: {uncommonKind: "moonAddiction"}
        });
        if (prior && addiction) {
            await suppressUntilRest(actor, item, addiction);
            let [test] = (await actor.rollSavingThrow({ability: "cha", target: 10})) ?? [];
            if (test && test.total < 10)
                await effect(actor, item, "Violent Urges", 60, {flags: {uncommonKind: "violentUrges"}});
        }
    }
}

export {extendedBenefitsMoon};

export let moonActivities = {rollFinished: extendedBenefitsMoon};

registerItemMacros({
    identifier: "mmmUncommonFullMoonExtract",
    name: "Full Moon Extract",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareUncommonTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveUncommonTrigger}
        ]
    }
});
