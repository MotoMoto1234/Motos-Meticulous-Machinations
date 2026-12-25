import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {moduleId} from "../../lib/utilities/item.mjs?mmm=4f20b322f76d35425579";
import {prepareIntake, takeDrinker} from "../../lib/utilities/recipient.mjs?mmm=4f20b322f76d35425579";

async function animate(item, token) {
    try {
        let {itemUtils} = chrisPremades.utils;
        if (!globalThis.Sequence || !itemUtils.getConfig(item, "playAnimation")) return;
        let file = itemUtils.getConfig(item, "potionAnimation");
        if (!file || (file.startsWith("jb2a.") && !globalThis.Sequencer?.Database?.entryExists(file))) return;
        await new Sequence().effect().file(file).atLocation(token).scaleToObject(1.5).play();
    } catch (error) {
        console.warn("MMM Bloody Marilith", error);
    }
}

async function drink({workflow}) {
    let actor = takeDrinker(workflow);
    if (!actor) return;
    let {effectUtils, genericUtils} = chrisPremades.utils;
    let data = workflow.item.effects.contents[0].toObject();
    delete data._id;
    data.origin = workflow.item.uuid;
    data.flags[moduleId].repeatDose = Boolean(actor.flags[moduleId]?.marilith);
    let effect = await effectUtils.createEffect(actor, data, {animate: false});
    if (!effect) return;
    await genericUtils.update(actor, {["flags." + moduleId + ".marilith"]: true});
    void animate(workflow.item, actor === workflow.actor ? workflow.token : workflow.targets.first());
}

async function refresh({trigger}) {
    let {entity: effect, currentRound, currentTurn, previousRound, previousTurn} = trigger;
    let combat = game.combat;
    if (!combat?.started || combat.round !== currentRound || combat.turn !== currentTurn) return;
    if (currentRound < previousRound || (currentRound === previousRound && currentTurn <= previousTurn)) return;
    let actor = effect.parent;
    if (!effect.active || actor.effects.get(effect.id) !== effect || effect.duration.remaining <= 0) return;
    let tracker = actor.effects.get(MidiQOL.midiReactionEffect?.id);
    if (!tracker) return;
    let {turns, rounds, startRound, startTurn} = tracker.duration;
    if (turns === 1 && !rounds) return;
    if (startRound > currentRound || (startRound === currentRound && startTurn >= currentTurn)) return;
    await chrisPremades.utils.actorUtils.removeReactionUsed(actor, true);
}

registerItemMacros({
    identifier: "mmmVeryRareBloodyMarilith",
    name: "Bloody Marilith (Very Rare)",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareIntake},
        {pass: "rollFinished", priority: 50, macro: drink}
    ]},
    combat: [{pass: "everyTurn", priority: 50, macro: refresh}]
});
