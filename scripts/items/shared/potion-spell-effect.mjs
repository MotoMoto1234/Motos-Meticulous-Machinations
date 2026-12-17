import {requireRecipient, takeRecipient} from "../../lib/utilities/recipient.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {findConfiguredSpells} from "../../lib/utilities/compendium.mjs?mmm=fcf2b8787cae4e4d8ac9";

let pending = new WeakMap();

export async function preparePotionSpells({workflow}, names) {
    pending.delete(workflow);
    if (requireRecipient({workflow})) return true;
    let matches = await findConfiguredSpells(workflow.item, names);
    if (names.some(name => !matches.has(name))) return true;
    let spells = [];
    for (let name of names) {
        let spell = matches.get(name);
        let primary = spell.system.activities.find(activity => !activity.midiProperties?.automationOnly && !activity.activation?.type?.startsWith("reaction"));
        if (!primary) {
            ui.notifications.warn(name + " in " + spell.pack + " needs a usable non-reaction activity.");
            return true;
        }
        spells.push({spell, activityId: primary.id});
    }
    pending.set(workflow, {spells, token: workflow.targets.first()});
}

export async function applyPotionSpells({workflow}, {seconds, dc} = {}) {
    let plan = pending.get(workflow);
    pending.delete(workflow);
    let actor = takeRecipient(workflow);
    if (!actor || plan?.token !== workflow.targets.first()) return;
    let {itemUtils, effectUtils, workflowUtils, genericUtils} = chrisPremades.utils;
    let parent;
    if (seconds) {
        let template = workflow.item.effects.contents[0].toObject();
        delete template._id;
        template.origin = workflow.item.uuid;
        parent = await effectUtils.createEffect(actor, template);
        if (!parent) return;
    }
    for (let {spell, activityId} of plan.spells) {
        let data = spell.toObject();
        delete data._id;
        data.system.method = "innate";
        data.system.prepared = 0;
        data.system.properties = data.system.properties.filter(key => !["concentration", "vocal", "somatic", "material"].includes(key));
        let timedSpell = seconds && spell.system.duration.units !== "inst";
        if (timedSpell) data.system.duration = {value: String(seconds / 60), units: "minute", concentration: false};
        for (let a of Object.values(data.system.activities)) {
            if (timedSpell && a._id === activityId && a.duration?.override) a.duration = {...data.system.duration, override: true};
            if (dc && a.type === "save") a.save.dc = {calculation: "", formula: String(dc)};
        }
        let main = data.system.activities[activityId];
        main.uses = {max: "1", spent: 0, recovery: []};
        main.consumption = {targets: [{type: "activityUses", target: "", value: "1"}], spellSlot: false};
        let [owned] = await itemUtils.createItems(actor, [data], parent ? {parentEntity: parent} : {});
        if (!owned) continue;
        try {
            await workflowUtils.completeActivityUse(owned.system.activities.get(activityId), {
                consume: {resources: true, spellSlot: false},
                midiOptions: {targetUuids: [plan.token.document.uuid], workflowOptions: {targetConfirmation: "none", allowIncapacitated: true}}
            }, {configure: false});
        } finally {
            if (!parent && actor.items.has(owned.id)) await genericUtils.remove(owned);
        }
    }
}
