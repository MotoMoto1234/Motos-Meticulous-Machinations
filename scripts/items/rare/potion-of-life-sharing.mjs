import {withinFeet, feetLabel} from "../../lib/utilities/distance.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";

async function onCheckRecipient({workflow}) {
    let {genericUtils} = chrisPremades.utils;
    let targetToken = workflow.targets.first();
    if (workflow.targets.size !== 1 || !targetToken?.actor) {
        ui.notifications.warn("Choose exactly one creature to receive the potion.");
        return true;
    }
    let existing = targetToken.actor.effects.find(effect => effect.flags["chris-premades"]?.info?.identifier === "lifeSharingEffect");
    if (existing) {
        if (game.time.worldTime >= existing.flags["chris-premades"].lifeSharing.expiresAt) await genericUtils.remove(existing);
        else {
            ui.notifications.warn("Life Sharing is already active on this creature.");
            return true;
        }
    }
}

async function onGrantLifeSharing({workflow}) {
    let {effectUtils, itemUtils} = chrisPremades.utils;
    let lifeSharingFeature = {"name":"Share Life (Potion)","type":"feat","system":{"description":{"value":"","chat":""},"activities":{"lifeShareAct0001":{"_id":"lifeShareAct0001","name":"Share Life","type":"utility","activation":{"type":"bonus","value":1,"override":true},"consumption":{"targets":[],"spellSlot":false,"scaling":{"allowed":false}},"duration":{"units":"inst","override":true,"concentration":false},"range":{"value":30,"units":"ft","override":true},"target":{"affects":{"type":"creature","count":"1","choice":false},"template":{"type":""},"prompt":true,"override":true},"uses":{"spent":0,"max":"","recovery":[]},"effects":[],"roll":{"prompt":false,"visible":false},"flags":{}}},"uses":{"spent":0,"max":"","recovery":[]},"type":{"value":""}},"flags":{"chris-premades":{"info":{"identifier":"potionLifeSharingAbility","version":"1.0"},macros: {midi: {item: ["mmmRarePotionOfLifeSharingConfirmLifeSharing"]}}}}};

    if (workflow.aborted) return;
    let targetToken = workflow.targets.first();
    if (workflow.targets.size !== 1 || !targetToken?.actor) return;
    let recipient = targetToken.actor;
    let existing = recipient.effects.find(effect => effect.flags["chris-premades"]?.info?.identifier === "lifeSharingEffect");
    if (existing) {
        ui.notifications.warn("Life Sharing is already active; this dose cannot grant another copy.");
        return;
    }
    let effect = await effectUtils.createEffect(recipient, {
        name: "Life Sharing", img: workflow.item.img, description: "", transfer: false,
        duration: {seconds: 60, startTime: game.time.worldTime}, changes: [],
        flags: {"chris-premades": {info: {identifier: "lifeSharingEffect", version: "1.0"},
            lifeSharing: {expiresAt: game.time.worldTime + 60}, macros: {effect: ["mmmRarePotionOfLifeSharingLifeSharingExhaustion"]}}}
    }, {identifier: "lifeSharingEffect"});
    let feature = foundry.utils.deepClone(lifeSharingFeature);
    feature.img = workflow.item.img;
    feature.flags["chris-premades"].lifeSharing = {effectId: effect.id};
    await itemUtils.createItems(recipient, [feature], {parentEntity: effect, favorite: true});
    ui.notifications.info("Life Sharing: Share Life is available for one minute. When the effect ends, gain 1 Exhaustion.");

}

registerItemMacros({
    identifier: "mmmRarePotionOfLifeSharing",
    name: "Potion of Life Sharing",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: onCheckRecipient},
            {pass: "rollFinished", priority: 50, macro: onGrantLifeSharing}
        ]
    }
});

async function onConfirmLifeSharing({trigger, workflow}) {
    let {dialogUtils, genericUtils, tokenUtils} = chrisPremades.utils;
    let effect = workflow.actor.effects.get(trigger.entity.flags["chris-premades"]?.lifeSharing?.effectId);
    if (!effect || !effect.active || game.time.worldTime >= effect.flags["chris-premades"].lifeSharing.expiresAt) {
        if (effect) await genericUtils.remove(effect);
        ui.notifications.warn("Life Sharing has ended.");
        return true;
    }
    let targetToken = workflow.targets.first();
    if (workflow.targets.size !== 1 || !targetToken?.actor || !workflow.token) {
        ui.notifications.warn("Target exactly one creature and use a caster token on the scene.");
        return true;
    }
    let inRange = () => workflow.targets.size === 1 && workflow.targets.first() === targetToken && workflow.token &&
        withinFeet(tokenUtils.getDistance(workflow.token, targetToken, {wallsBlock: false}), 30);
    if (!inRange()) {
        ui.notifications.warn(`The recipient must be within ${feetLabel(30)}.`);
        return true;
    }
    let escape = value => String(value).replace(/[&<>]/g, character => ({"&": "&amp;", "<": "&lt;", ">": "&gt;"})[character]);
    let choice = await dialogUtils.buttonDialog("Life Sharing - A Borrowed Heartbeat", `<section style="background:linear-gradient(135deg,#242047,#48283f,#163c45);border:1px solid #b6a0cf;border-radius:12px;padding:20px;color:#f8edf7;line-height:1.6;">
    <div style="font-size:11px;letter-spacing:3px;color:#d7b6d7;">ONE LIFE REACHES FOR ANOTHER</div>
    <h2 style="border:0;color:#f8edf7;"><i class="fas fa-heartbeat"></i> Share Your Pulse</h2>
    <p>Restore <strong>4d6 HP</strong> to <strong>${escape(targetToken.name)}</strong>.</p>
    <p>You take Necrotic damage equal to the <strong>HP actually restored</strong>. Temporary HP absorbs it first; resistance, immunity, and damage reduction cannot reduce the cost.</p>
    <p style="color:#f4d298;">Confirm that you can <strong>see or hear</strong> this creature. This costs a Bonus Action and can reduce you to 0 HP.</p>
</section>`, [["Share Life - I can see or hear them", "share"], ["Keep my strength", "cancel"]]);
    if (choice !== "share" || !inRange()) return true;
}

async function onShareLife({trigger, workflow}) {
    let {genericUtils} = chrisPremades.utils;
    if (workflow.aborted || workflow.lifeSharingResolved) return;
    let effect = workflow.actor.effects.get(trigger.entity.flags["chris-premades"]?.lifeSharing?.effectId);
    if (!effect || !effect.active || game.time.worldTime >= effect.flags["chris-premades"].lifeSharing.expiresAt) {
        if (effect) await genericUtils.remove(effect);
        return;
    }
    let targetToken = workflow.targets.first();
    if (workflow.targets.size !== 1 || !targetToken?.actor) return;
    workflow.lifeSharingResolved = true;
    let before = Number(targetToken.actor.system.attributes.hp.value);
    let healingRoll = await new CONFIG.Dice.DamageRoll("4d6", {}, {type: "healing"}).evaluate();
    await healingRoll.toMessage({speaker: ChatMessage.implementation.getSpeaker({token: workflow.token}), flavor: "Life Sharing - Healing"});
    await MidiQOL.applyTokenDamage([{damage: healingRoll.total, type: "healing"}], healingRoll.total, new Set([targetToken]), undefined, new Set(), {
        forceApply: true, updateOptions: {awaitDamageApplication: true}
    });
    let restored = Math.max(0, Number(targetToken.actor.system.attributes.hp.value) - before);
    if (!restored) {
        ui.notifications.info("No HP was restored, so Life Sharing costs no Necrotic damage.");
        return;
    }
    let hp = workflow.actor.system.attributes.hp;
    let absorbed = Math.min(Number(hp.temp ?? 0), restored);
    await genericUtils.update(workflow.actor, {"system.attributes.hp.temp": Number(hp.temp ?? 0) - absorbed,
        "system.attributes.hp.value": Math.max(0, Number(hp.value) - (restored - absorbed))});
    await ChatMessage.implementation.create({speaker: ChatMessage.implementation.getSpeaker({token: workflow.token}),
        content: `<p><strong>Life Sharing:</strong> ${restored} HP restored; the drinker takes ${restored} unavoidable Necrotic damage (${absorbed} absorbed by temporary HP).</p>`});
}

registerItemMacros({
    identifier: "mmmRarePotionOfLifeSharingConfirmLifeSharing",
    name: "Confirm Life Sharing",
    midi: {
        item: [
            {
                pass: "preItemRoll",
                priority: 50,
                macro: onConfirmLifeSharing
            },
            {
                pass: "rollFinished",
                priority: 50,
                macro: onShareLife
            }
        ]
    }
});

async function onLifeSharingExhaustion({trigger}) {
    let {genericUtils} = chrisPremades.utils;
    let recipient = trigger.entity.parent;
    let key = Symbol.for("myScripts.lifeSharingEnded");
    globalThis[key] ??= new Set();
    if (globalThis[key].has(trigger.entity.uuid)) return;
    globalThis[key].add(trigger.entity.uuid);
    try {
        await genericUtils.update(recipient, {"system.attributes.exhaustion": Number(recipient.system.attributes.exhaustion ?? 0) + 1});
        ui.notifications.info(recipient.name + " gains 1 Exhaustion as Life Sharing ends.");
    } catch (error) {
        globalThis[key].delete(trigger.entity.uuid);
        throw error;
    }
}

registerItemMacros({
    identifier: "mmmRarePotionOfLifeSharingLifeSharingExhaustion",
    name: "Life Sharing Exhaustion",
    effect: [
        {
            pass: "deleted",
            priority: 50,
            macro: onLifeSharingExhaustion
        }
    ]
});
