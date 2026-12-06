import {registerItemMacros} from "../../shared/register-item-macros.mjs";

import {active, claim, mod, remove, state, update, utils} from "../../../uncommon-consumables.mjs";

async function placeCloud(w) {
    let rule = state(w.item).cloud,
        template = w.template;
    if (w.aborted || !rule || !template || state(template).cloudArea || !claim(w, "placeCloud")) return;
    let data = {
        name: w.item.name,
        img: w.item.img,
        origin: w.item.uuid,
        transfer: false,
        duration: {seconds: rule.seconds},
        flags: {
            dae: {stackable: "multi"},
            [mod]: {cloudTemplate: template.uuid},
            "chris-premades": {macros: {effect: ["mmmEffectEffectEnded"]}}
        }
    };
    let lifetime = await utils().effectUtils.createEffect(w.actor, data, {animate: false});
    if (!lifetime) return;
    let routes = new Set(template.flags?.["chris-premades"]?.macros?.template ?? []);
    routes.add("mmmCloudTemplate");
    if (!rule.startOnly) routes.add("mmmCloudEntry");
    try {
        await update(template, {
            ["flags." + mod + ".cloudArea"]: {
                ...rule,
                actor: w.actor.uuid,
                item: w.item.uuid,
                lifetime: lifetime.uuid
            },
            "flags.chris-premades.template.name": w.item.name + " " + template.id,
            ...(rule.obscured ? {"flags.chris-premades.template.visibility.obscured": true} : {}),
            "flags.chris-premades.macros.template": [...routes]
        });
    } catch (error) {
        await remove(lifetime);
        throw error;
    }
}

let pendingClouds = new Set();

async function cloudExposure(template, token, event) {
    let area = state(template).cloudArea;
    if (!area || !token?.actor || !template.parent.templates.has(template.id)) return;
    if (area.startOnly && (event !== "start" || token.actor.system.traits?.ci?.value?.has("poisoned"))) return;
    let combat = game.combat,
        turn =
            combat?.started && (!combat.scene || combat.scene.id === template.parent.id)
                ? [combat.id, combat.round, combat.turn].join(".")
                : null;
    let stamp = turn && (area.firstEntry || event === "start") ? turn : token.document.movement?.id;
    let field = "seen." + token.id + "." + event,
        key = [template.uuid, token.id, event, stamp].join("/");
    if (pendingClouds.has(key) || (stamp && area.seen?.[token.id]?.[event] === stamp)) return;
    pendingClouds.add(key);
    try {
        let parent = await fromUuid(area.lifetime),
            actor = parent?.parent;
        if (!actor || actor.uuid !== area.actor || !active(parent, actor)) return;
        let source = (await fromUuid(area.item)) ?? (await fromUuid(area.packItem));
        let activity = source?.system.activities.get(area.exposure);
        if (!activity || !active(parent, actor) || !template.parent.templates.has(template.id)) return;
        let data = activity.toObject();
        data.range = {override: true, units: "any"};
        data.target = {override: true, prompt: false, affects: {type: "creature", count: "1"}};
        let result = await utils().workflowUtils.syntheticActivityDataRoll(data, source, actor, [token]);
        if (result && !result.aborted && stamp && template.parent.templates.has(template.id))
            await update(template, {["flags." + mod + ".cloudArea." + field]: stamp});
    } finally {
        pendingClouds.delete(key);
    }
}

async function cloudDeleted(template) {
    let id = state(template).cloudArea?.lifetime;
    let parent = id && (await fromUuid(id));
    if (parent?.parent?.effects.has(parent.id) && state(parent).cloudTemplate === template.uuid)
        await remove(parent);
}

export {cloudDeleted, cloudExposure, placeCloud};

export async function removeCloudTemplate(e, flags) {
    let template = await fromUuid(flags.cloudTemplate);
    if (template && state(template).cloudArea?.lifetime === e.uuid) await remove(template);
}

async function onPlacecloud({workflow}) {
    return await placeCloud(workflow);
}

registerItemMacros({
    identifier: "mmmUncommonVilesmogBomb",
    name: "Vilesmog Bomb",
    midi: {
        item: [
            {pass: "rollFinished", priority: 50, macro: onPlacecloud, activities: ["mmmThrowVial"]}
        ]
    }
});

registerItemMacros({
    identifier: "mmmCloudTemplate",
    name: "Cloud template",
    template: [
        {pass: "turnStart", priority: 50, macro: ({trigger}) => cloudExposure(trigger.entity, trigger.token, "start")},
        {pass: "deleted", priority: 50, macro: ({trigger}) => cloudDeleted(trigger.entity)}
    ]
});

registerItemMacros({
    identifier: "mmmCloudEntry",
    name: "Cloud entry",
    template: [
        {pass: "enter", priority: 50, macro: ({trigger}) => cloudExposure(trigger.entity, trigger.token, "entry")},
        {pass: "passedThrough", priority: 50, macro: ({trigger}) => cloudExposure(trigger.entity, trigger.token, "entry")}
    ]
});
