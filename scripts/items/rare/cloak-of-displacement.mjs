import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {moduleId, identifier} from "../../lib/utilities/item.mjs?mmm=4f20b322f76d35425579";
import {audioSource} from "../../lib/utilities/local-media.mjs?mmm=4f20b322f76d35425579";
import {registerMedkitRule} from "../../lib/utilities/medkit.mjs?mmm=4f20b322f76d35425579";
import {registerNotice, notifyUser} from "../../lib/utilities/user-requests.mjs?mmm=4f20b322f76d35425579";

let played = new WeakMap();
let pending = new WeakMap();
let suppressing = new WeakSet();
let notice = "displacementSound";

registerMedkitRule("cloakOfDisplacement", [], (item, changes) => {
    changes.system.attuned = item.system.attuned;
});

function illusion(actor) {
    return actor.appliedEffects.find(e => identifier(e.parent) === "cloakOfDisplacement");
}

function displaced(actor) {
    return !!actor?.flags[moduleId]?.displacement && !actor.flags[moduleId].displacementLost &&
        !suppressing.has(actor) && actor.system.attributes.movement.max > 0;
}

Hooks.once("init", () => {
    CONFIG.MachinationsDisplacement = {active: workflow => displaced(workflow?.targets?.first()?.actor)};
});

function turn() {
    if (game.combat?.started && game.combat.turn != null)
        return game.combat.id + ":" + chrisPremades.utils.combatUtils.currentTurn();
}

function sound(item) {
    let {itemUtils} = chrisPremades.utils;
    if (!itemUtils.getConfig(item, "playSound")) return;
    let src = audioSource(itemUtils.getConfig(item, "displacementSound"));
    let volume = Math.clamp(Number(itemUtils.getConfig(item, "displacementVolume") ?? 80) / 100, 0, 1);
    if (src && volume) return {src, volume, loop: false};
}

async function play(actor, stamp, audio) {
    if (played.get(actor) === stamp) return;
    played.set(actor, stamp);
    try {
        await foundry.audio.AudioHelper.play(audio, true);
    } catch (error) {
        console.warn("MMM could not play the Cloak of Displacement sound", error);
    }
}

registerNotice(notice, (sender, data) => {
    if (!game.users.activeGM?.isSelf || !data?.stamp || data.stamp !== turn()) return;
    if (typeof data.source !== "string" || typeof data.item !== "string") return;
    let source = fromUuidSync(data.source);
    let item = fromUuidSync(data.item);
    if (source?.type !== "npc" || !source.testUserPermission(sender, "OWNER") ||
        identifier(item) !== "cloakOfDisplacement" || !displaced(item.actor) ||
        played.get(item.actor) === data.stamp || illusion(item.actor)?.parent !== item) return;
    let audio = sound(item);
    if (audio) void play(item.actor, data.stamp, audio);
});

function attacked({workflow, trigger}) {
    if (!workflow.attackRoll || workflow.aborted || workflow.actor?.type !== "npc") return;
    let effect = trigger.entity, actor = trigger.token.actor;
    let stamp = turn();
    if (!stamp || !effect.active || !displaced(actor) || played.get(actor) === stamp) return;
    let audio = sound(effect.parent);
    if (!audio) return;
    let gm = game.users.activeGM;
    if (!gm || gm.isSelf) void play(actor, stamp, audio);
    else {
        notifyUser(gm.id, notice, {source: workflow.actor.uuid, item: effect.parent.uuid, stamp});
    }
}

Hooks.on("dnd5e.preApplyDamage", (actor, amount, updates, options) => {
    if (!actor.flags[moduleId]?.displacement || actor.flags[moduleId].displacementLost || !options) return;
    let hp = actor.system.attributes.hp;
    pending.set(options, {actor, value: hp.value, temp: hp.temp ?? 0});
});

Hooks.on("dnd5e.applyDamage", (actor, amount, options) => {
    let before = pending.get(options);
    if (!before || before.actor !== actor) return;
    pending.delete(options);
    let hp = actor.system.attributes.hp;
    if (hp.value >= before.value && (hp.temp ?? 0) >= before.temp) return;
    if (suppressing.has(actor) || actor.flags[moduleId]?.displacementLost) return;
    let effect = illusion(actor);
    if (!effect) return;
    void disrupt(actor, effect.parent);
});

async function disrupt(actor, item) {
    suppressing.add(actor);
    try {
        let data = item.effects.get("ldOYJlb9eTpZAfJj").toObject();
        delete data._id;
        data.origin = item.uuid;
        if (!game.combat?.started || !actor.inCombat) data.duration = {seconds: 6};
        await chrisPremades.utils.effectUtils.createEffect(actor, data, {animate: false});
    } catch (error) {
        console.error("MMM could not suppress the Cloak of Displacement after damage", error);
    } finally {
        suppressing.delete(actor);
    }
}

let ready = false;
let images = new WeakMap();

async function project(token, name, effect) {
    let sequence = new Sequence();
    for (let offset of [-15, 15]) {
        sequence.effect().copySprite(token).attachTo(token).belowTokens().tint("#d0c2ff")
            .animateProperty("sprite", "position.x", {from: offset, to: -offset, duration: 500})
            .opacity(0.75).duration(1500).fadeOut(850);
    }
    sequence.effect().copySprite(token).attachTo(token, {bindRotation: true}).belowTokens()
        .scaleToObject(1).zeroSpriteRotation().filter("Blur", {blurX: 2, blurY: 5})
        .loopProperty("sprite", "position.x", {from: -10, to: 10, duration: 2500, pingPong: true})
        .loopProperty("alphaFilter", "alpha", {from: 0.75, to: 0.5, duration: 2000, pingPong: true})
        .opacity(0.75).tint("#d0c2ff").fadeIn(500).zIndex(4)
        .name(name).persist().tieToDocuments([effect, token.document]);
    await sequence.play();
}

function syncImage(token) {
    if (!ready || token.isPreview || token.destroyed) return;
    let actor = token.actor;
    if (!actor?.flags[moduleId]?.displacement && !images.has(token)) return;
    if (!game.users.activeGM?.isSelf) return;
    let running = images.get(token);
    if (running) {
        running.retry = true;
        return;
    }
    void updateImage(token, actor);
}

async function updateImage(token, actor) {
    let job = {retry: false};
    images.set(token, job);
    let enabled = false;
    try {
        let effect = displaced(actor) && illusion(actor);
        enabled = effect && (chrisPremades.utils.itemUtils.getConfig(effect.parent, "playAnimation") ?? true);
        let name = "mmm-displacement-" + token.id;
        let existing = Sequencer.EffectManager.getEffects({name, source: token});
        if (enabled && !existing.length) await project(token, name, effect);
        if (!enabled && existing.length) await Sequencer.EffectManager.endEffects({name, source: token});
    } catch (error) {
        console.warn("MMM could not update the Cloak of Displacement visual", error);
    } finally {
        if (enabled) images.set(token, null);
        else images.delete(token);
        if (job.retry) syncImage(token);
    }
}

Hooks.on("canvasTearDown", () => { ready = false; });
Hooks.on("sequencerEffectManagerReady", () => {
    ready = true;
    if (!game.users.activeGM?.isSelf) return;
    for (let image of Sequencer.EffectManager.getEffects({name: "mmm-displacement-*"})) {
        if (image.source?.document) images.set(image.source, null);
    }
    for (let token of canvas.tokens.placeables) syncImage(token);
});
Hooks.on("drawToken", syncImage);
Hooks.on("refreshToken", (token, flags) => {
    if (flags.redrawEffects) syncImage(token);
});

registerItemMacros({
    identifier: "mmmRareCloakOfDisplacement", name: "Cloak of Displacement",
    midi: {actor: [{pass: "targetAttackRollComplete", priority: 5, macro: attacked}]}
});
