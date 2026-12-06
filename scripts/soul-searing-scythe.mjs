import {buttons} from "./prompts.mjs";
import {identifier, moduleId, wearing} from "./restorative-gear.mjs";

const cpr = "chris-premades";
const scytheId = "soulSearingScythe";
export const scytheActivities = {
    attack: "attackSoulSScyth", kindle: "ScytheKindle0001", quench: "ScytheQuench0001",
    fire: "attackRestricteI", necrotic: "ScytheNecrot0001", fireCritical: "ScytheFireCrit01",
    necroticCritical: "ScytheNecrCrit01", save: "attackRestricte1"
};
export const scytheStun = "ScytheStunned001";
const flameFlag = "soulSearingFlame";
const markFlag = "soulSearingSoulDestroyed";
const handled = new WeakSet();
const prompts = new Set();
const escape = value => foundry.utils.escapeHTML(String(value));
const utils = () => chrisPremades.utils;

const flameOf = item => item.actor?.effects.find(effect => effect.flags[moduleId]?.[flameFlag] === item.uuid);
export function vulnerableSoul(actor) {
    const type = actor?.system.details?.type;
    return Boolean(actor && !["construct", "undead"].includes(String(type?.value ?? type).toLowerCase()));
}

export function fireAbsorption(actor) {
    return actor?.system.traits?.da?.value?.has?.("fire") ||
        Boolean(actor?.items.some(item => [item.system.identifier, identifier(item), item.name]
            .some(value => /^(?:fire[- ]?absorption)$/i.test(value ?? ""))));
}

function panel(title, content) {
    return `<section style="padding:14px 16px;border:1px solid #c48153;border-radius:10px;background:linear-gradient(130deg,#3b211c,#261b2c);color:#ffe9d2;overflow-wrap:anywhere">
        <h2 style="border:0;margin:0 0 8px;color:#ffc185">${escape(title)}</h2><p style="margin:0">${content}</p>
    </section>`;
}

async function animate(item, target, key) {
    const config = item.flags[cpr]?.config;
    const file = config?.[key]?.trim();
    if (!target || !config?.playAnimation || !file || !globalThis.Sequence ||
        (file.startsWith("jb2a.") && !globalThis.Sequencer?.Database?.entryExists(file))) return;
    try {
        await new Sequence().effect().file(file).atLocation(target).scaleToObject(1.5).play();
    } catch (error) {
        console.warn("Machinations could not play the Soul-Searing Scythe animation", error);
    }
}

function tokensFor(workflow) {
    const docs = new Map();
    if (workflow.token) docs.set(workflow.token.document.uuid, workflow.token.document);
    for (const doc of workflow.actor.getActiveTokens(true, true)) docs.set(doc.uuid, doc);
    return [...docs.values()];
}

async function kindle(workflow, item) {
    if (!wearing(item)) return ui.notifications.warn("Equip and attune the scythe before igniting it.");
    if (flameOf(item)?.active) return;
    const atl = game.modules.get("ATL")?.active;
    const lights = atl ? [] : tokensFor(workflow).map(doc => [doc, {
        before: {bright: doc.light.bright, dim: doc.light.dim},
        bright: Math.max(40, doc.light.bright), dim: Math.max(80, doc.light.dim)
    }]);
    const effect = await utils().effectUtils.createEffect(item.actor, {
        name: "Soul-Searing Scythe: Ablaze", origin: item.uuid, img: item.img, description: "", transfer: false,
        changes: atl ? [["bright", "40"], ["dim", "80"]].map(([field, value]) =>
            ({key: "ATL.light." + field, mode: 4, priority: 20, value})) : [],
        flags: {dae: {showIcon: true, stackable: "noneNameOnly"}, [moduleId]: {
            [flameFlag]: item.uuid, lights: lights.map(([doc, data]) => ({uuid: doc.uuid, ...data}))
        }}
    }, {animate: false});
    if (!effect) return;
    for (const [doc, data] of lights) {
        if (!effect.parent.effects.has(effect.id) || !wearing(item)) break;
        await utils().genericUtils.update(doc, {"light.bright": data.bright, "light.dim": data.dim});
    }
    void animate(item, workflow.token, "flameAnimation");
}

async function stow(item) {
    if (item.actor && !wearing(item)) {
        const effect = flameOf(item);
        if (effect) await utils().genericUtils.remove(effect);
    }
}

async function restoreLights(effect, _options, userId) {
    if (game.user.id !== userId) return;
    const data = effect.flags[moduleId];
    if (!data?.[flameFlag] || !data.lights?.length) return;
    for (const snapshot of data.lights) {
        const doc = await fromUuid(snapshot.uuid);
        if (!doc) continue;
        const updates = {};
        for (const field of ["bright", "dim"]) {
            if (doc.light[field] === snapshot[field] && doc.light[field] !== snapshot.before[field]) {
                updates["light." + field] = snapshot.before[field];
            }
        }
        if (Object.keys(updates).length) await utils().genericUtils.update(doc, updates);
    }
}

function useActivity(item, id, targets) {
    const activity = item.system.activities.get(id);
    if (!activity || !targets.length) return;
    return MidiQOL.completeActivityUse(activity, {
        consume: false, midiOptions: {configureDialog: false, addOptionalBonuses: false, ignoreUserTargets: true,
            targetUuids: targets.map(token => token.document.uuid), workflowOptions: {
                autoRollDamage: "always", autoFastDamage: true, noProvokeReaction: true
            }}
    }, {configure: false});
}

function sourceMark(item, target) {
    return {itemUuid: item.uuid, targetUuid: target.document.uuid, img: item.img};
}

async function manualCritical(workflow, target) {
    const actor = target.actor;
    const item = workflow.item;
    const userId = utils().socketUtils.firstOwner(actor, true);
    if (!userId) return;
    const blind = MidiQOL.configSettings().rollSavesBlind?.some(key => key === "all" || key === "con");
    const [save] = await MidiQOL.socket().executeAsUser("rollAbility", userId, {
        saveDetails: {actorUuid: actor.uuid, rollType: "save", rollAbilities: ["con"], rollDC: 17, isMagicSave: true},
        displayOptions: {chatMessage: true, fastForward: false, rollMode: blind ? "blindroll" : "gmroll"}
    }) ?? [];
    if (!Number.isFinite(save?.total)) return;
    const success = save.isSuccess ?? save.total >= 17;
    const roll = await new CONFIG.Dice.DamageRoll("3d4[necrotic]").evaluate();
    const amount = success ? Math.floor(roll.total / 2) : roll.total;
    await roll.toMessage({flavor: "Soul-Searing Scythe: Soul Rend"});
    await MidiQOL.applyTokenDamage([{type: "necrotic", value: amount, properties: new Set(["mgc"])}], amount, new Set([target]), item,
        new Set(), {updateOptions: {mmmScytheSource: sourceMark(item, target)}});
    const template = item.effects.get(scytheStun);
    if (!success && template && actor.system.attributes.hp.value > 0 && !utils().actorUtils.checkTrait(actor, "ci", "stunned")) {
        const {_id, ...data} = template.toObject();
        await utils().effectUtils.createEffect(actor, {...data, origin: item.uuid});
    }
}

async function itemUse(workflow) {
    if (workflow.aborted || handled.has(workflow)) return;
    const {item, activity} = workflow;
    const id = activity.id;
    if (![scytheActivities.attack, scytheActivities.kindle, scytheActivities.quench].includes(id)) return;
    handled.add(workflow);
    if (id === scytheActivities.kindle) return kindle(workflow, item);
    if (id === scytheActivities.quench) {
        const flame = flameOf(item);
        if (flame) return utils().genericUtils.remove(flame);
        return;
    }
    if (!workflow.attackRoll || workflow.isFumble || !wearing(item)) return;
    const hits = [...(workflow.hitTargets ?? [])].filter(token => token.actor);
    if (!hits.length) return;
    if (flameOf(item)?.active) {
        const resistant = hits.filter(token => fireAbsorption(token.actor));
        const normal = hits.filter(token => !resistant.includes(token));
        const {fire, fireCritical, necrotic, necroticCritical} = scytheActivities;
        await useActivity(item, workflow.isCritical ? fireCritical : fire, normal);
        await useActivity(item, workflow.isCritical ? necroticCritical : necrotic, resistant);
    }
    if (!workflow.isCritical) return;
    const targets = hits.filter(token => vulnerableSoul(token.actor));
    for (const target of targets) void animate(item, target, "criticalAnimation");
    if (MidiQOL.configSettings().autoCheckSaves === "none") {
        for (const target of targets) await manualCritical(workflow, target);
    } else await useActivity(item, scytheActivities.save, targets);
}

function trackDamage(target, {workflow, damageItem}) {
    if (!target?.actor || !damageItem?.calcDamageOptions || !(damageItem.healingAdjustedTotalDamage > 0) ||
        identifier(workflow?.item) !== scytheId || !wearing(workflow.item)) return;
    if (![scytheActivities.attack, scytheActivities.fire, scytheActivities.necrotic, scytheActivities.save,
        scytheActivities.fireCritical, scytheActivities.necroticCritical].includes(workflow.activity.id)) return;
    // This accompanies the damage card, including clicks to apply it later.
    damageItem.calcDamageOptions.mmmScytheSource = {...sourceMark(workflow.item, target), preview: {
        oldHP: damageItem.oldHP, oldTemp: damageItem.oldTempHP,
        newHP: damageItem.newHP, newTemp: damageItem.newTempHP, damage: damageItem.healingAdjustedTotalDamage
    }};
}

function rebaseScytheDamage(actor, _amount, changes, options) {
    const preview = options?.mmmScytheSource?.preview;
    if (!preview || !(preview.damage > 0)) return;
    const hp = actor.system.attributes.hp;
    const healthKey = "system.attributes.hp.value";
    const tempKey = "system.attributes.hp.temp";
    const temp = hp.temp ?? 0;
    // Midi's calculated Apply button writes the HP snapshot from the card. A different scythe packet may already have been applied.
    if (changes[healthKey] !== preview.newHP || changes[tempKey] !== preview.newTemp ||
        (hp.value === preview.oldHP && temp === preview.oldTemp)) return;
    const absorbed = Math.min(temp, preview.damage);
    changes[tempKey] = temp - absorbed;
    changes[healthKey] = Math.max(0, hp.value - (preview.damage - absorbed));
}

export async function reviewScytheDeath(actor, source) {
    const gm = game.users.activeGM;
    if (!source || !gm?.isSelf || !vulnerableSoul(actor) || actor.system.attributes.hp.value !== 0 ||
        actor.effects.some(effect => effect.flags[moduleId]?.[markFlag]) || prompts.has(actor.uuid)) return false;
    const valid = () => actor.system.attributes.hp.value === 0 && vulnerableSoul(actor);
    prompts.add(actor.uuid);
    try {
        const answer = await buttons({userId: gm.id, actorName: actor.name, valid}, "Soul-Searing Scythe",
            panel("The Last Ember", `The scythe reduced <strong>${escape(actor.name)}</strong> to 0 HP. Destroying the body and soul marks the creature Dead. Restoration requires <em>Wish</em> or Divine Intervention.`),
            [["Destroy Body and Soul", "immolate"], ["Resolve 0 HP Normally", "decline"]]);
        if (answer !== "immolate" || !valid()) return false;
        const effect = await utils().effectUtils.createEffect(actor, {name: "Body and Soul Destroyed",
            img: source.img, description: "", origin: source.itemUuid, transfer: false,
            flags: {dae: {stackable: "noneNameOnly", showIcon: true}, [moduleId]: {[markFlag]: true}}}, {animate: false});
        return Boolean(effect);
    } finally {
        prompts.delete(actor.uuid);
    }
}

Hooks.once("ready", () => {
    const module = game.modules.get(moduleId);
    module.api = {...module.api, soulScythe: {itemUse, stow}};
    Hooks.on("midi-qol.preTargetDamageApplication", trackDamage);
    Hooks.on("dnd5e.preApplyDamage", rebaseScytheDamage);
    Hooks.on("deleteActiveEffect", (...args) => {void restoreLights(...args).catch(console.warn);});
    Hooks.on("deleteItem", (item, _options, userId) => {
        if (game.user.id !== userId || identifier(item) !== scytheId) return;
        const flame = flameOf(item);
        if (flame) void utils().genericUtils.remove(flame).catch(console.warn);
    });
});
