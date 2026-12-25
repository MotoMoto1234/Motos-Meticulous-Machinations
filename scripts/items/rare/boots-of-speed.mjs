import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {identifier, wearing} from "../../lib/utilities/item.mjs?mmm=4f20b322f76d35425579";
import {registerMedkitRule} from "../../lib/utilities/medkit.mjs?mmm=4f20b322f76d35425579";
import {animationSource} from "../../lib/utilities/local-media.mjs?mmm=4f20b322f76d35425579";

let cpr = "chris-premades";
let name = "Boots of Speed";
let pending = new WeakSet();
let active = item => item.actor.effects.find(effect => effect.origin === item.uuid && identifier(effect) === "mmmBootsOfSpeedActive");

registerMedkitRule("bootsOfSpeed", [], (item, changes) => {
    changes.system.attuned = item.system.attuned;
    changes.system.equipped = item.system.equipped;
    let next = changes.flags[cpr];
    for (let field of next.customConfig) next.config[field.value] = item.flags[cpr].config?.[field.value] ?? field.default;
});

async function burst(item, token) {
    if (!globalThis.Sequence || !token?.id || token.document.hidden || item.flags.autoanimations?.isEnabled) return;
    let setting = key => chrisPremades.utils.itemUtils.getConfig(item, key);
    let opacity = Math.clamp(Number(setting("opacity")) / 100, 0, 1);
    if (!setting("playAnimation") || !opacity) return;
    let size = Math.max(token.w, token.h) * Math.clamp(Number(setting("size")) || 150, 50, 300) / 100;
    let file = animationSource(setting("burstFile"));
    let sequence = new Sequence({softFail: true});
    if (file) sequence.effect().file(file).atLocation(token).size(size).opacity(opacity);
    else {
        for (let i = 0; i < 2; i++) {
            sequence.effect().atLocation(token.center).belowTokens().delay(i * 100).duration(550)
                .shape("circle", {radius: size / 2, fillAlpha: 0, lineSize: size * 0.022, lineColor: i ? "#fff1a3" : "#64eaff"})
                .scaleIn(0.25, 510, {ease: "easeOutQuad"}).opacity(opacity).fadeOut(400);
        }
        for (let i = 0; i < 8; i++) {
            let x = (i % 2 ? 1 : -1) * (0.12 + 0.06 * i) * size;
            sequence.effect().atLocation({x: token.center.x + x, y: token.center.y + size * 0.25})
                .shape("circle", {radius: size * 0.012, fillColor: i % 3 ? "#b1f7ff" : "#ffde79", lineSize: 0})
                .delay((i * 71) % 160).duration(380).opacity(opacity).fadeOut(250)
                .animateProperty("spriteContainer", "scale.y", {from: 1, to: 6, duration: 230})
                .animateProperty("spriteContainer", "position.y", {from: 0, to: -size * 0.58, duration: 380});
        }
    }
    await sequence.play();
}

async function click({activity}) {
    let item = activity.actor.items.get(activity.item.id);
    if (identifier(item) !== "bootsOfSpeed" || pending.has(item)) return true;
    let effect = active(item);
    if (effect) {
        pending.add(item);
        try {
            await chrisPremades.utils.genericUtils.remove(effect);
        } catch (error) {
            console.error(name, error);
            ui.notifications.error("Could not stop the Boots of Speed. Check the active effect.");
        } finally {
            pending.delete(item);
        }
        return true;
    }
    if (!wearing(item)) ui.notifications.warn("Equip and attune the Boots of Speed first.");
    else if (!item.system.uses.value) ui.notifications.warn("The Boots of Speed need a Long Rest to recharge.");
    else return;
    return true;
}

async function activate({workflow}) {
    let item = workflow.actor.items.get(workflow.item.id);
    if (workflow.aborted || identifier(item) !== "bootsOfSpeed" || !wearing(item) || pending.has(item) || active(item)) return;
    let {value, max, spent} = item.system.uses;
    if (!value) return;
    let data = item.effects.find(effect => identifier(effect) === "mmmBootsOfSpeedActive").toObject();
    delete data._id;
    data.origin = item.uuid;
    data.duration = {seconds: value, startTime: game.time.worldTime};
    let {genericUtils, effectUtils} = chrisPremades.utils;
    pending.add(item);
    let effect;
    try {
        await genericUtils.update(item, {"system.uses.spent": max});
        if (!wearing(item) || workflow.actor.items.get(item.id) !== item || item.system.uses.value) return;
        effect = await effectUtils.createEffect(workflow.actor, data, {animate: false});
        if (!effect) throw new Error("Boots of Speed effect creation failed.");
        void burst(item, workflow.token).catch(error => console.warn(name, error));
        ui.notifications.info(`Boots of Speed active for up to ${value} seconds. Click again to stop.`);
    } catch (error) {
        console.error(name, error);
        ui.notifications.error("Could not activate the Boots of Speed. Check the remaining time.");
    } finally {
        pending.delete(item);
        if (!effect && workflow.actor.items.has(item.id) && item.system.uses.spent === max && !active(item)) {
            await genericUtils.update(item, {"system.uses.spent": spent});
        }
    }
}

async function finish({trigger}) {
    let effect = trigger.entity;
    let reason = trigger.options?.["expiry-reason"];
    if (reason === "midi-qol:longRest" || reason === "times-up:expired") return;
    let item = fromUuidSync(effect.origin);
    if (identifier(item) !== "bootsOfSpeed" || item.actor !== effect.parent || item.system.uses.value || active(item)) return;
    let seconds = effect.duration.seconds ?? effect.flags["times-up"]?.durationSeconds;
    let elapsed = Math.max(0, Math.ceil(game.time.worldTime - effect.duration.startTime));
    if (seconds > elapsed) await chrisPremades.utils.genericUtils.update(item, {"system.uses.spent": item.system.uses.max - (seconds - elapsed)});
}

async function stop({trigger}) {
    let effect = active(trigger.entity);
    if (effect) await chrisPremades.utils.genericUtils.remove(effect);
}

registerItemMacros({
    identifier: "mmmBootsOfSpeed", name,
    midi: {item: [
        {pass: "preTargeting", priority: 10, macro: click},
        {pass: "rollFinished", priority: 50, macro: activate}
    ]},
    item: [
        {pass: "updated", priority: 50, macro: context => {
            if (!wearing(context.trigger.entity)) return stop(context);
        }},
        {pass: "deleted", priority: 50, macro: stop}
    ]
});

registerItemMacros({
    identifier: "mmmBootsOfSpeedActive", name,
    effect: [{pass: "deleted", priority: 50, macro: finish}]
});
