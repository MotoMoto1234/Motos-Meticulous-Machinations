import {itemUse, roll, warn} from "../../lib/utilities/activity.mjs?mmm=e2c636f045d744196ea5";
import {change, update, speedKeys, targetType, tempHP, timedEffect as effect} from "../../lib/utilities/effect.mjs?mmm=e2c636f045d744196ea5";
import {registerItemMacros, registerEffectEnd} from "../shared/register-item-macros.mjs?mmm=e2c636f045d744196ea5";

async function extendedPreparationBliss(w, p) {
    let {target} = p;
    let actor = target ?? w.actor;
    if (targetType(actor) !== "humanoid") return warn("Bliss requires a Humanoid recipient.");
}

async function extendedBenefitsBliss(w, p) {
    let {item} = p,
        actor = p.target ?? w.actor;

    let duration = 3600 * (await roll("1d4", item.name, actor));
    await tempHP(actor, await roll("3d10", item.name, actor));
    await effect(actor, item, item.name, duration, {
        changes: [
            change("system.traits.ci.value", "frightened", 2),
            change("flags.midi-qol.disadvantage.all", 1),
            change(
                "flags.midi-qol.grants.advantage.save.all",
                "!!targetActorUuid && targetActorUuid !== workflow.actor.uuid"
            ),
            ...speedKeys
                .filter((k) => actor.system.attributes.movement[k] > 0)
                .map((k) =>
                    change(
                        "system.attributes.movement." + k,
                        -Math.min(15, actor.system.attributes.movement[k]),
                        2
                    )
                )
        ],
        macros: cleanup, flags: {uncommonKind: "bliss"}
    });
}

async function endBliss(actor) {
    let [save] = (await actor.rollSavingThrow({ability: "con", target: 15})) ?? [];
    if (save && save.total < 15)
        await update(actor, {"system.attributes.exhaustion": actor.system.attributes.exhaustion + 1});
}

registerItemMacros({
    identifier: "mmmUncommonBliss",
    name: "Bliss",
    midi: {
        item: itemUse({preItemRoll: extendedPreparationBliss, rollFinished: extendedBenefitsBliss})
    }
});

let cleanup = registerEffectEnd("mmmEndBliss", "Bliss", e => endBliss(e.parent));
