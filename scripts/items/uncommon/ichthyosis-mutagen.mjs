import {change, effect} from "../../uncommon-consumables.mjs";

async function extendedBenefitsMutagen(w, p) {
    let {item} = p,
        actor = p.target ?? w.actor;

    await effect(actor, item, item.name, 60, {
        changes: [
            change("system.attributes.ac.min", "11 + @abilities.dex.mod", 4),
            change("flags.midi-qol.disadvantage.ability.save.dex", 1),
            change(
                "flags.midi-qol.OverTime",
                "turn=start,damageRoll=2,damageType=healing,label=Skin Regeneration",
                0
            )
        ]
    });
}

export {extendedBenefitsMutagen};

export let mutagenActivities = {rollFinished: extendedBenefitsMutagen};
