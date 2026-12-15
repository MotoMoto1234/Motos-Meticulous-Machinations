import {aimInScene, sceneFeet} from "../../lib/utilities/distance.mjs?mmm=809d70322e7e450942f5";
import {registerMedkitRule} from "../../lib/utilities/medkit.mjs?mmm=809d70322e7e450942f5";

let locks = new Set();

export async function withLock(uuid, work) {
    if (locks.has(uuid)) return;
    locks.add(uuid);
    try {
        return await work();
    } finally {
        locks.delete(uuid);
    }
}

export function itemBy(actor, identifier) {
    if (actor) return chrisPremades.utils.itemUtils.getItemByIdentifier(actor, identifier);
}

export async function bondedPair(actor, state, ownerKey, companionKey) {
    if (!actor) return {};
    let ownerId = ownerKey + "Uuid";
    let companionId = companionKey + "Uuid";
    let isCompanion = state(actor).role === companionKey;
    let id = state(actor)[isCompanion ? ownerId : companionId];
    if (!id) return {};
    let other = await fromUuid(id);
    if (!other || state(other)[isCompanion ? companionId : ownerId] !== actor.uuid) return {};
    return {[ownerKey]: isCompanion ? other : actor, [companionKey]: isCompanion ? actor : other};
}

export async function linkCompanion(owner, companion, changes) {
    changes["prototypeToken.actorLink"] = true;
    let ownerLevel = CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER;
    for (let [id, permission] of Object.entries(owner.ownership)) {
        if (id === "default" || permission !== ownerLevel) continue;
        let user = game.users.get(id);
        if (!user || companion.testUserPermission(user, "OWNER")) continue;
        changes.ownership ??= {...companion.ownership};
        changes.ownership[id] = ownerLevel;
    }
    await updateChanged(companion, changes, Boolean(changes.ownership) && !game.user.isGM);
}

export function linkedTokens(actor, scene) {
    return actor.getDependentTokens({linked: true, scenes: scene});
}

export function localToken(actor, scene = canvas.scene) {
    if (actor && scene) return linkedTokens(actor, scene).find(token => !token.hidden)?.object;
}

export async function updateLinkedTokens(actor, patch) {
    let groups = new Map();
    for (let token of linkedTokens(actor)) {
        let changes = patch(token);
        if (!changes) continue;
        if (!groups.has(token.parent)) groups.set(token.parent, []);
        groups.get(token.parent).push({_id: token.id, ...changes});
    }
    for (let [scene, updates] of groups)
        await chrisPremades.utils.genericUtils.updateEmbeddedDocuments(scene, "Token", updates);
}

function unoccupied(token, companion, point, dimension) {
    let half = dimension * canvas.grid.size / 2;
    return !canvas.tokens.placeables.some(other => other.actor?.uuid !== companion.uuid &&
        Math.abs(other.document.elevation - token.document.elevation) < 0.01 &&
        point.x - half < other.x + other.w && point.x + half > other.x &&
        point.y - half < other.y + other.h && point.y + half > other.y);
}

export async function pickCompanionSpace(token, companion, dimension, maxRange, label) {
    let scene = token.document.parent;
    if (scene !== canvas.scene) return;
    let {x, y, elevation} = token.document;
    let point = await aimInScene({
        token, maxRange: sceneFeet(scene, maxRange), drawBoundries: true,
        crosshairsConfig: {size: dimension, icon: companion.img, label},
        validityFunctions: [position => unoccupied(token, companion, position, dimension)]
    });
    if (!point?.valid || point.cancelled) return;
    return {token, companion, dimension, point, scene, x, y, elevation};
}

export function confirmSpace({token, companion, dimension, point, scene, x, y, elevation}) {
    if (scene !== canvas.scene || !scene.tokens.has(token.id) || token.document.x !== x ||
        token.document.y !== y || token.document.elevation !== elevation || !unoccupied(token, companion, point, dimension)) {
        ui.notifications.warn("The scene, origin or destination changed. Choose a new space.");
        return;
    }
    let tokens = linkedTokens(companion, scene);
    if (tokens.length > 1) {
        ui.notifications.warn("Keep one linked token for " + companion.name + " on this scene.");
        return;
    }
    let half = dimension * canvas.grid.size / 2;
    let position = {x: point.x - half, y: point.y - half, elevation};
    let data = {actorLink: true, hidden: false, disposition: token.document.disposition};
    return {scene, companion, existing: tokens[0], position, data};
}

export async function placeCompanion({scene, companion, existing, position, data}, size = {}) {
    let {genericUtils} = chrisPremades.utils;
    if (existing) {
        let movement = {[existing.id]: {waypoints: [{...position, action: "displace"}], autoRotate: false}};
        await genericUtils.updateEmbeddedDocuments(scene, "Token", [{_id: existing.id, ...data, ...size}], {movement});
        return existing;
    }
    let doc = (await companion.getTokenDocument({...data, ...size, ...position})).toObject();
    delete doc._id;
    let [created] = await genericUtils.createEmbeddedDocuments(scene, "Token", [doc]);
    return created;
}

export async function setDefeated(actor, defeated) {
    let tokens = new Set(linkedTokens(actor));
    if (!tokens.size) return;
    for (let combat of game.combats) {
        let updates = combat.combatants.filter(entry => Boolean(entry.defeated) !== defeated && tokens.has(entry.token))
            .map(entry => ({_id: entry.id, defeated}));
        if (updates.length) await chrisPremades.utils.genericUtils.updateEmbeddedDocuments(combat, "Combatant", updates);
    }
}

export function changedFields(document, changes) {
    let diff = {};
    for (let [path, value] of Object.entries(changes)) {
        let previous = foundry.utils.getProperty(document._source, path);
        if (previous === value || (value && typeof value === "object" && JSON.stringify(previous) === JSON.stringify(value))) continue;
        diff[path] = value;
    }
    return diff;
}

export async function updateChanged(document, changes, forceGM = false) {
    let diff = changedFields(document, changes);
    if (Object.keys(diff).length) await chrisPremades.utils.genericUtils.update(document, diff, {}, forceGM);
}

let harmful = new Set(["dead", "bleeding-out", "stable", "unconscious", "poisoned", "prone", "restrained",
    "charmed", "frightened", "blinded", "deafened", "grappled", "incapacitated", "paralyzed", "petrified", "stunned", "exhaustion"]);

export async function reviewEffects(actor, effects, {title, content, extra = [], terminal, conditions, exhaustion = "Exhaustion"}) {
    let preselected = {};
    for (let effect of effects) {
        let statuses = conditions ? conditions(effect) : effect.statuses;
        if (!terminal?.(effect) && !Array.from(statuses).some(id => harmful.has(id) || extra.includes(id)) &&
            !/^(bleeding out|stable|dead)$/i.test(effect.name)) continue;
        preselected[effect.id] = true;
        let uuid = effect.flags.dnd5e?.dependentOn ?? effect.flags["chris-premades"]?.parentEntityUuid;
        if (!uuid) continue;
        let parent = actor.effects.get(uuid) ?? await fromUuid(uuid);
        if (parent?.documentName !== "ActiveEffect" || parent.parent?.uuid !== actor.uuid ||
            parent.statuses.has("concentrating") || /concentrat/i.test(parent.name)) continue;
        if (!effects.some(entry => entry.id === parent.id)) effects.push(parent);
        preselected[parent.id] = true;
    }
    let rows = effects.map(effect => ({id: effect.id, effect, document: {
        name: effect.name + (effect.parent?.documentName === "Item" ? ` [on ${effect.parent.name}]` : ""),
        texture: {src: effect.img}
    }}));
    if (actor.system.attributes.exhaustion > 0) {
        rows.push({id: "exhaustion", document: {name: exhaustion, texture: {src: "icons/svg/downgrade.svg"}}});
        preselected.exhaustion = true;
    }
    if (!rows.length) return [];
    let {socketUtils, dialogUtils} = chrisPremades.utils;
    let userId = game.users.activeGM?.id ?? socketUtils.gmID();
    if (!game.users.get(userId)?.active) {
        ui.notifications.warn("An active GM is needed to review the companion’s effects.");
        return;
    }
    let selection = await dialogUtils.selectTargetDialog(title, content, rows,
        {type: "multiple", skipDeadAndUnconscious: false, displayDistance: false, preselected, userId});
    if (selection) return selection[0] ?? [];
}

export function copyCompanionOptions(item, flags) {
    let previous = item.flags["chris-premades"]?.config;
    for (let key of Object.keys(flags.config ?? {})) {
        if (typeof previous?.[key] === typeof flags.config[key]) flags.config[key] = previous[key];
    }
}

export function keepCompanionOptions(...identifiers) {
    for (let identifier of identifiers) registerMedkitRule(identifier, [], (item, changes) => {
        copyCompanionOptions(item, changes.flags["chris-premades"]);
    });
}
