import {sceneFeet} from "../lib/utilities/distance.mjs?mmm=c2c558221e75cd487e16";
import {registerItemMacros} from "../items/shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";

let moduleId = "motos-meticulous-machinations";
let cpr = "chris-premades";
let pending = new WeakMap();

function hasBarrier(actor) {
    let hp = actor.system.attributes.hp;
    return hp.value > 0 && hp.temp > 0;
}

async function raiseBarrier(item, token) {
    let actor = item.actor;
    let hp = actor.system.attributes.hp;
    if (hp.value > 0 && (hp.temp ?? 0) < 25) await actor.applyTempHP(25);
    let {genericUtils, effectUtils} = chrisPremades.utils;
    let existing = actor.effects.find(effect => effect.origin === item.uuid && genericUtils.getIdentifier(effect) === "aegisBarrierProjector");
    if (existing) return;

    let data = item.effects.get("AegisProjector01").toObject();
    delete data._id;
    data.origin = item.uuid;
    data.disabled = !hasBarrier(actor);
    let source = token.document;
    data.changes.push({
        key: "flags.dae.onUpdateTarget",
        mode: CONST.ACTIVE_EFFECT_MODES.CUSTOM,
        value: [item.uuid, source.uuid, source.uuid, actor.uuid, "aegisOpacity", "ItemMacro", "system.attributes.hp.temp"].join(", "),
        priority: 20
    });
    await effectUtils.createEffect(actor, data, {parentEntity: item, animate: false});
}

async function project(item, token) {
    if (!token || token.actor?.uuid !== item.actor?.uuid) return;
    if (pending.has(item)) return pending.get(item);
    let operation = raiseBarrier(item, token);
    pending.set(item, operation);
    try {
        await operation;
    } finally {
        pending.delete(item);
    }
}

function projectOnTurn({trigger}) {
    return project(trigger.entity, trigger.token);
}

function protectAlly({trigger}) {
    if (!trigger.target?.actor || trigger.target.actor.uuid === trigger.token.actor.uuid || !hasBarrier(trigger.token.actor)) return;
    if (chrisPremades.utils.effectUtils.getEffectByIdentifier(trigger.target.actor, trigger.identifier)) return;
    return {
        effectData: {
            name: "Aegis Barrier Protection",
            img: trigger.entity.img,
            origin: trigger.entity.uuid,
            transfer: false,
            changes: [{key: "system.traits.dm.midi.all", mode: CONST.ACTIVE_EFFECT_MODES.ADD, value: "-10", priority: 20}],
            flags: {
                [cpr]: {aura: true, effect: {noAnimation: true}},
                autoanimations: {isEnabled: false, isCustomized: false, fromAmmo: false, version: 5},
                dae: {stackable: "noneNameOnly"}
            }
        },
        effectOptions: {identifier: trigger.identifier}
    };
}

function opacityAt(item, tempHP) {
    let maximum = Number(chrisPremades.utils.itemUtils.getConfig(item, "opacity") ?? 0.65);
    maximum = Math.clamp(Number.isFinite(maximum) ? maximum : 0.65, 0, 1);
    if (tempHP <= 0) return 0;
    return Math.clamp(maximum * tempHP / 25, Math.min(0.1, maximum), maximum);
}

async function fadeDome(dome, opacity) {
    let from = dome.effectAlpha ?? dome.data.opacity;
    await dome.addAnimatedProperties({
        animations: [["effect", "effectAlpha", {from, to: opacity, duration: 200, ease: "easeOutQuad", absolute: true}]]
    });
}

async function updateOpacity(item, actor, updates) {
    let incoming = foundry.utils.getProperty(updates, "system.attributes.hp.temp") ?? 0;
    if (!item || actor.system.attributes.hp.value <= 0 || incoming <= 0 || !chrisPremades.utils.itemUtils.getConfig(item, "playAnimation")) return;
    let opacity = opacityAt(item, incoming);
    if (opacity === opacityAt(item, actor.system.attributes.hp.temp)) return;
    let domes = Sequencer.EffectManager.getEffects({origin: item.uuid});
    await Promise.all(domes.map(dome => fadeDome(dome, opacity)));
}

async function fieldLifecycle(action, item, actor, token, effect, projectorUuid) {
    let {effectUtils, genericUtils, itemUtils} = chrisPremades.utils;
    let field = actor.effects.find(entry => entry.origin === projectorUuid && genericUtils.getIdentifier(entry) === "aegisBarrierField");
    if (action === "off") {
        if (!effect || !field) return;
        try {
            if (token && item && !hasBarrier(actor) && itemUtils.getConfig(item, "playAnimation")) {
                let puff = itemUtils.getConfig(item, "collapsePuff");
                let dome = Sequencer.EffectManager.getEffects({origin: item.uuid, source: token})
                    .find(entry => entry.data.tiedDocuments?.includes(field.uuid));
                if (dome && puff && Sequencer.Database.entryExists(puff)) {
                    dome.once("destroyed", async () => {
                        try {
                            if (!canvas.ready || token.destroyed || token.document.parent !== canvas.scene || hasBarrier(token.actor)) return;
                            await new Sequence().effect()
                                .file(puff)
                                .attachTo(token, {bindAlpha: false})
                                .size(Math.max(token.document.width, token.document.height), {gridUnits: true})
                                .opacity(opacityAt(item, 25))
                                .play();
                        } catch (error) {
                            console.warn("Aegis Barrier collapse puff", error);
                        }
                    });
                }
            }
        } catch (error) {
            console.warn("Aegis Barrier collapse", error);
        }
        await genericUtils.remove(field);
        return;
    }
    if (!["on", "init"].includes(action) || !effect?.active || !item || !hasBarrier(actor)) return;
    if (!field) {
        let data = item.effects.get("AegisFieldCore01").toObject();
        delete data._id;
        data.origin = effect.uuid;
        field = await effectUtils.createEffect(actor, data, {parentEntity: effect, animate: false});
    }
    if (!field || !token || !itemUtils.getConfig(item, "playAnimation")) return;
    try {
        let file = itemUtils.getConfig(item, "barrierAnimation");
        if (!file || !Sequencer.Database.entryExists(file)) return;
        let filter = {origin: item.uuid, source: token};
        let opacity = opacityAt(item, actor.system.attributes.hp.temp);
        let existingDome = Sequencer.EffectManager.getEffects(filter).find(entry => entry.data.tiedDocuments?.includes(field.uuid));
        if (existingDome) {
            let lastFade = existingDome.data.animations?.findLast(animation => animation.target === "effect" && animation.propertyName === "effectAlpha");
            if ((lastFade?.to ?? existingDome.data.opacity) !== opacity) await fadeDome(existingDome, opacity);
            return;
        }
        let diameter = Math.max(token.document.width, token.document.height) + sceneFeet(canvas.scene, 30) / canvas.scene.grid.distance;
        let seconds = Number(itemUtils.getConfig(item, "collapseSeconds"));
        let duration = (Number.isFinite(seconds) && seconds > 0 ? seconds : 2.5) * 1000;
        let startX = token.document.width / diameter;
        let startY = token.document.height / diameter;
        let dome = new Sequence().effect()
            .file(file)
            .origin(item.uuid)
            .attachTo(token, {bindAlpha: false})
            .size(diameter, {gridUnits: true})
            .belowTokens();
        if (action === "on") {
            let grow = {to: 1, duration, ease: "easeOutQuad", absolute: true};
            dome.animateProperty("spriteContainer", "scale.x", {...grow, from: startX})
                .animateProperty("spriteContainer", "scale.y", {...grow, from: startY});
        }
        let shrink = {from: 1, duration, ease: "easeInQuad", fromEnd: true, absolute: true};
        await dome.animateProperty("spriteContainer", "scale.x", {...shrink, to: startX})
            .animateProperty("spriteContainer", "scale.y", {...shrink, to: startY})
            .opacity(opacity)
            .persist()
            .tieToDocuments([token.document, field])
            .play();
    } catch (error) {
        console.warn("Aegis Barrier animation", error);
    }
}

Hooks.once("init", () => {
    let module = game.modules.get(moduleId);
    module.api = {...module.api, arcaneAegis: {updateOpacity, fieldLifecycle}};
});

registerItemMacros({
    identifier: "mmmArcaneAegis",
    name: "Arcane Aegis",
    version: "1.8",
    midi: {
        item: [{
            pass: "rollFinished", priority: 50, activities: ["projectBarrier"],
            macro: ({workflow}) => {
                if (!workflow.aborted) return project(workflow.item, workflow.token);
            }
        }]
    },
    combat: [
        {pass: "combatStart", priority: 50, macro: projectOnTurn},
        {pass: "turnStart", priority: 50, macro: projectOnTurn}
    ],
    aura: [{
        pass: "create", priority: 50, identifier: "aegisBarrierProtection",
        disposition: "ally", get distance() { return sceneFeet(canvas.scene, 15); }, macro: protectAlly
    }]
});
