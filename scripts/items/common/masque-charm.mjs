import {registerMedkitRule} from "../../lib/utilities/medkit.mjs?mmm=809d70322e7e450942f5";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";
import {moduleId, identifier, attachGrantedItem, grantConsumableAction, checkGrantedAction, endGrantedAction} from "../../lib/utilities/item.mjs?mmm=809d70322e7e450942f5";
import {warn} from "../../lib/utilities/activity.mjs?mmm=809d70322e7e450942f5";

let casts = new WeakMap();

function charmActivity(spell) {
    let activity = spell?.system.linkedActivity;
    if (identifier(activity?.item) === "masqueCharm" &&
        activity.item.flags["chris-premades"].castActivities?.some(link => link.activityId === activity.id)) return activity;
}

async function labelSpell(spell) {
    let activity = charmActivity(spell);
    if (!activity) return;
    let name = Number(activity.duration.value) === 6 ? "Disguise Self (6 Hours, Then Nonmagical)" : "Disguise Self (1 Hour)";
    if (spell.name !== name) await chrisPremades.utils.genericUtils.update(spell, {name});
}

function prepareDisguise({workflow}) {
    let activity = charmActivity(workflow.item);
    if (!activity || workflow.aborted || workflow.activity.consumption.spellSlot === false) return;
    let item = activity.item;
    if (!item.system.equipped) return warn("Wear the Masque Charm before casting.");
    if (!item.system.magicAvailable) return warn("This Masque Charm has lost its magic.");
    if (!casts.has(workflow)) casts.set(workflow, {activity, previous: new Set(workflow.actor.effects.keys())});
}

async function finishDisguise({workflow}) {
    let cast = casts.get(workflow);
    casts.delete(workflow);
    if (!cast || workflow.aborted) return;
    let {activity, previous} = cast;
    let item = activity.item;
    let actor = workflow.actor;
    let seconds = Number(activity.duration.value) * 3600;
    let marker = {kind: "masque", charm: item.uuid};
    let extended = seconds === 21600;
    let endMacro = "mmmMasqueCharmExhaust";
    let spell = workflow.item;
    let [disguise, ...otherEffects] = actor.effects.filter(effect => !previous.has(effect.id) &&
        (effect.origin === spell.uuid || effect.origin?.startsWith(spell.uuid + ".")));
    let action = foundry.utils.deepClone(item.flags[moduleId].grantedAction);
    if (disguise) {
        let changes = {["flags." + moduleId + ".commonEffect"]: marker,
            "duration.seconds": seconds, "duration.rounds": null, "duration.turns": null};
        if (extended) changes["flags.chris-premades.macros.effect"] = [...new Set([
            ...disguise.flags["chris-premades"]?.macros?.effect ?? [], endMacro
        ])];
        await chrisPremades.utils.genericUtils.update(disguise, changes);
        if (otherEffects.length) await chrisPremades.utils.effectUtils.addDependent(disguise, otherEffects);
        await attachGrantedItem(actor, action, disguise);
    } else {
        let flags = {[moduleId]: {commonEffect: marker}};
        if (extended) flags["chris-premades"] = {macros: {effect: [endMacro]}};
        disguise = await grantConsumableAction(actor, item, action, {duration: {seconds}, flags});
    }
    if (disguise && (!item.system.equipped || !actor.items.has(item.id))) await chrisPremades.utils.genericUtils.remove(disguise);
}

async function endWornCharm({trigger}) {
    for (let effect of trigger.actor.effects) {
        if (effect.flags[moduleId]?.commonEffect?.charm === trigger.entity.uuid) await chrisPremades.utils.genericUtils.remove(effect);
    }
}

async function exhaustCharm({trigger}) {
    let item = await fromUuid(trigger.entity.flags[moduleId].commonEffect.charm);
    if (item) await chrisPremades.utils.genericUtils.update(item, {"system.uses.recovery": [], "system.uses.max": "1", "system.uses.spent": 1,
        "system.properties": [...item.system.properties].filter(key => key !== "mgc")});
}

registerItemMacros({
    identifier: "mmmCommonMasqueCharm",
    name: "Masque Charm",
    midi: {actor: [
        {pass: "preItemRoll", priority: 50, macro: prepareDisguise},
        {pass: "rollFinished", priority: 50, macro: finishDisguise}
    ]},
    item: [
        {pass: "actorCreated", priority: 50, macro: ({trigger}) => labelSpell(trigger.item)},
        {pass: "itemMedkit", priority: 60, macro: async ({trigger}) => {
            for (let cast of trigger.entity.system.activities.getByType("cast")) await labelSpell(cast.cachedSpell);
        }},
        {pass: "updated", priority: 50, macro: context => {
            if (context.trigger.updates.system?.equipped === false) return endWornCharm(context);
        }},
        {pass: "deleted", priority: 50, macro: endWornCharm}
    ]
});

registerItemMacros({
    identifier: "mmmMasqueCharmAction",
    name: "Masque Charm",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: checkGrantedAction},
        {pass: "rollFinished", priority: 50, macro: endGrantedAction}
    ]}
});

registerMedkitRule("masqueCharm", [], (item, changes) => {
    if (item.system.magicAvailable !== false || item.system.uses?.spent !== 1 ||
        item.system.uses.recovery?.length !== 0 || !changes.system.uses) return;
    changes.system.uses.recovery = [];
    if (changes.system.properties) changes.system.properties = changes.system.properties.filter(key => key !== "mgc");
});

registerItemMacros({
    identifier: "mmmMasqueCharmExhaust",
    name: "Masque Charm",
    effect: [{pass: "deleted", priority: 50, macro: exhaustCharm}]
});
