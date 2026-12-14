import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";
import {stageItemUse, takeItemUse} from "../../lib/utilities/recipient.mjs?mmm=2fbf96c57a942fd1079a";
import {createItemEffect, state} from "../../lib/utilities/effect.mjs?mmm=2fbf96c57a942fd1079a";
import {warn} from "../../lib/utilities/activity.mjs?mmm=2fbf96c57a942fd1079a";
import {buttons, promptSession} from "../../lib/utilities/prompts.mjs?mmm=2fbf96c57a942fd1079a";

function prepare(context) {
    return stageItemUse(context, chooseDragon);
}

async function drink({workflow}) {
    let use = takeItemUse(workflow);
    if (!use) return;
    await createItemEffect(use.actor, workflow.item, {
        flags: {dragon: use.dragon, gear: use.gear},
        macros: {effect: ["mmmTransformDragon"]}
    });
}

async function chooseDragon(workflow, plan) {
    if (!game.users.activeGM) return warn("An active GM is needed to resolve this potion.");
    let choices = await dragons();
    if (!choices.length) return warn("No adult dragon stat blocks are available.");
    plan.dragon = await buttons(
        promptSession(workflow.actor),
        workflow.item.name,
        "Choose the adult dragon matching this scale.",
        choices
    );
    if (!plan.dragon) return true;
    plan.gear = await buttons(promptSession(plan.actor), workflow.item.name, "What happens to your equipment?", [
        ["Meld into the dragon", "meld"],
        ["Drop at your feet", "drop"]
    ]);
    if (!plan.gear) return true;
}

async function revertDragon({trigger: {entity}}) {
    let actor = entity.parent;
    if (actor.isPolymorphed) await actor.revertOriginalForm({renderSheet: false});
}

async function dragons() {
    let docs = game.actors.filter((a) => a.type === "npc");
    for (let pack of game.packs.filter((p) => p.documentName === "Actor" && p.visible)) {
        let index = await pack.getIndex();
        docs.push(...index);
    }
    let byName = new Map();
    for (let {name, uuid} of docs) {
        if (uuid && /^Adult .+ Dragon$/i.test(name) && !byName.has(name)) byName.set(name, uuid);
    }
    return [...byName].sort(([a], [b]) => a.localeCompare(b));
}

function dragonItems(source) {
    return source.items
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
}

async function transformDragon({trigger: {entity: marker}}) {
    let {dragon, gear} = state(marker);
    let source = await fromUuid(dragon);
    let actor = marker.parent;
    if (!source || !/^Adult .+ Dragon$/i.test(source.name)) return;
    let form = source.clone({items: dragonItems(source)}, {keepId: true});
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
    await createItemEffect(changed, form, {
        name: "Dragon’s Majesty", seconds: 3600,
        macros: {effect: ["mmmRevertDragon"]}
    });
    if (gear === "drop")
        await ChatMessage.create({
            speaker: ChatMessage.getSpeaker({actor: changed}),
            content:
                "The original equipment falls at the drinker’s feet. The GM can transfer any pieces picked up during the transformation."
        });
}

registerItemMacros({
    identifier: "mmmLegendaryPotionOfDragonsMajesty",
    name: "Potion of Dragon's Majesty",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepare},
            {pass: "rollFinished", priority: 50, macro: drink}
        ]
    }
});

registerItemMacros({
    identifier: "mmmTransformDragon",
    name: "Dragon transformation",
    effect: [
        {pass: "created", priority: 50, macro: transformDragon}
    ]
});

registerItemMacros({
    identifier: "mmmRevertDragon",
    name: "Dragon's Majesty",
    effect: [{pass: "deleted", priority: 50, macro: revertDragon}]
});
