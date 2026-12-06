import {change, effect} from "../../uncommon-consumables.mjs";

async function extendedBenefitsFocus(w, p) {
    let {item} = p,
        actor = p.target ?? w.actor;
    await effect(actor, item, item.name, 60, {changes: [change("flags.midi-qol.advantage.concentration", 1)]});
}

export {extendedBenefitsFocus};

export let focusActivities = {rollFinished: extendedBenefitsFocus};
