let moduleId = "motos-meticulous-machinations";

export function spellCurseEnabled(item) {
    let medkit = item?.flags?.["chris-premades"];
    return medkit?.customConfig?.some(field => field.value === "applyCurse") &&
        (medkit.config?.applyCurse === true || game.settings?.get(moduleId, "forceSpellCurses") === true);
}

export function applySpellCurse(item, data) {
    if (!spellCurseEnabled(item)) return;
    data.statuses = [...new Set([...(data.statuses ?? []), "cursed"])];
    data.flags ??= {};
    data.flags[moduleId] ??= {};
    data.flags[moduleId].spellCurse = item.flags["chris-premades"].info.identifier;
}

export async function reviewTemporaryHP({trigger: {entity: effect}}) {
    if (!game.user.isGM) return;
    let actor = effect.parent;
    let {dialogUtils} = chrisPremades.utils;
    let escape = foundry.utils.escapeHTML;
    while (actor.system.attributes.hp.temp > 0) {
        let amount = actor.system.attributes.hp.temp;
        let content = `<span class="mmm-potion-expiry">
            <img src="${escape(effect.img)}" alt="" width="48" height="48">
            <span><strong>${escape(actor.name)}</strong><br>Clear the current <b>${amount} temporary HP</b>?</span>
        </span>`;
        let answer = await dialogUtils.buttonDialog(effect.name + " ended", content, [
            ["Leave temporary HP", "leave"], ["Clear temporary HP", "clear"]
        ]);
        if (answer !== "clear") return;
        if (actor.system.attributes.hp.temp !== amount) continue;
        return actor.update({"system.attributes.hp.temp": 0});
    }
}

export async function suppressCondition(marker, status) {
    let actor = marker.parent;
    for (let effect of actor.effects) {
        let prior = effect.flags[moduleId]?.suppressedConditions?.[status];
        if (effect === marker || (!prior && (!effect.active || !effect.statuses.has(status)))) continue;
        let entry = prior ?? {owners: [], disabled: effect.disabled, isolated: effect.statuses.size === 1};
        if (entry.owners.includes(marker.uuid)) continue;
        let patch = {["flags." + moduleId + ".suppressedConditions." + status]: {...entry, owners: [...entry.owners, marker.uuid]}};
        if (!prior) {
            if (entry.isolated) patch.disabled = true;
            else patch.statuses = [...effect.statuses].filter(key => key !== status);
        }
        await chrisPremades.utils.genericUtils.update(effect, patch);
    }
}

export async function restoreCondition(marker, status) {
    for (let effect of marker.parent.effects) {
        let entry = effect.flags[moduleId]?.suppressedConditions?.[status];
        if (!entry?.owners.includes(marker.uuid)) continue;
        let owners = entry.owners.filter(id => id !== marker.uuid);
        let key = "flags." + moduleId + ".suppressedConditions.";
        let patch = owners.length ? {[key + status + ".owners"]: owners} : {[key + "-=" + status]: null};
        if (!owners.length) {
            if (entry.isolated) patch.disabled = entry.disabled;
            else patch.statuses = [...new Set([...effect.statuses, status])];
        }
        await chrisPremades.utils.genericUtils.update(effect, patch);
    }
}

export let change = (key, value, mode = 5) => ({key, value: String(value), mode, priority: 20});

export async function dispelLowLevelSpellEffects(actor, item, choose) {
    for (let e of actor.effects.filter((e) => !e.disabled && !e.transfer && e.origin)) {
        let origin = await fromUuid(e.origin);
        let source = origin?.documentName === "Item" ? origin : origin?.item;
        let level =
            e.flags?.dnd5e?.spellLevel ??
            e.flags?.["midi-qol"]?.castData?.castLevel ??
            e.flags?.["chris-premades"]?.castData?.castLevel;
        if (source?.type !== "spell" || source.system.level > 3) continue;
        if (level == null && source.system.level > 0) {
            let answer = await choose(actor, item.name, "Was " + e.name + " cast at level 3 or lower?", [
                ["End effect", "yes"],
                ["Keep effect", "no"]
            ]);
            if (answer !== "yes") continue;
        } else if (Number(level) > 3) continue;
        if (actor.effects.has(e.id)) await chrisPremades.utils.genericUtils.remove(e);
    }
}

export let state = doc => doc?.flags?.[moduleId] ?? {};

export function maximizesHitDice(actor) {
    return actor.effects.some(effect => {
        if (!effect.active || !state(effect).maximizeHitDice) return false;
        let {startTime, seconds} = effect.duration;
        return startTime == null || seconds == null || game.time.worldTime < startTime + seconds;
    });
}

export function findItemEffect(actor, key) {
    return actor?.effects.find(effect => !effect.disabled && effect.flags?.[moduleId]?.[key]);
}

export function createItemEffect(actor, item, {name = item.name, seconds, changes = [], flags, macros, expires, statuses}) {
    let data = {
        name, img: item.img, origin: item.uuid, transfer: false,
        duration: seconds ? {seconds} : {}, changes, flags: {}
    };
    if (statuses) data.statuses = statuses;
    if (expires) data.flags.dae = {stackable: "noneName", specialDuration: expires};
    if (flags) data.flags[moduleId] = flags;
    if (macros) data.flags["chris-premades"] = {macros};
    return chrisPremades.utils.effectUtils.createEffect(actor, data, {animate: false});
}

export let mark = effect => state(effect).commonEffect ?? {};
export let update = (doc, changes) => chrisPremades.utils.genericUtils.update(doc, changes);
export let remove = doc => chrisPremades.utils.genericUtils.remove(doc);

export function effect(actor, item, name, seconds, changes = [], flags = {}, expires = []) {
    return chrisPremades.utils.effectUtils.createEffect(actor, {
        name, img: item.img, origin: item.uuid, transfer: false, duration: {seconds}, changes,
        flags: {[moduleId]: {commonEffect: flags}, dae: {stackable: "noneName", specialDuration: expires}}
    }, {animate: false});
}

export async function applyPreparedEffect(workflow, use, macros) {
    if (!use.seconds) return;
    let template = workflow.item.effects.contents[0].toObject();
    delete template._id;
    template.origin = workflow.item.uuid;
    if (use.label) template.name = workflow.item.name + " · " + use.label;
    template.duration.seconds = use.seconds;
    template.changes = use.changes;
    (template.flags[moduleId] ??= {}).commonEffect = use.flags;
    if (use.expires) template.flags.dae.specialDuration = use.expires;
    return chrisPremades.utils.effectUtils.createEffect(use.actor, template, {animate: false, macros});
}

let claims = new WeakMap();

export function claim(workflow, key) {
    let used = claims.get(workflow);
    if (!used) {
        used = new Set();
        claims.set(workflow, used);
    }
    if (used.has(key)) return false;
    used.add(key);
    return true;
}

export let kind = (actor, id) =>
    actor?.effects.find(
        (e) =>
            !e.disabled && !e.isSuppressed && (state(e).commonEffect?.kind === id || state(e).uncommonKind === id)
    );

export function active(e, actor) {
    return e?.parent === actor && actor.effects.has(e.id) && !e.disabled && !e.isSuppressed;
}

export async function cure(actor, statuses) {
    for (let status of statuses) {
        for (let e of actor.effects.filter((e) => !e.disabled && e.statuses.has(status))) {
            if (e.statuses.size === 1 && !e.transfer && !e.changes?.length) await remove(e);
            else await update(e, {statuses: [...e.statuses].filter((s) => s !== status)});
        }
    }
}

export let speedKeys = ["walk", "fly", "climb", "swim", "burrow"];

export let resist = (t) => change("system.traits.dr.value", t, 2);

export let targetType = (a) => chrisPremades.utils.actorUtils.typeOrRace(a);

export async function tempHP(actor, value) {
    if (value > actor.system.attributes.hp.temp) await update(actor, {"system.attributes.hp.temp": value});
}

export function timedEffect(actor, item, name, seconds, opts = {}) {
    return createItemEffect(actor, item, {name, seconds, flags: {}, expires: [], ...opts});
}

export async function resumeSuppressed(effect) {
    let source = await fromUuid(state(effect).suppressed);
    if (source && state(source).suspension === effect.uuid)
        await update(source, {disabled: false, ["flags." + moduleId + ".-=suspension"]: null});
}

export async function suppressUntilRest(actor, item, source, macros) {
    let owner = await timedEffect(actor, item, source.name + " Suppressed", null, {
        flags: {suppressed: source.uuid, addictionSuppression: true},
        macros, expires: ["longRest"]
    });
    if (owner) await update(source, {disabled: true, ["flags." + moduleId + ".suspension"]: owner.uuid});
}

export function restoration(w, e, token, identifier) {
    return (
        token?.actor &&
        active(e, token.actor) &&
        !w.aborted &&
        w.targets.has(token) &&
        w.item.type === "spell" &&
        w.item.system.identifier === identifier &&
        claim(w, e.uuid)
    );
}

export async function restoreAddiction({workflow: w, trigger: {entity: e, token}}) {
    if (!restoration(w, e, token, "greater-restoration")) return;
    if (state(e).addictionSuppression) {
        let source = await fromUuid(state(e).suppressed);
        if (source?.parent === token.actor && state(source).suspension === e.uuid) await remove(source);
    }
    await remove(e);
}
