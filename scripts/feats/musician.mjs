import {ask, promptSession} from "../lib/utilities/prompts.mjs?mmm=c2c558221e75cd487e16";
import {requestUser, registerRequest} from "../lib/utilities/user-requests.mjs?mmm=c2c558221e75cd487e16";
import {ownsActor} from "../lib/utilities/spend-permissions.mjs?mmm=c2c558221e75cd487e16";
import {audioSource} from "../lib/utilities/local-media.mjs?mmm=c2c558221e75cd487e16";
import {registerItemMacros} from "../items/shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";

let moduleId = "motos-meticulous-machinations";
let rerollFlag = "flags.midi-qol.optional.mmmEncouragingSong";
let songEffectId = "mmmEncourageSong";
let soundAction = "playMachinationsEncouragingSong";
let promptedRests = new WeakSet();
let replayedSongs = new WeakSet();
let escape = value => foundry.utils.escapeHTML(String(value));

function songEffect(actor) {
    return actor?.effects.find(effect => effect.active && effect.flags[moduleId]?.encouragingSong);
}

function canHear(actor, performer, variant) {
    if (!actor || actor.uuid === performer.uuid || !["character", "npc"].includes(actor.type)) return false;
    if (["deafened", "unconscious", "dead"].some(status => actor.statuses.has(status))) return false;
    return variant ? !songEffect(actor) : typeof actor.system.attributes.inspiration === "boolean";
}

function listeners(performer, variant) {
    let scene = canvas.scene;
    let token = performer.token ?? performer.getActiveTokens(false, true).find(doc => doc.parent === scene);
    let choices = new Map();
    if (token?.parent) {
        for (let ally of token.parent.tokens) {
            if (ally.hidden || ally.disposition !== token.disposition || !canHear(ally.actor, performer, variant)) continue;
            choices.set(ally.actor.uuid, {actor: ally.actor, label: ally.name, img: ally.texture.src});
        }
    } else {
        let party = game.actors.party?.system.creatures ?? [];
        if (party.some(member => member.uuid === performer.uuid)) {
            for (let ally of party) {
                if (canHear(ally, performer, variant)) choices.set(ally.uuid, {actor: ally, label: ally.name, img: ally.img});
            }
        }
    }
    return [...choices.values()].sort((a, b) => a.label.localeCompare(b.label));
}

function canReroll(workflow, messageData) {
    let data = messageData?.rolls?.[0];
    let roll = workflow?.attackRoll;
    if (!roll && data) {
        try {
            roll = data instanceof Roll ? data : typeof data === "string" ? Roll.fromJSON(data) : Roll.fromData(data);
        } catch {
            return false;
        }
    }
    let blind = messageData?.blind || roll?.options?.rollMode === "blindroll" || game.settings.get("core", "rollMode") === "blindroll";
    return Boolean(roll?.validD20Roll && !workflow?.aborted && (game.user.isGM || !blind));
}

async function grantReroll(item, actor, soundPath) {
    if (songEffect(actor)) return false;
    let options = ["attack.all", "check.all", "skill.all", "save.all"].map(key => [key, "reroll-kh"]);
    options.push(["count", "1"], ["label", "Encouraging Song - Reroll and Keep Higher"],
        ["activation", "CONFIG.MachinationsMusician?.canReroll(workflow, options?.messageData) ?? false"]);
    if (soundPath) options.push(["macroToCall", "function.CONFIG.MachinationsMusician.playReprise"]);
    try {
        return await chrisPremades.utils.effectUtils.createEffect(actor, {
            _id: songEffectId, name: "Encouraging Song", img: item.img, description: "", origin: item.uuid, transfer: false,
            changes: options.map(([key, value]) => ({key: `${rerollFlag}.${key}`, mode: 5, value, priority: 20})),
            flags: {dae: {stackable: "noneNameOnly", showIcon: true}, [moduleId]: {encouragingSong: true, soundPath}}
        }, {animate: false, keepId: true});
    } catch (error) {
        if (songEffect(actor)) return false;
        throw error;
    }
}

async function playSongLocally(src, reprise) {
    if (typeof src !== "string" || !src) return;
    try {
        let sound = game.audio.create({src, context: game.audio.interface, singleton: false});
        await sound.load();
        if (!sound.loaded) return;
        let length = Math.min(sound.duration ?? Infinity, reprise ? 2.5 : Infinity);
        let fade = Math.min(450, length * 1000 / 3);
        await sound.play({volume: 0.8, fade, loop: false, duration: reprise ? length : undefined});
        if (reprise && sound.playing) {
            let fadeOut = Math.min(350, length * 1000 / 3);
            await sound.schedule(activeSound => activeSound.stop({fade: fadeOut}), length - fadeOut / 1000);
        }
    } catch (error) {
        console.warn("Machinations could not play the Encouraging Song sound", error);
    }
}

function songAudioPath(item) {
    return audioSource(chrisPremades.utils.itemUtils.getConfig(item, "encouragingSongSound"));
}

async function playConfiguredSong(sender, {uuid, reprise}) {
    let source = await fromUuid(uuid);
    let actor = source?.parent;
    if (actor?.documentName !== "Actor" || !ownsActor(sender, actor)) return;
    if (reprise && (source.documentName !== "ActiveEffect" || !source.flags[moduleId]?.encouragingSong)) return;
    let item = reprise ? await fromUuid(source.origin) : source;
    if (item?.documentName !== "Item" || item.flags["chris-premades"]?.info?.identifier !== "musician") return;
    let src = songAudioPath(item);
    if (src) await playSongLocally(src, reprise);
}

async function broadcastSong(source, reprise = false) {
    try {
        await Promise.all(game.users.filter(user => user.active).map(user =>
            requestUser(user.id, soundAction, {uuid: source.uuid, reprise})));
    } catch (error) {
        console.warn("Machinations could not broadcast the Encouraging Song sound", error);
    }
}

function playReprise({actor, workflow}) {
    let effect = songEffect(workflow?.actor ?? actor);
    if (effect && !replayedSongs.has(effect)) {
        replayedSongs.add(effect);
        void broadcastSong(effect, true);
    }
    return "reroll-kh";
}

async function perform({trigger: {entity: item, data: rest}, actor: performer}) {
    if (!rest || promptedRests.has(rest) || !performer.isOwner || !item.actor) return;
    let canPlay = () => !["dead", "unconscious", "incapacitated"].some(status => performer.statuses.has(status));
    if (!canPlay()) return;
    promptedRests.add(rest);
    let variant = chrisPremades.utils.itemUtils.getConfig(item, "encouragingSongReroll") === true;
    let choices = listeners(performer, variant);
    let limit = Math.min(performer.system.attributes.prof ?? 0, choices.length);
    if (limit < 1) return;
    let valid = () => performer.items.has(item.id) && canPlay() &&
        (chrisPremades.utils.itemUtils.getConfig(item, "encouragingSongReroll") === true) === variant;
    let reward = variant ? "a one-use reroll on a D20 Test" : "Heroic Inspiration";
    let instruction = `Play an instrument you are proficient with. Choose up to <strong>${limit}</strong> ${limit === 1 ? "ally who can" : "allies who can"} hear you to grant ${reward}.`;
    let answer = await ask(promptSession(performer, valid), {
        title: "Encouraging Song",
        content: `<section style="padding:16px;border:1px solid #cfa572;border-radius:12px;background:linear-gradient(145deg,#382441,#231b32);color:#fff2dc;overflow-wrap:anywhere">
            <h2 style="margin:0 0 8px;color:#f0c58d;border:0">Encouraging Song</h2><p style="margin:0">${instruction}</p></section>`,
        inputs: [["checkbox", choices.map(({label, actor, img}, index) => ({name: `listener${index}`,
            label: !variant && actor.system.attributes.inspiration ? `${label} (already inspired)` : label,
            options: {image: img}})), {displayAsRows: true, totalMax: limit}]],
        buttons: "okCancel"
    });
    if (!answer?.buttons || !valid()) return;
    let selected = choices.filter((_entry, index) => answer[`listener${index}`] === true);
    if (selected.length > limit) return ui.notifications.warn(`Choose at most ${limit} recipients for Encouraging Song.`);
    let current = new Map(listeners(performer, variant).map(entry => [entry.actor.uuid, entry.actor]));
    let recipients = selected.filter(({actor}) => current.has(actor.uuid));
    if (!recipients.length) return;
    let soundPath = songAudioPath(item) ?? "";
    if (soundPath) void broadcastSong(item);
    let granted = [];
    for (let {actor, label} of recipients) {
        let recipient = current.get(actor.uuid);
        if (!canHear(recipient, performer, variant)) continue;
        try {
            if (variant) {
                if (await grantReroll(item, recipient, soundPath)) granted.push(label);
            } else {
                let wasInspired = recipient.system.attributes.inspiration;
                await chrisPremades.utils.actorUtils.giveHeroicInspiration(recipient);
                if (!wasInspired && recipient.system.attributes.inspiration) granted.push(label);
            }
        } catch (error) {
            console.warn("Machinations could not grant Encouraging Song to", recipient.name, error);
        }
    }
    if (granted.length) {
        await ChatMessage.implementation.create({speaker: ChatMessage.implementation.getSpeaker({actor: performer}),
            content: `<p><strong>Encouraging Song</strong> grants ${reward} to ${granted.map(escape).join(", ")}.</p>`});
    }
}

registerRequest(soundAction, playConfiguredSong);
registerItemMacros({
    identifier: "musician",
    name: "Musician",
    version: "1.2",
    rest: [{pass: "short", priority: 50, macro: perform}]
});

Hooks.once("ready", () => {
    CONFIG.MachinationsMusician = {canReroll, playReprise};
});
