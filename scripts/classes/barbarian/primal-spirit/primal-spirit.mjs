import {sceneFeet} from "../../../lib/utilities/distance.mjs?mmm=4f20b322f76d35425579";
import {bondedPair, itemBy, linkCompanion, localToken, pickCompanionSpace, confirmSpace, placeCompanion, updateChanged, updateLinkedTokens, setDefeated, withLock, reviewEffects, keepCompanionOptions} from "../../shared/permanent-companions.mjs?mmm=4f20b322f76d35425579";
import {registerItemMacros} from "../../../items/shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";

export let state = actor => actor?.flags?.world?.primalSpirit ?? {};
export let field = key => "flags.world.primalSpirit." + key;
export let level = actor => Number(actor.classes?.barbarian?.system.levels ?? 0);
export let living = actor => actor?.system?.attributes?.hp?.value > 0 && !actor.statuses.has("dead");
export let warn = message => ui.notifications.warn(message);
export let owner = actor => chrisPremades.utils.socketUtils.firstOwner(actor, true);
export let escape = text => foundry.utils.escapeHTML(String(text));
export let feature = actor => itemBy(actor, "primalGuardian") ?? itemBy(actor, "primalStriker") ??
    actor?.items.find(item => item.flags["chris-premades"]?.macros?.midi?.item?.includes("mmmPrimalCompanion"));
export let identifier = item => item?.flags?.["chris-premades"]?.info?.identifier;
export let turn = () => game.combat?.started ? [game.combat.uuid, game.combat.round, game.combat.turn].join(":") : null;
export let units = feet => sceneFeet(canvas.scene, feet);
export function nearby(a, b, feet) {
    if (!a || !b || a.document.parent !== b.document.parent) return false;
    let distance = chrisPremades.utils.tokenUtils.getDistance(a, b, {wallsBlock: true});
    return distance >= 0 && distance <= units(feet);
}

export async function pair(actor) {
    if (actor?.isToken) return {};
    let {barbarian, spirit} = await bondedPair(actor, state, "barbarian", "spirit");
    return feature(barbarian) && itemBy(spirit, "primalWildBond") ? {barbarian, spirit} : {};
}

export function panel(title, text) {
    return `<section class="mmm-primal-spirit"><small><i class="fa-solid fa-paw" aria-hidden="true"></i> PATH OF THE PRIMAL SPIRIT</small><h2>${title}</h2><p>${text}</p></section>`;
}

export async function animate(item, token) {
    if (!token || !globalThis.Sequence || !game.modules.get("sequencer")?.active) return;
    try {
        let {getConfig} = chrisPremades.utils.itemUtils;
        if (!getConfig(item, "playAnimation")) return;
        let file = String(getConfig(item, "spiritVisual") ?? "").trim();
        let opacity = Math.min(1, Math.max(0, Number(getConfig(item, "spiritOpacity") ?? 0.9)));
        if (!file || !opacity) return;
        if (file.startsWith("jb2a.") && !globalThis.Sequencer?.Database?.entryExists(file.replace(/\.\d$/, ""))) return;
        await new Sequence().effect().file(file).atLocation(token).scaleToObject(2).opacity(opacity).play();
    } catch (error) {
        console.warn("Primal Spirit could not play the configured animation.", error);
    }
}

export function choose(actor, title, text, choices) {
    return chrisPremades.utils.dialogUtils.buttonDialog(title, panel(title, text), choices, {userId: owner(actor)});
}

let terrains = ["land", "sea", "sky"];
let types = ["bludgeoning", "piercing", "slashing"];
let forms = ["guardian", "striker"];
let title = text => text[0].toUpperCase() + text.slice(1);
let size = ({form, terrain}) => form === "guardian" && terrain !== "sky" ? 2 : 1;
let attackPath = "system.activities.primalBeastClaws.";
let rageOf = actor => itemBy(actor, "rage");
let rageEffect = actor => chrisPremades.utils.effectUtils.getEffectByIdentifier(actor, "rage");
let managed = (spirit, key) => spirit.effects.find(effect => effect.flags.world?.primalBenefit === key);
let change = (key, value, mode = 5) => ({key, value: String(value), mode, priority: 50});

async function benefit(spirit, key, name, changes) {
    let effect = managed(spirit, key);
    if (!changes) {
        if (effect) await chrisPremades.utils.genericUtils.remove(effect);
    } else if (effect) await updateChanged(effect, {changes});
    else await chrisPremades.utils.effectUtils.createEffect(spirit, {name, img: spirit.img, changes,
        flags: {world: {primalBenefit: key}, dae: {showIcon: false}}}, {animate: false});
}

export async function rageBenefits(barbarian, spirit) {
    let rage = rageEffect(barbarian);
    let active = state(spirit).active && rage && !rage.disabled && !barbarian.statuses.has("dead");
    let changes = [];
    if (active && itemBy(barbarian, "sharedRage")) changes.push(...types.map(type => change("system.traits.dr.value", type, 2)));
    if (active && state(spirit).form === "striker") changes.push(change("flags.midi-qol.advantage.attack.all", 1, 0));
    await benefit(spirit, "rage", "Primal Spirit · Rage", changes.length ? changes : null);
}

function rageDamage(barbarian) {
    let {itemUtils} = chrisPremades.utils;
    let rage = rageOf(barbarian);
    let key = rage && itemUtils.getConfig(rage, "classIdentifier") || "barbarian";
    let scale = rage && itemUtils.getConfig(rage, "scaleIdentifier") || "rage-damage";
    let amount = barbarian.system.scale?.[key]?.[scale];
    return Number(amount?.formula ?? amount?.value ?? amount) || (level(barbarian) >= 16 ? 4 : level(barbarian) >= 9 ? 3 : 2);
}

let traits = {
    primalProtectiveInstinct: ["Protective Instinct", "primalProtection"],
    primalVigilant: ["Vigilant", "primalVigilance1"],
    primalBodyBlock: ["Body Block", "primalBlockTrait", "primalBlockReact"],
    primalEnragedStrikes: ["Enraged Strikes", "primalEnrageFeat"],
    primalHarry: ["Harry", "primalHarryTrait", "primalHarryReact"],
    primalFlyby: ["Flyby", "primalFlybyTrait"],
    primalAquaticAssault: ["Aquatic Assault", "primalWaterTrait"]
};

async function syncTraits(spirit, guardian, terrain) {
    let wanted = guardian ? ["primalProtectiveInstinct", "primalVigilant", "primalBodyBlock"] :
        ["primalEnragedStrikes", {land: "primalHarry", sea: "primalAquaticAssault", sky: "primalFlyby"}[terrain]];
    let remove = spirit.items.filter(item => Object.hasOwn(traits, identifier(item)) && !wanted.includes(identifier(item))).map(i => i.id);
    let create = [];
    for (let key of wanted) {
        if (itemBy(spirit, key)) continue;
        let [name, _id, id] = traits[key];
        let activities = id ? {[id]: {_id: id, type: "utility", name, activation: {type: "reaction", value: 1},
            useConditionText: "false", target: {affects: {type: "self"}, prompt: false}, roll: {prompt: false}}} : {};
        create.push({_id, name, img: spirit.img, type: "feat", system: {source: {rules: "2024"}, type: {value: "monster"}, activities},
            flags: {"chris-premades": {info: {identifier: key, rules: "modern", version: "1.0"}}}});
    }
    let {genericUtils} = chrisPremades.utils;
    if (create.length) await genericUtils.createEmbeddedDocuments(spirit, "Item", create, {keepId: true});
    if (remove.length) await genericUtils.deleteEmbeddedDocuments(spirit, "Item", remove);
}

export async function sync(barbarian, spirit, choice = state(spirit), restore = "") {
    let ranks = level(barbarian);
    let weapon = itemBy(spirit, "primalNaturalWeapon");
    if (!weapon || ranks < 3) throw new Error("A level 3+ Barbarian and a Primal Spirit with its Natural Weapon are required.");
    let {form, terrain, damage} = choice;
    let guardian = form === "guardian", dimension = size(choice);
    let pb = barbarian.system.attributes.prof;
    let {con, str} = barbarian.system.abilities;
    let max = guardian ? 6 + 6 * ranks : 5 + 4 * ranks;
    let languages = barbarian.system.traits.languages;
    let hp = spirit.system.attributes.hp;
    let changes = {
        [field("form")]: form, [field("terrain")]: terrain, [field("damage")]: damage,
        "system.attributes.ac.calc": "natural", "system.attributes.ac.flat": 12 + con.mod,
        "system.attributes.hp.max": max, "system.attributes.hp.formula": ranks + (guardian ? "d10" : "d6"),
        "system.attributes.movement.walk": guardian ? "30" : "40",
        "system.attributes.movement.fly": terrain === "sky" ? guardian ? "40" : "60" : "0",
        "system.attributes.movement.swim": terrain === "sea" ? guardian ? "40" : "60" : "0",
        "system.traits.size": dimension === 2 ? "lg" : "med",
        "system.traits.languages.custom": "Understands " + [...languages.value, languages.custom].filter(Boolean).join(", "),
        "system.abilities.dex.value": guardian ? 12 : 15, "system.abilities.con.value": guardian ? 16 : 15,
        "system.abilities.cha.value": guardian ? 6 : 7,
        "system.bonuses.abilities.check": String(pb), "system.bonuses.abilities.save": String(pb),
        "prototypeToken.actorLink": true, "prototypeToken.width": dimension, "prototypeToken.height": dimension
    };
    let ci = new Set(spirit._source.system.traits.ci.value);
    if (guardian) ci.add("surprised");
    else ci.delete("surprised");
    changes["system.traits.ci.value"] = [...ci];
    if (restore || hp.value > max) changes["system.attributes.hp.value"] = max;
    if (restore) Object.assign(changes, {[field("active")]: true, [field("diedAt")]: null});
    if (restore === "summon") Object.assign(changes, {
        "system.attributes.hp.temp": 0, "system.attributes.hd.spent": 0, [field("replace")]: false,
        [field("command")]: null, [field("acted")]: null, [field("summoned")]: true
    });
    if (restore && restore !== "shape") Object.assign(changes, {"system.attributes.death.success": 0, "system.attributes.death.failure": 0});
    await updateChanged(spirit, changes);
    await benefit(spirit, "pb", "Wild Bond", [change("system.attributes.prof", pb)]);
    await updateChanged(weapon, {
        [attackPath + "attack.bonus"]: String(str.mod + pb),
        [attackPath + "damage.parts"]: [{number: 1, denomination: guardian ? 4 : 8, types: [damage],
            bonus: String(2 + rageDamage(barbarian)), custom: {enabled: false, formula: ""}, scaling: {mode: "", number: 1}}]
    });
    await syncTraits(spirit, guardian, terrain);
    if (!guardian || restore === "summon") await benefit(spirit, "instinct");
    if (restore === "summon") await benefit(spirit, "dodge");
    await updateLinkedTokens(spirit, token => token.width !== dimension || token.height !== dimension ?
        {width: dimension, height: dimension} : undefined);
    await rageBenefits(barbarian, spirit);
}

export async function refresh(barbarian) {
    let {spirit} = await pair(barbarian);
    if (spirit && level(barbarian) >= 3) return withLock(spirit.uuid, () => sync(barbarian, spirit));
}

async function bind(barbarian) {
    let candidates = game.actors.filter(actor => actor.type === "npc" && itemBy(actor, "primalWildBond") &&
        itemBy(actor, "primalNaturalWeapon") && (!state(actor).barbarianUuid || state(actor).barbarianUuid === barbarian.uuid));
    if (!candidates.length) return warn("Import a Primal Spirit from Machinations Companions into the Actors sidebar first.");
    let spirit = await chrisPremades.utils.dialogUtils.selectDocumentDialog("Bind Permanent Spirit",
        panel("One spirit, many forms", "Choose a sidebar actor. Its inventory, art and ownership persist through every transformation."), candidates, {userId: owner(barbarian)});
    if (!spirit) return;
    await withLock(spirit.uuid, async () => {
        let old = state(barbarian).spiritUuid;
        if (old && old !== spirit.uuid && await fromUuid(old)) return warn("This Barbarian already has a bound spirit.");
        if (state(spirit).barbarianUuid && state(spirit).barbarianUuid !== barbarian.uuid) return warn("That spirit is already bound.");
        await linkCompanion(barbarian, spirit, {[field("barbarianUuid")]: barbarian.uuid, [field("role")]: "spirit"});
        await updateChanged(barbarian, {[field("spiritUuid")]: spirit.uuid, [field("role")]: "barbarian"});
        await sync(barbarian, spirit);
        ui.notifications.info(spirit.name + " is bound. Use Summon to place your spirit.");
    });
}

async function pickForm(actor, spirit, preferred, changing) {
    let options = forms.flatMap(form => terrains.map(terrain => ({form, terrain})))
        .filter(row => !changing || row.form !== state(spirit).form || row.terrain !== state(spirit).terrain)
        .sort((a, b) => Number(b.form === preferred) - Number(a.form === preferred));
    let selection = await choose(actor, changing ? "Shape of the Wild" : "Call the Spirit",
        "Guardians shield nearby creatures. Strikers gain Harry on land, Aquatic Assault at sea or Flyby in the sky.",
        options.map(({form, terrain}) => {
            let guardian = form === "guardian";
            let movement = terrain === "land" ? "Walk " + (guardian ? 30 : 40) :
                (terrain === "sea" ? "Swim " : "Fly ") + (guardian ? 40 : 60);
            let hp = guardian ? 6 + level(actor) * 6 : 5 + level(actor) * 4;
            return [title(form) + " · " + title(terrain) + " — " + hp + " HP · " + movement + " ft.", form + terrain];
        }));
    let choice = options.find(row => row.form + row.terrain === selection);
    if (!choice) return;
    let damage = await choose(actor, "Natural Weapon", "Choose the damage type for this form.", types.map(type => [title(type), type]));
    if (types.includes(damage)) return {...choice, damage};
}

export async function spend(item, work) {
    if (!(item?.system.uses.value > 0)) return warn("No uses remain.");
    let spent = Number(item.system.uses.spent ?? 0);
    await chrisPremades.utils.genericUtils.update(item, {"system.uses.spent": spent + 1});
    try {
        await work();
    } catch (error) {
        if (item.system.uses.spent === spent + 1) await chrisPremades.utils.genericUtils.update(item, {"system.uses.spent": spent});
        throw error;
    }
}

let terminal = effect => [...effect.statuses].some(id => ["dead", "defeated", "bleeding-out", "stable", "unconscious"].includes(id));
async function restoreLife(spirit, removals = []) {
    let {genericUtils} = chrisPremades.utils;
    let ids = new Set(spirit.effects.filter(terminal).map(effect => effect.id));
    for (let row of removals) {
        if (row.id === "exhaustion") await updateChanged(spirit, {"system.attributes.exhaustion": 0});
        else if (row.effect?.parent === spirit) ids.add(row.effect.id);
    }
    if (ids.size) await genericUtils.deleteEmbeddedDocuments(spirit, "ActiveEffect", [...ids]);
    await setDefeated(spirit, false);
}

function canRevive(spirit, token) {
    let died = state(spirit).diedAt;
    let elapsed = game.time.worldTime - died;
    return state(spirit).active && Number.isFinite(died) && elapsed >= 0 && elapsed <= 3600 &&
        spirit.statuses.has("dead") &&
        nearby(token, localToken(spirit), 5);
}

async function transform(barbarian, spirit, token, item, changing) {
    let old = state(spirit);
    let available = () => changing ? state(spirit).active && living(spirit) && localToken(spirit) &&
        item.system.uses.value > 0 && level(barbarian) >= 14 : !state(spirit).summoned || state(spirit).replace;
    if (!available()) return warn(changing ? "A living spirit on this scene and a Shape of the Wild use are required." : "Finish a Long Rest before replacing your spirit.");
    let preferred = changing ? old.form : item.system.identifier === "primal-guardian" ? "guardian" : "striker";
    let choice = await pickForm(barbarian, spirit, preferred, changing);
    if (!choice) return;
    let dimension = size(choice);
    let location, removals;
    if (!changing) {
        location = await pickCompanionSpace(token, spirit, dimension, 5 + (dimension - 1) * 2.5, "Place your primal spirit");
        if (!location) return;
        removals = await reviewEffects(spirit, spirit.effects.filter(e => !e.flags.world?.primalBenefit && !terminal(e)), {
            title: "Primal Spirit · GM Review", content: panel("A new form", "Select effects to clear on replacement. Cancel to leave the spirit unchanged.")
        });
        if (!removals) return;
    }
    if (!available() || (await pair(barbarian)).spirit !== spirit || barbarian.statuses.has("dead") ||
        barbarian.items.get(item.id) !== item || (changing && choice.form === state(spirit).form && choice.terrain === state(spirit).terrain)) return;
    if (changing) return spend(item, async () => {
        await sync(barbarian, spirit, choice, "shape");
        void animate(item, localToken(spirit));
    });
    let placement = confirmSpace(location);
    if (!placement) return;
    let placed = await placeCompanion(placement, {width: dimension, height: dimension});
    if (!placed) return;
    await sync(barbarian, spirit, choice, "summon");
    await restoreLife(spirit, removals);
    await updateLinkedTokens(spirit, doc => doc.parent !== canvas.scene && !doc.hidden ? {hidden: true} : undefined);
    void animate(item, placed.object);
}

let used = new WeakSet();
async function beforeUse({activity, actor, token}) {
    if (activity.id === "primalTranceExit") return;
    let problem;
    if (actor.isToken || actor.statuses.has("dead")) problem = "Use the linked Barbarian token.";
    else if (actor.effects.some(e => e.flags.world?.skinrider?.beast)) problem = "Exit Skinrider’s Trance first.";
    else if (["primalSpiritHeal", "primalGiveAttack", "JIT2WvPlOmZzE51L", "utilityBonuclNe0"].includes(activity.id)) {
        let {spirit} = await pair(actor);
        let key = turn();
        if (!spirit || !state(spirit).active || !localToken(spirit)) problem = "Place your active spirit on this scene first.";
        else if (activity.id === "primalSpiritHeal") {
            if (!canRevive(spirit, token) || !rageOf(actor)?.system.uses.value) problem = "Revival requires touch, one Rage and a spirit dead for at most one hour.";
        } else if (!living(spirit)) problem = "Your spirit must be alive.";
        else if (activity.id === "utilityBonuclNe0") {
            if (!activity.item.system.uses.value || level(actor) < 14) problem = "Shape of the Wild needs an available use at level 14.";
        } else if (key && (game.combat.combatant?.actor !== actor || state(spirit).acted === key || state(spirit).command === key))
            problem = "Command once on your turn before your spirit acts.";
    }
    if (problem) {
        warn(problem);
        return true;
    }
}
export let preflight = {pass: "preTargeting", priority: 50, macro: beforeUse};

export async function use({workflow}) {
    if (workflow.aborted || used.has(workflow)) return;
    used.add(workflow);
    let {actor, activity, token} = workflow;
    let item = actor.items.get(workflow.item.id);
    let id = activity.id;
    if (actor.isToken || !item || level(actor) < 3 || actor.statuses.has("dead")) return warn("Use a linked, living Barbarian of level 3 or higher.");
    return withLock(actor.uuid, async () => {
        if (id === "primalSpiritBind") return bind(actor);
        if (id === "primalGiftRefill") {
            if (item.system.uses.value > 0) return warn("This feature is already available.");
            if (!rageOf(actor)?.system.uses.value) return warn("One use of CPR Rage is required.");
            if (await choose(actor, "Restore " + escape(item.name), "Spend one Rage without entering Rage?", [["Restore", "yes"], ["Cancel", "no"]]) !== "yes") return;
            if (!item.system.uses.value) await spend(rageOf(actor), () => updateChanged(item, {"system.uses.spent": 0}));
            return;
        }
        let {spirit} = await pair(actor);
        if (!spirit) return warn("Use Bind Permanent Spirit first.");
        if (id === "primalSpiritSync") return refresh(actor);
        if (!token || token.document.parent !== canvas.scene) return warn("Place your Barbarian on the current scene first.");
        return withLock(spirit.uuid, async () => {
            if (id === "primalSpiritCall" || id === "utilityBonuclNe0")
                return transform(actor, spirit, token, item, id === "utilityBonuclNe0");
            if (id === "primalSpiritHeal") {
                if (!canRevive(spirit, token)) return warn("Touch your dead spirit within one hour of its death.");
                if (!rageOf(actor)?.system.uses.value) return warn("One use of CPR Rage is required.");
                if (await choose(actor, "Revive Companion", "Spend one Rage to return your spirit to full HP?", [["Revive", "yes"], ["Cancel", "no"]]) !== "yes") return;
                if (canRevive(spirit, token) && (await pair(actor)).spirit === spirit) await spend(rageOf(actor), async () => {
                    await sync(actor, spirit, state(spirit), "revive");
                    await restoreLife(spirit);
                });
                return;
            }
            if (!state(spirit).active || !living(spirit) || !localToken(spirit)) return warn("Your living spirit must be on this scene.");
            let key = turn();
            if (key && (game.combat.combatant.actor?.uuid !== actor.uuid || state(spirit).acted === key || state(spirit).command === key))
                return warn("Command once during your turn before the spirit acts.");
            await updateChanged(spirit, {[field("command")]: key, [field("strikeOnly")]: id === "primalGiveAttack"});
            ui.notifications.info(id === "primalGiveAttack" ? "Forgo one attack. Use Natural Weapon on the spirit’s sheet." : "Choose the spirit’s action on its sheet.");
        });
    });
}

async function ownerDeath({trigger}) {
    let {barbarian, spirit} = await pair(trigger.actor);
    if (!spirit || !state(spirit).active) return;
    await updateChanged(spirit, {[field("active")]: false, [field("replace")]: false});
    await updateLinkedTokens(spirit, doc => doc.hidden ? undefined : {hidden: true});
    await rageBenefits(barbarian, spirit);
}

async function ownerEffect({trigger}) {
    let actor = trigger.entity.actor;
    if (identifier(trigger.target) !== "rage" || feature(actor) !== trigger.entity) return;
    let {spirit} = await pair(actor);
    if (spirit) await rageBenefits(actor, spirit);
}

export function registerBond(combat) {
    keepCompanionOptions("primalGuardian", "primalStriker", "shapeOfTheWild", "skinridersTrance");
    registerItemMacros({identifier: "mmmPrimalCompanion", name: "Primal Companion",
        midi: {item: [preflight, {pass: "rollFinished", priority: 50, macro: use}]}, combat,
        death: [{pass: "dead", priority: 50, macro: ownerDeath}],
        effect: ["actorCreated", "actorDeleted"].map(pass => ({pass, priority: 50, macro: ownerEffect})),
        item: ["actorCreated", "actorDeleted", "actorUpdated"].map(pass => ({pass, priority: 50, macro: ({trigger}) => {
            if (feature(trigger.actor) !== trigger.entity) return;
            if (trigger.item.type === "class" || identifier(trigger.item) === "sharedRage" ||
                (trigger.item === trigger.entity && trigger.updates?.flags?.["chris-premades"]?.config)) return refresh(trigger.actor);
        }})),
        rest: [{pass: "long", priority: 50, macro: async ({actor}) => {
            let {spirit} = await pair(actor);
            if (spirit) await updateChanged(spirit, {[field("replace")]: true});
        }}]
    });
}

Hooks.on("updateActor", (actor, delta) => {
    if (!delta.system?.abilities && !delta.system?.traits?.languages) return;
    if (actor.isToken || !state(actor).spiritUuid || !game.users.activeGM?.isSelf) return;
    return refresh(actor);
});
