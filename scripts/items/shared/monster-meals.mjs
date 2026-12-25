import {data, mealValue, recipes} from "./monster-meals/recipes.mjs?mmm=4f20b322f76d35425579";
import {fallbackSpiceFeature, spiceDice} from "./monster-meals/fiend-spice.mjs?mmm=4f20b322f76d35425579";
import "./monster-meals/aboleth-ramen.mjs?mmm=4f20b322f76d35425579";
import "./monster-meals/magnetite-curry.mjs?mmm=4f20b322f76d35425579";
import "./monster-meals/rakoyaki.mjs?mmm=4f20b322f76d35425579";
import {gainSosigTempHP} from "./monster-meals/skrapyard-sosig.mjs?mmm=4f20b322f76d35425579";
import {mealEnd} from "./monster-meals/suneater-steak-and-eggs.mjs?mmm=4f20b322f76d35425579";
import {changeFurnitureForm} from "./monster-meals/tongue-twister-tart.mjs?mmm=4f20b322f76d35425579";
import {registerItemMacros} from "./register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {workflowDamageReaction, qualifiedDamageTotal} from "../../lib/utilities/damage.mjs?mmm=4f20b322f76d35425579";
import {findConfiguredSpell} from "../../lib/utilities/compendium.mjs?mmm=4f20b322f76d35425579";
import {buttons, promptSession} from "../../lib/utilities/prompts.mjs?mmm=4f20b322f76d35425579";

let mod = "motos-meticulous-machinations";

let cpr = "chris-premades";

let utils = () => chrisPremades.utils;

let mealDamageTypes = [
    "acid",
    "bludgeoning",
    "cold",
    "fire",
    "force",
    "lightning",
    "necrotic",
    "piercing",
    "poison",
    "psychic",
    "radiant",
    "slashing",
    "thunder"
];

let mealTriggers = {
    abolethRamenLegendary: "mmmRamenReach",
    magnetiteCurryLegendary: "mmmFerrousHit",
    rakoyakiLegendary: "mmmRefuseSpell"
};

let choices = {
    spice: ["celestial", "elemental", "fey", "fiend", "plant", "undead"],
    egg: ["aberration", "beast", "dragon", "fey", "humanoid", "monstrosity"],
    brain: ["aberration", "celestial", "construct", "fey", "fiend", "humanoid"]
};

let plans = new WeakMap();

let claim = new WeakMap();

let pendingLiver = new WeakSet();


let escape = (value) => foundry.utils.escapeHTML(String(value));

let edit = (key, value, mode = 5) => ({key, value: String(value), mode, priority: 20});

let title = (text) => text.charAt(0).toUpperCase() + text.slice(1);

let activity = (name, type = "utility") => ({
    _id: foundry.utils.randomID(),
    name,
    type,
    activation: {type: "action", value: 1, override: true},
    range: {units: "self", override: true},
    target: {affects: {type: "self"}, override: true},
    consumption: {targets: [], spellSlot: false}
});

let targets = (workflow) => [
    ...new Map([...workflow.targets].filter((t) => t.actor).map((t) => [t.actor.uuid, t.actor])).values()
];

function servings(actors) {
    return actors.reduce((n, a) => n + ([1, 1, 1, 4][utils().actorUtils.getSize(a)] ?? Infinity), 0);
}

export async function prepareMealTrigger({workflow}) {
    let actors = targets(workflow);
    if (!actors.length || servings(actors) > 4) {
        ui.notifications.warn("Target one Large diner or up to four Medium or smaller diners.");
        return true;
    }
    let flags = workflow.item.flags[mod];
    let fixedType = flags?.mealDamageType ?? flags?.jelloDamageType;
    let id =
        flags?.mealRecipe ??
        (flags?.jelloDamageType ? "jelloShotLegendary" : workflow.item.flags[cpr].info.identifier);
    let recipe = recipes[id];
    if (!recipe) {
        ui.notifications.warn("No monster meal recipe is configured for " + workflow.item.name + ".");
        return true;
    }
    let plan = {id, ...recipe};
    if (flags?.rareMeal) {
        plan.rare = true;
        if (id === "dumpleyengsLegendary") plan.senses = "Detect Magic 20 ft; sense matching hearts within 240 ft";
        if (id === "mushroomMelangeLegendary") plan.senses = "Sense corpses within 240 ft; Speak with Plants";
    }
    if (workflow.item.system?.rarity === "veryRare") plan.veryRare = true;
    if (flags?.uncommonMeal) {
        plan.uncommon = true;
        if (id === "dumpleyengsLegendary") plan.senses = "Detect Magic 10 ft; sense matching hearts within 60 ft";
        if (id === "mushroomMelangeLegendary") plan.senses = "Sense corpses within 60 ft; Speak with Plants";
    }
    let session = promptSession(workflow.actor);
    if (plan.fatReduction) {
        let options = mealDamageTypes.map((type) => [title(type), type]);
        options.push(
            ["Roll among a dragon or giant's associated types", "random"],
            ["Fat with no associated damage type", "none"]
        );
        let selected =
            fixedType ??
            (await buttons(session, workflow.item.name, "Which damage type does this serving reduce?", options));
        if (selected === "random") {
            let pool = [];
            while (pool.length < mealDamageTypes.length) {
                let choices = mealDamageTypes
                    .filter((type) => !pool.includes(type))
                    .map((type) => [title(type), type]);
                if (pool.length >= 2) choices.unshift(["Roll among " + pool.join(", "), "roll"]);
                let pick = await buttons(
                    session,
                    workflow.item.name,
                    "Select the damage types associated with this creature.",
                    choices
                );
                if (pick === "roll" && pool.length >= 2) break;
                if (!mealDamageTypes.includes(pick) || pool.includes(pick)) return true;
                pool.push(pick);
            }
            let roll = await new Roll("1d" + pool.length).evaluate();
            selected = pool[roll.total - 1];
        }
        if (mealDamageTypes.includes(selected)) plan.damageType = selected;
        else if (selected !== "none") return true;
    }
    for (let ingredient of recipe.pick ?? []) {
        let available = choices[ingredient] ?? Object.keys(CONFIG.DND5E.creatureTypes);
        let result = await buttons(
            session,
            workflow.item.name,
            "Choose the creature type used for the " + ingredient + ".",
            available.map((v) => [title(v), v])
        );
        if (!available.includes(result)) return true;
        plan[ingredient] = result;
    }
    if (plan.spice === "elemental") {
        let roll = await new Roll("1d6").evaluate();
        plan.spell = ["Acid Splash", "Concussion", "Fire Bolt", "Ray of Frost", "Shocking Grasp", "Water Whip"][
            roll.total - 1
        ];
        await roll.toMessage({flavor: "Elemental spice cantrip: " + plan.spell});
    }
    if (plan.rare && plan.id === "tarRasqueMarrowBrothLegendary" && plan.spice === "fey") plan.spell = "Detect Thoughts";
    if (plan.spell) {
        let spell = await findConfiguredSpell(workflow.item, plan.spell);
        if (!spell) return true;
        plan.spellUuid = spell.uuid;
    }
    if (plan.brain === "humanoid") {
        let skills = Object.keys(CONFIG.DND5E.skills);
        plan.skill = await buttons(
            session,
            workflow.item.name,
            "Which skill did the Random Skill table give?",
            skills.map((s) => [game.i18n.localize(CONFIG.DND5E.skills[s].label), s])
        );
        if (!skills.includes(plan.skill)) return true;
    }
    plan.diners = actors
        .map((a) => a.uuid)
        .sort()
        .join("|");
    plans.set(workflow, plan);
}

function benefits(plan) {
    let changes = [];
    let notes = plan.senses ? [plan.senses] : [];
    if (plan.spell === "Daydream") notes.push("After one hour, manually restore Daydream’s spent use on the granted feature.");
    if (plan.damageType)
        notes.push("Reduce incoming " + plan.damageType + " damage by " + fatDie(plan) + " before resistance");
    if (plan.heart)
        notes.push(
            "Sense the direction of " +
                plan.heart +
                (mealValue(plan, " hearts within 60 feet", " hearts within 240 feet", " hearts within one mile"))
        );
    if (plan.egg === "aberration")
        notes.push(
            "Extra grappling tentacle (Strength modifier " +
                mealValue(plan, "+0", "+2", plan.id === "skrapyardSosigLegendary" ? "+0" : "+6") +
                ")"
        );
    if (plan.egg === "beast") notes.push("Advantage on GM-designated environmental saves");
    if (plan.egg === "fey")
        notes.push(
            "Chameleon Skin grants bonus-action Hide in light obscurement. Standing still on your last turn hinders sight-based Perception."
        );
    if (plan.egg === "monstrosity")
        changes.push(edit("system.attributes.ac.min", (mealValue(plan, "12", "13", "15")) + " + @abilities.dex.mod", 4));
    if (plan.egg === "humanoid")
        changes.push(edit("system.attributes.movement." + (plan.uncommon || plan.rare ? "swim" : "fly"), plan.rare ? 45 : 30, 4));
    if (plan.brain === "aberration")
        notes.push("Telepathy " + (mealValue(plan, 30, 90, 900)) + " ft with a visible creature sharing a language");
    let ability = {celestial: "cha", construct: "int", fey: "wis", fiend: "cha"}[plan.brain];
    if (ability)
        changes.push(edit("system.abilities." + ability + ".bonuses.check", mealValue(plan, "1", "2", "4"), 2));
    if (plan.skill)
        changes.push(edit("system.skills." + plan.skill + ".bonuses.check", mealValue(plan, "1", "2", "4"), 2));
    if (plan.spice === "celestial") {
        notes.push("Continuous Feather Fall");
        if (!plan.uncommon) changes.push(edit("system.attributes.movement.fly", plan.rare ? 15 : 60, 4));
    }
    if (plan.spice === "fey")
        notes.push(mealValue(plan, "Detect Evil and Good", "Detect Evil and Good; Detect Thoughts (DC 15)", "Detect Evil and Good; Detect Thoughts (DC 17)"));
    if (plan.spice === "plant") notes.push("Speak with Plants");
    if (plan.spice === "fiend")
        notes.push(
            "Fiend Spice grants " + spiceDice(plan) + "d4 temporary hit points. Use Fallback Spice Roll outside combat. Combat starts with the best of ten rolls, then grants one roll per minute."
        );
    if (!plan.uncommon && plan.spice === "elemental" && plan.id === "tarRasqueMarrowBrothLegendary")
        notes.push("Cast " + plan.spell + " at will as a level " + mealValue(plan,1,5,17) + " caster");
    if (plan.id === "rakoyakiLegendary")
        notes.push(
            mealValue(plan, "Cantrips cannot affect or detect you without your consent",
                "Spells of level 1 or lower cannot affect or detect you without your consent",
                "Spells of level 3 or lower cannot affect or detect you without your consent")
        );
    return {changes, notes};
}

async function grantActions(actor, parent, item, plan) {
    let list = [];
    if (plan.egg === "dragon") {
        let bite = activity("Fanged Maw", "attack");
        Object.assign(bite, {
            range: {units: "touch", override: true},
            target: {affects: {type: "creature", count: "1"}, override: true, prompt: true},
            attack: {ability: "str", type: {value: "melee", classification: "unarmed"}},
            damage: {
                includeBase: false,
                parts: [{number: 1, denomination: mealValue(plan, 6, 8, 12), bonus: "@mod", types: ["piercing"]}]
            }
        });
        list.push(bite);
    }
    if (plan.id === "tongueTwisterTartLegendary") list.push(activity("Change Furniture Form"));
    if (plan.heart) list.push(activity("Sense Matching Hearts"));
    if (plan.id === "mushroomMelangeLegendary") list.push(activity("Sense Corpses"));
    if (plan.spell) {
        let cast = activity(plan.spell, "cast");
        Object.assign(cast, {
            activation: {override: false},
            duration: {override: false},
            target: {override: false},
            range: {override: false},
            spell: {
                uuid: plan.spellUuid,
                spellbook: true,
                properties: plan.spice === "fey" ? [] : ["vocal", "somatic", "material"],
                challenge: {override: plan.spell === "Daydream" || plan.spice === "fey", save: mealValue(plan, 13, 15, 17)}
            }
        });
        if (plan.spell === "Daydream") {
            cast.spell.level = 1;
            cast.consumption.targets = [{type: "activityUses", value: "1"}];
            cast.uses = {max: "1", spent: 0, recovery: []};
        }
        list.push(cast);
    }
    let grants = [];
    if (plan.spice === "fiend") grants.push(fallbackSpiceFeature(item, plan));
    if (!list.length) {
        if (grants.length) await utils().itemUtils.createItems(actor, grants, {parentEntity: parent});
        return;
    }
    let flags = {
        [mod]: {mealFeature: parent.uuid},
        [cpr]: {macros: {midi: {item: ["mmmMealAction"]}}}
    };
    if (plan.id === "tarRasqueMarrowBrothLegendary" && plan.spice === "elemental")
        flags[mod].cantripLevel = mealValue(plan,1,5,17);
    if (plan.spell) {
        flags[mod].useConfiguredSpells = true;
        flags[cpr].castActivities = [{name:plan.spell,activityId:list.find(a=>a.type === "cast")._id}];
        flags[cpr].macros.item = ["mmmConfiguredCastSpells"];
    }
    grants.push({
        name: item.name,
        type: "feat",
        img: item.img,
        system: {activities: Object.fromEntries(list.map((a) => [a._id, a]))},
        flags
    });
    await utils().itemUtils.createItems(actor, grants, {parentEntity: parent});
}

export async function serveMealTrigger({workflow}) {
    let plan = plans.get(workflow);
    plans.delete(workflow);
    if (!plan || workflow.aborted) return;
    let actors = targets(workflow);
    if (
        actors
            .map((a) => a.uuid)
            .sort()
            .join("|") !== plan.diners ||
        servings(actors) > 4
    )
        return;
    let {changes, notes} = benefits(plan);
    for (let actor of actors) {
        let flags = {...plan};
        let bonuses = [...changes];
        let hpBonus = 0;
        if (plan.spice === "undead") {
            let roll = await new Roll(mealValue(plan, "2d4", "4d4", "8d4")).evaluate();
            hpBonus = roll.total;
            flags.undeadIncrease = hpBonus;
            bonuses.push(edit("system.attributes.hp.tempmax", hpBonus, 2));
            await roll.toMessage({speaker: ChatMessage.getSpeaker({actor}), flavor: "Undead spice"});
        }
        let old = actor.effects.filter((e) => data(e));
        let replaced = old.filter((effect) => data(effect).undeadIncrease);
        let outgoingHP = replaced.reduce((total, effect) => total + data(effect).undeadIncrease, 0);
        if (replaced.length) flags.replacesUndead = replaced.map((effect) => effect.id);
        let previousHP = actor.system.attributes.hp.value;
        let macros = {midi: {actor: ["mmmMealBenefit"]}, combat: ["mmmMealBenefit"]};
        let recipe = mealTriggers[plan.id];
        if (recipe) macros.midi.actor.push(recipe);
        if (flags.undeadIncrease) macros.effect = ["mmmUndeadSpice"];
        let mealFlags = {meal: flags};
        if (plan.egg === "fey" && workflow.item.flags[mod]?.feyEggSpell)
            mealFlags.chameleonSkin = workflow.item.flags[mod].feyEggSpell;
        let parent = await utils().effectUtils.createEffect(
            actor,
            {
                name: workflow.item.name,
                img: workflow.item.img,
                origin: workflow.item.uuid,
                transfer: false,
                changes: bonuses,
                duration: {seconds: 28800},
                flags: {[mod]: mealFlags, [cpr]: {macros}}
            },
            {animate: false}
        );
        if (!parent) continue;
        for (let previous of old) await utils().genericUtils.remove(previous);
        if (hpBonus || outgoingHP)
            await utils().genericUtils.update(actor, {
                "system.attributes.hp.value": Math.max(0, previousHP - outgoingHP) + hpBonus
            });
        await grantActions(actor, parent, workflow.item, plan);
        if (notes.length)
            await ChatMessage.create({
                speaker: ChatMessage.getSpeaker({actor}),
                content:
                    "<strong>" +
                    escape(workflow.item.name) +
                    "</strong><ul>" +
                    notes.map((n) => "<li>" + escape(n) + "</li>").join("") +
                    "</ul>",
                whisper: game.users.filter((u) => actor.testUserPermission(u, "OWNER")).map((u) => u.id)
            });
    }
}

let expiredSpice = new WeakSet();

function endUndeadSpice(effect) {
    let amount = data(effect)?.undeadIncrease;
    if (!amount || expiredSpice.has(effect)) return;
    expiredSpice.add(effect);
    let actor = effect.parent;
    if (actor.effects.some((next) => data(next)?.replacesUndead?.includes(effect.id))) return;
    return utils().genericUtils.update(actor, {
        "system.attributes.hp.value": Math.max(0, actor._source.system.attributes.hp.value - amount)
    });
}

function takeTurn(effect, workflow, key) {
    let turn = game.combat?.started
        ? game.combat.id + ":" + game.combat.round + ":" + game.combat.turn
        : (workflow.uuid ?? workflow.id);
    let keyName = key + "Turn";
    let flags = data(effect);
    let local = claim.get(effect) ?? {};
    if (turn && (flags[keyName] === turn || local[keyName] === turn)) return false;
    local[keyName] = turn;
    claim.set(effect, local);
    return turn || foundry.utils.randomID();
}

async function bonus(effect, workflow, target, key, formula, type) {
    let turn = takeTurn(effect, workflow, key);
    if (!turn) return;
    await utils().genericUtils.setFlag(effect, mod, "meal." + key + "Turn", turn);
    if (workflow.hitTargets.size === 1)
        return utils().workflowUtils.bonusDamage(workflow, formula, {damageType: type});
    let dice = workflow.isCritical
        ? await utils().rollUtils.getCriticalFormula(formula, workflow.activity.getRollData())
        : formula;
    let roll = await new Roll(dice).evaluate();
    await roll.toMessage({flavor: effect.name});
    await utils().workflowUtils.applyDamage([target], roll.total, type);
}

let spendingMarrow = new WeakSet();
let spentMarrowAttacks = new WeakSet();

async function mealAttack(effect, workflow) {
    if (workflow.aborted || (!workflow.activity?.hasAttack && workflow.activity?.type !== "attack")) return;
    let meal = data(effect);
    let hits = meal.id === "tarRasqueMarrowBrothLegendary" && workflow.hitTargetsEC?.size
        ? new Set([...workflow.hitTargets, ...workflow.hitTargetsEC]) : workflow.hitTargets;
    let target = hits.values().next().value;
    if (!target) return;
    if (meal.flesh) {
        let damage = meal.veryRare ? "3" : mealValue(meal, "1", "2", "4");
        await bonus(effect, workflow, target, "flesh", damage, meal.flesh);
    }
    let blood = [...workflow.hitTargets].find((t) => utils().actorUtils.typeOrRace(t.actor) === meal.blood);
    let type = workflow.damageRolls[0]?.options.type;
    if (meal.blood && blood && type)
        await bonus(effect, workflow, blood, "blood", mealValue(meal, "1d4", "1d6", "1d10"), type);
    let empower = effect.parent.effects.find((e) => e.flags[mod]?.empowered === effect.uuid && activeMealEffect(e));
    if (empower && !spendingMarrow.has(empower) && !spentMarrowAttacks.has(workflow)) {
        spendingMarrow.add(empower);
        try {
            await utils().genericUtils.remove(empower);
            spentMarrowAttacks.add(workflow);
        } finally {
            spendingMarrow.delete(empower);
        }
        if (hits.size === 1)
            await utils().workflowUtils.bonusDamage(workflow, mealValue(meal,"1d4","2d4","4d4"), {
                damageType: "necrotic"
            });
        else
            await utils().workflowUtils.applyDamage(
                [target],
                (
                    await new Roll(
                        workflow.isCritical ? mealValue(meal,"2d4","4d4","8d4") : mealValue(meal,"1d4","2d4","4d4")
                    ).evaluate()
                ).total,
                "necrotic"
            );
    }
}

async function child(parent, name, seconds, flags, changes = []) {
    return utils().effectUtils.createEffect(
        parent.parent,
        {
            name,
            img: parent.img,
            origin: parent.uuid,
            transfer: false,
            duration: seconds ? {seconds} : {},
            flags: {[mod]: flags},
            changes
        },
        {parentEntity: parent, animate: false}
    );
}

async function mealDamaged(effect, workflow, token) {
    let meal = data(effect);
    if (
        !meal.liver ||
        meal.liverSpent ||
        pendingLiver.has(effect) ||
        !workflow.hitTargets.has(token) ||
        !["mwak", "msak"].includes(workflow.activity.actionType) ||
        utils().actorUtils.typeOrRace(workflow.actor) !== meal.liver
    )
        return;
    pendingLiver.add(effect);
    try {
        await utils().genericUtils.setFlag(effect, mod, "meal.liverSpent", true);
        await utils().workflowUtils.applyDamage(
            [workflow.token],
            (await new Roll(mealValue(meal, "1d4", "1d6", "1d10")).evaluate()).total,
            "necrotic"
        );
    } finally {
        pendingLiver.delete(effect);
    }
}

async function afterMealDamage(effect, types, magical) {
    let meal = data(effect);
    if (meal.id === "tarRasqueMarrowBrothLegendary" && magical) {
        let old = effect.parent.effects.find((e) => e.flags[mod]?.empowered === effect.uuid);
        if (old) await utils().genericUtils.remove(old);
        await child(effect, "Empowered Marrow", 60, {empowered: effect.uuid});
    }
    if (meal.id !== "jelloShotLegendary" || !activeMealEffect(effect)) return;
    let existing = effect.parent.effects.filter((e) => e.flags[mod]?.jello === effect.uuid && activeMealEffect(e));
    for (let e of existing) types.delete(e.flags[mod].damageType);
    let room = mealValue(meal, 1, 1, 2) - existing.length;
    while (room > 0 && types.size) {
        let type =
            types.size <= room
                ? [...types][0]
                : await buttons(
                      promptSession(effect.parent),
                      effect.name,
                      "Choose a damage type to resist.",
                      [...types].map((t) => [title(t), t])
                  );
        if (!types.has(type) || effect.parent.effects.get(effect.id) !== effect || !activeMealEffect(effect)) return;
        types.delete(type);
        await child(effect, "Jello Shot · " + title(type), 60, {jello: effect.uuid, damageType: type}, [
            edit("system.traits.dr.value", type, 2)
        ]);
        room--;
    }
}

let damageQueue = new Map();

function activeMealEffect(effect) {
    return !effect.disabled && !effect.isSuppressed && (effect.duration?.remaining == null || effect.duration.remaining > 0);
}

function isLegendaryMeal(effect, recipe) {
    let meal = data(effect);
    return meal?.id === recipe && !meal.uncommon && !meal.rare && !meal.veryRare;
}

function queueMealDamage(effect, types, magical) {
    let actor = effect.parent;
    let previous = damageQueue.get(actor.uuid) ?? Promise.resolve();
    let next = previous.then(async () => {
        if (actor.effects.get(effect.id) === effect && activeMealEffect(effect)) await afterMealDamage(effect, types, magical);
    }).catch(error => console.warn("Machinations could not apply a meal benefit", error));
    damageQueue.set(actor.uuid, next);
    return next.finally(() => {
        if (damageQueue.get(actor.uuid) === next) damageQueue.delete(actor.uuid);
    });
}

let jelloAfterHit = workflowDamageReaction("legendaryJelloShot",
    effect => isLegendaryMeal(effect, "jelloShotLegendary") && activeMealEffect(effect), mealDamageTypes,
    (effect, hit) => queueMealDamage(effect, new Set(hit.types.filter(type => mealDamageTypes.includes(type)))));

function magicalDamage(parts) {
    return qualifiedDamageTotal(parts.filter(part => part.properties?.has?.("mgc"))) > 0;
}

let marrowAfterHit = workflowDamageReaction("legendaryMarrowBroth",
    effect => isLegendaryMeal(effect, "tarRasqueMarrowBrothLegendary") && activeMealEffect(effect), null,
    effect => queueMealDamage(effect, undefined, true));

let hitGroups = new WeakMap();

function fatDie(meal) {
    if (meal.veryRare) return "1d8";
    return mealValue(meal, "1d4", "1d6", "1d10");
}

function mealReduction(actor) {
    let meal = data(
        actor.effects.find(
            (effect) => !effect.disabled && !effect.isSuppressed && recipes[data(effect)?.id]?.fatReduction
        )
    );
    if (meal?.damageType) return {type: meal.damageType, die: fatDie(meal), mealName: recipes[meal.id].fatReduction};
}

Hooks.on("midi-qol.preAllRollsComplete", (workflow) => {
    if (![...workflow.targets].some((token) => token.actor && mealReduction(token.actor))) return;
    let shared = new Map();
    let other = MidiQOL.configSettings().singleConcentrationRoll ? shared : new Map();
    for (let part of [...workflow.damageDetail, ...workflow.bonusDamageDetail]) hitGroups.set(part, shared);
    for (let part of workflow.otherDamageDetail) hitGroups.set(part, other);
});

function calculateMealDamage(wrapped, parts, options = {}) {
    if (!Array.isArray(parts) || options.only === "healing" || options.multiplier <= 0)
        return wrapped(parts, options);
    let incoming = options.midi?.targetUuid;
    let replay = parts.find((part) => part.mmmJello?.[this.uuid])?.mmmJello[this.uuid];
    let saved = options.mmmJelloRoll ?? (!incoming && replay);
    let benefit = saved || ((incoming || options.mmmJelloIncoming) && mealReduction(this));
    let type = benefit?.type;
    if (!type || !parts.some((part) => part.type === type && part.value > 0)) return wrapped(parts, options);
    let fallback = new Map();
    let adjusted = parts.map((part) => {
        if (part.type !== type || part.value <= 0) return part;
        let group = (options.midi?.applyDamage && hitGroups.get(part)) || fallback;
        let hit = group.get(this.uuid);
        if (!hit) {
            let face = saved?.type === type ? saved.face : new Roll(benefit.die).dice[0].randomFace();
            hit = {face, remaining: face, reductions: new WeakMap()};
            group.set(this.uuid, hit);
        }
        let reduction = hit.reductions.get(part);
        if (reduction === undefined) {
            let recorded = (!incoming || saved) && part.mmmJello?.[this.uuid];
            reduction = Math.min(
                hit.remaining,
                part.value,
                recorded?.type === type ? recorded.reduction : Infinity
            );
            hit.reductions.set(part, reduction);
            hit.remaining -= reduction;
        }
        let result = (options.mmmJelloRoll = {
            type,
            face: hit.face,
            die: benefit.die,
            mealName: benefit.mealName
        });
        if (incoming) (part.mmmJello ??= {})[this.uuid] = {...result, reduction};
        let adjustedPart = {...part, value: Math.max(0, part.value - reduction)};
        delete adjustedPart.mmmJello;
        return adjustedPart;
    });
    return wrapped(adjusted, options);
}

Hooks.once("ready", () => {
    for (let type of ["character", "npc"])
        libWrapper.register(
            mod,
            "CONFIG.Actor.dataModels." + type + ".prototype.cantripLevel",
            function (wrapped, spell) {
                return spell?.system.linkedActivity?.item.flags[mod]?.cantripLevel ?? wrapped(spell);
            },
            "MIXED"
        );
    libWrapper.register(
        mod,
        "CONFIG.Actor.documentClass.prototype.calculateDamage",
        calculateMealDamage,
        "WRAPPER"
    );
    libWrapper.register(
        mod,
        "CONFIG.Actor.documentClass.prototype.applyDamage",
        function (wrapped, parts, options = {}) {
            if (!Array.isArray(parts) || !mealReduction(this)) return wrapped(parts, options);
            return wrapped(parts, {...options, mmmJelloIncoming: true});
        },
        "WRAPPER"
    );
});

function magicalActivityDamage(workflow, row) {
    if (!workflow) return false;
    if (workflow.item.type === "spell" || workflow.item.system.properties?.has("mgc")) return true;
    let main = !!workflow.activity.midiProperties?.magicEffect;
    if (!workflow.otherActivity) return main;
    let other = !!workflow.otherActivity.midiProperties?.magicEffect;
    if (row.damageSelector === "otherDamage") return other;
    if (main === other || !MidiQOL.configSettings().singleConcentrationRoll) return main;
    let buckets = row.damageDetails;
    let parts = main ? [...buckets.defaultDamage, ...buckets.bonusDamage] : buckets.otherDamage;
    return qualifiedDamageTotal(parts) > 0;
}

function rememberTypes(actor, details, options, workflow) {
    let marker = actor.effects.find(effect => {
        let meal = data(effect);
        return !effect.disabled && (meal?.uncommon || meal?.rare || meal?.veryRare) &&
            ["jelloShotLegendary", "tarRasqueMarrowBrothLegendary"].includes(meal.id);
    });
    if (!marker || !options) return;
    options.mmmMealDamage = {
        id: marker.id,
        types: details.filter((d) => d.value > 0 && mealDamageTypes.includes(d.type)).map((d) => d.type),
        magical: options.midi?.itemType === "spell" || details.some((d) => d.properties?.has?.("mgc")) ||
            workflow?.item.system.properties?.has("mgc") || workflow?.activity.midiProperties?.magicEffect
    };
}

Hooks.on("dnd5e.calculateDamage", rememberTypes);

function mealRollLabel(roll) {
    return (
        escape(roll.mealName) +
        " · " +
        escape(title(roll.type)) +
        " reduction (" +
        escape(roll.die) +
        "): " +
        Number(roll.face)
    );
}

function recordMealRoll(actorId, damageItem) {
    let buckets = damageItem.damageDetails;
    let merged = damageItem.damageSelector === "combinedDamage" && buckets?.rawdefaultDamage;
    let sources = merged
        ? [
              ...buckets.rawdefaultDamage,
              ...buckets.rawbonusDamage,
              ...(MidiQOL.configSettings().singleConcentrationRoll ? buckets.rawotherDamage : [])
          ]
        : damageItem.rawDamageDetail;
    let roll = sources?.find((part) => part.mmmJello?.[actorId])?.mmmJello[actorId];
    if (!roll) return;
    let result = {
        type: roll.type,
        face: roll.face,
        die: roll.die,
        mealName: roll.mealName
    };
    damageItem.calcDamageOptions.mmmJelloRoll = result;
    damageItem.details.push(mealRollLabel(result));
    if (!merged) return;
    let key = (part) => JSON.stringify([[...(part.properties ?? [])].sort(), Object.entries(part.active ?? {})]);
    let reductions = new Map();
    for (let part of sources) {
        let saved = part.mmmJello?.[actorId];
        if (saved?.type === roll.type)
            reductions.set(key(part), (reductions.get(key(part)) ?? 0) + saved.reduction);
    }
    damageItem.rawDamageDetail = damageItem.rawDamageDetail.map((part) => {
        if (part.type !== roll.type) return part;
        let reduction = reductions.get(key(part)) ?? 0;
        return {...part, mmmJello: {[actorId]: {...result, reduction}}};
    });
    buckets.rawcombinedDamage = damageItem.rawDamageDetail;
}

Hooks.on("midi-qol.preTargetDamageApplication", (token, {workflow, damageItem}) => {
    if (mealReduction(token.actor)) recordMealRoll(token.actor.uuid, damageItem);
    rememberTypes(token.actor, damageItem.damageDetail, damageItem.calcDamageOptions, workflow);
});

Hooks.on("dnd5e.preApplyDamage", (actor, amount, updates, options) => {
    let hit = options?.mmmMealDamage;
    if (hit)
        hit.lostHP =
            updates["system.attributes.hp.value"] < actor.system.attributes.hp.value ||
            updates["system.attributes.hp.temp"] < (actor.system.attributes.hp.temp ?? 0);
});

Hooks.on("dnd5e.applyDamage", (actor, amount, options) => {
    let roll = options?.mmmJelloRoll;
    if (options?.mmmJelloIncoming && roll)
        void ChatMessage.create({speaker: ChatMessage.getSpeaker({actor}), content: mealRollLabel(roll)});
    let hit = options?.mmmMealDamage;
    if (!hit?.lostHP) return;
    hit.lostHP = false;
    let marker = actor.effects.get(hit.id);
    if (marker && !isLegendaryMeal(marker, "jelloShotLegendary") && !isLegendaryMeal(marker, "tarRasqueMarrowBrothLegendary"))
        return queueMealDamage(marker, new Set(hit.types), hit.magical);
});

async function mealStart(effect) {
    let plan = data(effect);
    if (plan.liverSpent) await utils().genericUtils.setFlag(effect, mod, "meal.liverSpent", false);
    await gainSosigTempHP(effect, plan);
}

async function mealAction(workflow) {
    let parent = await fromUuid(workflow.item.flags[mod].mealFeature);
    if (!parent || parent.disabled) return;
    let name = workflow.activity.name;
    if (["Sense Matching Hearts", "Sense Corpses"].includes(name)) {
        let gm = game.users.activeGM;
        if (!gm) return ui.notifications.warn("An active GM adjudicates barriers and creatures off the scene.");
        let actor = workflow.actor;
        let visitor = workflow.token;
        if (!visitor) return;
        let corpses = name === "Sense Corpses";
        let contacts = [];
        for (let doc of visitor.document.parent.tokens) {
            if (!doc.object || !doc.actor || doc.actor.uuid === actor.uuid) continue;
            let dead = doc.actor.statuses.has("dead") || doc.combatant?.defeated;
            if (corpses ? !dead : dead || utils().actorUtils.typeOrRace(doc.actor) !== data(parent).heart)
                continue;
            let distance = MidiQOL.getDistance(visitor, doc.object);
            let unit = String(visitor.document.parent.grid.units)
                .toLowerCase()
                .replace(/^feet$/, "ft");
            let feet = CONFIG.DND5E.movementUnits[unit] ? dnd5e.utils.convertLength(distance, unit, "ft") : null;
            if (distance < 0 || (Number.isFinite(feet) && feet > (mealValue(data(parent), 60, 240, 5280)))) continue;
            let dx = doc.object.center.x - visitor.center.x;
            let dy = doc.object.center.y - visitor.center.y;
            let bearing =
                dx || dy
                    ? ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][
                          (Math.round(Math.atan2(dx, -dy) / (Math.PI / 4)) + 8) % 8
                      ]
                    : "same position";
            contacts.push(
                escape(doc.name) +
                    " (" +
                    bearing +
                    ", " +
                    Math.round(distance) +
                    " " +
                    escape(visitor.document.parent.grid.units) +
                    ")"
            );
        }
        await ChatMessage.create({
            speaker: ChatMessage.getSpeaker({actor}),
            whisper: [gm.id],
            content:
                "<strong>" +
                escape(name) +
                "</strong><p>GM review: check creature anatomy, range, and off-scene contacts. One foot of stone, one inch of common metal, a thin sheet of lead, or three feet of wood or dirt blocks the sense. Give the diner " +
                (corpses ? "direction and distance" : "directions only") +
                ".</p>" +
                (contacts.join(", ") || "No matching tokens found.")
        });
        return;
    }
    if (name === "Change Furniture Form") await changeFurnitureForm(workflow, parent, child);
}


registerItemMacros({
    identifier: "mmmMealAction",
    name: "Meal action",
    midi: {
        item: [
            {pass: "rollFinished", priority: 50, macro: async ({workflow}) => { await mealAction(workflow); }}
        ]
    }
});

registerItemMacros({
    identifier: "mmmMealBenefit",
    name: "Meal benefit",
    midi: {
        actor: [
            {pass: "damageRollComplete", priority: 50, macro: async ({trigger, workflow}) => { await mealAttack(trigger.entity, workflow); }},
            {pass: "targetApplyDamage", priority: 50, macro: ({trigger, workflow, ditem}) => {
                let effect = trigger.entity;
                let recipe = data(effect)?.id;
                if (recipe === "jelloShotLegendary") jelloAfterHit(workflow, ditem, effect);
                if (recipe === "tarRasqueMarrowBrothLegendary")
                    marrowAfterHit(workflow, ditem, effect, row => magicalActivityDamage(workflow, row) || magicalDamage(row.damageDetail));
            }},
            {pass: "targetRollFinished", priority: 50, macro: async ({trigger, workflow}) => { await mealDamaged(trigger.entity, workflow, trigger.token); }}
        ]
    },
    combat: [
        {pass: "turnStart", priority: 50, macro: async ({trigger}) => { await mealStart(trigger.entity); }},
        {pass: "turnEnd", priority: 50, macro: async ({trigger}) => { await mealEnd(trigger.entity, trigger.token); }}
    ]
});

registerItemMacros({
    identifier: "mmmUndeadSpice",
    name: "Undead spice",
    effect: [
        {pass: "deleted", priority: 50, macro: async ({trigger}) => { await endUndeadSpice(trigger.entity); }}
    ]
});

