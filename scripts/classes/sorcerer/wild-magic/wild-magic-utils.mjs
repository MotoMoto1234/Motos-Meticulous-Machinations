import {ask, buttons, promptSession} from "../../../lib/utilities/prompts.mjs?mmm=e2c636f045d744196ea5";
import {distanceInFeet} from "../../../lib/utilities/token.mjs?mmm=e2c636f045d744196ea5";
import {wildIds, wildImpact, wildModule} from "./wild-magic-data.mjs?mmm=e2c636f045d744196ea5";

export let cpr = "chris-premades";
export let mods = () => chrisPremades.utils;
export let escape = value => foundry.utils.escapeHTML(String(value));
export let flag = name => `flags.${wildModule}.${name}`;

export function featureKey(item) {
    let key = item?.flags?.[wildModule]?.wildMagic;
    let info = item?.flags?.[cpr]?.info;
    if (wildIds[key] && info?.identifier === wildIds[key] &&
        (!info.source || info.source.startsWith(wildModule + "."))) return key;
}

export function feature(actor, key) {
    return actor?.items?.find(item => featureKey(item) === key);
}

export function configuration(item) {
    return item?.flags?.[cpr]?.config ?? {};
}

export function effectOf(actor, key) {
    return actor?.effects?.find(effect => effect.active !== false && effect.flags?.[wildModule]?.surge?.key === key);
}

export function tokenOf(actor) {
    return actor && (actor.token?.object ?? mods().actorUtils.getFirstToken(actor));
}

export function combatOf(token) {
    let combatant = token?.document?.combatant;
    return combatant?.parent?.started && combatant.token === token.document ? combatant.parent : null;
}

export function turnOf(token) {
    let combat = combatOf(token);
    return combat ? `${combat.id}:${combat.round}:${combat.turn}` : "";
}

export function panel(title, detail) {
    return `<section style="margin-bottom:12px;padding:14px 16px;border:1px solid #8774c6;border-radius:10px;background:linear-gradient(135deg,#35204b,#172f43);color:#f4eaff;line-height:1.5;overflow-wrap:anywhere">
        <h2 style="margin:0 0 6px;border:0;color:#e6c9ff">${escape(title)}</h2><p style="margin:0">${detail}</p>
    </section>`;
}

export async function choice(actor, title, detail, choices, {gm = false, valid = () => true, spend, rollMode, reaction} = {}) {
    let session = promptSession(actor, valid);
    if (gm) {
        if (!game.users.activeGM) return;
        session.userId = game.users.activeGM.id;
    }
    return buttons(session, title, reaction ? detail : panel(title, detail), choices, {spend, rollMode, reaction});
}

export async function chooseTargets({actor, token}, title, detail, {range, max, allied = false}) {
    let options = {visible:true, allied};
    let targets = nearby(token, range, options);
    if (!targets.length) return [];
    let actors = new Map(targets.map(target => [target, target.actor.uuid]));
    let session = promptSession(actor, () => present(token) && token.actor?.uuid === actor.uuid);
    let result = await ask(session, {
        title, content: panel(title, detail),
        inputs: [["checkbox", targets.map((target,index) => ({
            name: String(index), label: escape(target.name), options: {image: target.document.texture.src}
        })), {displayAsRows: true}]], buttons: "okCancel"
    });
    if (!result?.buttons || result.buttons === "cancel") return [];
    let selected = targets.filter((_target,index) => result[index]);
    if (selected.length > max) {
        ui.notifications.warn(`Choose at most ${max} creature${max === 1 ? "" : "s"} for ${title}.`);
        return [];
    }
    let valid = selected.filter(target => present(target) &&
        target.actor?.uuid === actors.get(target) && eligible(token, target, range, options));
    if (valid.length !== selected.length) ui.notifications.warn(`Some targets are no longer eligible for ${title}.`);
    return valid;
}

export async function announce(actor, content, {roll, gm = false, rollMode, whisper} = {}) {
    let type = ChatMessage.implementation;
    let data = {speaker: type.getSpeaker({actor}), flavor: content};
    if (whisper?.length) data.whisper = whisper;
    if (gm) {
        let recipients = type.getWhisperRecipients("GM");
        if (!recipients.length) return;
        data.whisper = recipients.map(user => user.id);
    }
    if (roll) return roll.toMessage(data, {rollMode});
    return type.create({...data, flavor: "", content});
}

export async function die(actor, formula, label, rollMode) {
    let roll = await new Roll(formula).evaluate();
    await announce(actor, escape(label), {roll, rollMode});
    return roll;
}

export async function animate(item, target, {source, key = "impactAnimation", fallback = wildImpact, viewers} = {}) {
    let config = configuration(item);
    if (config.playAnimation === false || !target || !globalThis.Sequence || viewers?.length === 0) return;
    let asset = String(config[key] ?? fallback).trim();
    if (!asset || (asset.startsWith("jb2a.") && !globalThis.Sequencer?.Database?.entryExists(asset))) return;
    try {
        let animation = new Sequence().effect().file(asset);
        if (viewers) animation.forUsers(viewers);
        if (source) animation.atLocation(source).stretchTo(target);
        else animation.atLocation(target).scaleToObject(1.5);
        await animation.play();
    } catch (error) {
        console.warn("Machinations Wild Magic animation failed", error);
    }
}

function present(token) {
    let scene = token.document?.parent;
    return !!scene && canvas.scene === scene && scene.tokens.get(token.id)?.object === token;
}

function eligible(token, other, range, {self = false, visible = false, allied = false}) {
    if (!other?.actor || other.actor.statuses.has("dead") || other.actor.type === "group") return false;
    if (other.actor.uuid === token.actor.uuid && (!self || other !== token)) return false;
    if (allied && (!token.document.disposition || token.document.disposition !== other.document.disposition)) return false;
    if (visible && (other.document.hidden || !mods().tokenUtils.canSee(token, other))) return false;
    if (other === token) return true;
    let distance = MidiQOL.getDistance(token, other, {wallsBlock:false, includeCover:false});
    return distance >= 0 && distanceInFeet(distance,token.document.parent) <= range;
}

export function nearby(token, range, options = {}) {
    if (!token?.actor || !present(token)) return [];
    let targets = new Map();
    for (let doc of token.document.parent.tokens) {
        let other = doc.object;
        if (!targets.has(other?.actor?.uuid) && eligible(token, other, range, options)) targets.set(other.actor.uuid, other);
    }
    return [...targets.values()];
}

function durationFor(token, seconds, special) {
    let combat = combatOf(token);
    let turnBoundary = seconds === null && special.some(key => key.startsWith("turn"));
    if (combat && (turnBoundary || (seconds !== null && seconds <= 60))) {
        let rounds = turnBoundary ? 2 : Math.max(1, Math.ceil(seconds / CONFIG.time.roundTime));
        return {rounds, startRound:combat.round, startTurn:combat.turn, combat:combat.id};
    }
    return seconds === null ? {} : {seconds, startTime:game.time.worldTime};
}

export async function effect(context, key, name, {actor = context.actor, seconds = 60,
    special = [], changes = [], statuses = [], data = {}, flags = {}, origin, replace = true} = {}) {
    if (statuses.some(status => mods().actorUtils.checkTrait(actor, "ci", status))) return;
    let previous = replace && effectOf(actor,key);
    if (previous) await mods().genericUtils.remove(previous);
    let duration = durationFor(context.token, seconds, special);
    let effectData = {
        origin: origin ?? context.item.uuid, name, img: context.item.img, description: "",
        duration, statuses, changes,
        flags: foundry.utils.mergeObject({dae: {specialDuration: special, showIcon: true},
            [wildModule]: {surge: {key, ...data}}}, flags)
    };
    return mods().effectUtils.createEffect(actor, effectData, {animate: false});
}

export async function findDocument({name, type, itemType, pack}) {
    let lower = name.toLowerCase();
    let entries = pack ? [game.packs.get(pack)] : game.packs;
    for (let entry of entries) {
        if (entry?.documentName !== type || (!pack && !entry.visible && !game.user.isGM)) continue;
        try {
            let index = await entry.getIndex();
            for (let row of index) {
                if (row.name.toLowerCase() !== lower || (itemType && row.type && row.type !== itemType)) continue;
                let document = await entry.getDocument(row._id);
                if (document && (!itemType || document.type === itemType)) return document;
            }
        } catch (error) {
            console.warn("Machinations could not read Wild Magic compendium", entry.collection, error);
        }
    }
}
