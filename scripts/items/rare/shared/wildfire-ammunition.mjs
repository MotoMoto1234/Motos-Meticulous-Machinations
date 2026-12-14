import {registerItemMacros} from "../../shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";
import {canSeePoint} from "../../../lib/utilities/token.mjs?mmm=2fbf96c57a942fd1079a";

let mod = "motos-meticulous-machinations";
let flag = "flags." + mod + ".wildfireShots.";
let debits = new WeakMap(), pendingItems = new Set(), busyActors = new Set();
let socket;

function shots(item) {
    return item?.flags?.[mod]?.wildfireShots ?? {};
}

export function prepareWildfire(roll, workflow, ammo) {
    let token = workflow.token, combat = token?.combatant?.combat;
    if (!token || token.document.parent !== canvas.scene || ammo.system.quantity < 1) {
        ui.notifications.warn("Fire Wildfire ammunition from its shooter's token.");
        return false;
    }
    roll.options.mmmWildfireShot = {id:foundry.utils.randomID(), scene:canvas.scene.id, token:token.id,
        x:token.center.x, y:token.center.y, elevation:token.document.elevation, time:game.time.worldTime};
    if (combat?.started) Object.assign(roll.options.mmmWildfireShot,
        {combat:combat.id, round:combat.round, turn:combat.turn, active:combat.combatant?.id});
}

Hooks.on("dnd5e.rollAttack", (rolls, {subject, ammoUpdate}) => {
    let shot = rolls[0]?.options.mmmWildfireShot;
    if (!shot || !ammoUpdate || !subject.item.isOwner || subject.item.inCompendium) return;
    let ammo = subject.actor.items.get(ammoUpdate.id);
    if (!ammo?.flags?.[mod]?.wildfire || rolls[0].options.ammunition !== ammo.id) return;
    ammoUpdate.destroy = false;
    debits.set(ammo, shot);
});

Hooks.on("preUpdateItem", (item, changes, options) => {
    if (!item.flags?.[mod]?.wildfire) return;
    if (options?.diff === false && options.recursive === false && changes.flags?.[mod]?.wildfire) {
        if (Object.keys(shots(item)).length) changes.flags[mod].wildfireShots = shots(item);
        return;
    }
    let shot = debits.get(item);
    if (!shot || changes.system?.quantity === undefined) return;
    debits.delete(item);
    if (changes.system.quantity !== item.system.quantity - 1 || shots(item)[shot.id]) return false;
    let state = (changes.flags ??= {})[mod] ??= {};
    (state.wildfireShots ??= {})[shot.id] = shot;
});

Hooks.on("dnd5e.postRollAttack", (rolls, {subject}) => {
    if (rolls[0]?.options.mmmWildfireShot) debits.delete(subject.actor.items.get(rolls[0].options.ammunition));
});

Hooks.on("midi-qol.preCheckHits", workflow => {
    if (!workflow.aborted && workflow.activity?.attack && (workflow.attackRoll?.options.mmmWildfireShot || workflow.ammunition?.flags?.[mod]?.wildfire)) {
        workflow.aborted = true;
        ui.notifications.info("The Wildfire shot vanishes. Use Speak Command Word on its ammunition to detonate it.");
    }
});

function elapsed(shot, combat = shot.combat && game.combats.get(shot.combat)) {
    if (!combat?.started) return Math.clamp(Math.floor((game.time.worldTime - shot.time) / 6), 0, 3);
    let turn = combat.turns.findIndex(c => c.id === shot.active);
    if (turn < 0) turn = Math.min(shot.turn, combat.turns.length - 1);
    return Math.clamp(combat.round - shot.round - Number(combat.turn < turn), 0, 3);
}

function sceneLength(value) {
    let unit = String(canvas.scene.grid.units || "ft").toLowerCase().replace(/\.$/, "");
    return dnd5e.utils.convertLength(Number(value), "ft", ({feet:"ft", foot:"ft", meters:"m", metres:"m"})[unit] ?? unit);
}

function inRange(shot, point) {
    if (![point?.x, point?.y, point?.elevation].every(Number.isFinite)) return false;
    let distance = canvas.grid.measurePath([{x:shot.x,y:shot.y}, {x:point.x,y:point.y}]).distance;
    return Math.hypot(distance, point.elevation - shot.elevation) <= sceneLength(120);
}

function randomPoint(shot) {
    let max = sceneLength(120) * canvas.grid.size / canvas.grid.distance;
    for (let attempt = 0; attempt < 100; attempt++) {
        let angle = Math.random() * 2 * Math.PI, radius = Math.sqrt(Math.random()) * max;
        let point = {x:shot.x + radius * Math.cos(angle), y:shot.y + radius * Math.sin(angle), elevation:shot.elevation};
        if (canvas.dimensions.sceneRect.contains(point.x, point.y) && inRange(shot, point)) return point;
    }
    return {x:shot.x, y:shot.y, elevation:shot.elevation};
}

function canCommand(item, shot) {
    let token = canvas.tokens.get(shot.token);
    if (!token || token.actor !== item.actor || shot.scene !== canvas.scene.id || elapsed(shot) >= 3) return false;
    let combat = token.combatant?.combat;
    return !combat?.started || (combat.combatant?.tokenId === token.id && !chrisPremades.utils.actorUtils.hasUsedBonusAction(item.actor));
}

function host(item, sceneId) {
    let viewers = game.users.filter(user => user.active && user.viewedScene === sceneId && item.actor.testUserPermission(user, "OWNER"));
    return viewers.find(user => user.isGM) ?? viewers[0];
}

async function command({workflow}) {
    let item = workflow.actor.items.get(workflow.item.id);
    if (!item?.flags?.[mod]?.wildfire || workflow.aborted) return;
    if (workflow.activity.id !== "commandWildfire1") return true;
    let choices = Object.values(shots(item)).filter(shot => canCommand(item, shot));
    if (!choices.length) {
        ui.notifications.info("There is no Wildfire shot you can command on this turn in this scene.");
        return true;
    }
    let options = choices.map((shot, i) => '<option value="' + i + '">Shot ' + (i+1) + ' · ' + elapsed(shot) + ' rounds elapsed</option>').join("");
    let form = await foundry.applications.api.DialogV2.input({window:{title:item.name + " · Speak Command Word"}, modal:false,
        content:'<label>Pending shot <select name="shot">' + options + '</select></label>' +
            '<label>Base elevation (' + foundry.utils.escapeHTML(canvas.scene.grid.units || "ft") +
            ') <input type="number" name="elevation" step="any" value="' + Number(workflow.token?.document.elevation ?? choices[0].elevation) + '"></label>',
        ok:{label:"Choose blast point"}, rejectClose:false});
    let shot = form && choices[Number(form.shot)];
    if (!shot || !canCommand(item, shot) || !shots(item)[shot.id]) return true;
    let token = canvas.tokens.get(shot.token);
    let point = await chrisPremades.utils.crosshairUtils.aimCrosshair({token, centerpoint:{x:shot.x,y:shot.y},
        maxRange:sceneLength(120), trackDistance:false, drawBoundries:true,
        crosshairsConfig:{size:1,label:"Choose a visible point for the Wildfire blast"}});
    if (!point || point.cancelled) return true;
    let target = {x:point.x, y:point.y, elevation:Number(form.elevation)};
    if (!canCommand(item, shot) || !inRange(shot, target) || !canSeePoint(token, target)) {
        ui.notifications.warn("Choose a visible point within 120 feet of the original firing position on your turn.");
        return true;
    }
    let user = host(item, shot.scene);
    let args = [item.uuid, shot.id, target];
    let done = user?.isSelf ? await detonate(game.user.id, ...args) :
        user && await socket.executeAsUser("mmmDetonateWildfire", user.id, ...args);
    if (!done) ui.notifications.info("The Wildfire shot could not be commanded. Check the pending shot and the shooter's turn.");
    return true;
}

registerItemMacros({identifier:"mmmWildfireCommand", name:"Wildfire Ammunition",
    midi:{item:[{pass:"preItemRoll", priority:30, macro:command}]}});

async function detonate(sender, uuid, id, target) {
    let item = fromUuidSync(uuid), shot = shots(item)[id];
    if (!shot || !item.flags[mod].wildfire || canvas.scene?.id !== shot.scene || !host(item, shot.scene)?.isSelf ||
        !item.actor.testUserPermission(game.users.get(sender), "OWNER") || busyActors.has(item.actor.uuid)) return false;
    let rounds = elapsed(shot), token = canvas.tokens.get(shot.token);
    if (target ? !canCommand(item, shot) || !inRange(shot, target) || !canSeePoint(token, target) : rounds !== 3) return false;
    let point = target ?? randomPoint(shot);
    busyActors.add(item.actor.uuid);
    let template, removed = false, started = false, useHook;
    try {
        let source = item.system.activities.get(item.flags[mod].wildfire);
        let [preview] = game.system.canvas.AbilityTemplate.fromActivity(source, {x:point.x, y:point.y, elevation:point.elevation,
            distance:sceneLength(source.target.template.size), fillColor:"#e45d22"}) ?? [];
        if (!preview) return false;
        [template] = await chrisPremades.utils.genericUtils.createEmbeddedDocuments(canvas.scene, "MeasuredTemplate", [preview.document.toObject()]);
        if (!template?.object?.shape) await template?.object?.draw();
        if (!template?.object?.shape || canvas.scene.id !== shot.scene) return false;
        let height = sceneLength(source.target.template.height);
        let targets = [...chrisPremades.utils.templateUtils.getTokensInTemplate(template)].filter(t => t?.actor &&
            t.actor.type !== "vehicle" && chrisPremades.utils.actorUtils.typeOrRace(t.actor) !== "object" &&
            t.document.elevation < point.elevation + height && (t.document.elevation >= point.elevation || t.losHeight > point.elevation));
        if (target && (!canCommand(item, shot) || !canSeePoint(token, target))) return false;
        await item.update({[flag + "-=" + id]:null});
        removed = true;
        if (targets.length) {
            let data = source.toObject();
            data.activation = {type:"special", override:true};
            data.target = {affects:{type:"creature"}, template:{}, prompt:false, override:true};
            data.range = {units:"any", override:true};
            data.damage.parts[0].number += 2 * rounds;
            let blast = new CONFIG.Item.documentClass({_id:id, name:item.name + " · Wildfire Blast", type:"feat", img:item.img,
                system:{activities:{[data._id]:data}}, flags:{"midi-qol":{syntheticItem:true,noProvokeReaction:true}}}, {parent:item.actor});
            blast.prepareData();
            blast.prepareFinalAttributes();
            let blastActivity = blast.system.activities.get(data._id);
            useHook = Hooks.on("dnd5e.postUseActivity", (a, cfg) => {
                if (cfg.mmmWildfireId === id) started = true;
            });
            let result = await MidiQOL.completeActivityUse(blastActivity, {consume:false, mmmWildfireId:id, midiOptions:{
                targetUuids:targets.map(t => t.document.uuid), ignoreUserTargets:true,
                workflowOptions:{targetConfirmation:"none", allowIncapacitated:true, autoRollDamage:"always", autoFastDamage:true}
            }}, {configure:false});
            if (!started && (!result || result.aborted)) return false;
        } else {
            await ChatMessage.create({speaker:ChatMessage.getSpeaker({actor:item.actor}),content:"The Wildfire blast erupts without catching a creature."});
        }
        started = true;
        if (target && token.combatant?.combat?.started) await chrisPremades.utils.actorUtils.setBonusActionUsed(item.actor);
        return true;
    } finally {
        if (useHook !== undefined) Hooks.off("dnd5e.postUseActivity", useHook);
        try {
            if (removed && !started) await item.update({[flag + id]:shot});
        } finally {
            try { if (template) await chrisPremades.utils.genericUtils.remove(template); }
            finally {
                busyActors.delete(item.actor.uuid);
                if (target && started) await expire();
            }
        }
    }
}

Hooks.once("socketlib.ready", () => {
    socket = socketlib.registerModule(mod);
    socket.register("mmmDetonateWildfire", function(uuid, id, point) {
        return detonate(this.socketdata.userId, uuid, id, point);
    });
});

function indexItem(item) {
    if (item.actor && Object.keys(shots(item)).length) pendingItems.add(item.uuid);
    else pendingItems.delete(item.uuid);
}
Hooks.on("updateItem", indexItem);
Hooks.on("deleteItem", item => pendingItems.delete(item.uuid));

async function expire() {
    if (!globalThis.canvas?.ready) return;
    for (let uuid of [...pendingItems]) {
        let item = fromUuidSync(uuid);
        if (!item) { pendingItems.delete(uuid); continue; }
        for (let shot of Object.values(shots(item))) {
            if (shot.scene === canvas.scene.id && elapsed(shot) === 3 && host(item, shot.scene)?.isSelf)
                await detonate(game.user.id, uuid, shot.id);
        }
    }
}
Hooks.once("ready", () => {
    for (let actor of game.actors) for (let item of actor.items) indexItem(item);
    for (let scene of game.scenes) for (let token of scene.tokens)
        if (!token.actorLink && token.actor) for (let item of token.actor.items) indexItem(item);
    return expire();
});
Hooks.on("deleteCombat", async combat => {
    for (let uuid of [...pendingItems]) {
        let item = fromUuidSync(uuid);
        if (!item?.isOwner) continue;
        let owner = game.users.activeGM?.id ?? chrisPremades.utils.socketUtils.firstOwner(item.actor, true);
        if (game.user.id !== owner) continue;
        let patch = {};
        for (let shot of Object.values(shots(item))) {
            if (shot.combat !== combat.id) continue;
            patch[flag + shot.id + ".time"] = game.time.worldTime - 6 * elapsed(shot, combat);
            patch[flag + shot.id + ".combat"] = null;
        }
        if (Object.keys(patch).length) await item.update(patch);
    }
    return expire();
});
for (let event of ["canvasReady", "updateCombat", "updateWorldTime", "userConnected"]) Hooks.on(event, expire);
