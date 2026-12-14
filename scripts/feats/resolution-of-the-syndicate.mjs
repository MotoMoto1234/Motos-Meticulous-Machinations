import {registerItemMacros} from "../items/shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";
import {registerMedkitRule} from "../lib/utilities/medkit.mjs?mmm=2fbf96c57a942fd1079a";
import {ownsActor} from "../lib/utilities/spend-permissions.mjs?mmm=2fbf96c57a942fd1079a";
import {registerRequest, requestUser} from "../lib/utilities/user-requests.mjs?mmm=2fbf96c57a942fd1079a";

let moduleId = "motos-meticulous-machinations";
let identifier = "resolutionOfTheSyndicate";
let claims = new Set();
let attempts = new WeakMap();
let resolving = new WeakSet();
let stateKey = combatant => combatant.parent.id + "-" + combatant.id;
let turnKey = combat => "round-" + combat.round;
let featOf = actor => actor?.items.find(item => item.flags["chris-premades"]?.info?.identifier === identifier);

function trackOpeningTurn(combatant, periods, results) {
    let feat = featOf(combatant.actor);
    if (!feat) return;
    let key = stateKey(combatant);
    let path = "flags." + moduleId + ".quickStrike.";
    let state = feat.flags[moduleId]?.quickStrike?.[key];
    let changes;
    if (periods.includes("initiative") && Number.isFinite(combatant.initiative)) {
        changes = {[path + key + ".pending"]: "initiative"};
    } else if (periods.includes("turnEnd") && periods.includes("turnStart") && state) {
        changes = {[path + "-=" + key]: null};
    } else if (periods.includes("turnEnd") && state?.turn) {
        changes = state.pending ? {[path + key + ".turn"]: null} : {[path + "-=" + key]: null};
    } else if (periods.includes("turnStart") && state?.pending && !periods.includes("turnEnd")) {
        changes = {[path + key]: {pending: null, turn: turnKey(combatant.parent), claim: null}};
    }
    if (!changes) return;
    let update = results.item.find(row => row._id === feat.id);
    if (update) Object.assign(update, changes);
    else results.item.push({_id: feat.id, ...changes});
}

async function claimStrike(sender, {combatantUuid, round, ticket, release}) {
    let combat = game.combat;
    let combatant = combat?.combatant;
    if (!combat?.started || combatant?.uuid !== combatantUuid || combat.round !== round ||
        !ownsActor(sender, combatant.actor) || !game.user.isActiveGM) return false;
    let feat = featOf(combatant.actor);
    let key = stateKey(combatant);
    let state = feat?.flags[moduleId]?.quickStrike?.[key];
    if (typeof ticket !== "string" || !ticket || state?.turn !== turnKey(combat) || claims.has(combatantUuid)) return false;
    if (release && state.claim !== ticket) return false;
    if (!release && state.claim) return state.claim === ticket;
    claims.add(combatantUuid);
    try {
        await feat.setFlag(moduleId, "quickStrike." + key + ".claim", release ? null : ticket);
        return true;
    } finally {
        claims.delete(combatantUuid);
    }
}

async function animate(feat, token) {
    try {
        let {itemUtils} = chrisPremades.utils;
        if (!token || !itemUtils.getConfig(feat, "playAnimation") || !globalThis.Sequence) return;
        let file = itemUtils.getConfig(feat, "quickStrikeAnimation")?.trim();
        if (!file || (file.startsWith("jb2a.") && !globalThis.Sequencer?.Database?.entryExists(file))) return;
        await new Sequence().effect().file(file).atLocation(token).scaleToObject(1.25).play();
    } catch (error) {
        console.warn("MMM could not play the Quick Strike animation", error);
    }
}

function firstDamage(workflow) {
    for (let [field, setter] of [["damageRolls", "setDamageRolls"], ["otherDamageRolls", "setOtherDamageRolls"],
        ["bonusDamageRolls", "setBonusDamageRolls"]]) {
        for (let roll of workflow[field] ?? []) {
            let parts = game.system.dice.aggregateDamageRolls([roll], {respectProperties: true});
            for (let part of parts) {
                let type = part.options.type || workflow.defaultDamageType;
                if (type && type !== "midi-none" && !Object.hasOwn(CONFIG.DND5E.healingTypes, type))
                    return {field, setter, roll, type, properties: part.options.properties};
            }
        }
    }
}

async function quickStrike({trigger: {entity: feat}, workflow}) {
    let combat = game.combat;
    let combatant = combat?.combatant;
    if (!combat?.started || !combatant?.token || combatant.token.uuid !== workflow.token?.document.uuid ||
        feat.actor !== workflow.actor || workflow.aborted || resolving.has(workflow)) return;
    let state = feat.flags[moduleId]?.quickStrike?.[stateKey(combatant)];
    let attempt = attempts.get(workflow);
    if (state?.turn !== turnKey(combat) || (state.claim && state.claim !== attempt?.ticket)) return;
    let damage = firstDamage(workflow);
    let gm = game.users.activeGM;
    if (!damage || !gm || workflow[damage.field].some(roll => roll.options.mmmQuickStrike)) return;
    attempt ??= {ticket: foundry.utils.randomID()};
    attempts.set(workflow, attempt);
    resolving.add(workflow);
    try {
        let claim = {combatantUuid: combatant.uuid, round: combat.round, ticket: attempt.ticket};
        if (!await requestUser(gm.id, identifier, claim)) return;
        let level = workflow.actor.system.details.level;
        let dice = level >= 16 ? 4 : level >= 9 ? 2 : 1;
        let {multiplier, powerfulCritical} = damage.roll.options.critical ?? {};
        let applied = false;
        try {
            if (workflow.aborted) return;
            let bonus = await chrisPremades.utils.rollUtils.damageRoll(dice + "d4[Quick Strike]", feat, {
                type: damage.type, properties: damage.properties, isCritical: damage.roll.options.isCritical ?? workflow.isCritical,
                critical: {multiplier, powerfulCritical}, mmmQuickStrike: true
            });
            if (workflow.aborted) return;
            await workflow[damage.setter]([...workflow[damage.field], bonus]);
            applied = true;
        } finally {
            if (!applied && !workflow[damage.field].some(roll => roll.options.mmmQuickStrike))
                await requestUser(gm.id, identifier, {...claim, release: true});
        }
        if (!attempt.animated) {
            attempt.animated = true;
            void animate(feat, workflow.token);
        }
    } finally {
        resolving.delete(workflow);
    }
}

Hooks.on("dnd5e.combatRecovery", trackOpeningTurn);
registerRequest(identifier, claimStrike);
registerMedkitRule(identifier, ["quickStrike"]);
registerItemMacros({identifier, name: "Resolution of the Syndicate", version: "1.0",
    midi: {actor: [{pass: "damageRollComplete", priority: 45, macro: quickStrike}]}});
