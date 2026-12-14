import {buttons, promptSession} from "../../lib/utilities/prompts.mjs?mmm=24370fded662eafe645f";
import {spendReaction} from "../../game-mechanics/reaction-casts.mjs?mmm=24370fded662eafe645f";
import {distanceInFeet} from "../../lib/utilities/token.mjs?mmm=24370fded662eafe645f";
import {registerItemMacros} from "../../items/shared/register-item-macros.mjs?mmm=24370fded662eafe645f";

let cpr = "chris-premades";
let coilId = "guardianCoil";
let summonId = "tentacleOfTheDeeps";
let handled = new WeakSet();

let coilFor = actor => chrisPremades.utils.itemUtils.getItemByIdentifier(actor, coilId);
let escape = text => foundry.utils.escapeHTML(text);

function rollAudience(workflow) {
    let card = workflow.chatCard;
    let author = card?.author?.id ?? game.user.id;
    let modes = [workflow.damageRolls?.[0]?.options?.rollMode, workflow.rollOptions?.rollMode,
        workflow.activity?.midiProperties?.rollMode];
    let mode = ["blindroll", "selfroll", "gmroll", "publicroll"].find(value => modes.includes(value))
        ?? (card ? "publicroll" : game.settings.get("core", "rollMode"));
    let whisper = card?.whisper ?? [];
    if (card?.blind || mode === "blindroll") {
        let gms = game.users.filter(user => user.isGM && (!whisper.length || whisper.includes(user.id)));
        return {mode: "blindroll", viewers: gms.map(user => user.id)};
    }
    if (mode === "selfroll" || (whisper.length === 1 && whisper[0] === author)) {
        return {mode: "selfroll", viewers: [author]};
    }
    if (whisper.length || mode === "gmroll") {
        let recipients = whisper.length ? whisper : game.users.filter(user => user.isGM).map(user => user.id);
        return {mode: "gmroll", viewers: [...new Set([...recipients, author])]};
    }
    return {mode: "publicroll"};
}

function tentaclesFor(source, scene) {
    let effect = chrisPremades.utils.effectUtils.getEffectByIdentifier(source.actor, summonId);
    if (!effect || effect.active === false || effect.updateDuration?.()?.remaining === 0) return [];
    let summons = effect.flags[cpr]?.summons;
    let ids = summons?.ids?.[effect.name] ?? [];
    let scenes = summons?.scenes?.[effect.name] ?? [];
    return ids.flatMap((id, index) => {
        if (scenes[index] && scenes[index] !== scene.id) return [];
        return scene.tokens.get(id)?.object ?? [];
    });
}

function eligibleTentacle(source, target, scene, viewer) {
    let {actorUtils, tokenUtils} = chrisPremades.utils;
    let self = source.actor.uuid === target.actor.uuid;
    if (scene.tokens.get(source.id)?.object !== source || (!self && source.document.hidden && !viewer?.isGM)) return;
    if (actorUtils.hasUsedReaction(source.actor) || MidiQOL.checkIncapacitated(source.actor, false, false)) return;
    if (!self && (source.document.disposition !== target.document.disposition ||
        source.document.disposition === CONST.TOKEN_DISPOSITIONS.NEUTRAL ||
        source.document.disposition === CONST.TOKEN_DISPOSITIONS.SECRET || !tokenUtils.canSee(source, target))) return;
    return tentaclesFor(source, scene).find(tentacle => {
        let distance = MidiQOL.getDistance(tentacle, target, {wallsBlock: false, includeCover: false});
        return tentacle !== target && distance >= 0 && distanceInFeet(distance, scene) <= 10;
    });
}

let coilDice = source => source.actor.classes?.warlock?.system?.levels >= 10 ? "2d8" : "1d8";

function reduceDamage(damage, rolled) {
    let reduction = Math.min(rolled, damage.healingAdjustedTotalDamage);
    let remaining = damage.healingAdjustedTotalDamage - reduction;
    let adjustment = {type: "none", value: -reduction, damage: -reduction, active: {multiplier: 1}};
    damage.damageDetail.push(adjustment);
    damage.rawDamageDetail.push({...adjustment});
    let temporaryGranted = damage.damageDetail.filter(entry => entry.type === "temphp")
        .reduce((total, entry) => total + entry.value, 0);
    let absorbed = Math.min(damage.oldTempHP, remaining);
    damage.newTempHP = Math.floor(Math.max(damage.oldTempHP - absorbed, temporaryGranted));
    damage.tempDamage = damage.oldTempHP - damage.newTempHP;
    damage.hpDamage = Math.min(damage.oldHP, remaining - absorbed);
    damage.newHP = damage.oldHP - damage.hpDamage;
    damage.totalDamage -= reduction;
    damage.healingAdjustedTotalDamage = remaining;
    return reduction;
}

async function animate(item, tentacle, target, viewers) {
    let {itemUtils} = chrisPremades.utils;
    if (!itemUtils.getConfig(item, "playAnimation") || !globalThis.Sequence) return;
    let file = String(itemUtils.getConfig(item, "coilAnimation") ?? "").trim();
    try {
        if (file && (!file.startsWith("jb2a.") || globalThis.Sequencer?.Database?.entryExists(file))) {
            let sequence = new Sequence();
            let effect = sequence.effect().file(file).atLocation(tentacle).stretchTo(target);
            if (viewers) effect.forUsers(viewers);
            await sequence.play();
        }
    } catch (error) {
        console.warn("Machinations could not play the Guardian Coil animation", error);
    }
}

async function offer({trigger, workflow, ditem: damage}) {
    let target = trigger.targetToken ?? trigger.token;
    let scene = target?.document?.parent;
    if (!target?.actor || !scene || !damage?.damageDetail || !damage.rawDamageDetail ||
        damage.wasHit === false || damage.isHit === false || damage.targetUuid !== target.document.uuid ||
        target.actor.statuses.has("dead") || handled.has(damage)) return;
    let phase = workflow.currentAction;
    let recipient = target.actor;
    let hiddenTarget = target.document.hidden;
    let valid = () => !workflow.aborted && workflow.currentAction === phase && damage.healingAdjustedTotalDamage > 0 &&
        scene.tokens.get(target.id)?.object === target && target.actor === recipient && !recipient.statuses.has("dead") &&
        target.document.hidden === hiddenTarget;
    if (!valid()) return;
    handled.add(damage);
    let {mode, viewers} = rollAudience(workflow);
    let session = promptSession(recipient, valid);
    if (mode === "blindroll") session.userId = game.users.activeGM?.id;
    let viewer = game.users.get(session.userId);
    let candidates = new Map();
    for (let token of scene.tokens) {
        let source = token.object;
        if (!source?.actor || candidates.has(source.actor.uuid)) continue;
        let item = coilFor(source.actor);
        if (!item) continue;
        let tentacle = eligibleTentacle(source, target, scene, viewer);
        if (tentacle) candidates.set(source.actor.uuid, {source, item, tentacle, hidden: token.hidden});
    }
    if (!candidates.size) return;

    let selfId = recipient.uuid;
    let choice = selfId;
    if (candidates.size > 1 || !candidates.has(selfId)) {
        let options = [...candidates].map(([id, {source}]) =>
            [`${id === selfId ? "Use my coil" : "Ask " + source.name} (${coilDice(source)})`, id, {image: source.document.texture?.src}]);
        options.push(["Take the Damage", "decline"]);
        session.rollMode = hiddenTarget ? "blindroll" : mode;
        let request = viewers && !viewers.includes(session.userId)
            ? "<p>Request Guardian Coil for a private roll? The warlock decides whether to spend their Reaction.</p>"
            : "<p>A tentacle can <strong>reduce the damage</strong> you’re about to take.</p><p>The chosen warlock decides whether to spend their Reaction.</p>";
        choice = await buttons(session, "Guardian Coil", request,
            options, {reaction: {feature: coilId, stage: candidates.has(selfId) ? "available" : "request", img: candidates.values().next().value.item.img}});
    }
    let candidate = candidates.get(choice);
    if (!candidate) return;
    let {source, item, tentacle, hidden} = candidate;
    let ready = () => valid() && source.actor?.uuid === choice && source.document.hidden === hidden &&
        coilFor(source.actor) === item && eligibleTentacle(source, target, scene, viewer) === tentacle;
    if (!ready()) return;
    let formula = coilDice(source);
    let owner = promptSession(source.actor, ready);
    let concealed = hidden || hiddenTarget || tentacle.document.hidden;
    owner.rollMode = concealed ? "blindroll" : mode;
    let privateRequest = (viewers && !viewers.includes(owner.userId)) || (hiddenTarget && !game.users.get(owner.userId)?.isGM);
    let subject = privateRequest ? "Guardian Coil was requested for a private roll." :
        choice === selfId ? "You are about to take damage." :
        `<strong>${escape(target.name)}</strong> requests your Guardian Coil.`;
    let authorization = {action: coilId, actorUuid: source.actor.uuid};
    let approval = await buttons(owner, "Guardian Coil",
        `<p>${subject} Spend your Reaction to reduce the incoming damage by <strong>${formula}</strong>?</p>`,
        [["Use Guardian Coil", "use"], ["Decline", "decline"]], {spend: authorization, reaction: {feature: coilId, stage: "owner", img: item.img}});
    if (approval !== "use" || !ready()) return;
    let roll = await new Roll(formula).evaluate({allowInteractive: !concealed && (!viewers || viewers.includes(game.user.id))});
    if (!ready() || !await spendReaction(source.actor, coilId, authorization.proof)) return;
    let reduction = reduceDamage(damage, roll.total);
    if (concealed || source.document.hidden || target.document.hidden || tentacle.document.hidden) {
        viewers = game.users.filter(user => user.isGM && (!viewers || viewers.includes(user.id))).map(user => user.id);
        mode = "blindroll";
    } else if (!viewers || viewers.length) void animate(item, tentacle, target, viewers);
    if (viewers && !viewers.length) return;
    let rollMode = viewers && !viewers.includes(game.user.id) ? "blindroll" : mode;
    await roll.toMessage({
        speaker: ChatMessage.implementation.getSpeaker({token: source.document}),
        whisper: viewers ?? [],
        flavor: `Guardian Coil reduces damage to ${escape(target.name)} by ${reduction}.`
    }, {rollMode});
}

registerItemMacros({
    identifier: coilId,
    name: "Guardian Coil",
    version: "1.1",
    midi: {actor: [
        {pass: "targetApplyDamage", priority: 80, macro: offer},
        {pass: "sceneApplyDamage", priority: 80, macro: offer}
    ]}
});
