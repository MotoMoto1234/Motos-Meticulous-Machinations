import {utility} from "./activity.mjs?mmm=e2c636f045d744196ea5";
import {claim, timedEffect} from "./effect.mjs?mmm=e2c636f045d744196ea5";
import {takeDrinker} from "./recipient.mjs?mmm=e2c636f045d744196ea5";

export let moduleId = "motos-meticulous-machinations";
export let identifier = item => item?.flags?.["chris-premades"]?.info?.identifier;
export let wearing = item => item?.system?.equipped &&
    (item.system.attunement !== "required" || item.system.attuned);

export async function grantConsumableAction(actor, item, feature, effectChanges = {}) {
    let template = item.effects.contents[0].toObject();
    delete template._id;
    template.origin = item.uuid;
    foundry.utils.mergeObject(template, effectChanges);
    let effect = await chrisPremades.utils.effectUtils.createEffect(actor, template);
    if (!effect) return;
    await attachGrantedItem(actor, feature, effect);
    return effect;
}

export async function attachGrantedItem(actor, feature, effect) {
    (feature.flags ??= {})[moduleId] ??= {};
    feature.flags[moduleId].grantEffect = effect.uuid;
    try {
        let items = await chrisPremades.utils.itemUtils.createItems(actor, [feature], {parentEntity: effect});
        return items[0];
    } catch (error) {
        await chrisPremades.utils.genericUtils.remove(effect);
        throw error;
    }
}

export function grantFeature(effect, activities, macros, name) {
    if (!effect) return;
    return attachGrantedItem(effect.parent, {
        type: "feat", name: name ?? effect.name, img: effect.img,
        system: {activities: Object.fromEntries(activities.map(activity => [activity._id, activity]))},
        flags: {"chris-premades": {macros}}
    }, effect);
}

export async function grantDrinkerAction({workflow}) {
    let actor = takeDrinker(workflow);
    if (!actor) return;
    let feature = foundry.utils.deepClone(workflow.item.flags[moduleId].grantedAction);
    await grantConsumableAction(actor, workflow.item, feature);
}

export async function spendOne(item) {
    let quantity = item.system.quantity ?? 1;
    if (quantity > 1) await chrisPremades.utils.genericUtils.update(item, {"system.quantity": quantity - 1});
    else await chrisPremades.utils.genericUtils.remove(item);
}

export function selectAttunementItem(actor, item, recipient, attune, selectDocument) {
    let eligible = recipient.items.filter(gear =>
        attune ? Number(gear.system.attunement) > 0 && !gear.system.attuned : gear.system.attuned
    );
    return selectDocument(actor, item, "Choose the affected item.", eligible);
}

export function setItemAttuned(item, attuned) {
    return chrisPremades.utils.genericUtils.update(item, {"system.attuned": attuned});
}

async function grantedParent(workflow) {
    let uuid = workflow.item.flags[moduleId]?.grantEffect;
    let effect = uuid && await fromUuid(uuid);
    if (!workflow.aborted && effect?.active && effect.parent.uuid === workflow.actor.uuid) return effect;
}

export async function checkGrantedAction({workflow}) {
    if (await grantedParent(workflow)) return;
    ui.notifications.warn("This benefit has expired.");
    return true;
}

let ending = new WeakSet();

export async function endGrantedAction({workflow}) {
    let effect = await grantedParent(workflow);
    if (!effect || ending.has(effect)) return;
    ending.add(effect);
    try {
        await chrisPremades.utils.genericUtils.remove(effect);
    } finally {
        ending.delete(effect);
    }
}

export async function grantAction(actor, item, parent, name, activity, identifier) {
    let id = foundry.utils.randomID();
    let data = {...utility(id, name), activation: {type: "action", value: 1, override: true}, ...activity};
    let feature = {name, img: item.img, type: "feat", system: {activities: {[id]: data}}};
    if (identifier) feature.flags = {"chris-premades": {macros: {midi: {item: [identifier]}}}};
    return attachGrantedItem(actor, feature, parent);
}

export async function makeFeature(actor, item, seconds, name, kind, activity, identifier) {
    let parent = await timedEffect(actor, item, item.name, seconds, {flags: {uncommonKind: kind}});
    if (parent) await grantAction(actor, item, parent, name, activity, identifier);
    return parent;
}

export function grantedAction(use) {
    return async ({workflow}) => {
        let parent = await grantedParent(workflow);
        if (parent && claim(workflow, parent.uuid)) await use(workflow, parent);
        return true;
    };
}

export function grantedActivity({check, finish, consume = false}) {
    async function before({workflow}) {
        let parent = await grantedParent(workflow);
        if (!parent) return true;
        return check?.(workflow, parent);
    }
    async function after({workflow}) {
        let parent = await grantedParent(workflow);
        if (!parent || !claim(workflow, parent.uuid)) return;
        await finish?.(workflow, parent);
        if (consume) await endGrantedAction({workflow});
    }
    return [
        {pass: "preItemRoll", priority: 50, macro: before},
        {pass: "rollFinished", priority: 50, macro: after}
    ];
}
