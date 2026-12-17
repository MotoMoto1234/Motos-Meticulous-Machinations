import {offerNobleSacrifice} from "../spells/noble-sacrifice.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {reviewScytheDeath} from "../items/legendary/soul-searing-scythe.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {remindAboutAnkh} from "../items/uncommon/life-tether-ankh.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {hasBloodPact, pactFall, reviveBloodPact} from "../items/very-rare/blood-pact-pendants.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {moduleId} from "../lib/utilities/item.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {registerRequest, requestUser} from "../lib/utilities/user-requests.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {ownsActor} from "../lib/utilities/spend-permissions.mjs?mmm=fcf2b8787cae4e4d8ac9";

let statusId = "bleeding-out";
let setting = "manageBleedingOut";
let imageSetting = "bleedingOutImage";
let tokenArtSetting = "bleedingOutTokenArt";
let defaultImage = "icons/svg/blood.svg";
let autoDamageModes = new Set(["yes", "yesCard", "yesCardMisses", "yesCardNPC"]);
let attackTypes = new Set(["mwak", "msak", "rwak", "rsak"]);
let jobs = new Map();
let attemptedTurns = new Map();
let rollsInFlight = new Set();
let damageLocks = new Map();
let handledDamage = new WeakSet();
let managed = false;
let socket;
let activeGM = () => game.users.activeGM?.isSelf;
let hp = actor => actor?.system.attributes?.hp?.value;
let death = actor => actor?.system.attributes?.death;
let eligible = actor => ["character", "npc"].includes(actor?.type) && Boolean(death(actor)) && Number.isFinite(hp(actor));
let isSteelDefender = actor => actor.flags.world?.persistentSteelDefender?.role === "defender";
let isBoundSteed = actor => {
    let bond = actor.flags.world?.faithfulSteedBond;
    return bond?.role === "steed" && Boolean(bond.paladinUuid);
};
let midiSettings = () => game.settings.get("midi-qol", "ConfigSettings");
let cpr = () => globalThis.chrisPremades?.utils;
let isManaged = () => managed && midiSettings().addDead === "none";
let isBleeding = actor => hp(actor) === 0 && (actor.statuses.has(statusId) || !!pactFall(actor)) &&
    !actor.statuses.has("stable") && !actor.statuses.has("dead");
let safe = value => foundry.utils.escapeHTML(String(value));

let status = {
    id: statusId, _id: "machBleedingOut1", name: "Bleeding Out",
    changes: [
        {key: "flags.midi-qol.fail.ability.save.dex", mode: 0, value: "1", priority: 20},
        {key: "flags.midi-qol.fail.ability.save.str", mode: 0, value: "1", priority: 20},
        {key: "flags.midi-qol.grants.advantage.attack.all", mode: 0, value: "1", priority: 20},
        {key: "flags.midi-qol.grants.critical.range", mode: 5, value: "7", priority: 20}
    ],
    flags: {dae: {showIcon: true, stackable: "noneName"}}
};

function initialize() {
    if (managed || !game.settings.get(moduleId, setting)) return;
    let conflict;
    if (midiSettings().addDead !== "none") conflict = "Set Midi-QOL's automatic status on reaching 0 HP to None.";
    else if (!socket) conflict = "SocketLib could not register Machinations. Restart the Foundry server after updating the module.";
    else if (!cpr()) conflict = "CPR's API is unavailable. Check that CPR is enabled and check the startup console for errors.";
    else if (CONFIG.statusEffects.some(entry => entry.id === statusId)) conflict = "Another module has already registered Bleeding Out. Enable only one provider.";
    if (conflict) {
        if (activeGM()) ui.notifications.warn("Machinations Bleeding Out is inactive. " + conflict, {permanent: true});
        return;
    }
    status.img = game.settings.get(moduleId, imageSetting)?.trim() || defaultImage;
    if (game.modules.get("ATL")?.active && game.settings.get(moduleId, tokenArtSetting)) {
        status.changes.push(
            {key: "ATL.texture.src", mode: 5, value: status.img, priority: 20},
            {key: "ATL.texture.scaleX", mode: 5, value: "1.6", priority: 20},
            {key: "ATL.texture.scaleY", mode: 5, value: "1.6", priority: 20}
        );
    }
    CONFIG.statusEffects.push(status);
    if (!CONFIG.statusEffects.some(entry => entry.id === "stable")) {
        CONFIG.statusEffects.push({id: "stable", _id: "machStableStatus", name: "Stable", img: "icons/svg/sleep.svg"});
    }
    managed = true;
    registerRequest("bleedingOutDamage", recordPlayerDamage);
    Hooks.on("combatTurnChange", onTurnChange);
    Hooks.on("deleteCombat", combat => attemptedTurns.delete(combat.id));
    Hooks.on("midi-qol.preTargetDamageApplication", async (token, payload) => {
        try {
            await onDamageWhileDown(token, payload);
        } catch (error) {
            fail("death save failures from damage", error);
        }
    });
}

async function clearStatuses(actor, ...ids) {
    let effects = actor.effects.filter(effect => ids.some(id => effect.statuses.has(id)));
    if (effects.length) await actor.deleteEmbeddedDocuments("ActiveEffect", effects.map(effect => effect.id));
}

async function addStatus(actor, id) {
    if (!actor.statuses.has(id)) await actor.toggleStatusEffect(id, {active: true});
}

async function makeDead(actor) {
    if (hp(actor) !== 0) return;
    if (await reviveBloodPact(actor)) return true;
    let collapse = pactFall(actor);
    if (collapse) await collapse.delete();
    await clearStatuses(actor, statusId, "stable");
    if (hp(actor) === 0) await addStatus(actor, "dead");
}

function enqueue(queues, key, run) {
    let next = (queues.get(key) ?? Promise.resolve()).catch(() => {}).then(run).finally(() => {
        if (queues.get(key) === next) queues.delete(key);
    });
    queues.set(key, next);
    return next;
}

function fail(label, error) {
    console.error("Machinations Bleeding Out: " + label, error);
    ui.notifications.warn("Machinations could not finish " + label + ". Check the console before resolving it manually.");
}

function beforeHPUpdate(actor, change, options) {
    let attributes = change.system?.attributes;
    if (options[moduleId]?.bloodPactDrop && pactFall(actor)) return;
    if (attributes?.hp?.value === undefined && attributes?.death?.failure === undefined) return;
    if (!eligible(actor) || isBoundSteed(actor)) return;
    if (attributes?.hp?.value === undefined && isManaged() &&
        (jobs.has(actor.uuid) || damageLocks.has(actor.uuid) || !hasBloodPact(actor))) return;
    let previous = options[moduleId] ??= {};
    previous[actor.uuid] = {hp: hp(actor), failures: death(actor).failure};
}

async function hitZero(actor, token, scythe) {
    if (!isManaged() || hp(actor) !== 0) return;
    if (actor.flags["chris-premades"]?.endureDeath) return;
    if (actor.statuses.has("dead") || actor.statuses.has("stable") || actor.statuses.has(statusId)) {
        if (scythe && await reviewScytheDeath(actor, scythe)) await makeDead(actor);
        return;
    }
    if (isSteelDefender(actor)) {
        let defender = actor.flags.world.persistentSteelDefender;
        if (defender.built && defender.destroyedAt == null) {
            await actor.update({"flags.world.persistentSteelDefender.destroyedAt": game.time.worldTime});
        }
        await makeDead(actor);
        return;
    }
    await addStatus(actor, statusId);
    await addStatus(actor, "prone");
    if (!isBleeding(actor)) return;
    if (await offerNobleSacrifice(token, "dropped") || !isBleeding(actor)) return;
    if (scythe && await reviewScytheDeath(actor, scythe)) return makeDead(actor);
    if (!isBleeding(actor)) return;
    let type = actor.system.details?.type;
    let creature = typeof type === "string" ? type : type?.custom || type?.value;
    let immediate = await cpr().dialogUtils.confirm("Should this creature die?",
        `<p><strong>${safe(token?.name ?? actor.name)}</strong> reached 0 HP (${safe(creature ?? "unknown creature type")}). Choose Yes to mark it Dead or No to leave it Bleeding Out.</p>`,
        {userId: game.user.id});
    if (immediate && isBleeding(actor)) await makeDead(actor);
}

function onHPUpdate(actor, change, options) {
    let before = options[moduleId]?.[actor.uuid];
    if (!before || !activeGM()) return;
    if (hp(actor) > 0) {
        let collapse = actor.statuses.has("unconscious") && pactFall(actor);
        if (collapse) return enqueue(jobs, actor.uuid, async () => {
            if (hp(actor) <= 0) return;
            await collapse.delete();
            if (isManaged()) await clearStatuses(actor, "stable");
        }).catch(error => fail("the blood pact recovery", error));
        if (change.system?.attributes?.hp?.value === undefined ||
            !(actor.statuses.has(statusId) || actor.statuses.has("stable")) || !isManaged()) return;
        return enqueue(jobs, actor.uuid, async () => {
            if (hp(actor) > 0) await clearStatuses(actor, statusId, "stable");
        }).catch(error => fail("the recovery from 0 HP", error));
    }
    if (hp(actor) !== 0 || actor.flags["chris-premades"]?.endureDeath) return;
    let dropped = before.hp > 0;
    let thirdFailure = before.hp === 0 && before.failures < 3 && death(actor).failure >= 3;
    if (!dropped && !thirdFailure) return;
    let manage = isManaged();
    if (manage && !dropped && !hasBloodPact(actor)) return;
    if (!manage && (!cpr() || isSteelDefender(actor))) return;
    let token = actor.token?.object ?? cpr().actorUtils.getFirstToken(actor);
    let scythe = dropped && options.midi?.mmmScytheSource;
    return enqueue(jobs, actor.uuid, async () => {
        if (manage && dropped) return hitZero(actor, token, scythe);
        if (hp(actor) !== 0 || (thirdFailure && death(actor).failure < 3)) return;
        if (await offerNobleSacrifice(token, dropped ? "dropped" : "failure", {verifiedTransition: true})) return;
        if (thirdFailure && hp(actor) === 0 && death(actor).failure >= 3) return reviveBloodPact(actor);
        if (scythe && await reviewScytheDeath(actor, scythe)) await makeDead(actor);
    }).catch(error => fail("the 0 HP transition", error));
}

function currentTurn(combat, request) {
    return combat?.isActive && combat.started && combat.round === request.round &&
        combat.turn === request.turn && combat.combatant?.id === request.combatantId;
}

function canSave(actor) {
    return isManaged() && isBleeding(actor) && !isBoundSteed(actor) &&
        death(actor).success < 3 && death(actor).failure < 3;
}

async function rollForCurrentCombatant(request) {
    let combat = game.combats.get(request.combatId);
    if (!currentTurn(combat, request)) return null;
    let actor = combat.combatant.actor;
    if (actor?.uuid !== request.actorUuid || !actor.isOwner || !canSave(actor)) return null;
    if (rollsInFlight.has(actor.uuid)) return null;
    rollsInFlight.add(actor.uuid);
    try {
        let {success, failure} = death(actor);
        let rolls = await actor.rollDeathSave({}, {configure: true}, {create: true});
        if (!rolls?.length) return null;
        if (hp(actor) > 0) return "revived";
        let after = death(actor);
        if (after.success === success && after.failure === failure) return "unchanged";
        if (after.failure >= 3) return "failed";
        if (after.success >= 3 || (success === 2 && !after.success && !after.failure)) return "stable";
        return "continue";
    } finally {
        rollsInFlight.delete(actor.uuid);
    }
}

function saveOwner(actor) {
    let selected = cpr().socketUtils.firstOwner(actor, true);
    return game.users.get(selected)?.active ? selected : game.user.id;
}

async function turnSave(combat, actor, request) {
    if (!currentTurn(combat, request) || !canSave(actor)) return;
    let userId = saveOwner(actor);
    if (!await remindAboutAnkh(actor, userId)) return;
    while (currentTurn(combat, request) && canSave(actor)) {
        let rolled = userId === game.user.id ? await rollForCurrentCombatant(request)
            : await socket.executeAsUser("rollBleedingOutDeathSave", userId, request);
        if (!rolled) {
            if (!currentTurn(combat, request) || !canSave(actor)) return;
            let retry = await cpr().dialogUtils.buttonDialog("Death Save Cancelled",
                "<p>Retry the save or pause to resolve this turn with the GM.</p>",
                [["Retry Death Save", "retry"], ["Pause for Manual Resolution", "pause"]], {userId});
            if (retry !== "retry") return;
            continue;
        }
        if (!currentTurn(combat, request)) return;
        if (rolled === "unchanged") {
            ui.notifications.warn("The death save did not change the actor. Resolve this turn manually.");
            return;
        }
        if (rolled === "revived" || hp(actor) > 0) return;
        if (rolled === "failed") {
            if (death(actor).failure < 3) return;
            let token = combat.combatant.token?.object;
            if (await offerNobleSacrifice(token, "roll") || hp(actor) !== 0) return;
            if (await makeDead(actor)) return;
        } else {
            if (!isBleeding(actor)) return;
            if (rolled === "stable") {
                if (death(actor).failure || (death(actor).success !== 0 && death(actor).success !== 3)) return;
                await clearStatuses(actor, statusId);
                if (hp(actor) === 0) await addStatus(actor, "stable");
            }
        }
        if (currentTurn(combat, request)) await combat.nextTurn();
        return;
    }
}

function onTurnChange(combat, previous, current) {
    if (!activeGM() || !combat.isActive || !combat.started) return;
    if (previous && (current.round < previous.round || (current.round === previous.round && current.turn < previous.turn))) return;
    let combatant = combat.combatant;
    let actor = combatant?.actor;
    if (hp(actor) !== 0 || !eligible(actor) || !isManaged()) return;
    let key = `${combat.round}:${combat.turn}:${combatant.id}`;
    if (attemptedTurns.get(combat.id) === key) return;
    attemptedTurns.set(combat.id, key);
    let request = {combatId: combat.id, combatantId: combatant.id, actorUuid: actor.uuid,
        round: combat.round, turn: combat.turn};
    return enqueue(jobs, actor.uuid, () => turnSave(combat, actor, request)).catch(error => fail("the turn-start death save", error));
}

function damageAppliedTo(actor) {
    let mode = midiSettings().autoApplyDamage;
    return autoDamageModes.has(mode) && (mode !== "yesCardNPC" || actor.type !== "character");
}

function downed(actor) {
    return hp(actor) === 0 && eligible(actor) && !isBoundSteed(actor) &&
        !actor.statuses.has("dead") && (actor.statuses.has(statusId) || actor.statuses.has("stable") || !!pactFall(actor));
}

function recordDamage(actor, token, {attack, critical, tempDamage}) {
    return enqueue(damageLocks, actor.uuid, async () => {
        if (!downed(actor) || death(actor).failure >= 3) return;
        let stable = actor.statuses.has("stable");
        let increment = attack && (critical || (!stable && !pactFall(actor))) ? 2 : 1;
        let failures = Math.min(3, death(actor).failure + increment);
        await actor.update({"system.attributes.death.failure": failures});
        if (hp(actor) !== 0 || death(actor).failure !== failures) return;
        if (failures >= 3) {
            if (!await offerNobleSacrifice(token, "damage") && !await makeDead(actor)) return;
            let temp = actor.system.attributes.hp.temp ?? 0;
            let lost = Math.min(temp, tempDamage);
            if (lost > 0) await actor.update({"system.attributes.hp.temp": temp - lost});
            return {hp: hp(actor), temp: actor.system.attributes.hp.temp ?? 0};
        }
        if (stable) {
            await clearStatuses(actor, "stable");
            if (hp(actor) === 0 && !pactFall(actor)) await addStatus(actor, statusId);
        }
    });
}

function recordPlayerDamage(sender, data) {
    if (!activeGM() || !isManaged() || typeof data?.source !== "string" || typeof data.target !== "string") return;
    let source = fromUuidSync(data.source);
    if (source?.documentName !== "Actor" || !ownsActor(sender, source)) return;
    let target = fromUuidSync(data.target);
    if (target?.documentName !== "Token" || (!sender.isGM && sender.viewedScene !== target.parent.id) ||
        !downed(target.actor) || !damageAppliedTo(target.actor)) return;
    if (typeof data.attack !== "boolean" || typeof data.critical !== "boolean" ||
        !Number.isFinite(data.tempDamage) || data.tempDamage < 0) return;
    return recordDamage(target.actor, target.object, data);
}

async function onDamageWhileDown(token, {workflow, damageItem}) {
    if (damageItem?.wasHit === false || !(damageItem?.healingAdjustedTotalDamage > 0) ||
        handledDamage.has(damageItem) || !downed(token?.actor) || !isManaged() || !damageAppliedTo(token.actor)) return;
    handledDamage.add(damageItem);
    let data = {
        attack: attackTypes.has(workflow.activity?.actionType),
        critical: Boolean(workflow.isCritical),
        tempDamage: Math.max(0, Number(damageItem.tempDamage) || 0)
    };
    let rescued = activeGM() ? await recordDamage(token.actor, token, data) :
        await requestUser(game.users.activeGM?.id, "bleedingOutDamage", {
            ...data, source: workflow.actor.uuid, target: token.document.uuid
        });
    if (!rescued) return;
    cpr().workflowUtils.negateDamageItemDamage(damageItem);
    damageItem.healingAdjustedTotalDamage = 0;
    damageItem.oldHP = damageItem.newHP = rescued.hp;
    damageItem.oldTempHP = damageItem.newTempHP = rescued.temp;
}

Hooks.once("init", () => {
    game.settings.register(moduleId, setting, {
        name: "Manage Bleeding Out",
        hint: "Use Machinations for the 0 HP condition, death saves and damage failures. Turn off Midi-QOL's automatic 0 HP status before enabling this rule.",
        scope: "world", config: true, type: Boolean, default: false, requiresReload: true
    });
    game.settings.register(moduleId, imageSetting, {
        name: "Bleeding Out Image",
        hint: "Choose the status icon and the image used by the optional Bleeding Out token art setting. Leave blank to use Foundry's blood icon.",
        scope: "world", config: true, type: String, filePicker: "image", default: defaultImage, requiresReload: true
    });
    game.settings.register(moduleId, tokenArtSetting, {
        name: "Use Bleeding Out Image as Token Art",
        hint: "With Active Token Effects enabled, temporarily use the Bleeding Out Image as the token's texture at 1.6 scale while the effect is active.",
        scope: "world", config: true, type: Boolean, default: false, requiresReload: true
    });
});
Hooks.once("socketlib.ready", () => {
    socket = globalThis.socketlib?.registerModule(moduleId);
    socket?.register("rollBleedingOutDeathSave", rollForCurrentCombatant);
});
Hooks.once("ready", initialize);
Hooks.on("preUpdateActor", beforeHPUpdate);
Hooks.on("updateActor", onHPUpdate);

function onPactDeath(effect) {
    if (!activeGM() || !effect.statuses.has("dead") || effect.disabled) return;
    let actor = effect.parent;
    if (actor?.documentName !== "Actor" || !hasBloodPact(actor)) return;
    return enqueue(jobs, actor.uuid, async () => {
        await damageLocks.get(actor.uuid);
        if (actor.statuses.has("dead") && effect.active) await reviveBloodPact(actor);
    }).catch(error => fail("the blood pact", error));
}

Hooks.on("createActiveEffect", onPactDeath);
Hooks.on("updateActiveEffect", (effect, changes) => {
    if (changes.disabled === false || changes.statuses) return onPactDeath(effect);
});
