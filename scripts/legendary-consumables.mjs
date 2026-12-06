import {potionofLegendaryHealingActivities} from "./items/legendary/potion-of-healing.mjs";
import {greaterRejuvenationPotionActivities, potionRest} from "./items/legendary/greater-rejuvenation-potion.mjs";
import {endInq, inquisitorsDraughtActivities, preventAttunement, sever} from "./items/legendary/inquisitors-draught.mjs";
import {draughtOfTheRedHungerActivities, endMistAtZero, restrictHungerForm, restrictMistForm, useHunger} from "./items/legendary/draught-of-the-red-hunger.mjs";
import {bigbysCradleActivities, cradle} from "./items/legendary/bigbys-cradle.mjs";
import {endDragon, potionOfDragonsMajestyActivities, transformDragon} from "./items/legendary/potion-of-dragons-majesty.mjs";
import {endGlue, measureOunces, setGlue} from "./items/legendary/shared/sovereign-glue.mjs";
import {oakTree, restrictOakForm} from "./items/legendary/queens-token.mjs";
import {expireEchoes} from "./items/legendary/draught-of-the-echoing-step.mjs";
import {removeDefeatedTitan, selectTitan} from "./items/legendary/shared/scroll-of-titan-summoning.mjs";
import {arc} from "./items/legendary/chainbreaker-bolt.mjs";
import "./items/legendary/spell-scroll-level-9-spell-name.mjs";
import {clearCraters, endStar, starCrater} from "./items/legendary/starfall-bullet.mjs";
import {cometCrater, locateComet} from "./items/legendary/scroll-of-the-comet.mjs";
import {endBreath, holdBreath, offerBreath} from "./items/legendary/draught-of-the-second-breath.mjs";

import * as meals from "./legendary-meals.mjs";















let moduleId = "motos-meticulous-machinations";

let cpr = "chris-premades";

let utils = () => chrisPremades.utils;

let idOf = (item) => item?.flags?.[cpr]?.info?.identifier;

let state = (effect) => effect?.flags?.[moduleId];

let active = (actor, key) => actor?.effects.find((e) => !e.disabled && state(e)?.[key]);

let plans = new WeakMap();

let completed = new WeakSet();

let recipient = (workflow) =>
    workflow.activity.target.affects.type === "self"
        ? workflow.actor
        : workflow.targets.size === 1
          ? workflow.targets.first()?.actor
          : null;

let change = (key, value, mode = 5) => ({key, value: String(value), mode, priority: 20});

let macro = (name, pass, method, type = "midi-item") => ({
    name,
    pass,
    type,
    priority: 50,
    macro:
        'await game.modules.get("motos-meticulous-machinations").api.legendary.' +
        method +
        (type === "effect" ? "(trigger.entity);" : "(workflow);")
});

function effect(actor, item, name, seconds, flags, changes = [], macros = []) {
    return utils().effectUtils.createEffect(
        actor,
        {
            name,
            img: item.img,
            origin: item.uuid,
            transfer: false,
            duration: seconds ? {seconds} : {},
            changes,
            flags: {[moduleId]: flags, [cpr]: Array.isArray(macros) ? {embeddedMacros: macros} : {macros}}
        },
        {animate: false}
    );
}

function feature(actor, item, parent, name, activities, macros) {
    return utils().itemUtils.createItems(
        actor,
        [
            {
                type: "feat",
                name,
                img: item.img,
                system: {activities: Object.fromEntries(activities.map((a) => [a._id, a]))},
                flags: {[cpr]: Array.isArray(macros) ? {embeddedMacros: macros} : {macros}, [moduleId]: {parent: parent.uuid}}
            }
        ],
        {parentEntity: parent}
    );
}

function action(id, name, type = "utility") {
    return {
        _id: id,
        type,
        name,
        activation: {type: "action", value: 1, override: true},
        target: {affects: {type: "self"}, override: true},
        range: {units: "self", override: true},
        consumption: {spellSlot: false, targets: []}
    };
}

function warn(text) {
    ui.notifications.warn(text);
    return true;
}

async function preparePotion(workflow) {
    let actor = recipient(workflow);
    if (!actor) return warn("Choose one creature to receive the potion.");
    if (workflow.activity.target.affects.type !== "self" && actor.uuid === workflow.actor.uuid)
        return warn("Use Drink Yourself for this creature.");
    let id = idOf(workflow.item);
    if (id === "greaterRejuvenationPotion" && active(actor, "rests"))
        return warn("This creature is still recovering from a Greater Rejuvenation Potion.");
    let plan = {actor};
    if (["greaterRejuvenationPotion", "potionOfDragonsMajesty"].includes(id) && !game.users.activeGM)
        return warn("An active GM is needed to resolve this potion.");
    if (await potionRule(id)?.preItemRoll?.(workflow, actor, plan)) return true;
    plans.set(workflow, plan);
}

let rulesByMode;
function potionRule(mode) {
    rulesByMode ??= {
        potionofLegendaryHealing: potionofLegendaryHealingActivities,
        greaterRejuvenationPotion: greaterRejuvenationPotionActivities,
        inquisitorsDraught: inquisitorsDraughtActivities,
        draughtOfTheRedHunger: draughtOfTheRedHungerActivities,
        bigbysCradle: bigbysCradleActivities,
        potionOfDragonsMajesty: potionOfDragonsMajestyActivities
    };
    return rulesByMode[mode];
}

async function drinkPotion(workflow) {
    let plan = plans.get(workflow);
    if (!plan || workflow.aborted || completed.has(workflow) || recipient(workflow)?.uuid !== plan.actor.uuid)
        return;
    completed.add(workflow);
    await potionRule(idOf(workflow.item))?.rollFinished?.(workflow, plan);
}

async function indexedDocuments(type, fields, matches) {
    let found = [];
    for (let pack of game.packs.filter((p) => p.visible && p.documentName === type)) {
        let index = await pack.getIndex({fields});
        for (let row of index.filter(matches)) found.push({name: row.name, uuid: row.uuid, book: pack.title});
    }
    return found;
}

function beforeCreate(item, data) {
    if (!item.actor) return;
    preventAttunement(item);
    measureOunces(item);
}

async function expired(marker, options, userId) {
    if (game.users.activeGM?.id !== game.user.id || !marker.parent || !state(marker)) return;
    await endInq(marker, options);
    await endDragon(marker, options);
    await endStar(marker, options);
    await endBreath(marker, options);
    await endGlue(marker, options);
}

function blockForm(activity) {
    let actor = activity.actor;
    if (
        restrictHungerForm(actor, activity) === false ||
        restrictOakForm(actor) === false ||
        restrictMistForm(actor, activity) === false
    )
        return false;
    return meals.blockFurniture(activity);
}

Hooks.on("updateWorldTime", async (time) => {
    if (!game.users.activeGM?.isSelf) return;
    for (let scene of game.scenes) {
        await expireEchoes(scene, time);
        await clearCraters(scene, (f) => f.craterEnd <= time && !fromUuidSync(f.crater));
    }
});

Hooks.on("preCreateItem", beforeCreate);

Hooks.on("deleteActiveEffect", expired);

Hooks.on("dnd5e.preUseActivity", blockForm);

Hooks.on("updateActor", async (actor) => {
    if (game.user.id !== game.users.activeGM?.id || actor.system.attributes?.hp?.value !== 0) return;
    await endMistAtZero(actor);
    await removeDefeatedTitan(actor);
});

Hooks.once("ready", () => {
    let mod = game.modules.get(moduleId);
    mod.api = {
        ...mod.api,
        legendary: {
            ...meals,
            preparePotion,
            drinkPotion,
            sever,
            potionRest,
            transformDragon,
            useHunger,
            oakTree,
            cradle,
            arc,
            selectTitan,
            offerBreath,
            holdBreath,
            starCrater,
            locateComet,
            cometCrater,
            setGlue
        }
    };
});

export {
    action,
    active,
    change,
    completed,
    cpr,
    effect,
    feature,
    idOf,
    indexedDocuments,
    macro,
    moduleId,
    state,
    utils,
    warn
};
