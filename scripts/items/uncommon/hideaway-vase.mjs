import {buttons, promptSession} from "../../lib/utilities/prompts.mjs?mmm=fcf2b8787cae4e4d8ac9";

let mod = "motos-meticulous-machinations";
let busy = new Set(), entrants = new Set(), reactors = new Set(), occupied = new Map();
let socket;
let state = vase => vase.flags?.[mod]?.vaseState ?? {};
let templateId = vase => vase?.type === "container" && vase.flags?.[mod]?.hideawayVase;
let inside = actor => actor?.effects.find(e => e.flags?.[mod]?.vaseVisit);
let activeGM = () => game.users.activeGM?.isSelf;
let lookup = uuid => fromUuid(uuid, {strict:false});
let escape = value => foundry.utils.escapeHTML(value);

function track(vase) {
    if (!templateId(vase) || !vase.actor) return;
    if (state(vase).visit) occupied.set(vase.uuid, vase);
    else occupied.delete(vase.uuid);
}

function findVessel(effect) {
    let matches = [...occupied.values()].filter(vase => state(vase).visit === effect.flags[mod].vaseVisit
        && state(vase).occupant === effect.parent.uuid);
    return matches.find(vase => vase.uuid === effect.origin) ?? matches[0];
}

async function save(vase, fields) {
    await vase.setFlag(mod, "vaseState", {...state(vase), ...fields, revision:foundry.utils.randomID()});
    track(vase);
}

async function report(vase, actor, message) {
    let whisper = game.users.filter(u => u.isGM || actor?.testUserPermission(u,"OWNER")
        || vase.actor?.testUserPermission(u,"OWNER")).map(u => u.id);
    await ChatMessage.create({whisper, content:"<strong>Hideaway Vase</strong> &mdash; "+message});
}

async function enter(vase, opener, valid) {
    if (state(vase).sealedUntil > game.time.worldTime) return "The lid is sealed for another "+Math.ceil((state(vase).sealedUntil-game.time.worldTime)/60)+" minutes.";
    if (inside(opener) || entrants.has(opener.uuid)) return "This creature is already inside or entering a vase.";
    let size = opener.system.traits.size;
    if (["lg","huge","grg"].includes(size)) return "The lid reseals. A creature this large automatically succeeds.";
    if (!["tiny","sm","med"].includes(size)) return "Check the opener's size before opening the vase.";
    entrants.add(opener.uuid);
    try {
        let answer = await buttons(promptSession(opener,valid),"Open the Hideaway Vase",
            "The ceramic lid lifts. Step willingly into the demiplane, or resist its pull?",
            [["Resist — DC 13 Charisma save","save"],["Enter willingly","enter"],["Leave it closed","cancel"]]);
        if (!valid() || !["save","enter"].includes(answer)) return;
        if (answer === "save") {
            let [roll] = await opener.rollSavingThrow({ability:"cha",rolls:[{options:{target:13}}]}, {configure:false}) ?? [];
            if (!roll || !valid()) return;
            if (roll.total >= 13) {
                await save(vase,{});
                return "The opener resists the pull. The vase reseals.";
            }
        }
        if (inside(opener)) return;
        let data = vase.effects.get(templateId(vase)).toObject();
        delete data._id;
        let visit = foundry.utils.randomID();
        data.origin = vase.uuid;
        data.flags[mod] = {vaseVisit:visit};
        let [effect] = await opener.createEmbeddedDocuments("ActiveEffect",[data]);
        if (!effect) return "The occupant effect could not be applied.";
        try {
            if (!valid()) throw new Error("The vase changed before entry.");
            await save(vase,{visit, occupant:opener.uuid, expires:game.time.worldTime+28800});
        } catch (error) {
            await effect.delete();
            throw error;
        }
        await report(vase,opener,escape(opener.name)+" is inside. Use <b>Leave Vase</b> from the occupant’s sheet menu to attempt an exit.");
    } finally { entrants.delete(opener.uuid); }
}

function canReact(actor) {
    return !inside(actor) && !reactors.has(actor.uuid) && !chrisPremades.utils.actorUtils.hasUsedReaction(actor)
        && !MidiQOL.checkIncapacitated(actor,false,false);
}

async function heldShut(vase, occupant, forced, valid) {
    let actors = new Map();
    let scenes = game.scenes.filter(scene => scene.tokens.some(t => t.actor?.uuid === vase.actor.uuid));
    if (!scenes.length && canvas.scene) scenes = [canvas.scene];
    for (let scene of scenes) for (let t of scene.tokens) if (t.actor) actors.set(t.actor.uuid,t.actor);
    actors.set(vase.actor.uuid,vase.actor);
    let eligible = [...actors.values()].filter(a => a.uuid !== occupant?.uuid && canReact(a));
    if (!eligible.length) return false;
    let selected = await buttons({userId:game.user.id,valid},"Hold the Hideaway Vase shut?",
        "GM: choose an outside creature physically able to hold this lid. "+(forced?"A successful hold shatters the vase as the occupant is forced out.":"A successful hold keeps the occupant inside."),
        [["Let the occupant out","release"],...eligible.map(a => [escape(a.name),a.uuid])]);
    let reactor = eligible.find(a => a.uuid === selected);
    if (!reactor || !valid() || !canReact(reactor)) return false;
    let agrees = await buttons(promptSession(reactor,valid),"Hold Lid — reaction",
        "Spend your reaction to hold the lid shut and make a DC 25 Strength check?",
        [["Hold the lid","hold"],["Let go","release"]]);
    if (agrees !== "hold" || !valid() || !canReact(reactor)) return false;
    reactors.add(reactor.uuid);
    try {
        let [roll] = await reactor.rollAbilityCheck({ability:"str",rolls:[{options:{target:25}}]},{configure:false}) ?? [];
        if (!roll || !valid()) return false;
        if (game.combat?.started) await chrisPremades.utils.actorUtils.setReactionUsed(reactor);
        return roll.total >= 25;
    } finally { reactors.delete(reactor.uuid); }
}

async function release(vase, mode, valid) {
    let {occupant,visit} = state(vase);
    let actor = await lookup(occupant);
    let forced = ["timeout","extradimensional"].includes(mode);
    let held = (forced || mode === "leave") && await heldShut(vase,actor,forced,valid);
    if (!valid()) return;
    if (held && !forced) {
        await save(vase,{});
        return "The lid holds. The occupant remains inside.";
    }
    let broken = mode === "destroy" || (forced && held);
    let effect = actor?.effects.find(e => e.flags?.[mod]?.vaseVisit === visit);
    let leftAt = mode === "timeout" ? state(vase).expires : game.time.worldTime;
    await save(vase,{visit:null,occupant:null,expires:null,sealedUntil:leftAt+86400,broken});
    if (effect) await effect.delete();
    let lockNotice = leftAt+86400 <= game.time.worldTime ? "The 24-hour seal has already elapsed. " : "The lid is sealed until 24 hours after exit. ";
    await report(vase,actor,(broken?"The vase shatters. ":lockNotice)+
        "GM: place "+escape(actor?.name ?? "the occupant")+" in the nearest unoccupied space.");
    return broken?"The vase shatters and its occupant is released.":"The occupant is released.";
}

async function operate(userId, uuid, action, revision, openerUuid) {
    if (!activeGM()) return "An active GM is required.";
    let vase = await lookup(uuid), user = game.users.get(userId);
    if (!templateId(vase) || !user || vase.actor?.items.get(vase.id) !== vase) return;
    let before = state(vase);
    if (before.broken) return "This vase is shattered.";
    let actor = action === "leave" && before.occupant ? await lookup(before.occupant) : vase.actor;
    if (!actor?.testUserPermission(user,"OWNER")) return;
    if (["timeout","extradimensional","destroy"].includes(action) && !user.isGM) return;
    let valid = () => activeGM() && vase.actor.items.get(vase.id) === vase && (state(vase).revision ?? null) === revision;
    if (!valid() || busy.has(uuid)) return "The vase is already in use or its state has changed.";
    busy.add(uuid);
    try {
        if (before.visit && before.expires <= game.time.worldTime && ["open","leave"].includes(action))
            return await release(vase,"timeout",valid);
        if (action === "open") {
            let opener = openerUuid && user.isGM ? await lookup(openerUuid) : vase.actor;
            if (opener?.documentName !== "Actor" || inside(opener)) return "Choose an opener outside the vase.";
            if (before.visit) return await release(vase,"open",valid);
            return await enter(vase,opener,valid);
        }
        if (action === "timeout" && !(before.visit && before.expires <= game.time.worldTime)) return;
        if (action === "destroy" || action === "extradimensional") {
            if (action === "extradimensional" && !before.visit) return "The vase is empty.";
            let answer = await buttons({userId:game.user.id,valid},"Hideaway Vase",
                action === "destroy"?"The vase has AC 12, 30 HP and vulnerability to bludgeoning damage. Confirm it has been destroyed to release its occupant.":"Confirm the occupied vase has entered an extradimensional space.",
                [["Confirm","yes"],["Cancel","cancel"]]);
            if (answer !== "yes" || !valid()) return;
        }
        if (before.visit && ["leave","timeout","extradimensional","destroy"].includes(action)) return await release(vase,action,valid);
        if (action === "destroy") {await save(vase,{broken:true}); return "The vase shatters.";}
    } finally { busy.delete(uuid); }
}

async function request(vase, action, opener) {
    let gm = game.users.activeGM;
    if (!gm) return ui.notifications.warn("An active GM is needed to use the Hideaway Vase.");
    let args = [vase.uuid,action,state(vase).revision ?? null,opener ?? null];
    try {
        let message = gm.isSelf ? await operate(game.user.id,...args) : await socket.executeAsUser("mmmHideawayVase",gm.id,...args);
        if (message) ui.notifications.info(message);
    } catch (error) { ui.notifications.error(error.message); }
}

function header(app, controls) {
    let doc = app.document;
    if (!doc?.isOwner || doc.pack) return;
    let control = (label,action,onClick) => controls.push({label,action,icon:"fa-solid fa-jar",onClick});
    if (doc.documentName === "Actor") {
        let effect = inside(doc);
        if (effect) control("Leave Vase (Action)","mmmLeaveVase",async () => {
            let vase = findVessel(effect) ?? await lookup(effect.origin);
            if (vase && state(vase).visit === effect.flags[mod].vaseVisit) return request(vase,"leave");
            ui.notifications.warn("The GM must reconcile this vase before the occupant can leave.");
        });
        return;
    }
    if (!templateId(doc) || !doc.actor || state(doc).broken) return;
    control("Open Lid (Action)","mmmOpenLid",() => {
        let targets = game.user.isGM ? [...game.user.targets] : [];
        if (targets.length > 1) return ui.notifications.warn("Target one opener, or clear targets to use the carrier.");
        return request(doc,"open",targets[0]?.actor?.uuid);
    });
    if (game.user.isGM) {
        if (state(doc).visit) control("Extradimensional Ejection","mmmEjectVase",() => request(doc,"extradimensional"));
        control("Vase Destroyed","mmmDestroyVase",() => request(doc,"destroy"));
    }
}

async function expire() {
    if (!activeGM()) return;
    for (let vase of occupied.values()) {
        let s = state(vase);
        if (s.visit && s.expires <= game.time.worldTime && !busy.has(vase.uuid))
            await operate(game.user.id,vase.uuid,"timeout",s.revision);
    }
}

function refreshControls(doc) {
    for (let app of Object.values(doc.apps ?? {})) if (app.rendered) app.render({window:{controls:true}});
}

async function refresh() {
    occupied.clear();
    let actors = new Set(game.actors);
    for (let scene of game.scenes) for (let token of scene.tokens) if (!token.actorLink && token.actor) actors.add(token.actor);
    for (let actor of actors) for (let item of actor.items) track(item);
    if (activeGM()) {
        for (let actor of actors) for (let effect of actor.effects) {
            if (effect.flags?.[mod]?.vaseVisit && !entrants.has(actor.uuid) && !findVessel(effect)) {
                await effect.delete();
                ui.notifications.info(actor.name+" has left a removed Hideaway Vase. Place the creature in the nearest unoccupied space.");
            }
        }
        await expire();
    }
}

Hooks.once("socketlib.ready",() => {
    socket = socketlib.registerModule(mod);
    socket.register("mmmHideawayVase",function(...args){return operate(this.socketdata.userId,...args);});
});
Hooks.on("getHeaderControlsDocumentSheetV2",header);
Hooks.on("createItem",track);
Hooks.on("updateItem",vase => {
    if (!templateId(vase)) return;
    track(vase);
    refreshControls(vase);
});
Hooks.on("createActiveEffect",effect => {
    if (effect.flags?.[mod]?.vaseVisit) refreshControls(effect.parent);
});
Hooks.on("deleteActiveEffect",async effect => {
    if (!effect.flags?.[mod]?.vaseVisit) return;
    refreshControls(effect.parent);
    let vase = findVessel(effect);
    if (activeGM() && vase && !busy.has(vase.uuid)) await release(vase,"removed",() => state(vase).visit === effect.flags[mod].vaseVisit);
});
Hooks.on("preUpdateItem",(item,changes,options) => {
    if (item.type !== "container" || !changes.flags?.[mod]?.hideawayVase || options.diff !== false || options.recursive !== false) return;
    if (changes.system && item.system.currency) changes.system.currency = foundry.utils.deepClone(item.toObject().system.currency);
    if (templateId(item) && state(item).revision) changes.flags[mod].vaseState = {...state(item)};
});
Hooks.on("deleteItem",vase => {
    if (!occupied.delete(vase.uuid) || !activeGM()) return;
    setTimeout(refresh,1000);
});
Hooks.once("ready",refresh);
Hooks.on("userConnected",refresh);
Hooks.on("updateWorldTime",expire);
