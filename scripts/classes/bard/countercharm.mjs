import {defersSaveReactions, registerCountercharm} from "../../game-mechanics/save-reactions.mjs?mmm=c2c558221e75cd487e16";
import {rangeInFeet, withinFeet} from "../../lib/utilities/distance.mjs?mmm=c2c558221e75cd487e16";
import {registerMedkitRule} from "../../lib/utilities/medkit.mjs?mmm=c2c558221e75cd487e16";
import {buttons, promptSession} from "../../lib/utilities/prompts.mjs?mmm=c2c558221e75cd487e16";
import {canSpend} from "../../lib/utilities/spend-permissions.mjs?mmm=c2c558221e75cd487e16";
import {registerRequest, requestUser} from "../../lib/utilities/user-requests.mjs?mmm=c2c558221e75cd487e16";

let moduleId = "motos-meticulous-machinations";
let cpr = "chris-premades";
let id = "countercharm";
let setting = "countercharmRequests";
let enabled = () => game.settings.get(moduleId, setting);
let utils = () => chrisPremades.utils;
let reviewed = new WeakSet();
let claims = new Set();
let played = new WeakSet();
let emblem = "systems/dnd5e/icons/svg/bard.svg";
let animation = [
    {category: "animation", value: "playAnimation", label: "Play Countercharm", type: "checkbox", default: true},
    {category: "animation", value: "countercharmFile", label: "Musical effect key or path", type: "text",
        default: emblem},
    {category: "animation", value: "countercharmOpacity", label: "Effect opacity (%)", type: "number", default: 85}
];

Hooks.once("init", () => game.settings.register(moduleId, setting, {
    name: "Countercharm Reaction Requests",
    hint: "On a failed Midi save against charm or fear, let the affected creature request a Bard’s help before the Bard spends a Reaction. Leave off to use CPR’s usual prompts.",
    scope: "world", type: Boolean, config: true, restricted: true, default: false
}));

registerMedkitRule(id, [], (item, changes) => {
    let config = changes.flags[cpr].config ??= {};
    let old = item.flags[cpr].config ?? {};
    for (let key of ["conditions", ...animation.map(option => option.value)]) {
        if (Object.hasOwn(old, key)) config[key] = old[key];
    }
});

function candidate(source, target, conditions, hidden) {
    let actor = source?.actor;
    if (!actor || !target?.actor || source.document.parent !== target.document.parent ||
        (!hidden && source.document.hidden)) return;
    let self = actor.uuid === target.actor.uuid;
    if (self && source !== target) return;
    let {itemUtils} = utils();
    let item = itemUtils.getItemByIdentifier(actor, id);
    if (!item?.flags[cpr]?.macros?.save?.includes(id) || item.flags[cpr].info.rules !== "modern") return;
    let allowed = itemUtils.getConfig(item, "conditions");
    if (!conditions.some(key => allowed?.includes(key))) return;
    let activity = itemUtils.getActivity(item, "utility");
    if (!activity || activity.canUse === false || MidiQOL.hasUsedReaction(actor) ||
        MidiQOL.checkIncapacitated(actor, false, false)) return;
    if (!self) {
        let disposition = source.document.disposition;
        let {SECRET, NEUTRAL} = CONST.TOKEN_DISPOSITIONS;
        if (disposition !== target.document.disposition || disposition === SECRET || disposition === NEUTRAL) return;
        let distance = MidiQOL.getDistance(source, target, {wallsBlock: false, includeCover: false});
        if (!withinFeet(distance, rangeInFeet(activity.range, 30), target.document.parent)) return;
    }
    return {item, source, self};
}

async function commit(sender, data) {
    let {sourceUuid, targetUuid, itemId, conditions, proof, workflowId} = data;
    let source = fromUuidSync(sourceUuid)?.object;
    let target = fromUuidSync(targetUuid)?.object;
    let actor = source?.actor;
    if (!actor || !target?.actor || !Array.isArray(conditions) || claims.has(actor.uuid)) return false;
    let available = () => {
        let workflow = MidiQOL.Workflow?.getWorkflow(workflowId);
        return game.user.id === game.users.activeGM?.id && enabled() && canvas.ready &&
            canvas.scene === target.document.parent && canvas.scene.tokens.get(source.id)?.object === source &&
            canvas.scene.tokens.get(target.id)?.object === target && actor === source.actor &&
            (!workflow || (!workflow.aborted && workflow.currentAction === workflow.WorkflowState_WaitForSaves)) &&
            candidate(source, target, conditions, true)?.item.id === itemId;
    };
    if (!available()) return false;
    claims.add(actor.uuid);
    try {
        if (!await canSpend(sender, actor, id, itemId, proof) || !available()) return false;
        let before = actor.getFlag("midi-qol", "actions")?.reactionsUsed ?? 0;
        await MidiQOL.setReactionUsed(actor);
        let tracking = MidiQOL.configSettings().enforceReactions;
        return !["all", "displayOnly", actor.type].includes(tracking) ||
            (actor.getFlag("midi-qol", "actions")?.reactionsUsed ?? 0) > before;
    } finally {
        claims.delete(actor.uuid);
    }
}

registerRequest("spendCountercharm", commit);

async function animate(item, target, users) {
    if (!globalThis.Sequence || users?.length === 0 || !item.flags[moduleId]?.countercharm) return;
    let config = key => utils().itemUtils.getConfig(item, key);
    if (!config("playAnimation")) return;
    let file = config("countercharmFile")?.trim();
    let opacity = Math.clamp(Number(config("countercharmOpacity")) / 100, 0, 1);
    if (!file || !opacity || (file.startsWith("jb2a.") && !Sequencer.Database.entryExists(file))) return;
    let sequence = new Sequence();
    if (file === emblem) {
        for (let [delay, color] of [[0, "#f3a1db"], [240, "#ffda86"]]) {
            let wave = sequence.effect().file("icons/svg/circle.svg").atLocation(target).delay(delay)
                .tint(color).scaleToObject(2.3).opacity(opacity * 0.8).duration(1400)
                .scaleIn(0.2, 1350, {ease: "easeOutCubic"}).fadeIn(100).fadeOut(950);
            if (users) wave.forUsers(users);
        }
    }
    let effect = sequence.effect().file(file).atLocation(target).scaleToObject(file === emblem ? 1.05 : 2.1).opacity(opacity)
        .duration(1800).scaleIn(0.35, 480, {ease: "easeOutCubic"}).fadeIn(180).fadeOut(600);
    if (users) effect.forUsers(users);
    await sequence.play();
}

function play(item, target, users) {
    void animate(item, target, users).catch(error => console.warn("Countercharm animation unavailable", error));
}

Hooks.on("midi-qol.RollComplete", workflow => {
    if (workflow.item?.flags?.[cpr]?.info?.identifier !== id || workflow.aborted ||
        !workflow.itemUseComplete || played.has(workflow)) return;
    let target = workflow.targets?.first() ?? workflow.token;
    if (!target) return;
    played.add(workflow);
    let card = workflow.chatCard;
    let hidden = target.document.hidden || workflow.token?.document.hidden || card?.blind;
    play(workflow.item, target, hidden ? game.users.filter(user => user.isGM).map(user => user.id) :
        card?.whisper?.length ? [...new Set([...card.whisper, game.user.id])] : undefined);
});

async function offer({workflow, target, result, details, mode, rollerId, valid, getSave}) {
    if (!enabled() || reviewed.has(details) || !workflow.activity || !game.users.activeGM?.active) return;
    let conditions = [...utils().activityUtils.getConditions(workflow.activity)];
    if (!conditions.length) return;
    reviewed.add(details);
    let save = await getSave();
    let roll = result[0];
    let scene = target.document.parent;
    let actor = target.actor;
    let gm = game.users.activeGM;
    let pending = () => enabled() && valid() && result[0] === roll && actor === target.actor &&
        gm.active && game.users.activeGM === gm && gm.viewedScene === scene.id;
    if (!save || !pending()) return;
    let privateSave = target.document.hidden || mode === "blindroll" || !save.targetKnown;
    let session = promptSession(actor, pending);
    if (privateSave) session.userId = gm.id;
    else if (mode === "selfroll" && rollerId) session.userId = rollerId;
    session.rollMode = privateSave ? "blindroll" : mode;
    let showHidden = !!game.users.get(session.userId)?.isGM;
    let choices = new Map();
    for (let token of scene.tokens.values()) {
        let entry = candidate(token.object, target, conditions, showHidden);
        if (!entry || choices.has(entry.source.actor.uuid)) continue;
        choices.set(entry.source.actor.uuid, entry);
    }
    while (choices.size && pending()) {
        let list = [...choices.values()];
        let self = list.find(entry => entry.self);
        let auth = self && {action: id, actorUuid: actor.uuid, itemId: self.item.id};
        let options = list.map(({self, source}, index) => self ? ["Spend my Reaction", "sing"] :
            ["Ask " + source.name, String(index)]);
        let selected = await buttons(session, "Countercharm",
            "<p>Your save failed. A Bard can spend a Reaction to let you <strong>reroll with Advantage</strong>. You must use the new result.</p>",
            [...options, ["Keep the roll", "decline"]], {spend: auth,
                reaction: {feature: id, stage: self ? "self" : "request", img: (self ?? list[0]).item.img}});
        let choice = selected === "sing" ? self : list.find((entry, index) => !entry.self && String(index) === selected);
        if (!choice || !pending()) return;
        let {source, item} = choice;
        choices.delete(source.actor.uuid);
        let available = () => pending() && scene.tokens.get(source.id)?.object === source &&
            candidate(source, target, conditions, showHidden)?.item === item;
        if (!available()) continue;
        if (!choice.self) {
            auth = {action: id, actorUuid: source.actor.uuid, itemId: item.id};
            let bard = promptSession(source.actor, available);
            bard.rollMode = session.rollMode;
            let name = privateSave || mode === "selfroll" ? "A nearby ally" : foundry.utils.escapeHTML(target.name);
            let answer = await buttons(bard, "Countercharm",
                "<p><strong>" + name + "</strong> asks for help. Spend your Reaction to let them reroll with Advantage?</p>",
                [["Sing the countercharm", "sing"], ["Decline", "decline"]],
                {spend: auth, reaction: {feature: id, stage: "owner", img: item.img}});
            if (answer !== "sing" || !available()) continue;
        }
        let reroll = roll.clone();
        let advantageMode = reroll.constructor.ADV_MODE.ADVANTAGE;
        reroll.options = {...roll.options, advantageMode, advantage: true, disadvantage: false};
        reroll.d20.applyAdvantage(advantageMode);
        reroll.resetFormula();
        await reroll.evaluate();
        if (!available() || !await getSave() || !available()) return;
        let data = {...auth, sourceUuid: source.document.uuid, targetUuid: target.document.uuid,
            workflowId: workflow.id, conditions};
        let spent = gm.id === game.user.id ? await commit(game.user, data) :
            await requestUser(gm.id, "spendCountercharm", data);
        if (!spent || !pending()) return;
        result[0] = reroll;
        let index = workflow.saveResults?.indexOf(roll) ?? -1;
        if (index >= 0) workflow.saveResults[index] = reroll;
        let gms = game.users.filter(user => user.isGM).map(user => user.id);
        let viewers = privateSave || source.document.hidden ? gms : mode === "selfroll" ? [session.userId] :
            mode === "gmroll" ? [...new Set([...gms, session.userId])] : undefined;
        play(item, target, viewers);
        if (!viewers) await MidiQOL.displayDSNForRoll?.(reroll, "save", mode);
        return;
    }
}

Hooks.once("ready", () => {
    let macros = globalThis.chrisPremades?.utils?.macroUtils;
    let original = macros?.getMacro(id, "modern");
    if (!original?.save?.some(entry => entry.pass === "sceneBonus")) return;
    let save = original.save.map(entry => ({...entry, macro: args => {
        if (enabled() && game.users.activeGM?.active && defersSaveReactions(args.trigger.config)) return;
        return entry.macro(args);
    }}));
    macros.registerMacros([{...original, identifier: id, save, config: [...original.config, ...animation], hasAnimation: true}]);
    registerCountercharm(offer);
});
