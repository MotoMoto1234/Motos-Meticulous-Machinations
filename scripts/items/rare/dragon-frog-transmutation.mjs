import {buttons, promptSession} from "../../lib/utilities/prompts.mjs?mmm=c2c558221e75cd487e16";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";
import {requireRecipient, takeRecipient} from "../../lib/utilities/recipient.mjs?mmm=c2c558221e75cd487e16";

let moduleId = "motos-meticulous-machinations";
let plans = new WeakMap();

async function check({workflow}) {
    if (requireRecipient({workflow})) return true;
    let actor = workflow.targets.first().actor;
    if (actor.isPolymorphed || !game.users.activeGM) {
        ui.notifications.warn("Dragon Frog Transmutation needs an active GM and a recipient in its original form.");
        return true;
    }
    let {genericUtils, compendiumUtils} = chrisPremades.utils;
    let pack = genericUtils.getCPRSetting("monsterCompendium");
    let frog = await compendiumUtils.getActorFromCompendium(pack, "Elder Dragon Frog", {ignoreNotFound: true});
    if (!frog || frog.type !== "npc") {
        ui.notifications.warn("Elder Dragon Frog is missing from CPR’s Monster Compendium (" + pack + ").");
        return true;
    }
    let minutes = await buttons(promptSession(workflow.actor), workflow.item.name, "Which ingredient did the brewer use?",
        [["Standard brew · 1 minute", "1"], ["Dragon Fang of Yutro · 10 minutes", "10"]]);
    if (!["1", "10"].includes(minutes)) return true;
    plans.set(workflow, {actor, frog: frog.uuid, seconds: Number(minutes) * 60});
}

async function drink({workflow}) {
    let actor = takeRecipient(workflow);
    let plan = plans.get(workflow);
    plans.delete(workflow);
    if (!actor || plan?.actor !== actor) return;
    await chrisPremades.utils.effectUtils.createEffect(actor, {
        name: workflow.item.name, img: workflow.item.img, origin: workflow.item.uuid,
        flags: {[moduleId]: {frog: plan.frog, seconds: plan.seconds}, "chris-premades": {macros: {effect: ["mmmRareBecomeDragonFrog"]}}}
    });
}

async function transform({trigger}) {
    let marker = trigger.entity;
    let actor = marker.parent;
    let {frog, seconds} = marker.flags[moduleId];
    let source = await fromUuid(frog);
    let token = trigger.token;
    await marker.delete();
    if (!source || !token || actor.isPolymorphed) return;
    let form = new dnd5e.dataModels.settings.TransformationSetting({keep: [], merge: [], effects: [], other: [], transformTokens: true});
    let result = await actor.transformInto(source, form, {renderSheet: false});
    let changed = (Array.isArray(result) ? result[0] : result)?.actor ?? token.document.actor;
    if (!changed?.isPolymorphed) return;
    await chrisPremades.utils.effectUtils.createEffect(changed, {name: "Elder Dragon Frog Form", img: source.img,
        duration: {seconds}, flags: {dae: {specialDuration: ["zeroHP"]}, "chris-premades": {macros: {effect: ["mmmRareRevertDragonFrog"]}}}});
}

async function revert({trigger}) {
    let actor = trigger.entity.parent;
    if (actor.isPolymorphed) await actor.revertOriginalForm({renderSheet: false});
}

registerItemMacros({identifier: "mmmRareDragonFrogTransmutation", name: "Dragon Frog Transmutation",
    midi: {item: [{pass: "preItemRoll", priority: 20, macro: check}, {pass: "rollFinished", priority: 50, macro: drink}]}});
registerItemMacros({identifier: "mmmRareBecomeDragonFrog", name: "Become Elder Dragon Frog", effect: [{pass: "created", priority: 50, macro: transform}]});
registerItemMacros({identifier: "mmmRareRevertDragonFrog", name: "End Elder Dragon Frog Form",
    effect: [{pass: "deleted", priority: 50, macro: revert}]});
