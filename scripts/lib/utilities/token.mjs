import {timedEffect, update} from "./effect.mjs?mmm=e2c636f045d744196ea5";
import {bindMonsterProfile} from "./compendium.mjs?mmm=e2c636f045d744196ea5";
import {pick, warn} from "./activity.mjs?mmm=e2c636f045d744196ea5";
import {moduleId} from "./item.mjs?mmm=e2c636f045d744196ea5";
import {distanceInFeet} from "./distance.mjs?mmm=e2c636f045d744196ea5";
export {distanceInFeet};

export async function restoreLights(lights, update) {
    for (let light of lights ?? []) {
        let token = await fromUuid(light.uuid);
        if (!token) continue;
        let restore = light.fields.filter((f) => token.light[f.key] === f.after);
        if (restore.length)
            await update(token, Object.fromEntries(restore.map((f) => ["light." + f.key, f.before])));
    }
}

export function canSeePoint(token, point) {
    if (!canvas.scene.tokenVision) return !token.document.hasStatusEffect(CONFIG.specialStatusEffects.BLIND) &&
        !token.checkCollision(point,{type:"sight"});
    let modes = [...token.document.detectionModes];
    if (!token.hasSight) {
        if (!modes.some(mode => mode.id === "lightPerception")) modes.push({id:"lightPerception",enabled:true,range:Infinity});
        if (!modes.some(mode => mode.id === "basicSight")) modes.push({id:"basicSight",enabled:true,range:token.document.sight.range});
    }
    let light = modes.find(mode => mode.id === "lightPerception");
    let vision = token.vision;
    let temporary;
    try {
        if (!vision?.los) {
            temporary = new CONFIG.Canvas.visionSourceClass({sourceId:token.sourceId + ".mmmPointVisibility",object:token});
            Object.assign(temporary.blinded,token._getVisionBlindedStates());
            temporary.initialize({...token._getVisionSourceData(),disabled:false,preview:false,
                lightRadius:light?.enabled ? token.getLightRadius(light.range ?? Infinity) : 0});
            vision = temporary;
        }
        if (vision.isBlinded) return false;
        let test = canvas.visibility._createVisibilityTestConfig(point,{tolerance:0});
        return modes.some(mode => ["basicSight","lightPerception"].includes(mode.id) &&
            CONFIG.Canvas.detectionModes[mode.id].testVisibility(vision,mode,test));
    } finally {
        temporary?.destroy();
    }
}

export function withinReach(w, token) {
    if (!w.token || !token?.object || token.parent !== w.token.document.parent) return false;
    let distance = chrisPremades.utils.tokenUtils.getDistance(w.token, token.object);
    let feet = distanceInFeet(distance, token.parent);
    return feet >= 0 && feet <= 5;
}

export let companionTokens = new Set();

export function linkedSummons(item) {
    let tokens = [];
    for (let token of companionTokens) {
        if (token.flags[moduleId].summonItem === item.uuid && token.parent.tokens.has(token.id)) tokens.push(token);
    }
    return tokens;
}

export async function openSummon(w, item) {
    let tokens = linkedSummons(item).filter((t) => t.actor?.testUserPermission(game.user, "LIMITED"));
    if (!tokens.length) return warn("There is no accessible summoned creature linked to this item.");
    let token = tokens[0];
    if (tokens.length > 1) {
        let uuid = await pick(
            w,
            "Choose your summoned creature.",
            tokens.map((t) => [t.name + " · " + t.parent.name, t.uuid])
        );
        token = tokens.find((t) => t.uuid === uuid);
    }
    if (token?.actor) await token.actor.sheet.render(true);
    return true;
}

export async function dismissSummon(w, item) {
    let tokens = linkedSummons(item);
    if (tokens.length > 1) {
        let uuid = await pick(
            w,
            "Choose the creature to dismiss.",
            tokens.map((t) => [t.name + " · " + t.parent.name, t.uuid])
        );
        tokens = tokens.filter((t) => t.uuid === uuid);
    }
    for (let t of tokens) await chrisPremades.utils.genericUtils.remove(t);
    return true;
}

export async function prepareSingleSummon({workflow}) {
    let item = workflow.actor.items.get(workflow.item.id);
    if (!item || workflow.aborted) return true;
    if (workflow.activity.name === "Open Summon") return openSummon(workflow, item);
    if (!workflow.activity.canSummon) return warn("Use a player who can create the summoned token.");
    if (item.system.uses.spent || item.flags[moduleId]?.placedSummon || linkedSummons(item).length)
        return warn("This item has already released its creature.");
}

let dismissals = new WeakMap();

export async function finishElementalGem({workflow}) {
    let target = dismissals.get(workflow);
    dismissals.delete(workflow);
    if (target && !workflow.aborted && linkedSummons(workflow.item).includes(target))
        await chrisPremades.utils.genericUtils.remove(target);
}

export async function prepareElementalGem(context, name, fallbackUuid) {
    let {workflow} = context;
    let item = workflow.actor.items.get(workflow.item.id);
    if (!item || workflow.aborted) return true;
    if (workflow.activity.name === "Dismiss Summon") {
        let target = linkedSummons(item)[0];
        if (!target) return warn("This gem has no elemental to dismiss.");
        dismissals.set(workflow, target);
        return;
    }
    if (await prepareSingleSummon(context)) return true;
    if (!workflow.activity.getUsageToken()) return warn("Place the gem holder's token before summoning.");
    if (!await bindMonsterProfile(item, workflow.activity, name, fallbackUuid)) return true;
}

let lightUpdates = new WeakMap();

function updatePotionLight(doc, effect, light) {
    let previous = lightUpdates.get(doc) ?? Promise.resolve();
    let apply = () => applyPotionLight(doc, effect, light);
    let next = previous.then(apply, apply);
    lightUpdates.set(doc, next);
    return next.finally(() => {
        if (lightUpdates.get(doc) === next) lightUpdates.delete(doc);
    });
}

async function applyPotionLight(doc, effect, light) {
    if (light && !effect.parent.effects.has(effect.id)) return;
    if (!light && !doc.flags[moduleId]?.potionLight?.sources[effect.id]) return;
    let state = foundry.utils.deepClone(doc.flags[moduleId]?.potionLight ?? {base: {}, applied: {}, sources: {}});
    if (light) state.sources[effect.id] = light;
    else delete state.sources[effect.id];
    let updates = {};
    for (let field of ["bright", "dim", "angle"]) {
        let values = Object.values(state.sources).map(source => source[field]).filter(value => value != null);
        if (!values.length && !(field in state.base)) continue;
        let current = doc.light[field];
        if (!(field in state.base) || current !== state.applied[field]) state.base[field] = current;
        let value = values.length && field === "angle" ? values.at(-1) : Math.max(state.base[field], ...values);
        updates["light." + field] = value;
        if (values.length) state.applied[field] = value;
        else {
            delete state.applied[field];
            delete state.base[field];
        }
    }
    let key = Object.keys(state.sources).length ? "potionLight" : "-=potionLight";
    updates["flags." + moduleId + "." + key] = key.startsWith("-=") ? null : state;
    await chrisPremades.utils.genericUtils.update(doc, updates);
}

export async function startPotionLight({trigger}) {
    let effect = trigger.entity;
    if (game.modules.get("ATL")?.active || effect.parent?.documentName !== "Actor") return;
    let tokens = effect.parent.getActiveTokens().map(token => token.document);
    await chrisPremades.utils.genericUtils.update(effect, {
        ["flags." + moduleId + ".litTokens"]: tokens.map(doc => doc.uuid)
    });
    let light = Object.fromEntries(effect.changes.filter(c => c.key.startsWith("ATL.light."))
        .map(c => [c.key.slice(10), Number(c.value)]));
    for (let doc of tokens) await updatePotionLight(doc, effect, light);
}

export async function endPotionLight({trigger}) {
    let effect = trigger.entity;
    for (let uuid of effect.flags[moduleId]?.litTokens ?? []) {
        let doc = await fromUuid(uuid);
        if (doc) await updatePotionLight(doc, effect);
    }
}

export async function lightEffect(actor, item, name, seconds, bright, dim, macros, angle = 360) {
    let fields = {bright, dim, angle},
        lights = [];
    for (let token of actor.getActiveTokens()) {
        let d = token.document;
        lights.push({
            uuid: d.uuid,
            fields: Object.entries(fields).map(([key, value]) => ({
                key,
                before: d.light[key],
                after: key === "angle" ? value : Math.max(value, d.light[key] ?? 0)
            }))
        });
    }
    let parent = await timedEffect(actor, item, name, seconds, {
        macros, flags: {commonEffect: {lights}, uncommonKind: "itemLight"}
    });
    if (parent)
        for (let light of lights) {
            let t = await fromUuid(light.uuid);
            if (t) await update(t, Object.fromEntries(light.fields.map((f) => ["light." + f.key, f.after])));
        }
    return parent;
}
