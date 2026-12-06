import {prepareUncommonTrigger, resolveUncommonTrigger} from "../../uncommon-consumables.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {change, effect, roll, speedKeys, targetType, tempHP, update, warn} from "../../uncommon-consumables.mjs";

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
        flags: {uncommonKind: "bliss"}
    });
}

export {extendedBenefitsBliss, extendedPreparationBliss};

export async function endBliss(actor) {
    let [save] = (await actor.rollSavingThrow({ability: "con", target: 15})) ?? [];
    if (save && save.total < 15)
        await update(actor, {"system.attributes.exhaustion": actor.system.attributes.exhaustion + 1});
}

export let blissActivities = {preItemRoll: extendedPreparationBliss, rollFinished: extendedBenefitsBliss};

registerItemMacros({
    identifier: "mmmUncommonBliss",
    name: "Bliss",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareUncommonTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveUncommonTrigger}
        ]
    }
});
