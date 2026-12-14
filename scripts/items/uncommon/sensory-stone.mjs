import {registerMedkitRule} from "../../lib/utilities/medkit.mjs?mmm=24370fded662eafe645f";
import {ask, promptSession} from "../../lib/utilities/prompts.mjs?mmm=24370fded662eafe645f";
import {itemUse, choose} from "../../lib/utilities/activity.mjs?mmm=24370fded662eafe645f";
import {state, cure} from "../../lib/utilities/effect.mjs?mmm=24370fded662eafe645f";
import {moduleId as mod} from "../../lib/utilities/item.mjs?mmm=24370fded662eafe645f";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";

let experienceSensationId = "utilitySensoSton";
let recordSensationId = "e029d8f6b8ebd564";
let siphonSensationId = "cbc9db3d8319f0f3";

async function itemPreparationSensory(w, p) {
    let {item, id} = p,
        actor = p.target ?? w.actor;
    if (id === recordSensationId) {
        let a = await ask(promptSession(w.actor), {
            title: item.name,
            content: "Describe the sensation to record.",
            inputs: [["text", [{name: "sensation", label: "Sensation"}]]],
            buttons: "okCancel"
        });
        if (!a?.buttons || !a.sensation) return true;
        p.text = String(a.sensation);
    }
    if (id === siphonSensationId) {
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
    let {item, id} = p,
        actor = p.target ?? w.actor;

    if (id === recordSensationId) await item.setFlag(mod, "sensation", p.text);
    else if (id === siphonSensationId && p.choice) await cure(actor, [p.choice]);
    else if (id === experienceSensationId)
        ui.notifications.info(state(item).sensation || "The GM describes the stored sensation.");
}

registerMedkitRule("sensoryStone", ["sensation"]);

registerItemMacros({
    identifier: "mmmUncommonSensoryStone",
    name: "Sensory Stone",
    midi: {
        item: itemUse({beforeTargetCheck: itemPreparationSensory, rollFinished: itemBenefitsSensory})
    }
});
