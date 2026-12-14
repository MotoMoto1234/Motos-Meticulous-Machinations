import {sceneFeet, convertDistance, feetLabel} from "../../../lib/utilities/distance.mjs?mmm=24370fded662eafe645f";
import {registerItemMacros} from "../../../items/shared/register-item-macros.mjs?mmm=24370fded662eafe645f";
import {ask, buttons, promptSession} from "../../../lib/utilities/prompts.mjs?mmm=24370fded662eafe645f";
import {activityIds, animate, castellan, damage, draugrDie, escape, feature, graveLord, inRange,
    moduleId, offer, panel, pool, powerSave, tell, useResource, utils} from "./draugr-dice.mjs?mmm=24370fded662eafe645f";

let cpr = "chris-premades";
let summonId = "barrowGuardDarkRider";
let phantomId = "saveTombCPCclNe0";
let phaseId = "BarrowPhase00001";
let systemWarhorseUuid = "Compendium.dnd5e.actors24.Actor.mmWarhorse000000";
let actionPack = "Compendium.chris-premades.CPRActions2024.Item.";
let actions = {dash: "Wetf6E6OMwGsOl1B", disengage: "6KqgeYtrxXpgdRRu", dodge: "cg9FBnpW2RuCilwZ"};
let spawnLocks = new Set();
let turnPhases = new Set();

let mountData = token => token?.document?.flags[moduleId]?.darkRider;
let primary = () => game.users.activeGM?.id === game.user.id;
let rideable = () => game.modules.get("Rideable")?.active && game.Rideable;
let riderIds = token => (rideable() ? token.document.flags.Rideable?.RidersFlag :
    token.document.flags[moduleId]?.manualDarkRiderPassengers) ?? [];
let controlledRider = (fighter, steed) => fighter.document.uuid === mountData(steed)?.summoner ||
    fighter.document.uuid === mountData(steed)?.passenger;
let anchorFor = actor => actor && utils().effectUtils.getEffectByIdentifier(actor, summonId);
let alive = actor => actor?.system.attributes.hp?.value > 0 && !MidiQOL.checkIncapacitated(actor, false, false);
let notify = reason => ui.notifications.warn(reason);

function findSteed(actor, scene) {
    return scene?.tokens.find(doc => doc.flags?.[moduleId]?.darkRider?.actorUuid === actor.uuid)?.object;
}

async function getWarhorse() {
    let packId = utils().genericUtils.getCPRSetting("monsterCompendium");
    let pack = game.packs.get(packId);
    if (pack?.documentName === "Actor" && pack.visible) {
        try {
            let actor = await utils().compendiumUtils.getActorFromCompendium(packId, "Warhorse", {ignoreNotFound: true});
            if (actor) return actor;
        } catch (error) {
            console.warn("Dark Rider could not read the Warhorse from " + packId, error);
        }
    }
    return fromUuid(systemWarhorseUuid);
}

async function removeSummon(actor, tokenDoc) {
    let anchor = anchorFor(actor);
    if (anchor) return utils().genericUtils.remove(anchor);
    if (tokenDoc) return utils().genericUtils.remove(tokenDoc);
}

let steedActionMacro = "mmmDarkRiderAction";
let phaseMacro = "mmmDarkRiderPhase";
let finishedActions = new WeakSet();

function useSteedAction({workflow}) {
    let kind = workflow.item.flags[moduleId]?.darkRiderAction;
    if (Object.hasOwn(actions, kind)) return afterAction(workflow, kind);
}

async function actionData() {
    let entries = await Promise.all(Object.entries(actions).map(async ([kind, id]) => {
        let source = await fromUuid(actionPack + id);
        if (!source) throw new Error(`Could not locate CPR's 2024 ${kind} action.`);
        let action = source.toObject();
        delete action._id;
        action.flags[cpr].config = {...action.flags[cpr].config, playAnimation: false};
        (action.flags[moduleId] ??= {}).darkRiderAction = kind;
        let macros = (action.flags[cpr].macros ??= {});
        let midi = (macros.midi ??= {});
        midi.item = [...new Set([...(midi.item ?? []), steedActionMacro])];
        return action;
    }));
    entries.push({
        name: "Phase through Obstacles", type: "feat", img: "systems/dnd5e/icons/svg/items/feature.svg",
        system: {identifier: "barrow-guard-phase", activities: {
            [phaseId]: {_id: phaseId, name: "Phase through Obstacles", type: "utility", activation: {type: "special"},
                range: {units: "self"}, target: {affects: {type: "self"}, prompt: false},
                consumption: {spellSlot: false, targets: []}, roll: {prompt: false, visible: false}}
        }},
        flags: {[cpr]: {macros: {midi: {item: [phaseMacro]}, combat: [phaseMacro]}}}
    });
    return entries;
}

function choosePassenger(item, fighter, valid) {
    if (!feature(item.actor, graveLord)) return;
    let candidates = canvas.tokens.placeables.filter(token => token !== fighter && token.actor &&
        !token.document.hidden && utils().tokenUtils.canSee(fighter, token));
    if (!candidates.length) return;
    return offer(item.actor, "On a Pale Horse",
        "Choose one creature who may ride with you, or summon the steed for yourself.", [
            ...candidates.map(token => [token.name, token.document.uuid]), ["Ride Alone", "alone"]
        ], valid);
}

async function summon(workflow) {
    let {actor, item, token} = workflow;
    if (!token || !alive(actor) || spawnLocks.has(actor.uuid)) return;
    if (anchorFor(actor)) return notify("Dismiss your existing Dark Rider before summoning another.");
    let valid = () => !workflow.aborted && alive(actor) && !anchorFor(actor) && !!token.document.parent.tokens.get(token.id);
    spawnLocks.add(actor.uuid);
    let reserved = false;
    let steed;
    try {
        let [source, steedActions, choice] = await Promise.all([getWarhorse(), actionData(), choosePassenger(item, token, valid)]);
        if (!valid()) return;
        if (!source) return notify("Dark Rider could not find Warhorse in CPR’s Monster Compendium or the D&D 5e 2024 actor pack.");
        if (!await useResource(actor, "summon")) return notify("Dark Rider is expended. Rest or use Restore Dark Rider.");
        reserved = true;
        let traits = {dr: {value: ["bludgeoning", "piercing", "slashing"]}};
        let attributes = {movement: {ignoredDifficultTerrain: feature(actor, castellan) ? ["all"] : []}};
        let passenger = token.document.parent.tokens.find(doc => doc.uuid === choice)?.uuid ?? null;
        let data = {summoner: token.document.uuid, actorUuid: actor.uuid, itemUuid: item.uuid, passenger};
        [steed] = await chrisPremades.Summons.spawn(source, {
            actor: {name: "Draugr Steed", system: {details: {type: {value: "undead"}}, traits, attributes}},
            token: {name: "Draugr Steed", elevation: token.document.elevation, alpha: 0.7,
                disposition: token.document.disposition, flags: {
                    [moduleId]: {darkRider: data},
                    Rideable: {issetRideableFlag: true, MaxRiderFlag: passenger ? 2 : 1}
                }}
        }, item, token, {duration: 3600, initiativeType: "follows", animation: "none", customIdentifier: summonId,
            dontDismissOnDefeat: true}) ?? [];
        if (!steed) return;
        if (!alive(actor)) {
            await removeSummon(actor, steed);
            steed = undefined;
            return;
        }
        let stockItems = steed.actor.items.map(item => item.id);
        if (stockItems.length) await utils().genericUtils.deleteEmbeddedDocuments(steed.actor, "Item", stockItems);
        await utils().genericUtils.createEmbeddedDocuments(steed.actor, "Item", steedActions);
        void animate(item, "riderAnimation", steed.object);
        await tell("Dark Rider", "A Draugr Steed arrives for up to one hour. Its actions are Dash, Disengage, and Dodge.", token);
    } catch (error) {
        if (steed) await removeSummon(actor, steed);
        steed = undefined;
        console.error("Machinations could not summon the Draugr Steed", error);
        notify("The Draugr Steed could not be summoned. See the console for details.");
    } finally {
        if (reserved && !steed) await useResource(actor, "unSummon");
        spawnLocks.delete(actor.uuid);
    }
}

async function mount(workflow) {
    let {actor, token} = workflow;
    let steed = findSteed(actor, token?.document.parent);
    if (!steed || !alive(steed.actor)) return notify("Your Draugr Steed must be on this scene.");
    let [target] = workflow.targets ?? [];
    let rider = target && target !== token ? target : token;
    if (!controlledRider(rider, steed)) return notify("Only you and the passenger chosen at summoning may ride this steed.");
    let riders = riderIds(steed);
    let dismount = riders.includes(rider.id);
    if (!dismount && (!alive(rider.actor) || !inRange(rider, steed, 5, true) ||
        utils().actorUtils.getSize(rider.actor) >= utils().actorUtils.getSize(steed.actor))) {
        return notify(`The rider must be within ${feetLabel(5)} and at least one size smaller than the steed.`);
    }
    if (!rideable()) {
        await utils().genericUtils.setFlag(steed.document, moduleId, "manualDarkRiderPassengers",
            dismount ? riders.filter(id => id !== rider.id) : [...riders, rider.id]);
        return tell("Dark Rider", `<strong>${escape(rider.name)}</strong> ${dismount ? "dismounts" : "mounts"} the steed. Move their token manually for ordinary movement.`, token);
    }
    if (dismount) return game.Rideable.UnMount([rider.document]);
    return game.Rideable.Mount([rider.document], steed.document, {});
}

export function riderPower(workflow) {
    let {actor, activity} = workflow;
    if (activity.id === activityIds.summon) return summon(workflow);
    if (activity.id === activityIds.mount) return mount(workflow);
    if (activity.id === activityIds.dismiss) return removeSummon(actor);
}

function movementPosition(steed, point, ignore = []) {
    let {document, w, h} = steed;
    let canvasBounds = canvas.dimensions.sceneRect;
    let position = document.getSnappedPosition({x: point.x - w / 2, y: point.y - h / 2});
    if (!canvasBounds.contains(position.x, position.y) || !canvasBounds.contains(position.x + w - 1, position.y + h - 1)) return;
    if (canvas.tokens.placeables.some(token => token !== steed && !ignore.includes(token.id) &&
        token.document.elevation === document.elevation && position.x < token.document.x + token.w &&
        position.x + w > token.document.x && position.y < token.document.y + token.h && position.y + h > token.document.y)) return;
    return position;
}

function turnStamp(token) {
    let combat = token.document.combatant?.combat;
    if (!combat?.started) return null;
    return combat.id + ":" + combat.round + ":" + combat.turn;
}

function mountedTokens(steed) {
    return riderIds(steed).map(id => steed.document.parent.tokens.get(id)?.object).filter(Boolean);
}

async function teleport(steed, position, riders) {
    let {document} = steed;
    let old = {x: document.x, y: document.y};
    let offsets = riders.map(token => ({token, x: token.document.x - old.x, y: token.document.y - old.y}));
    await document.move({...position, action: "displace", elevation: document.elevation},
        {constrainOptions: {ignoreWalls: true, ignoreCost: true}});
    if (old.x === document.x && old.y === document.y) return false;
    for (let {token, x, y} of offsets) {
        let doc = token.document;
        let dest = {x: document.x + x, y: document.y + y};
        if (doc.x !== dest.x || doc.y !== dest.y) {
            await utils().genericUtils.update(doc, dest, {animate: false, RidingMovement: true});
        }
    }
    return true;
}

function leavePassengersBehind(steed, passengers) {
    if (!passengers.length) return true;
    let ids = passengers.map(token => token.id);
    if (!rideable()) {
        return utils().genericUtils.setFlag(steed.document, moduleId, "manualDarkRiderPassengers",
            riderIds(steed).filter(id => !ids.includes(id))).then(() => true);
    }
    return new Promise(resolve => {
        let hook = Hooks.on("updateToken", doc => {
            if (doc.uuid === steed.document.uuid && ids.every(id => !riderIds(steed).includes(id))) finish(true);
        });
        let timer = setTimeout(() => finish(false), 3000);
        function finish(result) {
            Hooks.off("updateToken", hook);
            clearTimeout(timer);
            resolve(result);
        }
        game.Rideable.UnMount(passengers.map(token => token.document));
    });
}

async function phantomCharge(item, fighter, steed, valid) {
    let actor = item.actor;
    let capstone = feature(actor, castellan);
    if (!capstone) return;
    let scene = steed.document.parent;
    let ready = () => valid() && pool(actor)?.value > 0;
    if (!ready()) return;
    let session = promptSession(actor, ready);
    let feedback = "";
    let position;
    let carried;
    let choice = await buttons(session, "Phantom Charger", panel("Phantom Charger",
        `Spend one Draugr Die to teleport the steed up to ${feetLabel(60)}. You travel with it if mounted. Afterward, choose creatures within ${feetLabel(10)} for the necrotic burst.`),
    [["Choose a Destination", "use"], ["Keep the Die", "decline"]]);
    if (choice !== "use") return;
    let stamp = turnStamp(steed);
    while (!position && ready() && turnStamp(steed) === stamp) {
        let point = await ask(session, {title: "Phantom Charger", content: panel("Choose the Landing", "Pick a visible, unoccupied space within " + feetLabel(60, scene) + " of the steed. " + feedback),
            point: {sceneId: scene.id, size: scene.grid.distance, icon: steed.document.texture.src, label: "Phantom Charger"}});
        if (!point || !ready() || turnStamp(steed) !== stamp) return;
        carried = mountedTokens(steed).filter(token => token.document.uuid === fighter.document.uuid);
        position = movementPosition(steed, point, carried.map(token => token.id));
        let center = position && steed.document.getCenterPoint(position);
        if (!center || canvas.grid.measurePath([steed.center, center]).distance > sceneFeet(scene, 60) ||
            fighter.checkCollision(center, {origin: fighter.center, type: "sight", mode: "any"})) {
            position = undefined;
            feedback = "That space is blocked, occupied, or out of range.";
        }
    }
    if (!position || !ready() || !await useResource(actor, "phantom")) return;
    // A Grave Lord's passenger can ride the steed but does not receive this teleport.
    let passenger = mountedTokens(steed).filter(token => !carried.includes(token));
    if (!await leavePassengersBehind(steed, passenger)) {
        await useResource(actor, "refund");
        return notify("The passenger is still mounted. Phantom Charger did not spend a Draugr Die.");
    }
    if (!await teleport(steed, position, carried)) return useResource(actor, "refund");
    void animate(item, "riderAnimation", steed);
    let roll = await new Roll(draugrDie(actor)).evaluate();
    await roll.toMessage({speaker: ChatMessage.implementation.getSpeaker({token: steed.document}), flavor: "Phantom Charger: Draugr Die"});
    let neighbors = canvas.tokens.placeables.filter(token => token !== steed && token.actor &&
        !token.document.hidden && inRange(steed, token, 10, true));
    if (!neighbors.length) return;
    let picks = await ask({...session, valid}, {title: "Phantom Charger", content: panel("Choose the Creatures", `Selected creatures within ${feetLabel(10)} make a Constitution save against the necrotic burst.`),
        inputs: [["checkbox", neighbors.map(token => ({name: token.id, label: token.name,
            options: {image: token.document.texture.src, isChecked: false}})), {displayAsRows: true}]], buttons: "okCancel"});
    let targets = neighbors.filter(token => picks?.buttons && picks[token.id] && inRange(steed, token, 10, true));
    if (targets.length && valid()) await powerSave(capstone, phantomId, targets, roll, "Phantom Charger");
}

async function afterAction(workflow, kind) {
    if (workflow.aborted || finishedActions.has(workflow)) return;
    finishedActions.add(workflow);
    let steed = workflow.token;
    let data = mountData(steed);
    let fighter = data?.summoner && fromUuidSync(data.summoner)?.object;
    let item = data?.itemUuid && fromUuidSync(data.itemUuid);
    if (!item || !fighter || !steed) return;
    let stamp = turnStamp(steed);
    let valid = () => !workflow.aborted && alive(steed.actor) && !!steed.document.parent.tokens.get(steed.id) && turnStamp(steed) === stamp;
    if (!valid()) return;
    if (kind === "dash") {
        let ready = () => valid() && pool(fighter.actor)?.value > 0;
        let action = await (ready() && offer(fighter.actor, "Dark Rider Dash",
            "Spend a Draugr Die to increase the steed's movement for this Dash by five feet per point rolled?",
            [["Empower the Dash", "use"], ["Normal Dash", "decline"]], ready));
        let scene = steed.document.parent;
        let speed = steed.actor.system.attributes.movement;
        let movement = convertDistance(speed.walk ?? 0, speed.units, scene.grid.units);
        let bonus = 0;
        if (action === "use" && ready() && await useResource(fighter.actor, "dash")) {
            let roll = await new Roll(draugrDie(fighter.actor)).evaluate();
            bonus = roll.total * 5;
            let phasing = feature(fighter.actor, graveLord);
            if (phasing) {
                await utils().genericUtils.setFlag(steed.document, moduleId, "darkRiderPhase", {
                    stamp, budget: movement + sceneFeet(scene, bonus), used: 0
                });
            }
            await roll.toMessage({speaker: ChatMessage.implementation.getSpeaker({token: steed.document}),
                flavor: `Dark Rider Dash adds ${feetLabel(bonus, scene)}.${phasing ? " Use Phase through Obstacles for solid objects and creatures." : ""}`});
        }
        await tell("Dark Rider Dash", `This Dash grants <strong>${movement + sceneFeet(scene, bonus)} ${escape(scene.grid.units)}</strong> of additional movement.`, steed);
    }
    await phantomCharge(item, fighter, steed, valid);
}

async function phaseMove(workflow) {
    let steed = workflow.token;
    let data = mountData(steed);
    let fighter = data?.summoner && fromUuidSync(data.summoner)?.object;
    let phase = steed?.document.flags[moduleId]?.darkRiderPhase;
    if (!fighter || !phase || phase.stamp !== turnStamp(steed)) return notify("Empower this steed's Dash before phasing.");
    let scene = steed.document.parent;
    let valid = () => !!scene.tokens.get(steed.id) && phase.stamp === turnStamp(steed);
    let point = await ask(promptSession(fighter.actor, valid), {title: "Phase through Obstacles",
        content: panel("Through Solid Stone", "Choose the end of the movement segment. Phasing through an obstruction costs twice the distance moved."),
        point: {sceneId: scene.id, size: scene.grid.distance, icon: steed.document.texture.src, label: "Phase through Obstacles"}});
    if (!point || !valid()) return;
    let {document} = steed;
    let position = document.getSnappedPosition({x: point.x - steed.w / 2, y: point.y - steed.h / 2});
    let bounds = canvas.dimensions.sceneRect;
    if (!bounds.contains(position.x, position.y) || !bounds.contains(position.x + steed.w - 1, position.y + steed.h - 1)) return;
    let cost = 2 * canvas.grid.measurePath([steed.center, document.getCenterPoint(position)]).distance;
    let current = document.flags[moduleId]?.darkRiderPhase;
    if (!current || current.stamp !== phase.stamp || !(cost > 0 && cost + current.used <= current.budget)) {
        return notify("The steed does not have enough enhanced Dash movement left to phase that far.");
    }
    let old = {x: document.x, y: document.y};
    let manualRiders = !rideable() ? mountedTokens(steed) : [];
    await document.move({...position, elevation: document.elevation, action: "walk"},
        {constrainOptions: {ignoreWalls: true, ignoreCost: true}});
    if (old.x === document.x && old.y === document.y) return;
    for (let rider of manualRiders) {
        await utils().genericUtils.update(rider.document,
            {x: rider.document.x + document.x - old.x, y: rider.document.y + document.y - old.y}, {animate: false});
    }
    await utils().genericUtils.setFlag(document, moduleId, "darkRiderPhase", {...current, used: current.used + cost, moved: true});
    await tell("On a Pale Horse", `Phasing spends <strong>${cost} ${escape(scene.grid.units)}</strong> of Dash movement.`, steed);
    if (!phase.stamp) await phaseEnd(steed);
}

async function phaseEnd(steed) {
    let data = mountData(steed);
    let phase = steed?.document.flags[moduleId]?.darkRiderPhase;
    if (!data || !phase || phase.stamp && phase.stamp === turnStamp(steed) || turnPhases.has(steed.document.uuid)) return;
    let id = steed.document.uuid;
    turnPhases.add(id);
    try {
        await utils().genericUtils.setFlag(steed.document, moduleId, "darkRiderPhase", null);
        if (!phase.moved) return;
        let gm = game.users.activeGM;
        let item = fromUuidSync(data.itemUuid);
        let scene = steed.document.parent;
        let valid = () => !!scene.tokens.get(steed.id);
        if (!gm || !item || !valid()) return;
        let session = {...promptSession(steed.actor, valid), userId: gm.id};
        let answer = await buttons(session, "On a Pale Horse", panel("Caught in the Stone",
            "Did the Draugr Steed end its turn inside a solid object? If so, choose the nearest unoccupied space. The steed and all its riders take the same 1d10 Force roll."),
        [["Apply Force Damage and Shunt", "shunt"], ["End in Open Space", "open"]], {notice: true});
        if (answer !== "shunt" || !valid()) return;
        let riders = mountedTokens(steed);
        let position;
        while (!position && valid()) {
            let point = await ask(session, {title: "Shunt Draugr Steed", content: panel("Choose the Nearest Open Space",
                "Place the steed and its riders in the nearest unoccupied space."),
                point: {sceneId: scene.id, size: scene.grid.distance, icon: steed.document.texture.src, label: "Shunt Draugr Steed"}}, {notice: true});
            if (!point) break;
            position = movementPosition(steed, point, riders.map(token => token.id));
        }
        if (position && valid()) await teleport(steed, position, riders);
        let roll = await new Roll("1d10").evaluate();
        await roll.toMessage({speaker: ChatMessage.implementation.getSpeaker({token: steed.document}), flavor: "On a Pale Horse: Force damage"});
        await damage([steed, ...riders], roll.total, "force", item);
    } finally {
        turnPhases.delete(id);
    }
}

function actorFell(actor, userId) {
    if (!(game.users.activeGM ? primary() : userId === game.user.id)) return;
    let anchor = anchorFor(actor);
    if (anchor && !alive(actor)) return utils().genericUtils.remove(anchor);
    let doc = actor.token;
    let data = doc?.flags[moduleId]?.darkRider;
    if (data && actor.system.attributes.hp.value <= 0) return removeSummon(fromUuidSync(data.actorUuid), doc);
}

registerItemMacros({
    identifier: steedActionMacro, name: "Dark Rider Actions",
    midi: {item: [{pass: "rollFinished", priority: 50, macro: useSteedAction}]}
});
registerItemMacros({
    identifier: phaseMacro, name: "Phase through Obstacles",
    midi: {item: [{pass: "rollFinished", priority: 50, macro: async ({workflow}) => {
        if (!workflow.aborted) await phaseMove(workflow);
    }}]},
    combat: [{pass: "turnEnd", priority: 50, macro: ({trigger}) => phaseEnd(trigger.token)}]
});

export function registerDarkRider() {
    let module = game.modules.get(moduleId);
    module.api = {...module.api, darkRider: {afterAction, phaseMove, phaseEnd}};
    Hooks.on("updateActor", (actor, change, _options, userId) => {
        if (change.system?.attributes?.hp?.value != null && actor.system.attributes.hp?.value <= 0) return actorFell(actor, userId);
    });
    Hooks.on("createActiveEffect", (effect, _options, userId) => {
        if (effect.parent.documentName === "Actor" &&
            ["incapacitated", "dead", "unconscious", "stunned", "paralyzed", "petrified"].some(status => effect.statuses.has(status))) {
            return actorFell(effect.parent, userId);
        }
    });
    Hooks.on("Rideable.Mount", (rider, steed) => {
        if (primary() && rider.object && mountData(steed.object) && !controlledRider(rider.object, steed.object)) {
            return game.Rideable.UnMount([rider]);
        }
    });
}
