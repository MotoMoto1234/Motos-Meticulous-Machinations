import {registerItemMacros} from "../../../items/shared/register-item-macros.mjs?mmm=e2c636f045d744196ea5";
import {updateChanged, withLock} from "../../shared/permanent-companions.mjs?mmm=e2c636f045d744196ea5";
import {pair, level, state, living, identifier, nearby, warn, owner, choose, panel, use, spend, preflight, animate} from "./primal-spirit.mjs?mmm=e2c636f045d744196ea5";

let mark = doc => doc?.flags?.world?.skinrider;
let trance = actor => actor?.effects?.find(effect => mark(effect)?.beast && !actor.isToken);
let proxyId = actor => actor?.isToken && mark(actor.token)?.effect;
let used = new WeakSet();

Hooks.on("midi-qol.preTargetingV2", async ({workflow, usage}) => {
    if (workflow.item?.type !== "spell" || !workflow.activity.consumption.spellSlot) return;
    let linked = workflow.item.system.linkedActivity;
    if (identifier(linked?.item) !== "kinToBeasts") return;
    let actor = workflow.actor;
    let free = linked.uses.value > 0;
    let choices = free ? [["Free cast · Recharges on a Short Rest", "free"]] : [];
    for (let [key, slot] of Object.entries(actor.system.spells)) {
        if (!(slot.value > 0) || !(slot.level >= 1) || !/^(spell[1-9]|pact)$/.test(key)) continue;
        choices.push([(key === "pact" ? "Pact" : "Spell") + " slot · Level " + slot.level + " (" + slot.value + " left)", key]);
    }
    if (!choices.length) {
        warn("No free cast or appropriate spell slot remains.");
        return false;
    }
    let selected = choices.length === 1 && free ? "free" : await choose(actor, "Kin to Beasts",
        "Choose how to cast this spell with Constitution.", choices);
    if (!choices.some(([, key]) => key === selected)) return false;
    if (selected === "free") return;
    let slot = actor.system.spells[selected];
    if (!(slot.value > 0)) return false;
    usage.mmmKinSlot = selected;
    usage.spell = {...usage.spell, slot: selected};
    usage.scaling = slot.level - workflow.item.system.level;
});

Hooks.on("dnd5e.preUseActivity", (activity, config) => {
    if (!config.mmmKinSlot || identifier(activity.item.system.linkedActivity?.item) !== "kinToBeasts") return;
    let slot = activity.actor.system.spells[config.mmmKinSlot];
    if (!slot?.value) return false;
    delete config.cause;
    config.spell = {...config.spell, slot: config.mmmKinSlot};
    config.scaling = slot.level - activity.item.system.level;
    config.hasConsumption = true;
    config.consume = {...config.consume, spellSlot: true};
});

function friend(actor, target) {
    if (target.system.details?.type?.value !== "beast") return false;
    return target.effects.some(effect => {
        if (effect.disabled || !chrisPremades.utils.effectUtils.getConditions(effect).has("charmed")) return false;
        let item = chrisPremades.utils.effectUtils.getOriginItemSync(effect);
        return item?.actor?.uuid === actor.uuid && (identifier(item) === "animalFriendship" ||
            item.system.identifier === "animal-friendship" || item.name === "Animal Friendship");
    });
}

export function beastDelta(actor, beast, effectId) {
    let {attributes, abilities} = beast.system;
    let hp = attributes.hp, hd = attributes.hd;
    let items = Object.values(actor.classes).map(cls => {
        let data = cls.toObject();
        let main = cls === actor.classes.barbarian;
        data.system.hd.additional = String((main ? hd.max : 0) - cls.system.levels);
        data.system.hd.spent = main ? hd.spent : 0;
        if (main) data.system.hd.denomination = "d" + hd.denomination;
        return data;
    });
    let movement = {...beast._source.system.attributes.movement};
    for (let mode of ["walk", "fly", "burrow", "climb", "swim"]) movement[mode] = String(attributes.movement[mode] || 0);
    let senses = {...beast._source.system.attributes.senses};
    for (let sense of ["blindsight", "darkvision", "tremorsense", "truesight"]) senses[sense] = attributes.senses[sense] ?? 0;
    return {items, effects: [{_id: effectId, _tombstone: true}], img: beast.img,
        system: {abilities: Object.fromEntries(["str", "dex", "con"].map(key => [key, {value: abilities[key].value}])),
            attributes: {movement, senses, hp: {value: hp.value, max: hp.effectiveMax ?? hp.max, temp: hp.temp ?? 0, tempmax: 0}}}};
}

async function enter(actor, token, item) {
    if (!token?.document.actorLink || !living(actor) || level(actor) < 10 || trance(actor) || !item.system.uses.value)
        return warn("Enter from the linked Barbarian token with an available use of Skinrider’s Trance.");
    let hours = Math.floor(level(actor) / 2) + actor.system.abilities.con.mod;
    if (hours <= 0 || !game.users.activeGM) return warn("A positive trance duration and an active GM are required.");
    let {spirit} = await pair(actor);
    let scene = token.document.parent;
    let valid = target => target.actor && target !== token && !target.document.hidden && !mark(target.document) &&
        scene === canvas.scene && scene.tokens.has(target.id) && living(target.actor) && nearby(token, target, 60) &&
        ((target.actor === spirit && state(spirit).active) || friend(actor, target.actor));
    let candidates = canvas.tokens.placeables.filter(valid);
    if (!candidates.length) return warn("No living companion or Beast charmed by your Animal Friendship within 60 feet.");
    let {dialogUtils, genericUtils, effectUtils} = chrisPremades.utils;
    let result = await dialogUtils.selectTargetDialog(item.name, panel("Borrowed senses",
        `Choose a Beast for up to ${hours} hours. Your body remains behind, unable to move or react. Use Exit Trance to return, including if you change planes.`),
        candidates, {displayDistance: false, skipDeadAndUnconscious: false, userId: owner(actor)});
    let target = result?.[0];
    if (!target || !valid(target) || trance(actor) || !living(actor) || actor.items.get(item.id) !== item ||
        (target.actor === spirit && (await pair(actor)).spirit !== spirit)) return;
    let original = target.document;
    let id = foundry.utils.randomID();
    let proxy = foundry.utils.randomID();
    let data = original.toObject();
    let body = {beast: original.uuid, proxy: scene.uuid + ".Token." + proxy, body: token.document.uuid};
    let projection = {_id: proxy, actorId: actor.id, actorLink: false, name: original.name, hidden: false,
        x: data.x, y: data.y, elevation: data.elevation, width: data.width, height: data.height,
        texture: data.texture, rotation: data.rotation, disposition: token.document.disposition,
        sight: {...data.sight, enabled: true}, detectionModes: data.detectionModes, bar1: {attribute: "attributes.hp"},
        flags: {world: {skinrider: {effect: id, beast: original.uuid}}},
        delta: {_id: proxy, ...beastDelta(actor, target.actor, id)}};
    await spend(item, async () => {
        let created, effect;
        try {
            [created] = await genericUtils.createEmbeddedDocuments(scene, "Token", [projection], {keepId: true});
            if (created?.id !== proxy) throw new Error("Could not create the possession token.");
            await genericUtils.updateEmbeddedDocuments(scene, "Token", [{_id: original.id, hidden: true, "flags.world.skinrider": {effect: id, proxy: created.uuid}}]);
            effect = await effectUtils.createEffect(actor, {
                _id: id, origin: item.uuid, name: item.name, img: item.img, duration: {seconds: hours * 3600},
                statuses: ["blinded", "deafened"], flags: {world: {skinrider: body}},
                changes: ["system.attributes.movement.walk", "system.attributes.movement.swim", "system.attributes.movement.fly",
                    "system.attributes.movement.burrow", "system.attributes.movement.climb", "flags.midi-qol.actions.reactionsMax"]
                    .map(key => ({key, value: "0", mode: 5, priority: 100}))
            }, {keepId: true, animate: false, rules: "modern", macros: [{type: "effect", macros: ["mmmTranceBody"]}]});
            if (effect?.id !== id) throw new Error("Could not establish the trance.");
        } catch (error) {
            if (effect) await genericUtils.remove(effect);
            if (created) await genericUtils.deleteEmbeddedDocuments(scene, "Token", [created.id]);
            if (mark(original)?.effect === id) await genericUtils.updateEmbeddedDocuments(scene, "Token",
                [{_id: original.id, hidden: false, "flags.world.-=skinrider": null}]);
            throw error;
        }
    });
    let controlled = scene.tokens.get(proxy)?.object;
    controlled?.control({releaseOthers: true});
    void animate(item, controlled);
}

async function returnBeast(effect, deleted) {
    let data = mark(effect);
    if (!data || !game.users.activeGM?.isSelf) return;
    let beast = await fromUuid(data.beast);
    let proxy = deleted ?? await fromUuid(data.proxy);
    let {genericUtils} = chrisPremades.utils;
    let valid = proxy && mark(proxy)?.effect === effect.id && proxy.actorId === effect.parent.id && !proxy.actorLink;
    if (beast && mark(beast)?.effect === effect.id && mark(beast).proxy === data.proxy) {
        let vanished = state(beast.actor).role === "spirit" && !state(beast.actor).active;
        let update = {_id: beast.id, hidden: vanished, "flags.world.-=skinrider": null};
        if (valid && beast.parent === proxy.parent) {
            Object.assign(update, {x: proxy.x, y: proxy.y, elevation: proxy.elevation, rotation: proxy.rotation});
            if (proxy.actor && beast.actor?.system.attributes.hp.value > 0) await copyHealth(proxy.actor, beast.actor);
        }
        await genericUtils.updateEmbeddedDocuments(beast.parent, "Token", [update]);
    }
    if (valid && !deleted) await genericUtils.deleteEmbeddedDocuments(proxy.parent, "Token", [proxy.id]);
}

function copyHealth(actor, beast) {
    return updateChanged(beast, {"system.attributes.hp.value": actor.system.attributes.hp.value,
        "system.attributes.hp.temp": actor.system.attributes.hp.temp ?? 0,
        "system.attributes.hd.spent": actor.classes.barbarian.system.hd.spent});
}

async function exit(actor) {
    let body = actor.isToken ? actor.token.baseActor : actor;
    let effect = trance(body);
    if (effect) await chrisPremades.utils.genericUtils.remove(effect);
}

Hooks.on("preMoveToken", doc => {
    if (doc.actorLink && trance(doc.actor) && !game.user.isGM) return false;
});

Hooks.on("deleteToken", async doc => {
    if (!game.users.activeGM?.isSelf || !mark(doc)) return;
    let proxy = mark(doc).proxy ? await fromUuid(mark(doc).proxy) : doc;
    let effect = proxy?.baseActor?.effects.get(mark(doc).effect);
    if (!effect || mark(effect)?.proxy !== proxy.uuid) return;
    if (proxy === doc) await returnBeast(effect, doc);
    await effect.delete();
});

Hooks.on("updateActor", async (actor, delta) => {
    let hp = delta.system?.attributes?.hp;
    if (!hp && !delta.system?.spells) return;
    let id = proxyId(actor);
    if (!id) {
        if (hp?.value !== 0 || actor.system.details?.type?.value !== "beast" || !game.users.activeGM?.isSelf) return;
        for (let token of actor.isToken ? [actor.token] : actor.getDependentTokens({linked: true})) {
            if (!mark(token)?.proxy) continue;
            let proxy = await fromUuid(mark(token).proxy);
            let effect = proxy?.baseActor?.effects.get(mark(token).effect);
            if (effect && mark(effect)?.beast === token.uuid) await effect.delete();
        }
        return;
    }
    if (!game.users.activeGM?.isSelf) return;
    let body = actor.token.baseActor;
    let effect = body.effects.get(id);
    if (mark(effect)?.proxy !== actor.token.uuid) return;
    if (delta.system?.spells) {
        let patch = {};
        for (let [key, slot] of Object.entries(delta.system.spells)) if (typeof slot.value === "number")
            patch["system.spells." + key + ".value"] = slot.value;
        await updateChanged(body, patch);
    }
    if (!hp) return;
    let beast = await fromUuid(mark(effect).beast);
    if (actor.system.attributes.hp.value > 0 && mark(beast)?.effect === effect.id) await copyHealth(actor, beast.actor);
    if (!beast || actor.system.attributes.hp.value <= 0) await effect.delete();
});

Hooks.on("updateItem", async (item, delta) => {
    if (!game.users.activeGM?.isSelf || !proxyId(item.actor)) return;
    let body = item.actor.token.baseActor;
    if (mark(body.effects.get(proxyId(item.actor)))?.proxy !== item.actor.token.uuid) return;
    let original = body.items.get(item.id);
    if (!original) return;
    let patch = {};
    if (delta.system?.uses?.spent !== undefined) patch["system.uses.spent"] = item.system.uses.spent;
    if (delta.system?.quantity !== undefined) patch["system.quantity"] = item.system.quantity;
    for (let [id, row] of Object.entries(delta.system?.activities ?? {})) if (row.uses?.spent !== undefined)
        patch["system.activities." + id + ".uses.spent"] = row.uses.spent;
    await updateChanged(original, patch);
});

async function gift({workflow}) {
    if (workflow.aborted || used.has(workflow)) return;
    used.add(workflow);
    let actor = workflow.actor;
    if (workflow.activity.id === "primalTranceExit") return exit(actor);
    if (workflow.activity.id !== "utilitySkTrclNe0") return use({workflow});
    if (!actor.isToken) return withLock(actor.uuid, () => enter(actor, workflow.token, actor.items.get(workflow.item.id)));
}

registerItemMacros({identifier: "mmmPrimalGift", name: "Path of the Primal Spirit",
    midi: {item: [preflight, {pass: "rollFinished", priority: 50, macro: gift}]}});
registerItemMacros({identifier: "mmmTranceBody", name: "Skinrider’s Trance",
    effect: [{pass: "deleted", priority: 50, macro: ({trigger}) => returnBeast(trigger.entity)}]});
