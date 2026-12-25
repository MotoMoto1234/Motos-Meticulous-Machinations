import {registerItemMacros} from "../../../items/shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {registerMedkitRule} from "../../../lib/utilities/medkit.mjs?mmm=4f20b322f76d35425579";
import {registerRequest, requestUser} from "../../../lib/utilities/user-requests.mjs?mmm=4f20b322f76d35425579";
import {ownsActor} from "../../../lib/utilities/spend-permissions.mjs?mmm=4f20b322f76d35425579";
import {moduleId} from "../metamagic-preferences.mjs?mmm=4f20b322f76d35425579";
import {browse, configure, createScroll} from "./scribing.mjs?mmm=4f20b322f76d35425579";
import {expireScrolls} from "./scroll-casting.mjs?mmm=4f20b322f76d35425579";

let identifier = "arcaneApocrypha";
let activityId = "utilityCrSSclNe0";
let opened = new WeakMap();
let queues = new WeakMap();
let prompted = new WeakSet();

function featureFor(actor, id) {
    let item = actor?.items.get(id);
    if (item?.type === "feat" && item.flags["chris-premades"]?.info?.identifier === identifier &&
        item.system.activities.has(activityId)) return item;
}

function available(feature, rest) {
    let actor = feature?.actor;
    return actor?.isOwner && featureFor(actor, feature.id) === feature && feature.system.uses.value === 1 &&
        (actor.getFlag(moduleId, "inscriptionRest") ?? "") === rest;
}

function resolve(sender, data) {
    if (typeof data?.actorUuid !== "string" || typeof data.id !== "string" || typeof data.rest !== "string") return;
    let actor = fromUuidSync(data.actorUuid, {strict: false});
    if (actor?.documentName !== "Actor" || actor.pack || !ownsActor(sender, actor)) return;
    return featureFor(actor, data.id);
}

async function commit(feature, data) {
    if (!available(feature, data.rest)) return;
    if (!queues.has(feature.actor)) queues.set(feature.actor, new foundry.utils.Semaphore(1));
    return queues.get(feature.actor).add(async () => {
        if (!available(feature, data.rest)) return;
        let {uuid, slot, key} = data;
        if (typeof uuid !== "string" || typeof slot !== "string" || typeof key !== "string") return;
        return createScroll(feature, uuid, {slot, key}, data.rest);
    });
}

registerRequest("scribeApocrypha", (sender, data) => {
    if (game.users.activeGM?.id !== game.user.id) return;
    let feature = resolve(sender, data);
    if (feature) return commit(feature, data);
});

async function select(feature, rest, automatic) {
    if (!available(feature, rest)) {
        if (!automatic) ui.notifications.warn("Arcane Apocrypha is unavailable until your next Long Rest.");
        return;
    }
    let actor = feature.actor;
    if (opened.get(actor) === rest) return;
    opened.set(actor, rest);
    try {
        if (automatic) {
            let result = await foundry.applications.api.DialogV2.wait({
                window: {title: "Arcane Apocrypha", icon: "fa-solid fa-feather-pointed"},
                classes: ["mmm-inscription"], modal: false, rejectClose: false, position: {width: 450},
                content: `<section class="mmm-scribe"><header><i class="fa-solid fa-scroll"></i>
                    <div><small>Long Rest · ${foundry.utils.escapeHTML(actor.name)}</small><h2>Arcane Apocrypha</h2></div></header>
                    <p>Inscribe a cantrip or a spell of level 1–5 for free. The scroll turns to ash when you finish your next Long Rest.</p>
                    <p>Choose Later to use Create Spell Scroll on this feature before your next Long Rest.</p></section>`,
                buttons: [{action: "cancel", label: "Later", default: true}, {action: "create", label: "Choose a Spell"}]
            });
            if (result !== "create" || !available(feature, rest)) return;
        }
        let spell = await browse(actor, 5);
        if (!spell || !available(feature, rest)) return;
        let choice = await configure(actor, spell, {apocrypha: true});
        if (choice?.slot === undefined || !available(feature, rest)) return;
        let data = {actorUuid: actor.uuid, id: feature.id, rest, uuid: spell.uuid, slot: choice.slot, key: choice.key};
        let gm = game.users.activeGM;
        let name = gm && gm.id !== game.user.id ? await requestUser(gm.id, "scribeApocrypha", data) : await commit(feature, data);
        if (name) ui.notifications.info("Created " + name + ".");
        else ui.notifications.warn("Arcane Apocrypha was not used. Check your spell, resources and remaining use.");
    } catch (error) {
        console.error("Arcane Apocrypha", error);
        ui.notifications.error("Could not complete Arcane Apocrypha. Check your inventory and remaining use before retrying.");
    } finally {
        if (opened.get(actor) === rest) opened.delete(actor);
    }
}

registerRequest("offerApocrypha", (sender, data) => {
    if (!sender.isGM) return false;
    let feature = resolve(sender, data);
    if (!feature || !available(feature, data.rest) || !chrisPremades.utils.itemUtils.getConfig(feature, "promptAfterRest")) return false;
    void select(feature, data.rest, true);
    return true;
});

async function longRest(context) {
    let {actor, trigger} = context;
    if (trigger.data && prompted.has(trigger.data)) return;
    if (trigger.data) prompted.add(trigger.data);
    let rest = await expireScrolls(context);
    let feature = trigger.entity;
    if (!rest || !available(feature, rest) || !chrisPremades.utils.itemUtils.getConfig(feature, "promptAfterRest")) return;
    let owner = game.user.isGM && chrisPremades.utils.socketUtils.firstOwner(actor, true);
    if (owner && owner !== game.user.id) {
        try {
            if (await requestUser(owner, "offerApocrypha", {actorUuid: actor.uuid, id: feature.id, rest})) return;
        } catch (error) {
            console.warn("Arcane Apocrypha could not reach the player.", error);
        }
        ui.notifications.warn("The player can still create their Arcane Apocrypha scroll from the feature.");
        return;
    }
    return select(feature, rest, true);
}

registerItemMacros({identifier, name: "Arcane Apocrypha", version: "1.0",
    rest: [{pass: "long", priority: 100, macro: longRest}]});

registerMedkitRule(identifier, [], (item, changes) => {
    let previous = item.flags["chris-premades"].config ?? {};
    let next = changes.flags["chris-premades"].config ?? {};
    for (let key of Object.keys(next)) if (Object.hasOwn(previous, key)) next[key] = previous[key];
});

Hooks.on("midi-qol.preTargeting", async ({activity}) => {
    if (activity.id !== activityId || activity.item.flags["chris-premades"]?.info?.identifier !== identifier) return;
    let actor = activity.actor;
    await select(featureFor(actor, activity.item.id), actor.getFlag(moduleId, "inscriptionRest") ?? "", false);
    return false;
});
