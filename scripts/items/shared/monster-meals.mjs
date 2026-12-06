import {registerItemMacros} from "./register-item-macros.mjs";
import {abolethRamenLegendary, abolethRamenLegendaryTrigger} from "../legendary/shared/aboleth-ramen.mjs";
import {buttons, promptSession} from "../../prompts.mjs";
import {dumpleyengsLegendary} from "../legendary/shared/dumpleyengs.mjs";
import {gainSosigTempHP, skrapyardSosigLegendary} from "../legendary/shared/skrapyard-sosig.mjs";
import {jelloShotLegendary} from "../legendary/shared/jello-shot.mjs";
import {magnetiteCurryLegendary, magnetiteCurryLegendaryTrigger} from "../legendary/shared/magnetite-curry.mjs";
import {mushroomMelangeLegendary} from "../legendary/shared/mushroom-melange.mjs";
import {rakoyakiLegendary, rakoyakiLegendaryTrigger} from "../legendary/shared/rakoyaki.mjs";
import {mealEnd, suneaterSteakAndEggsLegendary} from "../legendary/shared/suneater-steak-and-eggs.mjs";
import {tarRasqueMarrowBrothLegendary} from "../legendary/shared/tar-rasque-marrow-broth.mjs";
import {tongueTwisterTartLegendary} from "../legendary/shared/tongue-twister-tart.mjs";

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

let recipes = {
    abolethRamenLegendary,
    dumpleyengsLegendary,
    jelloShotLegendary,
    magnetiteCurryLegendary,
    mushroomMelangeLegendary,
    rakoyakiLegendary,
    skrapyardSosigLegendary,
    suneaterSteakAndEggsLegendary,
    tarRasqueMarrowBrothLegendary,
    tongueTwisterTartLegendary
};

let mealTriggers = {
    abolethRamenLegendary: abolethRamenLegendaryTrigger,
    magnetiteCurryLegendary: magnetiteCurryLegendaryTrigger,
    rakoyakiLegendary: rakoyakiLegendaryTrigger
};

let choices = {
    spice: ["celestial", "elemental", "fey", "fiend", "plant", "undead"],
    egg: ["aberration", "beast", "dragon", "fey", "humanoid", "monstrosity"],
    brain: ["aberration", "celestial", "construct", "fey", "fiend", "humanoid"]
};

let plans = new WeakMap();

let claim = new WeakMap();

let pendingLiver = new WeakSet();

let when = new WeakMap();

let data = (e) => e?.flags?.[mod]?.meal;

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

export async function prepareMeal(workflow) {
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
    let plan = {id, ...recipe};
    if (flags?.uncommonMeal) {
        plan.uncommon = true;
        if (id === "dumpleyengsLegendary") plan.senses = "Detect Magic 10 ft; sense matching hearts within 60 ft";
        if (id === "mushroomMelangeLegendary") plan.senses = "Sense corpses within 60 ft; Speak with Plants";
    }
    let session = promptSession(workflow.actor);
    if (plan.fatReduction) {
        let options = mealDamageTypes.map((type) => [title(type), type]);
        if (plan.uncommon)
            options.push(
                ["Roll among a dragon or giant's associated types", "random"],
                ["Fat with no associated damage type", "none"]
            );
        let selected =
            fixedType ??
            (await buttons(session, workflow.item.name, "Which damage type does this serving reduce?", options));
        if (plan.uncommon && selected === "random") {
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
        else if (selected !== "none" || !plan.uncommon) return true;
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

async function spellDocument(name) {
    for (let pack of game.packs.filter((p) => p.documentName === "Item" && p.visible)) {
        let index = await pack.getIndex();
        let match = index.find((i) => i.type === "spell" && i.name.toLowerCase() === name.toLowerCase());
        if (match) return match.uuid;
    }
    return game.items.find((i) => i.type === "spell" && i.name.toLowerCase() === name.toLowerCase())?.uuid;
}

function benefits(plan) {
    let changes = [];
    let notes = plan.senses ? [plan.senses] : [];
    if (plan.damageType)
        notes.push("Reduce incoming " + plan.damageType + " damage by " + fatDie(plan) + " before resistance");
    if (plan.heart)
        notes.push(
            "Sense the direction of " +
                plan.heart +
                (plan.uncommon ? " hearts within 60 feet" : " hearts within one mile")
        );
    if (plan.egg === "aberration")
        notes.push(
            "Extra grappling tentacle (Strength modifier " +
                (plan.uncommon || plan.id === "skrapyardSosigLegendary" ? "+0" : "+6") +
                ")"
        );
    if (plan.egg === "beast") notes.push("Advantage on GM-designated environmental saves");
    if (plan.egg === "fey")
        notes.push(
            "Chameleon Skin grants bonus-action Hide in light obscurement. Standing still on your last turn hinders sight-based Perception."
        );
    if (plan.egg === "monstrosity")
        changes.push(edit("system.attributes.ac.min", (plan.uncommon ? "12" : "15") + " + @abilities.dex.mod", 4));
    if (plan.egg === "humanoid")
        changes.push(edit("system.attributes.movement." + (plan.uncommon ? "swim" : "fly"), 30, 4));
    if (plan.brain === "aberration")
        notes.push("Telepathy " + (plan.uncommon ? 30 : 900) + " ft with a visible creature sharing a language");
    let ability = {celestial: "cha", construct: "int", fey: "wis", fiend: "cha"}[plan.brain];
    if (ability)
        changes.push(edit("system.abilities." + ability + ".bonuses.check", plan.uncommon ? "1" : "4", 2));
    if (plan.skill)
        changes.push(edit("system.skills." + plan.skill + ".bonuses.check", plan.uncommon ? "1" : "4", 2));
    if (plan.spice === "celestial") {
        notes.push("Continuous Feather Fall");
        if (!plan.uncommon) changes.push(edit("system.attributes.movement.fly", 60, 4));
    }
    if (plan.spice === "fey")
        notes.push(plan.uncommon ? "Detect Evil and Good" : "Detect Evil and Good; Detect Thoughts (DC 17)");
    if (plan.spice === "plant") notes.push("Speak with Plants");
    if (plan.spice === "fiend")
        notes.push(
            "Gain " + (plan.uncommon ? "2d4" : "8d4") + " temporary hit points at the start of each minute"
        );
    if (!plan.uncommon && plan.spice === "elemental" && plan.id === "tarRasqueMarrowBrothLegendary")
        notes.push("Cast " + plan.spell + " at will as a 17th-level caster");
    if (plan.id === "rakoyakiLegendary")
        notes.push(
            plan.uncommon
                ? "Cantrips cannot affect or detect you without your consent"
                : "Spells of level 3 or lower cannot detect you without your consent"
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
                parts: [{number: 1, denomination: plan.uncommon ? 6 : 12, bonus: "@mod", types: ["piercing"]}]
            }
        });
        list.push(bite);
    }
    if (plan.id === "tongueTwisterTartLegendary") list.push(activity("Change Furniture Form"));
    if (plan.heart) list.push(activity("Sense Matching Hearts"));
    if (plan.id === "mushroomMelangeLegendary") list.push(activity("Sense Corpses"));
    if (plan.spell) {
        let uuid =
            plan.spell === "Daydream"
                ? "Compendium.motos-meticulous-machinations.machinations-spells.Item.OnA11mGnKrxGHGnL"
                : await spellDocument(plan.spell);
        if (uuid) {
            let cast = activity(plan.spell, "cast");
            Object.assign(cast, {
                activation: {override: false},
                duration: {override: false},
                target: {override: false},
                range: {override: false},
                spell: {
                    uuid,
                    spellbook: false,
                    properties: ["vocal", "somatic", "material"],
                    challenge: {override: plan.spell === "Daydream", save: plan.uncommon ? 13 : 17}
                }
            });
            if (plan.spell === "Daydream") {
                cast.spell.level = 1;
                cast.consumption.targets = [{type: "activityUses", value: "1"}];
                cast.uses = {max: "1", spent: 0, recovery: []};
            }
            list.push(cast);
        } else
            ui.notifications.warn(
                "No accessible spell item for " + plan.spell + ". Resolve this meal’s spell at the table."
            );
    }
    if (!list.length) return;
    let flags = {
        [mod]: {mealFeature: parent.uuid},
        [cpr]: {macros: {midi: {item: ["mmmMealAction"]}}}
    };
    if (plan.id === "tarRasqueMarrowBrothLegendary" && plan.spice === "elemental")
        flags[mod].cantripLevel = plan.uncommon ? 1 : 17;
    await utils().itemUtils.createItems(
        actor,
        [
            {
                name: item.name,
                type: "feat",
                img: item.img,
                system: {activities: Object.fromEntries(list.map((a) => [a._id, a]))},
                flags
            }
        ],
        {parentEntity: parent}
    );
}

export async function serveMeal(workflow) {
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
            let roll = await new Roll(plan.uncommon ? "2d4" : "8d4").evaluate();
            hpBonus = roll.total;
            if (plan.uncommon || plan.id === "tarRasqueMarrowBrothLegendary") flags.undeadIncrease = hpBonus;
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
        if (plan.uncommon && flags.undeadIncrease) macros.effect = ["mmmUndeadSpice"];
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

Hooks.on("deleteActiveEffect", (effect, options, userId) => {
    if (userId !== game.user.id || effect.flags?.[cpr]?.macros?.effect?.includes("mmmUndeadSpice") || effect.flags?.[cpr]?.embeddedMacros?.some((m) => m.name === "endUndeadSpice"))
        return;
    return endUndeadSpice(effect);
});

let expiredSpice = new WeakSet();

export function endUndeadSpice(effect) {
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

export async function mealAttack(effect, workflow) {
    if (!workflow.activity?.hasAttack && workflow.activity?.type !== "attack") return;
    let target = workflow.hitTargets.first();
    if (!target) return;
    let meal = data(effect);
    if (meal.flesh) await bonus(effect, workflow, target, "flesh", meal.uncommon ? "1" : "4", meal.flesh);
    let blood = [...workflow.hitTargets].find((t) => utils().actorUtils.typeOrRace(t.actor) === meal.blood);
    let type = workflow.damageRolls[0]?.options.type;
    if (meal.blood && blood && type)
        await bonus(effect, workflow, blood, "blood", meal.uncommon ? "1d4" : "1d10", type);
    let empower = effect.parent.effects.find((e) => e.flags[mod]?.empowered === effect.uuid && !e.disabled);
    if (empower) {
        await utils().genericUtils.remove(empower);
        if (workflow.hitTargets.size === 1)
            await utils().workflowUtils.bonusDamage(workflow, meal.uncommon ? "1d4" : "4d4", {
                damageType: "necrotic"
            });
        else
            await utils().workflowUtils.applyDamage(
                [target],
                (
                    await new Roll(
                        meal.uncommon ? (workflow.isCritical ? "2d4" : "1d4") : workflow.isCritical ? "8d4" : "4d4"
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

export async function mealDamaged(effect, workflow, token) {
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
            (await new Roll(meal.uncommon ? "1d4" : "1d10").evaluate()).total,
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
    if (meal.id !== "jelloShotLegendary") return;
    let existing = effect.parent.effects.filter((e) => e.flags[mod]?.jello === effect.uuid && !e.disabled);
    for (let e of existing) types.delete(e.flags[mod].damageType);
    let room = (meal.uncommon ? 1 : 2) - existing.length;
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
        if (!types.has(type)) return;
        types.delete(type);
        await child(effect, "Jello Shot · " + title(type), 60, {jello: effect.uuid, damageType: type}, [
            edit("system.traits.dr.value", type, 2)
        ]);
        room--;
    }
}

let damageQueue = new Map();

let hitGroups = new WeakMap();

let oldFatTypes = {
    aberration: "psychic",
    beast: "cold",
    celestial: "radiant",
    construct: "lightning",
    fey: "poison",
    fiend: "fire",
    monstrosity: "thunder",
    ooze: "acid",
    plant: "poison",
    undead: "necrotic"
};

function fatDie(meal) {
    return meal.uncommon ? "1d4" : "1d10";
}

function mealReduction(actor) {
    let meal = data(
        actor.effects.find(
            (effect) => !effect.disabled && !effect.isSuppressed && recipes[data(effect)?.id]?.fatReduction
        )
    );
    let type = meal?.damageType ?? oldFatTypes[meal?.fat];
    if (type) return {type, die: fatDie(meal), mealName: recipes[meal.id].fatReduction};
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
            die: benefit.die ?? "1d10",
            mealName: benefit.mealName ?? "Jello Shot"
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

function rememberTypes(actor, details, options) {
    let marker = actor.effects.find(
        (e) => !e.disabled && ["jelloShotLegendary", "tarRasqueMarrowBrothLegendary"].includes(data(e)?.id)
    );
    if (!marker || !options) return;
    options.mmmMealDamage = {
        id: marker.id,
        types: details.filter((d) => d.value > 0 && mealDamageTypes.includes(d.type)).map((d) => d.type),
        magical: options.midi?.itemType === "spell" || details.some((d) => d.properties?.has?.("mgc"))
    };
}

Hooks.on("dnd5e.calculateDamage", rememberTypes);

function mealRollLabel(roll) {
    return (
        escape(roll.mealName ?? "Jello Shot") +
        " · " +
        escape(title(roll.type)) +
        " reduction (" +
        escape(roll.die ?? "1d10") +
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
        die: roll.die ?? "1d10",
        mealName: roll.mealName ?? "Jello Shot"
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
    rememberTypes(token.actor, damageItem.damageDetail, damageItem.calcDamageOptions);
    let details = damageItem.calcDamageOptions?.mmmMealDamage;
    if (details && (workflow.item.system.properties?.has("mgc") || workflow.activity.midiProperties?.magicEffect))
        details.magical = true;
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
    let previous = damageQueue.get(actor.uuid) ?? Promise.resolve();
    let next = previous
        .then(async () => {
            let marker = actor.effects.get(hit.id);
            if (marker && !marker.disabled) await afterMealDamage(marker, new Set(hit.types), hit.magical);
        })
        .catch((e) => console.warn("Machinations could not apply a meal benefit", e));
    damageQueue.set(actor.uuid, next);
    void next.finally(() => {
        if (damageQueue.get(actor.uuid) === next) damageQueue.delete(actor.uuid);
    });
});

export async function mealStart(effect) {
    let plan = data(effect);
    if (plan.liverSpent) await utils().genericUtils.setFlag(effect, mod, "meal.liverSpent", false);
    await gainSosigTempHP(effect, plan);
}

export async function mealAction(workflow) {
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
            if (distance < 0 || (Number.isFinite(feet) && feet > (data(parent).uncommon ? 60 : 5280))) continue;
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
    if (name !== "Change Furniture Form") return;
    let old = workflow.actor.effects.find((e) => e.flags[mod]?.furniture === parent.uuid);
    if (old) await utils().genericUtils.remove(old);
    else
        await child(
            parent,
            "Furniture Form · Investigation DC " + (data(parent).uncommon ? 13 : 17),
            null,
            {furniture: parent.uuid},
            [edit("system.attributes.movement.walk", 5)]
        );
}

Hooks.on("preUpdateItem", (item, changes) => {
    if (!item.flags?.[mod]?.mealFeature) return;
    let cast = item.system.activities.find((a) => a.type === "cast" && a.name === "Daydream");
    if (!cast || cast.uses.spent) return;
    let spent = foundry.utils.getProperty(
        foundry.utils.expandObject(changes),
        "system.activities." + cast.id + ".uses.spent"
    );
    if (spent === 1)
        foundry.utils.setProperty(changes, "flags." + mod + ".daydreamAt", game.time.worldTime + 3600);
});

Hooks.on("updateWorldTime", async (time) => {
    if (game.users.activeGM?.id !== game.user.id) return;
    let actors = new Set([
        ...game.actors,
        ...[...game.scenes].flatMap((s) =>
            s.tokens
                .filter((t) => !t.actorLink)
                .map((t) => t.actor)
                .filter(Boolean)
        )
    ]);
    for (let actor of actors) {
        for (let item of actor.items.filter((i) => i.flags[mod]?.daydreamAt && i.flags[mod].daydreamAt <= time)) {
            let act = item.system.activities.find((a) => a.name === "Daydream");
            if (act)
                await item.update({
                    ["system.activities." + act.id + ".uses.spent"]: 0,
                    ["flags." + mod + ".-=daydreamAt"]: null
                });
        }
        for (let e of actor.effects.filter((e) => !e.disabled && !e.isSuppressed && data(e)?.spice === "fiend")) {
            let minute = Math.floor((time - e.duration.startTime) / 60);
            let previous = when.get(e) ?? data(e).minute ?? 0;
            if (!Number.isFinite(minute) || minute <= previous || minute >= 480) continue;
            when.set(e, minute);
            let hp = actor.system.attributes.hp.temp ?? 0;
            for (let tick = previous; tick < minute && hp < (data(e).uncommon ? 8 : 32); tick++)
                hp = Math.max(hp, (await new Roll(data(e).uncommon ? "2d4" : "8d4").evaluate()).total);
            if (hp > (actor.system.attributes.hp.temp ?? 0)) await actor.update({"system.attributes.hp.temp": hp});
            await utils().genericUtils.setFlag(e, mod, "meal.minute", minute);
        }
    }
});

export {data, mod, utils};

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

export function prepareMealTrigger({workflow}) {
    return prepareMeal(workflow);
}

export function serveMealTrigger({workflow}) {
    return serveMeal(workflow);
}
