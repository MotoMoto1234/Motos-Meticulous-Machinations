import {ask, buttons, promptSession} from "./prompts.mjs";
import {wildIds, wildImpact, wildModule} from "./wild-magic-data.mjs";

export const cpr = "chris-premades";
export const mods = () => chrisPremades.utils;
export const escape = value => foundry.utils.escapeHTML(String(value));
export const change = (key, value, mode = 0) => ({key, mode, value: String(value), priority: 20});
export const flag = name => `flags.${wildModule}.${name}`;

export function featureKey(item) {
    const key = item?.flags?.[wildModule]?.wildMagic;
    const info = item?.flags?.[cpr]?.info;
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
    const combat = token?.document?.combatant?.parent ?? game.combat;
    return combat?.started ? combat : null;
}

export function turnOf(token) {
    const combat = combatOf(token);
    return combat ? `${combat.id}:${combat.round}:${combat.turn}` : "";
}

export function panel(title, detail) {
    return `<section style="margin-bottom:12px;padding:14px 16px;border:1px solid #8774c6;border-radius:10px;background:linear-gradient(135deg,#35204b,#172f43);color:#f4eaff;line-height:1.5;overflow-wrap:anywhere">
        <h2 style="margin:0 0 6px;border:0;color:#e6c9ff">${escape(title)}</h2><p style="margin:0">${detail}</p>
    </section>`;
}

export async function choice(actor, title, detail, choices, {gm = false, valid = () => true, userId} = {}) {
    const session = promptSession(actor, valid);
    if (gm) {
        if (!game.users.activeGM) return;
        session.userId = game.users.activeGM.id;
    } else if (userId) session.userId = userId;
    return buttons(session, title, panel(title, detail), choices);
}

export async function chooseTargets(actor, title, detail, targets, max, {gm = false} = {}) {
    if (!targets.length) return [];
    const session = promptSession(actor);
    if (gm) session.userId = game.users.activeGM?.id;
    if (!session.userId) return [];
    const result = await ask(session, {
        title, content: panel(title, detail),
        inputs: [["checkbox", targets.map((target,index) => ({
            name: String(index), label: escape(target.name), options: {image: target.document.texture.src}
        })), {displayAsRows: true}]], buttons: "okCancel"
    });
    if (!result?.buttons || result.buttons === "cancel") return [];
    const selected = targets.filter((_target,index) => result[index]);
    if (selected.length <= max) return selected;
    ui.notifications.warn(`Choose at most ${max} creature${max === 1 ? "" : "s"} for ${title}.`);
    return [];
}

export async function announce(actor, content, {roll, gm = false, rollMode, whisper} = {}) {
    const type = ChatMessage.implementation;
    const data = {speaker: type.getSpeaker({actor}), flavor: content};
    if (whisper?.length) data.whisper = whisper;
    if (gm) {
        const recipients = type.getWhisperRecipients("GM");
        if (!recipients.length) return;
        data.whisper = recipients.map(user => user.id);
    }
    if (roll) return roll.toMessage(data, {rollMode});
    return type.create({...data, flavor: "", content});
}

export async function die(actor, formula, label, rollMode) {
    const roll = await new Roll(formula).evaluate();
    await announce(actor, escape(label), {roll, rollMode});
    return roll;
}

export async function animate(item, target, {source, key = "impactAnimation", fallback = wildImpact} = {}) {
    const config = configuration(item);
    if (config.playAnimation === false || !target || !globalThis.Sequence) return;
    const asset = String(config[key] ?? fallback).trim();
    if (!asset || (asset.startsWith("jb2a.") && !globalThis.Sequencer?.Database?.entryExists(asset))) return;
    try {
        const animation = new Sequence().effect().file(asset);
        if (source) animation.atLocation(source).stretchTo(target);
        else animation.atLocation(target).scaleToObject(1.5);
        await animation.play();
    } catch (error) {
        console.warn("Machinations Wild Magic animation failed", error);
    }
}

export function nearby(token, range, {self = false, visible = false, allied = false} = {}) {
    if (!token?.document?.parent) return [];
    return [...token.document.parent.tokens].map(doc => doc.object).filter(other => {
        if (!other?.actor || (!self && other === token) || other.actor.statuses.has("dead") || other.actor.type === "group") return false;
        if (allied && (!token.document.disposition || token.document.disposition !== other.document.disposition)) return false;
        if (visible && ((!game.user.isGM && other.document.hidden) || !mods().tokenUtils.canSee(token, other))) return false;
        if (other === token) return true;
        const distance = MidiQOL.getDistance(token, other, {wallsBlock: false, includeCover: false});
        return distance >= 0 && distance <= range;
    });
}

export async function effect(context, key, name, {actor = context.actor, seconds = 60,
    special = [], changes = [], statuses = [], data = {}, flags = {}, origin, replace = true} = {}) {
    if (statuses.some(status => mods().actorUtils.checkTrait(actor, "ci", status))) return;
    const previous = effectOf(actor,key);
    if (replace && previous) await mods().genericUtils.remove(previous);
    const combat = combatOf(context.token);
    const duration = seconds === null ? (combat && special.some(key=>key.startsWith("turn"))
        ? {rounds:2,startRound:combat.round,startTurn:combat.turn,combat:combat.id} : {}) : (combat && seconds <= 60)
        ? {rounds: Math.max(1, Math.ceil(seconds/(CONFIG.time.roundTime || 6))), startRound: combat.round,
            startTurn: combat.turn, combat: combat.id}
        : {seconds, startTime: game.time.worldTime};
    const effectData = {
        origin: origin ?? context.item.uuid, name, img: context.item.img, description: "",
        duration, statuses, changes,
        flags: foundry.utils.mergeObject({dae: {specialDuration: special, showIcon: true},
            [wildModule]: {surge: {key, ...data}}}, flags)
    };
    return mods().effectUtils.createEffect(actor, effectData, {animate: false});
}

export async function findDocument({name, type, pack}) {
    const lower = name.toLowerCase();
    const entries = [...game.packs].filter(entry => entry.documentName === type &&
        (pack ? entry.collection === pack : entry.visible || game.user.isGM));
    for (const entry of entries) {
        try {
            const index = await entry.getIndex();
            const row = index.find(record => record.name.toLowerCase() === lower);
            if (row) return await entry.getDocument(row._id);
        } catch (error) {
            console.warn("Machinations could not read Wild Magic compendium", entry.collection, error);
        }
    }
}
