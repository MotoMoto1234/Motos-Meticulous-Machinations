import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";

import {ask} from "../../lib/utilities/prompts.mjs?mmm=4f20b322f76d35425579";
import {
    canSpendPlacedItem, distanceFromTokenInPixels, feetInPixels, requirePlacementActivity, sceneFeet, spendPlacedItem
} from "../shared/placement-resources.mjs?mmm=4f20b322f76d35425579";

let mod = "motos-meticulous-machinations";
let packItem = "Compendium."+mod+".machinations-items.Item.ulqfXi8oQL4L8qOJ";
let plans = new WeakMap(), pouring = new Set(), falls = new Set(), jobs = new Map(), removing = new Set();
let socket;
let controls = item => item?.flags?.[mod]?.lunarElixir;
let zone = region => region?.flags?.[mod]?.lunarZone;
let activeGM = () => game.users.activeGM?.isSelf;
let warn = message => {ui.notifications.warn(message); return true;};

function withinReach(token,point) {
    let scene = token.parent;
    if (!Number.isFinite(point?.x) || !Number.isFinite(point.y) || !scene.dimensions.sceneRect.contains(point.x,point.y)) return false;
    return distanceFromTokenInPixels(token, point) <= feetInPixels(scene, 5) + 1e-6;
}

async function choose(workflow) {
    let item = workflow.actor.items.get(workflow.item.id), token = workflow.token?.document;
    if (workflow.aborted || !item || controls(item)?.place !== workflow.activity.id) return true;
    if (!token || token.parent !== canvas.scene || !game.users.activeGM) return warn("Pour from a token on the viewed scene with an active GM.");
    if (plans.has(workflow)) return true;
    let plan = {itemUuid:item.uuid,tokenUuid:token.uuid,quantity:item.system.quantity,elevation:token.elevation};
    plans.set(workflow,plan);
    if (!canSpendPlacedItem(item, plan.quantity)) return warn("There is no dose available in this stack.");
    let scene = token.parent;
    let point = await chrisPremades.utils.crosshairUtils.aimCrosshair({token:workflow.token,trackDistance:false,
        crosshairsConfig:{size:feetInPixels(scene,40)/scene.grid.size,icon:item.img,lockSize:true,
            label:"Pour Lunar Elixir · choose a point within reach",fillColor:"#ced8ef",fillAlpha:0.16}});
    if (!point || point.cancelled || workflow.aborted || scene !== canvas.scene) return true;
    if (!withinReach(token,point)) return warn("Choose a pour point within 5 feet of the creature.");
    plan.point = {x:point.x,y:point.y};
}

async function place(sender,plan) {
    if (!activeGM()) return "An active GM is needed to place the zone.";
    if (pouring.has(plan.itemUuid)) return "Another pour is using this stack.";
    pouring.add(plan.itemUuid);
    let region;
    try {
        let item = await fromUuid(plan.itemUuid,{strict:false}), token = await fromUuid(plan.tokenUuid,{strict:false});
        let user = game.users.get(sender);
        if (!controls(item) || !user || !item.actor?.testUserPermission(user,"OWNER") || token?.documentName !== "Token"
            || token.actor?.uuid !== item.actor.uuid) return "The pourer or bottle is no longer available.";
        let scene = token.parent;
        let valid = () => activeGM() && scene.tokens.get(token.id) === token && token.elevation === plan.elevation
            && withinReach(token, plan.point) && canSpendPlacedItem(item, plan.quantity);
        if (!valid()) return "The pour point or stack changed. Choose it again.";
        let spendId = controls(item).spend;
        requirePlacementActivity(item, spendId);
        let master = await fromUuid(packItem), marker = master?.effects.get(controls(master)?.marker);
        if (!marker) return "Lunar Elixir’s marker is missing from MMM Items.";
        let data = {name:"Lunar Gravity",color:"#cdd5ef",visibility:CONST.REGION_VISIBILITY.ALWAYS,
            shapes:[{type:"circle",x:plan.point.x,y:plan.point.y,radius:feetInPixels(scene,20)}],
            elevation:{bottom:token.elevation,top:token.elevation+sceneFeet(scene,300)},
            flags:{[mod]:{lunarZone:{until:game.time.worldTime+28800,markerName:marker.name,markerImg:marker.img}}},
            behaviors:[{name:"Lunar Gravity",type:"executeScript",flags:{[mod]:{lunarBoundary:true}},
                system:{events:["tokenEnter","tokenExit","behaviorDeactivated"],
                    source:'await game.modules.get("'+mod+'").api.lunarElixir.regionEvent(region,event);'}}]};
        [region] = await scene.createEmbeddedDocuments("Region",[data]);
        if (!region || !valid()) throw new Error("This dose could not be placed at the chosen point.");
        await spendPlacedItem(item, spendId, plan.quantity);
    } catch (error) {
        if (region) await region.delete();
        return error.message;
    } finally { pouring.delete(plan.itemUuid); }
    await Promise.all(region.parent.tokens.filter(t => creature(t) && t.testInsideRegion(region)).map(boundary));
}

async function finish(workflow) {
    let plan = plans.get(workflow);
    plans.delete(workflow);
    if (!plan?.point || workflow.aborted) return;
    let gm = game.users.activeGM;
    if (!gm) return warn("The GM disconnected before the pour.");
    try {
        let error = gm.isSelf ? await place(game.user.id,plan) : await socket.executeAsUser("mmmPourLunarElixir",gm.id,plan);
        if (error) return warn(error);
    } catch (error) { warn(error.message); }
}

let creature = token => ["character","npc"].includes(token?.actor?.type);
let live = region => zone(region)?.until > game.time.worldTime && region.parent.regions.get(region.id) === region
    && region.behaviors.some(b => b.flags?.[mod]?.lunarBoundary && !b.disabled);
let marked = effect => effect.flags?.[mod]?.lunarGravity === true;

function regionFor(actor) {
    for (let scene of game.scenes) {
        let regions = scene.regions.filter(live);
        if (!regions.length) continue;
        for (let token of scene.tokens) {
            if (token.actor?.uuid !== actor.uuid || !creature(token)) continue;
            let match = regions.find(region => token.testInsideRegion(region));
            if (match) return match;
        }
    }
}

function sync(actor) {
    if (!activeGM() || !actor) return;
    let key = actor.uuid;
    let job = (jobs.get(key) ?? Promise.resolve()).catch(() => {}).then(async () => {
        if (!activeGM() || (actor.isToken && actor.token.parent.tokens.get(actor.token.id) !== actor.token)) return;
        let region = regionFor(actor), markers = actor.effects.filter(marked);
        if (region) {
            let [keep] = markers.splice(0,1);
            if (!keep) {
                let data = zone(region);
                await actor.createEmbeddedDocuments("ActiveEffect",[{name:data.markerName,img:data.markerImg,origin:region.uuid,
                    type:"base",transfer:false,disabled:false,duration:{},changes:[],statuses:[],flags:{[mod]:{lunarGravity:true},dae:{stackable:"multi"}}}]);
            } else if (keep.origin !== region.uuid) await keep.update({origin:region.uuid});
        }
        if (markers.length) await actor.deleteEmbeddedDocuments("ActiveEffect",markers.map(e => e.id));
    });
    jobs.set(key,job);
    return job.finally(() => {if (jobs.get(key) === job) jobs.delete(key);});
}

function boundary(token) {
    if (creature(token)) return sync(token.actor);
}

function regionEvent(region,event) {
    if (!activeGM() || !zone(region)) return;
    if (event.name === "behaviorDeactivated") {
        let actors = region.parent.tokens.filter(t => creature(t) && t.actor.effects.some(marked)).map(t => t.actor);
        return Promise.all([...new Set(actors)].map(sync));
    }
    return boundary(event.data.token);
}

async function expire() {
    if (!activeGM()) return;
    for (let scene of game.scenes) for (let region of scene.regions.contents) {
        if (!(zone(region)?.until <= game.time.worldTime) || removing.has(region.uuid)) continue;
        removing.add(region.uuid);
        try { await region.delete(); }
        finally { removing.delete(region.uuid); }
    }
}

async function recover() {
    if (!activeGM()) return;
    await expire();
    let candidates = new Set(game.actors.filter(a => a.effects.some(marked)));
    for (let scene of game.scenes) {
        let regions = scene.regions.filter(live);
        for (let token of scene.tokens) if (creature(token) && (token.actor.effects.some(marked) || regions.some(r => token.testInsideRegion(r)))) candidates.add(token.actor);
    }
    await Promise.all([...candidates].map(sync));
}

async function applyFall(region) {
    let [placeable] = game.user.targets, token = placeable?.document;
    if (!activeGM() || game.user.targets.size !== 1 || !token || !creature(token) || token.parent !== region.parent)
        return warn("Target the one creature that landed in this lunar zone.");
    let actor = token.actor;
    let valid = () => activeGM() && live(region) && token.parent === canvas.scene && token.parent.tokens.get(token.id) === token
        && token.actor?.uuid === actor.uuid && token.testInsideRegion(region) && game.user.targets.size === 1 && game.user.targets.has(placeable);
    if (!valid()) return warn("The landing token must be inside this active lunar cylinder.");
    if (falls.has(actor.uuid)) return;
    falls.add(actor.uuid);
    try {
        let response = await ask({userId:game.user.id,valid},{title:"Apply Fall Damage",
            content:"Enter the rolled falling damage for <strong>"+foundry.utils.escapeHTML(token.name)+"</strong>. Lunar gravity halves it, rounded down, before the creature’s defenses.",
            inputs:[["number",[{name:"rolled",label:"Rolled bludgeoning damage",options:{min:0,step:1}}]]],buttons:"okCancel"});
        if (!response?.buttons || !valid()) return;
        let value = Number(response.rolled);
        if (response.rolled == null || String(response.rolled).trim() === "" || !Number.isSafeInteger(value) || value < 0)
            return warn("Enter a nonnegative whole number for rolled fall damage.");
        let halved = Math.floor(value/2);
        if (halved) await actor.applyDamage([{value:halved,type:"bludgeoning",properties:new Set()}]);
        ui.notifications.info("Lunar Gravity: "+value+" rolled, "+halved+" falling damage before defenses.");
    } finally { falls.delete(actor.uuid); }
}

Hooks.on("getHeaderControlsDocumentSheetV2",(app,entries) => {
    let region = app.document;
    if (activeGM() && region?.documentName === "Region" && live(region))
        entries.push({label:"Apply Fall Damage",action:"mmmLunarFall",icon:"fa-solid fa-moon",onClick:() => applyFall(region)});
});
Hooks.once("socketlib.ready",() => {
    socket = socketlib.registerModule(mod);
    socket.register("mmmPourLunarElixir",function(plan){return place(this.socketdata.userId,plan);});
});
Hooks.once("ready",() => {
    let module = game.modules.get(mod);
    module.api = {...module.api,lunarElixir:{choose,finish,regionEvent}};
    return recover();
});
Hooks.on("updateWorldTime",expire);
Hooks.on("userConnected",recover);
Hooks.on("deleteScene",scene => {if (scene.regions.some(r => zone(r))) return recover();});

async function onPourLunarElixir({workflow}) {
    return await choose(workflow);
}

async function onPourLunarElixirEvent({workflow}) {
    return await finish(workflow);
}

registerItemMacros({
    identifier: "mmmUncommonLunarElixir",
    name: "Lunar Elixir",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: onPourLunarElixir, activities: ["mmmPourLunarElixir"]},
            {pass: "rollFinished", priority: 50, macro: onPourLunarElixirEvent, activities: ["mmmPourLunarElixir"]}
        ]
    }
});
