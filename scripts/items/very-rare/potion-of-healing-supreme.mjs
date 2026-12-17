import {animationSource} from "../../lib/utilities/local-media.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {prepareIntake, takeDrinker} from "../../lib/utilities/recipient.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";

async function prepare(context) {
    if (await prepareIntake(context)) return true;
    let {workflow} = context;
    if (workflow.activity.range.units !== "touch") return;
    if (MidiQOL.checkActivityRange(workflow.activity, workflow.token, workflow.targets).result === "fail") {
        takeDrinker(workflow);
        return true;
    }
}

async function animate({workflow}) {
    let actor = takeDrinker(workflow);
    if (!actor || !globalThis.Sequence) return;
    let token = actor === workflow.actor ? workflow.token : workflow.targets.first();
    try {
        let {itemUtils} = chrisPremades.utils;
        if (!itemUtils.getConfig(workflow.item, "playAnimation")) return;
        let sequence = new Sequence();
        let green = animationSource(itemUtils.getConfig(workflow.item, "healingStrands"));
        let gold = animationSource(itemUtils.getConfig(workflow.item, "healingGlow"));
        if (green) sequence.effect().file(green).atLocation(token).scaleToObject(1.8);
        if (gold) sequence.effect().file(gold).atLocation(token).scaleToObject(1.2).delay(180);
        if (green || gold) await sequence.play();
    } catch (error) {
        console.warn("MMM Potion of Healing (Supreme)", error);
    }
}

registerItemMacros({
    identifier: "mmmVeryRarePotionOfHealingSupreme",
    name: "Potion of Healing (Supreme)",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepare},
        {pass: "rollFinished", priority: 50, macro: animate}
    ]}
});
