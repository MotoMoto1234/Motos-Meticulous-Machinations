import {itemUse, roll, warn} from "../../lib/utilities/activity.mjs?mmm=24370fded662eafe645f";
import {state, kind, update, remove, tempHP, timedEffect as effect} from "../../lib/utilities/effect.mjs?mmm=24370fded662eafe645f";
import {registerItemMacros, registerEffectEnd} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";

let turnToStoneAtZeroHPId = "utilityMedusSign";

async function extendedPreparationSignet(w, p) {
    let {id, target} = p;
    let actor = target ?? w.actor;
    if (
        id === turnToStoneAtZeroHPId
            ? actor.system.attributes.hp.value !== 0 || kind(actor, "signet")
            : !kind(actor, "signet") || actor.system.attributes.hp.value < 1
    )
        return warn("Use the ring at zero HP, then awaken after regaining hit points.");
}

async function extendedBenefitsSignet(w, p) {
    let {item, id} = p,
        actor = p.target ?? w.actor;

    if (id === turnToStoneAtZeroHPId)
        await effect(actor, item, "Stone Form", null, {
            statuses: ["petrified"],
            flags: {uncommonKind: "signet"}
        });
    else {
        await remove(kind(actor, "signet"));
        let value = await roll("2d6+3", item.name, actor);
        await tempHP(actor, value);
        await effect(actor, item, "Lingering Stone Protection", 60, {
            macros: cleanup, flags: {uncommonKind: "stoneTemp", value}
        });
    }
}

async function endStoneTempHP(actor) {
    await update(actor, {"system.attributes.hp.temp": 0});
}

registerItemMacros({
    identifier: "mmmUncommonMedusanSignet",
    name: "Medusan Signet",
    midi: {
        item: itemUse({preItemRoll: extendedPreparationSignet, rollFinished: extendedBenefitsSignet})
    }
});

let cleanup = registerEffectEnd("mmmEndStoneTemp", "Medusan Signet", e => {
    if (e.parent.system.attributes.hp.temp <= state(e).value) return endStoneTempHP(e.parent);
});
