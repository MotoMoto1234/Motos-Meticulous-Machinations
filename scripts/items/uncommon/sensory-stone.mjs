import {prepareUncommonTrigger, resolveUncommonTrigger} from "../../uncommon-consumables.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {ask, promptSession} from "../../prompts.mjs";
import {choose, cure, mod, state} from "../../uncommon-consumables.mjs";

async function itemPreparationSensory(w, p) {
    let {item, name} = p,
        actor = p.target ?? w.actor;
    if (name === "Record Sensation") {
        let a = await ask(promptSession(w.actor), {
            title: item.name,
            content: "Describe the sensation to record.",
            inputs: [["text", [{name: "sensation", label: "Sensation"}]]],
            buttons: "okCancel"
        });
        if (!a?.buttons || !a.sensation) return true;
        p.text = String(a.sensation);
    }
    if (name === "Siphon Sensation") {
        p.choice = await choose(
            w.actor,
            item.name,
            "Which condition do you end?",
            ["charmed", "frightened"].filter((s) => actor.statuses.has(s)).map((s) => [s, s])
        );
        if (!p.choice) return true;
    }
}

async function itemBenefitsSensory(w, p) {
    let {item, name} = p,
        actor = p.target ?? w.actor;

    if (name === "Record Sensation") await item.setFlag(mod, "sensation", p.text);
    else if (name === "Siphon Sensation" && p.choice) await cure(actor, [p.choice]);
    else if (name === "Experience Sensation")
        ui.notifications.info(state(item).sensation || "The GM describes the stored sensation.");
}

export {itemBenefitsSensory, itemPreparationSensory};

export let sensoryActivities = {beforeTargetCheck: itemPreparationSensory, rollFinished: itemBenefitsSensory};

registerItemMacros({
    identifier: "mmmUncommonSensoryStone",
    name: "Sensory Stone",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareUncommonTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveUncommonTrigger}
        ]
    }
});
