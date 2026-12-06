import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {buttons, promptSession} from "../../prompts.mjs";
import {effect, state, warn} from "../../legendary-consumables.mjs";

async function drinkPotionOfDragonsMajesty(workflow, plan) {
    let {actor} = plan;
    let item = workflow.item;
    await effect(
        actor,
        item,
        item.name,
        null,
        {dragon: plan.dragon, gear: plan.gear},
        [],
        {effect: ["mmmTransformDragon"]}
    );
}

async function chooseDragon(workflow, actor, plan) {
    let choices = await dragons();
    if (!choices.length) return warn("No adult dragon stat blocks are available.");
    plan.dragon = await buttons(
        promptSession(workflow.actor),
        workflow.item.name,
        "Choose the adult dragon matching this scale.",
        choices
    );
    if (!plan.dragon) return true;
    plan.gear = await buttons(promptSession(actor), workflow.item.name, "What happens to your equipment?", [
        ["Meld into the dragon", "meld"],
        ["Drop at your feet", "drop"]
    ]);
    if (!plan.gear) return true;
}

async function endDragon(marker, options) {
    if (state(marker).revertDragon && marker.parent.isPolymorphed)
        await marker.parent.revertOriginalForm({renderSheet: false});
}

async function dragons() {
    let docs = game.actors.filter((a) => a.type === "npc");
    for (let pack of game.packs.filter((p) => p.documentName === "Actor" && p.visible)) {
        let index = await pack.getIndex();
        docs.push(...index);
    }
    return docs
        .filter((a) => /^Adult .+ Dragon$/i.test(a.name))
        .map((a) => [a.name, a.uuid])
        .filter((a, i, all) => a[1] && all.findIndex((b) => b[0] === a[0]) === i)
        .sort((a, b) => a[0].localeCompare(b[0]));
}

async function transformDragon(marker) {
    let {dragon, gear} = state(marker);
    let source = await fromUuid(dragon);
    let actor = marker.parent;
    if (!source || !/^Adult .+ Dragon$/i.test(source.name)) return;
    let items = source.items
        .filter((i) => !/change shape|shapechange|shape[- ]shift|legendary actions|lair actions/i.test(i.name))
        .flatMap((i) => {
            let copy = i.toObject(),
                activities = Object.values(copy.system.activities ?? {});
            let allowed = activities.filter(
                (a) =>
                    !["legendary", "lair"].includes(a.activation?.type) &&
                    !/change shape|shapechange/i.test(a.name ?? "")
            );
            if (activities.length && !allowed.length) return [];
            if (copy.system.activities)
                copy.system.activities = Object.fromEntries(allowed.map((a) => [a._id, a]));
            return [copy];
        });
    let form = source.clone({items}, {keepId: true});
    let settings = new dnd5e.dataModels.settings.TransformationSetting({
        keep: ["languages"],
        merge: [],
        effects: [],
        other: [],
        transformTokens: true
    });
    await marker.delete();
    let result = await actor.transformInto(form, settings, {renderSheet: false});
    let token = Array.isArray(result) ? result[0] : result;
    let changed = token?.actor;
    if (!changed?.isPolymorphed) return;
    await effect(changed, form, "Dragon’s Majesty", 3600, {revertDragon: true});
    if (gear === "drop")
        await ChatMessage.create({
            speaker: ChatMessage.getSpeaker({actor: changed}),
            content:
                "The original equipment falls at the drinker’s feet. The GM can transfer any pieces picked up during the transformation."
        });
}

export {chooseDragon, drinkPotionOfDragonsMajesty, endDragon, transformDragon};

export let potionOfDragonsMajestyActivities = {
    rollFinished: drinkPotionOfDragonsMajesty,
    preItemRoll: chooseDragon
};

async function onPreparepotion({workflow}) {
    return await game.modules.get("motos-meticulous-machinations").api.legendary.preparePotion(workflow);
}

async function onDrinkpotion({workflow}) {
    return await game.modules.get("motos-meticulous-machinations").api.legendary.drinkPotion(workflow);
}

registerItemMacros({
    identifier: "mmmLegendaryPotionOfDragonsMajesty",
    name: "Potion of Dragon's Majesty",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: onPreparepotion},
            {pass: "rollFinished", priority: 50, macro: onDrinkpotion}
        ]
    }
});

registerItemMacros({
    identifier: "mmmTransformDragon",
    name: "Dragon transformation",
    effect: [
        {pass: "created", priority: 50, macro: async ({trigger}) => { await transformDragon(trigger.entity); }}
    ]
});
