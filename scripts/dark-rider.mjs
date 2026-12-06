import {ask, buttons, promptSession} from "./prompts.mjs";
import {activityIds, animate, castellan, damage, draugrDie, escape, feature, graveLord, inRange,
    moduleId, offer, panel, pool, powerSave, tell, useResource, utils} from "./barrow-guard.mjs";

const cpr = "chris-premades";
const summonId = "barrowGuardDarkRider";
const phantomId = "saveTombCPCclNe0";
const phaseId = "BarrowPhase00001";
const warhorse = "Compendium.dnd5e.actors24.Actor.mmWarhorse000000";
let actionPack = "Compendium.chris-premades.CPRActions2024.Item.";
const actions = {dash: "Wetf6E6OMwGsOl1B", disengage: "6KqgeYtrxXpgdRRu", dodge: "cg9FBnpW2RuCilwZ"};
const spawnLocks = new Set();
const turnPhases = new Set();

const mountData = token => token?.document?.flags[moduleId]?.darkRider;
const primary = () => game.users.activeGM?.id === game.user.id;
const rideable = () => game.modules.get("Rideable")?.active && game.Rideable;
const riderIds = token => (rideable() ? token.document.flags.Rideable?.RidersFlag :
    token.document.flags[moduleId]?.manualDarkRiderPassengers) ?? [];
const controlledRider = (fighter, steed) => fighter.document.uuid === mountData(steed)?.summoner ||
    fighter.document.uuid === mountData(steed)?.passenger;
const anchorFor = actor => actor && utils().effectUtils.getEffectByIdentifier(actor, summonId);
const alive = actor => actor?.system.attributes.hp?.value > 0 && !MidiQOL.checkIncapacitated(actor, false, false);
const notify = reason => ui.notifications.warn(reason);

function findSteed(actor, scene) {
    return scene?.tokens.find(doc => doc.flags?.[moduleId]?.darkRider?.actorUuid === actor.uuid)?.object;
}

async function removeSummon(actor, tokenDoc) {
    const anchor = anchorFor(actor);
    if (anchor) return utils().genericUtils.remove(anchor);
    if (tokenDoc) return utils().genericUtils.remove(tokenDoc);
}

function macro(name, type, pass, method) {
    return {name, type, pass, priority: 50,
        macro: `await game.modules.get("${moduleId}")?.api?.darkRider?.${method};`};
}

async function actionData() {
    const entries = await Promise.all(Object.entries(actions).map(async ([kind, id]) => {
        const source = await fromUuid(actionPack + id);
        if (!source) throw new Error(`Could not locate CPR's 2024 ${kind} action.`);
        const action = source.toObject();
        delete action._id;
        action.flags[cpr].config = {...action.flags[cpr].config, playAnimation: false};
        action.flags[cpr].embeddedMacros = [macro("Dark Rider Upgrades", "midi-item", "rollFinished", `afterAction(workflow, "${kind}")`)];
        return action;
    }));
    entries.push({
        name: "Phase through Obstacles", type: "feat", img: "systems/dnd5e/icons/svg/items/feature.svg",
        system: {identifier: "barrow-guard-phase", activities: {
            [phaseId]: {_id: phaseId, name: "Phase through Obstacles", type: "utility", activation: {type: "special"},
                range: {units: "self"}, target: {affects: {type: "self"}, prompt: false},
                consumption: {spellSlot: false, targets: []}, roll: {prompt: false, visible: false}}
        }},
        flags: {[cpr]: {embeddedMacros: [
            macro("Phase through Obstacles", "midi-item", "rollFinished", "phaseMove(workflow)"),
            macro("Check for a Shunt", "combat", "turnEnd", "phaseEnd(trigger.token)")
        ]}}
    });
    return entries;
}

function choosePassenger(item, fighter, valid) {
    if (!feature(item.actor, graveLord)) return;
    const candidates = canvas.tokens.placeables.filter(token => token !== fighter && token.actor &&
        !token.document.hidden && utils().tokenUtils.canSee(fighter, token));
    if (!candidates.length) return;
    return offer(item.actor, "On a Pale Horse",
        "Choose one creature who may ride with you, or summon the steed for yourself.", [
            ...candidates.map(token => [token.name, token.document.uuid]), ["Ride Alone", "alone"]
        ], valid);
}

async function summon(workflow) {
    const {actor, item, token} = workflow;
    if (!token || !alive(actor) || spawnLocks.has(actor.uuid)) return;
    if (anchorFor(actor)) return notify("Dismiss your existing Dark Rider before summoning another.");
    const valid = () => !workflow.aborted && alive(actor) && !anchorFor(actor) && !!token.document.parent.tokens.get(token.id);
    spawnLocks.add(actor.uuid);
    let reserved = false;
    let steed;
    try {
        const [source, steedActions, choice] = await Promise.all([fromUuid(warhorse), actionData(), choosePassenger(item, token, valid)]);
        if (!source || !valid()) return;
        if (!await useResource(actor, "summon")) return notify("Dark Rider is expended. Rest or use Restore Dark Rider.");
        reserved = true;
        const traits = {dr: {value: ["bludgeoning", "piercing", "slashing"]}};
        const attributes = {movement: {ignoredDifficultTerrain: feature(actor, castellan) ? ["all"] : []}};
        const passenger = token.document.parent.tokens.find(doc => doc.uuid === choice)?.uuid ?? null;
        const data = {summoner: token.document.uuid, actorUuid: actor.uuid, itemUuid: item.uuid, passenger};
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
        const stockItems = steed.actor.items.map(item => item.id);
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
    const {actor, token} = workflow;
    const steed = findSteed(actor, token?.document.parent);
    if (!steed || !alive(steed.actor)) return notify("Your Draugr Steed must be on this scene.");
    const [target] = workflow.targets ?? [];
    const rider = target && target !== token ? target : token;
    if (!controlledRider(rider, steed)) return notify("Only you and the passenger chosen at summoning may ride this steed.");
    const riders = riderIds(steed);
    const dismount = riders.includes(rider.id);
    if (!dismount && (!alive(rider.actor) || !inRange(rider, steed, 5, true) ||
        utils().actorUtils.getSize(rider.actor) >= utils().actorUtils.getSize(steed.actor))) {
        return notify("The rider must be within 5 feet and at least one size smaller than the steed.");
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
    const {actor, activity} = workflow;
    if (activity.id === activityIds.summon) return summon(workflow);
    if (activity.id === activityIds.mount) return mount(workflow);
    if (activity.id === activityIds.dismiss) return removeSummon(actor);
}

function movementPosition(steed, point, ignore = []) {
    const {document, w, h} = steed;
    const canvasBounds = canvas.dimensions.sceneRect;
    const position = document.getSnappedPosition({x: point.x - w / 2, y: point.y - h / 2});
    if (!canvasBounds.contains(position.x, position.y) || !canvasBounds.contains(position.x + w - 1, position.y + h - 1)) return;
    if (canvas.tokens.placeables.some(token => token !== steed && !ignore.includes(token.id) &&
        token.document.elevation === document.elevation && position.x < token.document.x + token.w &&
        position.x + w > token.document.x && position.y < token.document.y + token.h && position.y + h > token.document.y)) return;
    return position;
}

function feet(distance, scene) {
    const units = scene.grid.units.toLowerCase();
    return ["m", "meter", "meters", "metre", "metres"].includes(units) ? distance * 0.3048 : distance;
}

function turnStamp(token) {
    const combat = token.document.combatant?.combat;
    if (!combat?.started) return null;
    return combat.id + ":" + combat.round + ":" + combat.turn;
}

function mountedTokens(steed) {
    return riderIds(steed).map(id => steed.document.parent.tokens.get(id)?.object).filter(Boolean);
}

async function teleport(steed, position, riders) {
    const {document} = steed;
    const old = {x: document.x, y: document.y};
    const offsets = riders.map(token => ({token, x: token.document.x - old.x, y: token.document.y - old.y}));
    await document.move({...position, action: "displace", elevation: document.elevation},
        {constrainOptions: {ignoreWalls: true, ignoreCost: true}});
    if (old.x === document.x && old.y === document.y) return false;
    for (const {token, x, y} of offsets) {
        const doc = token.document;
        const dest = {x: document.x + x, y: document.y + y};
        if (doc.x !== dest.x || doc.y !== dest.y) {
            await utils().genericUtils.update(doc, dest, {animate: false, RidingMovement: true});
        }
    }
    return true;
}

function leavePassengersBehind(steed, passengers) {
    if (!passengers.length) return true;
    const ids = passengers.map(token => token.id);
    if (!rideable()) {
        return utils().genericUtils.setFlag(steed.document, moduleId, "manualDarkRiderPassengers",
            riderIds(steed).filter(id => !ids.includes(id))).then(() => true);
    }
    return new Promise(resolve => {
        const hook = Hooks.on("updateToken", doc => {
            if (doc.uuid === steed.document.uuid && ids.every(id => !riderIds(steed).includes(id))) finish(true);
        });
        const timer = setTimeout(() => finish(false), 3000);
        function finish(result) {
            Hooks.off("updateToken", hook);
            clearTimeout(timer);
            resolve(result);
        }
        game.Rideable.UnMount(passengers.map(token => token.document));
    });
}

async function phantomCharge(item, fighter, steed, valid) {
    const actor = item.actor;
    const capstone = feature(actor, castellan);
    if (!capstone) return;
    const scene = steed.document.parent;
    const ready = () => valid() && pool(actor)?.value > 0;
    if (!ready()) return;
    const session = promptSession(actor, ready);
    let feedback = "";
    let position;
    let carried;
    const choice = await buttons(session, "Phantom Charger", panel("Phantom Charger",
        "Spend one Draugr Die to teleport the steed up to 60 feet. You travel with it if mounted. Afterward, choose creatures within 10 feet for the necrotic burst."),
    [["Choose a Destination", "use"], ["Keep the Die", "decline"]]);
    if (choice !== "use") return;
    const stamp = turnStamp(steed);
    while (!position && ready() && turnStamp(steed) === stamp) {
        const point = await ask(session, {title: "Phantom Charger", content: panel("Choose the Landing", "Pick a visible, unoccupied space within 60 feet of the steed. " + feedback),
            point: {sceneId: scene.id, size: scene.grid.distance, icon: steed.document.texture.src, label: "Phantom Charger"}});
        if (!point || !ready() || turnStamp(steed) !== stamp) return;
        carried = mountedTokens(steed).filter(token => token.document.uuid === fighter.document.uuid);
        position = movementPosition(steed, point, carried.map(token => token.id));
        const center = position && steed.document.getCenterPoint(position);
        if (!center || canvas.grid.measurePath([steed.center, center]).distance > feet(60, scene) ||
            fighter.checkCollision(center, {origin: fighter.center, type: "sight", mode: "any"})) {
            position = undefined;
            feedback = "That space is blocked, occupied, or out of range.";
        }
    }
    if (!position || !ready() || !await useResource(actor, "phantom")) return;
    // A Grave Lord's passenger can ride the steed but does not receive this teleport.
    const passenger = mountedTokens(steed).filter(token => !carried.includes(token));
    if (!await leavePassengersBehind(steed, passenger)) {
        await useResource(actor, "refund");
        return notify("The passenger is still mounted. Phantom Charger did not spend a Draugr Die.");
    }
    if (!await teleport(steed, position, carried)) return useResource(actor, "refund");
    void animate(item, "riderAnimation", steed);
    const roll = await new Roll(draugrDie(actor)).evaluate();
    await roll.toMessage({speaker: ChatMessage.implementation.getSpeaker({token: steed.document}), flavor: "Phantom Charger: Draugr Die"});
    const neighbors = canvas.tokens.placeables.filter(token => token !== steed && token.actor &&
        !token.document.hidden && inRange(steed, token, 10, true));
    if (!neighbors.length) return;
    const picks = await ask({...session, valid}, {title: "Phantom Charger", content: panel("Choose the Creatures", "Selected creatures within 10 feet make a Constitution save against the necrotic burst."),
        inputs: [["checkbox", neighbors.map(token => ({name: token.id, label: token.name,
            options: {image: token.document.texture.src, isChecked: false}})), {displayAsRows: true}]], buttons: "okCancel"});
    const targets = neighbors.filter(token => picks?.buttons && picks[token.id] && inRange(steed, token, 10, true));
    if (targets.length && valid()) await powerSave(capstone, phantomId, targets, roll, "Phantom Charger");
}

async function afterAction(workflow, kind) {
    const steed = workflow.token;
    const data = mountData(steed);
    const fighter = data?.summoner && fromUuidSync(data.summoner)?.object;
    const item = data?.itemUuid && fromUuidSync(data.itemUuid);
    if (!item || !fighter || !steed) return;
    const stamp = turnStamp(steed);
    const valid = () => !workflow.aborted && alive(steed.actor) && !!steed.document.parent.tokens.get(steed.id) && turnStamp(steed) === stamp;
    if (!valid()) return;
    if (kind === "dash") {
        const ready = () => valid() && pool(fighter.actor)?.value > 0;
        const action = await (ready() && offer(fighter.actor, "Dark Rider Dash",
            "Spend a Draugr Die to increase the steed's movement for this Dash by five feet per point rolled?",
            [["Empower the Dash", "use"], ["Normal Dash", "decline"]], ready));
        const movement = steed.actor.system.attributes.movement.walk ?? 0;
        const scene = steed.document.parent;
        let bonus = 0;
        if (action === "use" && ready() && await useResource(fighter.actor, "dash")) {
            const roll = await new Roll(draugrDie(fighter.actor)).evaluate();
            bonus = roll.total * 5;
            const phasing = feature(fighter.actor, graveLord);
            if (phasing) {
                await utils().genericUtils.setFlag(steed.document, moduleId, "darkRiderPhase", {
                    stamp, budget: movement + feet(bonus, scene), used: 0
                });
            }
            await roll.toMessage({speaker: ChatMessage.implementation.getSpeaker({token: steed.document}),
                flavor: `Dark Rider Dash adds ${bonus} feet.${phasing ? " Use Phase through Obstacles for solid objects and creatures." : ""}`});
        }
        await tell("Dark Rider Dash", `This Dash grants <strong>${movement + feet(bonus, scene)} ${escape(scene.grid.units)}</strong> of additional movement.`, steed);
    }
    await phantomCharge(item, fighter, steed, valid);
}

async function phaseMove(workflow) {
    const steed = workflow.token;
    const data = mountData(steed);
    const fighter = data?.summoner && fromUuidSync(data.summoner)?.object;
    const phase = steed?.document.flags[moduleId]?.darkRiderPhase;
    if (!fighter || !phase || phase.stamp !== turnStamp(steed)) return notify("Empower this steed's Dash before phasing.");
    const scene = steed.document.parent;
    const valid = () => !!scene.tokens.get(steed.id) && phase.stamp === turnStamp(steed);
    const point = await ask(promptSession(fighter.actor, valid), {title: "Phase through Obstacles",
        content: panel("Through Solid Stone", "Choose the end of the movement segment. Phasing through an obstruction costs twice the distance moved."),
        point: {sceneId: scene.id, size: scene.grid.distance, icon: steed.document.texture.src, label: "Phase through Obstacles"}});
    if (!point || !valid()) return;
    const {document} = steed;
    const position = document.getSnappedPosition({x: point.x - steed.w / 2, y: point.y - steed.h / 2});
    const bounds = canvas.dimensions.sceneRect;
    if (!bounds.contains(position.x, position.y) || !bounds.contains(position.x + steed.w - 1, position.y + steed.h - 1)) return;
    const cost = 2 * canvas.grid.measurePath([steed.center, document.getCenterPoint(position)]).distance;
    const current = document.flags[moduleId]?.darkRiderPhase;
    if (!current || current.stamp !== phase.stamp || !(cost > 0 && cost + current.used <= current.budget)) {
        return notify("The steed does not have enough enhanced Dash movement left to phase that far.");
    }
    const old = {x: document.x, y: document.y};
    const manualRiders = !rideable() ? mountedTokens(steed) : [];
    await document.move({...position, elevation: document.elevation, action: "walk"},
        {constrainOptions: {ignoreWalls: true, ignoreCost: true}});
    if (old.x === document.x && old.y === document.y) return;
    for (const rider of manualRiders) {
        await utils().genericUtils.update(rider.document,
            {x: rider.document.x + document.x - old.x, y: rider.document.y + document.y - old.y}, {animate: false});
    }
    await utils().genericUtils.setFlag(document, moduleId, "darkRiderPhase", {...current, used: current.used + cost, moved: true});
    await tell("On a Pale Horse", `Phasing spends <strong>${cost} ${escape(scene.grid.units)}</strong> of Dash movement.`, steed);
    if (!phase.stamp) await phaseEnd(steed);
}

async function phaseEnd(steed) {
    const data = mountData(steed);
    const phase = steed?.document.flags[moduleId]?.darkRiderPhase;
    if (!data || !phase || phase.stamp && phase.stamp === turnStamp(steed) || turnPhases.has(steed.document.uuid)) return;
    const id = steed.document.uuid;
    turnPhases.add(id);
    try {
        await utils().genericUtils.setFlag(steed.document, moduleId, "darkRiderPhase", null);
        if (!phase.moved) return;
        const gm = game.users.activeGM;
        const item = fromUuidSync(data.itemUuid);
        const scene = steed.document.parent;
        const valid = () => !!scene.tokens.get(steed.id);
        if (!gm || !item || !valid()) return;
        const session = {...promptSession(steed.actor, valid), userId: gm.id};
        const answer = await buttons(session, "On a Pale Horse", panel("Caught in the Stone",
            "Did the Draugr Steed end its turn inside a solid object? If so, choose the nearest unoccupied space. The steed and all its riders take the same 1d10 Force roll."),
        [["Apply Force Damage and Shunt", "shunt"], ["End in Open Space", "open"]], {notice: true});
        if (answer !== "shunt" || !valid()) return;
        const riders = mountedTokens(steed);
        let position;
        while (!position && valid()) {
            const point = await ask(session, {title: "Shunt Draugr Steed", content: panel("Choose the Nearest Open Space",
                "Place the steed and its riders in the nearest unoccupied space."),
                point: {sceneId: scene.id, size: scene.grid.distance, icon: steed.document.texture.src, label: "Shunt Draugr Steed"}}, {notice: true});
            if (!point) break;
            position = movementPosition(steed, point, riders.map(token => token.id));
        }
        if (position && valid()) await teleport(steed, position, riders);
        const roll = await new Roll("1d10").evaluate();
        await roll.toMessage({speaker: ChatMessage.implementation.getSpeaker({token: steed.document}), flavor: "On a Pale Horse: Force damage"});
        await damage([steed, ...riders], roll.total, "force", item);
    } finally {
        turnPhases.delete(id);
    }
}

function actorFell(actor, userId) {
    if (!(game.users.activeGM ? primary() : userId === game.user.id)) return;
    const anchor = anchorFor(actor);
    if (anchor && !alive(actor)) return utils().genericUtils.remove(anchor);
    const doc = actor.token;
    const data = doc?.flags[moduleId]?.darkRider;
    if (data && actor.system.attributes.hp.value <= 0) return removeSummon(fromUuidSync(data.actorUuid), doc);
}

export function registerDarkRider() {
    const module = game.modules.get(moduleId);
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
