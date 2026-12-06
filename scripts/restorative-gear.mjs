export const moduleId = "motos-meticulous-machinations";
const cpr = "chris-premades";
const beltId = "mosshideTrollBelt";
const plateId = "salubriousPlateArmor";
export const beltHeal = "MosshideHeal0001";
const queues = new Map();
const turns = new WeakMap();
const damageBefore = new WeakMap();
const get = (value, key) => foundry.utils.getProperty(value, key);
const hpPath = "system.attributes.hp";
const utilities = () => chrisPremades.utils;

export const identifier = item => item?.flags?.[cpr]?.info?.identifier;
export const wearing = item => item?.system?.equipped &&
    (item.system.attunement !== "required" || item.system.attuned);
const equipped = (actor, id) => actor.items.find(item => identifier(item) === id && wearing(item));
const armorEffect = item => item.actor?.effects.find(effect => effect.flags[moduleId]?.salubriousArmor === item.uuid);

export function nextDawn(time, calendar) {
    const hour = (calendar?.days?.minutesPerHour ?? 60) * (calendar?.days?.secondsPerMinute ?? 60);
    const day = (calendar?.days?.hoursPerDay ?? 24) * hour;
    const midnight = Math.floor(time / day) * day;
    const today = midnight + (calendar?.sunrise?.(time) ?? 6) * hour;
    return time < today ? today :
        midnight + day + (calendar?.sunrise?.(midnight + day) ?? 6) * hour;
}

function schedule(actor, task) {
    const previous = queues.get(actor.uuid) ?? Promise.resolve();
    const next = previous.catch(() => {}).then(task).catch(error =>
        console.warn("Machinations could not update restorative equipment", error));
    queues.set(actor.uuid, next);
    void next.finally(() => {if (queues.get(actor.uuid) === next) queues.delete(actor.uuid);});
}

function fireOrAcid(actor, details, options) {
    if (!options || !equipped(actor, beltId)) return;
    options.mmmBeltCorrosion = details.some(damage =>
        damage.value > 0 && ["fire", "acid"].includes(damage.type));
}

function beforeDamage(actor, _amount, changes, options) {
    if (!options?.mmmBeltCorrosion) return;
    const belt = equipped(actor, beltId);
    if (!belt) return;
    const {value, temp} = actor.system.attributes.hp;
    if (changes[hpPath + ".value"] >= value && changes[hpPath + ".temp"] >= (temp ?? 0)) return;
    damageBefore.set(options, {actor, belt, value, temp: temp ?? 0, time: game.time.worldTime});
}

function afterDamage(actor, _amount, options) {
    const previous = damageBefore.get(options);
    if (previous?.actor.uuid !== actor.uuid) return;
    damageBefore.delete(options);
    const {value, temp} = actor.system.attributes.hp;
    if (value < previous.value || (temp ?? 0) < previous.temp) {
        schedule(actor, () => suppressBelt(previous.belt, {burned: true}, previous.time));
    }
}

function noteHealth(actor, changes, options) {
    const nextHP = get(changes, hpPath + ".value");
    const nextTemp = get(changes, hpPath + ".temp");
    if (nextHP === undefined && nextTemp === undefined) return;
    const armor = equipped(actor, plateId);
    const belt = equipped(actor, beltId);
    if (!armor && !belt) return;
    const current = actor.system.attributes.hp;
    options.mmmRestorativeGear = {hp: current.value, armor: armor?.id, belt: belt?.id};
}

async function suppressBelt(item, {dropped, burned}, at) {
    const previous = item.flags?.[moduleId]?.regenerationUntil ?? 0;
    const until = Math.max(previous, burned ? at + 3600 : 0, dropped ? nextDawn(at, game.time.calendar) : 0);
    if (until > previous) await utilities().genericUtils.setFlag(item, moduleId, "regenerationUntil", until);
}

function armorDuration(actor, tokenUuid) {
    const token = tokenUuid && fromUuidSync(tokenUuid);
    const combat = token?.combatant?.combat ?? game.combat;
    const duration = {startTime: game.time.worldTime};
    if (combat?.started && combat.combatants.some(combatant => combatant.actor?.uuid === actor.uuid)) {
        return {...duration, combat: combat.id, startRound: combat.round, startTurn: combat.turn, seconds: null};
    }
    return {...duration, combat: null, startRound: null, startTurn: null, seconds: 2 * (CONFIG.time.roundTime || 6)};
}

async function invigorate(item, tokenUuid) {
    const actor = item.actor;
    const duration = armorDuration(actor, tokenUuid);
    const existing = armorEffect(item);
    if (existing) {
        await utilities().genericUtils.update(existing, {duration, disabled: false});
        return;
    }
    const changes = [{key: "system.attributes.ac.bonus", mode: 2, priority: 20, value: "1"}];
    if (game.modules.get("ATL")?.active) {
        changes.push({key: "ATL.texture.tint", mode: 5, priority: 20, value: "#e19090"});
    }
    await utilities().effectUtils.createEffect(actor, {name: "Salubrious Plate: Invigorated",
        img: item.img, description: "", transfer: false, origin: item.uuid, changes, duration,
        flags: {dae: {specialDuration: ["turnEnd", "combatEnd"], showIcon: true, stackable: "noneNameOnly"},
            [moduleId]: {salubriousArmor: item.uuid}}}, {animate: false});
}

function onHealth(actor, _changes, options, userId) {
    if (userId !== game.user.id) return;
    const before = options.mmmRestorativeGear;
    if (!before) return;
    const health = actor.system.attributes.hp;
    const recovered = health.value > before.hp;
    const dropped = before.hp > 0 && health.value === 0;
    if ((!before.belt || !dropped) && (!before.armor || !recovered)) return;
    const at = game.time.worldTime;
    schedule(actor, async () => {
        const belt = actor.items.get(before.belt);
        if (belt && dropped) await suppressBelt(belt, {dropped}, at);
        const armor = actor.items.get(before.armor);
        if (recovered && wearing(armor)) await invigorate(armor, options.midi?.targetUuid);
    });
}

async function regenerate({entity: item, token}) {
    const combat = token?.document?.combatant?.combat;
    const actor = item.actor;
    if (!combat?.started || !actor) return;
    const turn = `${combat.uuid}:${combat.round}:${combat.turn}`;
    await queues.get(actor.uuid);
    if (turn !== `${combat.uuid}:${combat.round}:${combat.turn}` ||
        combat.combatant?.tokenId !== token.id || !wearing(item)) return;
    const hp = actor.system.attributes.hp;
    if (hp.value <= 0 || hp.value * 2 >= (hp.effectiveMax ?? hp.max) ||
        game.time.worldTime < (item.flags[moduleId]?.regenerationUntil ?? 0)) return;
    const activity = item.system.activities.get(beltHeal);
    if (!activity) return;
    if (turns.get(item) === turn) return;
    turns.set(item, turn);
    return MidiQOL.completeActivityUse(activity, {consume: false, midiOptions: {
        configureDialog: false, ignoreUserTargets: true, targetUuids: [token.document.uuid],
        workflowOptions: {autoRollDamage: "always", autoFastDamage: true, noProvokeReaction: true}
    }}, {configure: false});
}

async function unwornArmor(item) {
    if (!wearing(item) && item.actor) {
        const effect = armorEffect(item);
        if (effect) await utilities().genericUtils.remove(effect);
    }
}

Hooks.once("ready", () => {
    const module = game.modules.get(moduleId);
    module.api = {...module.api, restorativeGear: {regenerate, unwornArmor}};
    Hooks.on("dnd5e.calculateDamage", fireOrAcid);
    Hooks.on("dnd5e.preApplyDamage", beforeDamage);
    Hooks.on("dnd5e.applyDamage", afterDamage);
    Hooks.on("midi-qol.preTargetDamageApplication", (token, {damageItem}) => {
        if (token?.actor && damageItem?.damageDetail) fireOrAcid(token.actor, damageItem.damageDetail, damageItem.calcDamageOptions);
    });
    Hooks.on("preUpdateActor", noteHealth);
    Hooks.on("updateActor", onHealth);
});
