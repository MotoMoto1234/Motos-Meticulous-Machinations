import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";

let mod = "motos-meticulous-machinations";
let cloudRoute = "mmmUncommonPoisonPopper";
let placing = new WeakSet();
let exposing = new Set();

async function placePoisonCloud({workflow}) {
    let {actor, item, template} = workflow;
    if (workflow.aborted || !template || template.flags?.[mod]?.cloudArea || placing.has(workflow)) return;
    placing.add(workflow);
    let {genericUtils, effectUtils} = chrisPremades.utils;
    let {seconds, exposure, packItem} = item.flags[mod].cloud;
    let lifetime = template.flags?.dnd5e?.dependentOn;
    let timer;
    try {
        if (!lifetime) {
            timer = await effectUtils.createEffect(actor, {
                name: item.name, img: item.img, origin: item.uuid, transfer: false, duration: {seconds},
                flags: {dae: {stackable: "multi"}, [mod]: {cloudTemplate: template.uuid}}
            }, {animate: false});
            if (!timer) throw new Error("Could not start the Poison Popper timer.");
            lifetime = timer.uuid;
        }
        let routes = template.flags?.["chris-premades"]?.macros?.template ?? [];
        await genericUtils.update(template, {
            ["flags." + mod + ".cloudArea"]: {actor: actor.uuid, item: item.uuid, packItem, exposure, lifetime},
            "flags.dnd5e.dependentOn": lifetime,
            "flags.chris-premades.template.name": item.name + " " + template.id,
            "flags.chris-premades.macros.template": [...new Set([...routes, cloudRoute])]
        });
    } catch (error) {
        if (timer) await genericUtils.remove(timer);
        if (template.parent.templates.has(template.id)) await genericUtils.remove(template);
        throw error;
    } finally {
        placing.delete(workflow);
    }
}

async function resolvePoison({entity: template, token}, event) {
    let area = template.flags?.[mod]?.cloudArea;
    if (!area || !token?.actor || !template.parent.templates.has(template.id)) return;
    let combat = game.combat;
    let stamp = combat?.started && (!combat.scene || combat.scene.id === template.parent.id)
        ? [combat.id, combat.round, combat.turn].join(".") : token.document.movement?.id;
    let key = [template.uuid, token.id, event, stamp].join("/");
    if (exposing.has(key) || (stamp && area.seen?.[token.id]?.[event] === stamp)) return;
    exposing.add(key);
    try {
        let source = await fromUuid(area.item) ?? await fromUuid(area.packItem);
        let activity = source?.system.activities.get(area.exposure);
        let timer = await fromUuid(area.lifetime);
        if (!activity || !timer?.active || timer.parent?.uuid !== area.actor || !timer.parent.effects.has(timer.id) ||
            !template.parent.templates.has(template.id)) return;
        let data = activity.toObject();
        data.range = {override: true, units: "any"};
        data.target = {override: true, prompt: false, affects: {type: "creature", count: "1"}};
        let result = await chrisPremades.utils.workflowUtils.syntheticActivityDataRoll(data, source, timer.parent, [token]);
        if (result && !result.aborted && stamp && template.parent.templates.has(template.id)) {
            await chrisPremades.utils.genericUtils.update(template, {["flags." + mod + ".cloudArea.seen." + token.id + "." + event]: stamp});
        }
    } finally {
        exposing.delete(key);
    }
}

async function endPoisonCloud({trigger: {entity: template}}) {
    let lifetime = template.flags?.[mod]?.cloudArea?.lifetime;
    let timer = lifetime && await fromUuid(lifetime);
    if (timer?.flags?.[mod]?.cloudTemplate === template.uuid && timer.parent.effects.has(timer.id)) {
        await chrisPremades.utils.genericUtils.remove(timer);
    }
}

registerItemMacros({
    identifier: cloudRoute,
    name: "Poison Popper",
    midi: {
        item: [
            {pass: "rollFinished", priority: 50, macro: placePoisonCloud, activities: ["mmmThrowFruit"]}
        ]
    },
    template: [
        {pass: "enter", priority: 50, macro: ({trigger}) => resolvePoison(trigger, "entry")},
        {pass: "passedThrough", priority: 50, macro: ({trigger}) => resolvePoison(trigger, "entry")},
        {pass: "turnStart", priority: 50, macro: ({trigger}) => resolvePoison(trigger, "start")},
        {pass: "deleted", priority: 50, macro: endPoisonCloud}
    ]
});
