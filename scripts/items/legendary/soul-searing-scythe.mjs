import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";
import {buttons} from "../../lib/utilities/prompts.mjs?mmm=809d70322e7e450942f5";
import {identifier, moduleId, wearing} from "../../lib/utilities/item.mjs?mmm=809d70322e7e450942f5";

let cpr = "chris-premades";
let scytheId = "soulSearingScythe";
let scytheActivities = {
    attack: "attackSoulSScyth", kindle: "ScytheKindle0001", quench: "ScytheQuench0001",
    fire: "attackRestricteI", save: "attackRestricte1"
};
let scytheStun = "ScytheStunned001";
let flameFlag = "soulSearingFlame";
let markFlag = "soulSearingSoulDestroyed";
let handled = new WeakSet();
let igniting = new Set();
let prompts = new Set();
let escape = value => foundry.utils.escapeHTML(String(value));
let utils = () => chrisPremades.utils;

let flameOf = item => item.actor?.effects.find(effect => effect.flags[moduleId]?.[flameFlag] === item.uuid);
function vulnerableSoul(actor) {
    let type = actor?.system.details?.type;
    return Boolean(actor && !["vehicle", "group"].includes(actor.type) &&
        !["construct", "undead", "object"].includes(String(type?.value ?? type ?? utils().actorUtils.typeOrRace(actor)).toLowerCase()));
}

function fireAbsorption(actor) {
    let absorption = actor.system.traits?.da;
    return absorption?.value?.has?.("fire") || Number(absorption?.fire) < 0 ||
        Boolean(actor?.items.some(item => [item.system.identifier, identifier(item), item.name]
            .some(value => /^(?:fire[- ]?absorption)$/i.test(value ?? ""))));
}

function panel(title, content) {
    return `<section style="padding:14px 16px;border:1px solid #c48153;border-radius:10px;background:linear-gradient(130deg,#3b211c,#261b2c);color:#ffe9d2;overflow-wrap:anywhere">
        <h2 style="border:0;margin:0 0 8px;color:#ffc185">${escape(title)}</h2><p style="margin:0">${content}</p>
    </section>`;
}

async function animate(item, target, key, effect) {
    try {
        let config = item.flags[cpr]?.config;
        let file = config?.[key]?.trim();
        if (!target || !config?.playAnimation || !file || !globalThis.Sequence ||
            (file.startsWith("jb2a.") && !globalThis.Sequencer?.Database?.entryExists(file))) return;
        let animation = new Sequence().effect().file(file).scaleToObject(1.5);
        if (effect) {
            if (!effect.active) return;
            animation.attachTo(target).belowTokens().opacity(Math.clamp(Number(config.ringOpacity ?? 0.45), 0, 1))
                .fadeIn(350).fadeOut(350).persist().tieToDocuments(effect);
        } else animation.atLocation(target);
        await animation.play();
    } catch (error) {
        console.warn("Machinations could not play the Soul-Searing Scythe animation", error);
    }
}

function tokensFor(workflow) {
    let docs = new Map();
    if (workflow.token) docs.set(workflow.token.document.uuid, workflow.token.document);
    for (let doc of workflow.actor.getActiveTokens(true, true)) docs.set(doc.uuid, doc);
    return [...docs.values()];
}

async function kindle(workflow, item) {
    if (!wearing(item)) return ui.notifications.warn("Equip and attune the scythe before igniting it.");
    if (flameOf(item)?.active || igniting.has(item.uuid)) return;
    igniting.add(item.uuid);
    try {
        await lightScythe(workflow, item);
    } finally {
        igniting.delete(item.uuid);
    }
}

async function lightScythe(workflow, item) {
    let template = item.effects.get("ScytheAblaze0001");
    if (!template) return ui.notifications.warn("Reapply the Soul-Searing Scythe Medkit to enable Ablaze.");
    let previous = flameOf(item);
    if (previous) await utils().genericUtils.remove(previous);
    let {_id, ...data} = template.toObject();
    let atl = game.modules.get("ATL")?.active;
    let radius = field => Number(data.changes.find(change => change.key === "ATL.light." + field)?.value ?? 0);
    let lights = atl ? [] : tokensFor(workflow).map(doc => [doc, {
        before: {bright: doc.light.bright, dim: doc.light.dim},
        bright: Math.max(radius("bright"), doc.light.bright), dim: Math.max(radius("dim"), doc.light.dim)
    }]);
    if (!atl) data.changes = data.changes.filter(change => !change.key.startsWith("ATL."));
    data.origin = item.uuid;
    data.img = item.img;
    data.flags[moduleId] = {[flameFlag]: item.uuid, lights: lights.map(([doc, light]) => ({uuid: doc.uuid, ...light}))};
    let effect = await utils().effectUtils.createEffect(item.actor, data, {animate: false});
    if (!effect) return;
    if (!wearing(item) || !item.actor.items.has(item.id)) return utils().genericUtils.remove(effect);
    for (let [doc, data] of lights) {
        if (!effect.parent.effects.has(effect.id) || !wearing(item)) break;
        await utils().genericUtils.update(doc, {"light.bright": data.bright, "light.dim": data.dim});
    }
    void animate(item, workflow.token, "flameAnimation");
    void animate(item, workflow.token, "ringAnimation", effect);
}

async function stow({trigger: {entity: item}}) {
    if (item.actor && !wearing(item)) {
        let effect = flameOf(item);
        if (effect) await utils().genericUtils.remove(effect);
    }
}

async function restoreLights(effect, _options, userId) {
    if (game.user.id !== userId) return;
    let data = effect.flags[moduleId];
    if (!data?.[flameFlag] || !data.lights?.length) return;
    for (let snapshot of data.lights) {
        let doc = await fromUuid(snapshot.uuid);
        if (!doc) continue;
        let updates = {};
        for (let field of ["bright", "dim"]) {
            if (doc.light[field] === snapshot[field] && doc.light[field] !== snapshot.before[field]) {
                updates["light." + field] = snapshot.before[field];
            }
        }
        if (Object.keys(updates).length) await utils().genericUtils.update(doc, updates);
    }
}

async function prepareFlames({workflow}) {
    if (workflow.aborted || workflow.activity.id !== scytheActivities.attack ||
        workflow.otherActivity?.id !== scytheActivities.fire) return;
    let rolls = workflow.otherDamageRolls;
    if (!rolls?.length) return;
    let hits = [...workflow.otherDamageMatches ?? []].filter(token => token.actor);
    if (!hits.length) return;
    let necrotic = hits.every(token => fireAbsorption(token.actor));
    for (let roll of rolls) {
        let properties = new Set(roll.options.properties);
        properties.add(flameFlag);
        roll.options.properties = [...properties];
        roll.options.type = necrotic ? "necrotic" : "fire";
    }
    await workflow.setOtherDamageRolls(rolls);
}

function calculateFlames(actor, damages, options) {
    let flames = damages.filter(part => part.properties?.has?.(flameFlag));
    if (!flames.length || options.midi?.noCalc) return;
    if (fireAbsorption(actor)) {
        for (let part of flames) part.type = "necrotic";
        return;
    }
    if (options.ignore === true || !flames.some(part => part.type === "fire")) return;
    let ignore = options.ignore ??= {};
    let otherFire = damages.filter(part => part.type === "fire" && !flames.includes(part));
    for (let [key, trait, multiplier] of [["immunity", "di", 0], ["resistance", "dr", 0.5]]) {
        if (ignore[key] === true || ignore[key]?.has("fire")) continue;
        // D&D 5e ignores a type across the whole calculation, including unrelated fire riders.
        if (actor.system.traits?.[trait]?.value?.has("fire")) {
            for (let part of otherFire) {
                if (part.active?.immunity || part.active?.[key]) continue;
                part.active ??= {};
                part.active[key] = true;
                part.active.multiplier = (part.active.multiplier ?? 1) * multiplier;
                part.value *= multiplier;
            }
        }
        (ignore[key] ??= new Set()).add("fire");
    }
}

function rendTargets(item, targets) {
    let activity = item.system.activities.get(scytheActivities.save);
    if (!activity || !targets.length) return;
    return MidiQOL.completeActivityUse(activity, {
        consume: false, midiOptions: {configureDialog: false, addOptionalBonuses: false, ignoreUserTargets: true,
            targetUuids: targets.map(token => token.document.uuid), workflowOptions: {
                autoRollDamage: "always", autoFastDamage: true, noProvokeReaction: true
            }}
    }, {configure: false});
}

function sourceMark(item, targetUuid) {
    return {itemUuid: item.uuid, targetUuid, img: item.img, confirm: item.flags[cpr]?.config?.confirmDestruction === true};
}

async function manualCritical(workflow, target) {
    let actor = target.actor;
    let item = workflow.item;
    let userId = utils().socketUtils.firstOwner(actor, true);
    if (!userId) return;
    let activity = item.system.activities.get(scytheActivities.save);
    let ability = activity.save.ability.first();
    let dc = activity.save.dc.value;
    let blind = MidiQOL.configSettings().rollSavesBlind?.some(key => key === "all" || key === ability);
    let saves = await MidiQOL.socket().executeAsUser("rollAbility", userId, {
        saveDetails: {actorUuid: actor.uuid, rollType: "save", rollAbilities: [ability], rollDC: dc, isMagicSave: true},
        displayOptions: {chatMessage: true, fastForward: false, rollMode: blind ? "blindroll" : "gmroll"}
    });
    let save = saves?.[0];
    if (!Number.isFinite(save?.total)) return;
    let success = save.isSuccess ?? save.total >= dc;
    let part = activity.damage.parts[0];
    let roll = await new CONFIG.Dice.DamageRoll(part.formula, item.getRollData(), {type: part.types.first()}).evaluate();
    let amount = success ? Math.floor(roll.total / 2) : roll.total;
    await roll.toMessage({flavor: "Soul-Searing Scythe: Soul Rend"});
    let damage = {type: part.types.first(), value: amount, properties: new Set(["mgc"]),
        mmmScytheRend: sourceMark(item, target.document.uuid)};
    await MidiQOL.applyTokenDamage([damage], amount, new Set([target]), item, new Set(), {workflow});
    let template = item.effects.get(scytheStun);
    if (!success && template && actor.system.attributes.hp.value > 0 && !utils().actorUtils.checkTrait(actor, "ci", "stunned")) {
        let {_id, ...data} = template.toObject();
        await utils().effectUtils.createEffect(actor, {...data, origin: item.uuid});
    }
}

async function itemUse({workflow}) {
    if (workflow.aborted || handled.has(workflow)) return;
    let {item, activity} = workflow;
    let id = activity.id;
    if (![scytheActivities.attack, scytheActivities.kindle, scytheActivities.quench].includes(id)) return;
    handled.add(workflow);
    if (id === scytheActivities.kindle) {
        await kindle(workflow, item);
        return;
    }
    if (id === scytheActivities.quench) {
        let flame = flameOf(item);
        if (flame) await utils().genericUtils.remove(flame);
        return;
    }
    if (!workflow.attackRoll || workflow.isFumble || !wearing(item)) return;
    let hits = [...new Set([...workflow.hitTargets, ...workflow.hitTargetsEC ?? []])].filter(token => token.actor);
    if (!hits.length) return;
    if (workflow.otherActivity?.id === scytheActivities.fire && workflow.otherDamageRolls?.length) {
        for (let target of hits) {
            if (workflow.otherDamageMatches?.has(target))
                void animate(item, target, fireAbsorption(target.actor) ? "absorptionAnimation" : "hitAnimation");
        }
    }
    if (!workflow.isCritical) return;
    let targets = hits.filter(token => vulnerableSoul(token.actor));
    for (let target of targets) void animate(item, target, "criticalAnimation");
    let manual = MidiQOL.configSettings().autoCheckSaves === "none";
    if (!manual && workflow.hitTargets.size === 1 && hits.length === 1 && targets.length === 1) return;
    workflow.mmmScytheRendHandled = true;
    if (manual) {
        for (let target of targets) await manualCritical(workflow, target);
    } else await rendTargets(item, targets);
}

function trackDamage({workflow, ditem: damageItem}) {
    if (!damageItem?.wasHit || !damageItem.calcDamageOptions?.midi || !(damageItem.healingAdjustedTotalDamage > 0) ||
        !wearing(workflow.item) || workflow.aborted) return;
    if (![scytheActivities.attack, scytheActivities.save].includes(workflow.activity.id)) return;
    damageItem.calcDamageOptions.midi.mmmScytheSource = {...sourceMark(workflow.item, damageItem.targetUuid), preview: {
        oldHP: damageItem.oldHP, oldTemp: damageItem.oldTempHP,
        newHP: damageItem.newHP, newTemp: damageItem.newTempHP, damage: damageItem.healingAdjustedTotalDamage
    }};
}

function trackManualRend(actor, damages, options) {
    let source = damages[0]?.mmmScytheRend;
    if (!source || !options.midi || !(damages.amount > 0)) return;
    let hp = actor.system.attributes.hp;
    let temp = hp.temp ?? 0;
    options.midi.mmmScytheSource = {...source, preview: {
        oldHP: hp.value, oldTemp: temp, damage: damages.amount,
        newHP: Math.max(0, hp.value - Math.max(0, damages.amount - temp)), newTemp: Math.max(0, temp - damages.amount)
    }};
}

function rebaseScytheDamage(actor, _amount, changes, options) {
    let preview = options?.midi?.mmmScytheSource?.preview;
    if (!preview || !(preview.damage > 0)) return;
    let hp = actor.system.attributes.hp;
    let healthKey = "system.attributes.hp.value";
    let tempKey = "system.attributes.hp.temp";
    let temp = hp.temp ?? 0;
    // Midi's calculated Apply button writes the HP snapshot from the card. A different scythe packet may already have been applied.
    if (changes[healthKey] !== preview.newHP || changes[tempKey] !== preview.newTemp ||
        (hp.value === preview.oldHP && temp === preview.oldTemp)) return;
    let absorbed = Math.min(temp, preview.damage);
    changes[tempKey] = temp - absorbed;
    changes[healthKey] = Math.max(0, hp.value - (preview.damage - absorbed));
}

export async function reviewScytheDeath(actor, source) {
    let gm = game.users.activeGM;
    if (!source || !gm?.isSelf || !vulnerableSoul(actor) || actor.system.attributes.hp.value !== 0 ||
        actor.effects.some(effect => effect.flags[moduleId]?.[markFlag]) || prompts.has(actor.uuid)) return false;
    let valid = () => actor.system.attributes.hp.value === 0 && vulnerableSoul(actor);
    prompts.add(actor.uuid);
    try {
        if (source.confirm) {
            let answer = await buttons({userId: gm.id, actorName: actor.name, valid}, "Soul-Searing Scythe",
                panel("The Last Ember", `The scythe reduced <strong>${escape(actor.name)}</strong> to 0 HP. Destroying the body and soul marks the creature Dead. Restoration requires <em>Wish</em> or Divine Intervention.`),
                [["Destroy Body and Soul", "immolate"], ["Resolve 0 HP Normally", "decline"]]);
            if (answer !== "immolate" || !valid()) return false;
        }
        let effect = await utils().effectUtils.createEffect(actor, {name: "Body and Soul Destroyed",
            img: source.img, description: "", origin: source.itemUuid, transfer: false,
            flags: {dae: {stackable: "noneNameOnly", showIcon: true}, [moduleId]: {[markFlag]: true}}}, {animate: false});
        if (effect) ui.notifications.info(`The scythe destroyed ${escape(actor.name)}'s body and soul. Only Wish or divine intervention can restore them.`);
        return Boolean(effect);
    } finally {
        prompts.delete(actor.uuid);
    }
}

Hooks.on("dnd5e.preCalculateDamage", calculateFlames);
Hooks.once("ready", () => {
    Hooks.on("midi-qol.dnd5eCalculateDamage", trackManualRend);
    Hooks.on("dnd5e.preApplyDamage", rebaseScytheDamage);
    Hooks.on("deleteActiveEffect", (...args) => {void restoreLights(...args).catch(console.warn);});
    Hooks.on("deleteItem", (item, _options, userId) => {
        if (game.user.id !== userId || identifier(item) !== scytheId) return;
        let flame = flameOf(item);
        if (flame) void utils().genericUtils.remove(flame).catch(console.warn);
    });
});

registerItemMacros({
    identifier: "mmmLegendarySoulSearingScythe",
    name: "Soul-Searing Scythe",
    midi: {
        item: [
            {pass: "damageRollComplete", priority: 50, macro: prepareFlames},
            {pass: "applyDamage", priority: 100, macro: trackDamage},
            {pass: "rollFinished", priority: 50, macro: itemUse}
        ]
    },
    item: [
        {pass: "updated", priority: 50, macro: stow}
    ]
});
