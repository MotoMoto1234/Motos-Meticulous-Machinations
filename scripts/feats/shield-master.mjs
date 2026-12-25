import {pushDestination} from "./charger.mjs?mmm=4f20b322f76d35425579";
import {spendReaction} from "../game-mechanics/reaction-casts.mjs?mmm=4f20b322f76d35425579";
import {registerItemMacros} from "../items/shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {confirmed, qualifiedDamageTotal, reduceCalculatedDamage, rollAudience} from "../lib/utilities/damage.mjs?mmm=4f20b322f76d35425579";
import {feetLabel, pushInScene, sceneFeet, withinFeet} from "../lib/utilities/distance.mjs?mmm=4f20b322f76d35425579";
import {identifier, moduleId} from "../lib/utilities/item.mjs?mmm=4f20b322f76d35425579";
import {animationSource} from "../lib/utilities/local-media.mjs?mmm=4f20b322f76d35425579";
import {registerMedkitRule} from "../lib/utilities/medkit.mjs?mmm=4f20b322f76d35425579";
import {buttons, promptSession} from "../lib/utilities/prompts.mjs?mmm=4f20b322f76d35425579";
import {ownsActor} from "../lib/utilities/spend-permissions.mjs?mmm=4f20b322f76d35425579";
import {registerRequest, requestUser} from "../lib/utilities/user-requests.mjs?mmm=4f20b322f76d35425579";

let feature = "shieldMaster";
let cpr = "chris-premades";
let offered = new WeakSet();
let defended = new WeakMap();
let claims = new Set();
let equipped = actor => chrisPremades.utils.actorUtils.getEquippedShield(actor);
let banner = (item, stage) => ({feature, stage, img: item.img});
let onScene = token => token?.document.parent === canvas.scene && canvas.scene.tokens.get(token.id)?.object === token;

registerMedkitRule(feature, [], (item, changes) => {
    let next = changes.flags[cpr];
    next.config ??= {};
    for (let field of next.customConfig) next.config[field.value] = item.flags[cpr].config?.[field.value] ?? field.default;
});

async function animate(item, token, stage, viewers) {
    if (!globalThis.Sequence || item.flags.autoanimations?.isEnabled || token.document.hidden || viewers?.length === 0) return;
    let setting = key => chrisPremades.utils.itemUtils.getConfig(item, key);
    let opacity = Math.clamp(Number(setting("opacity")) / 100, 0, 1);
    if (!setting("playAnimation") || !opacity) return;
    let bash = stage === "bash";
    let file = animationSource(setting(stage + "File"));
    let sequence = new Sequence({softFail: true});
    let glow = sequence.effect().file(file ?? "icons/magic/defensive/shield-barrier-deflect-gold.webp")
        .atLocation(token).scaleToObject(bash ? 0.85 : 1.35).opacity(opacity);
    if (viewers) glow.forUsers(viewers);
    if (!file) {
        glow.scaleIn(0.15, bash ? 110 : 230, {ease: "easeOutBack"}).duration(bash ? 500 : 950).fadeOut(300);
        let ring = sequence.effect().atLocation(token.center).belowTokens().duration(bash ? 420 : 800)
            .shape("circle", {radius: Math.max(token.w, token.h) * 0.8, fillAlpha: 0,
                lineColor: bash ? "#ffb44b" : "#95eaff", lineSize: 4})
            .scaleIn(0.25, bash ? 350 : 650, {ease: "easeOutQuad"}).opacity(opacity).fadeOut(340);
        if (viewers) ring.forUsers(viewers);
    }
    await sequence.play();
}

function sessionFor(actor, valid, mode, hidden) {
    let session = promptSession(actor, valid);
    session.rollMode = hidden ? "blindroll" : mode;
    if (session.rollMode === "blindroll") session.userId = game.users.activeGM?.id;
    return session;
}

function turnOf(entry) {
    let combat = entry?.parent;
    if (combat?.started && combat.combatant === entry) return combat.id + "." + combat.round + "." + entry.id;
}

async function claim(sender, {uuid, turn, itemId, ticket, release}) {
    let entry = fromUuidSync(uuid);
    if (!turn || entry?.documentName !== "Combatant" || !entry.actor || turnOf(entry) !== turn || claims.has(uuid) ||
        !ownsActor(sender, entry.actor) || identifier(entry.actor.items.get(itemId)) !== feature ||
        typeof ticket !== "string" || !ticket) return false;
    let state = entry.flags[moduleId]?.shieldBash;
    claims.add(uuid);
    try {
        if (release) {
            if (state?.turn !== turn || state.ticket !== ticket) return false;
            await entry.unsetFlag(moduleId, "shieldBash");
        } else {
            if (state?.turn === turn || !equipped(entry.actor)) return false;
            await entry.setFlag(moduleId, "shieldBash", {turn, ticket});
        }
        return true;
    } finally {
        claims.delete(uuid);
    }
}

registerRequest("shieldBash", (sender, data) => game.user.id === game.users.activeGM?.id && claim(sender, data));

function claimTurn(data) {
    let gm = game.users.activeGM;
    return gm && gm.id !== game.user.id ? requestUser(gm.id, "shieldBash", data) : claim(game.user, data);
}

function inReach(source, target) {
    if (!target?.actor || target === source || !onScene(target) || source.document.parent !== target.document.parent ||
        target.actor.system.details?.type?.value === "object") return false;
    let distance = chrisPremades.utils.tokenUtils.getDistance(source, target, {wallsBlock: true, checkCover: false});
    return withinFeet(distance, 5, source.document.parent);
}

async function bash({trigger: {entity: item}, workflow}) {
    let {actor, activity, token, workflowOptions} = workflow;
    let entry = game.combat?.combatant;
    let turn = turnOf(entry);
    if (!turn || !token || entry.token !== token.document || entry.actor !== actor || offered.has(workflow) ||
        entry.flags[moduleId]?.shieldBash?.turn === turn || workflow.isFumble || !workflow.attackRoll ||
        workflow.AoO || workflowOptions?.isReaction || activity.actionType !== "mwak" ||
        activity.effectiveActivationType !== "action" || workflow.item.type !== "weapon" ||
        CONFIG.DND5E.weaponTypeMap[workflow.item.system.type.value] !== "melee" ||
        workflow.attackMode?.startsWith("thrown") || !equipped(actor)) return;
    let origin = workflowOptions?.triggeringActivityUuid;
    if (origin && fromUuidSync(origin)?.item?.type === "spell") return;
    let save = item.system.activities.get("8XcwaTfeUxz3KH5P");
    let hits = [...confirmed(workflow)].filter(target => inReach(token, target));
    if (!save || !hits.length) return;
    offered.add(workflow);
    let phase = workflow.currentAction;
    let current = () => !workflow.aborted && workflow.currentAction === phase && game.combat?.combatant === entry && turnOf(entry) === turn &&
        onScene(token) && token.actor === actor && actor.items.get(item.id) === item && equipped(actor);
    let eligible = target => confirmed(workflow).has(target) && inReach(token, target);
    let available = () => current() && entry.flags[moduleId]?.shieldBash?.turn !== turn && hits.some(eligible);
    let {mode, viewers} = rollAudience(workflow);
    let hidden = token.document.hidden || hits.some(target => target.document.hidden);
    let session = sessionFor(actor, available, mode, hidden);
    let choices = hits.map((target, index) => ["Bash " + target.name, String(index)]);
    let choice = await buttons(session, "Shield Bash",
        `<p>Was this hit part of your <strong>Attack action</strong>? Bash one target to force a <strong>DC ${save.save.dc.value} Strength save</strong>.</p>`,
        [...choices, ["Skip", "skip"]], {reaction: banner(item, "bash")});
    let target = hits.find((_, index) => choice === String(index));
    if (!target || !available() || !eligible(target)) return;
    let recipient = target.actor;
    let data = {uuid: entry.uuid, turn, itemId: item.id, ticket: foundry.utils.randomID()};
    if (!await claimTurn(data)) return;
    let result;
    try {
        if (!current() || !eligible(target) || target.actor !== recipient) return;
        if (!hidden) void animate(item, target, "bash", viewers).catch(error => console.warn("Shield Bash", error));
        result = await chrisPremades.utils.workflowUtils.syntheticActivityRoll(save, [target], {
            options: {ignoreUserTargets: true, workflowOptions: {targetConfirmation: "never", notReaction: true}}
        });
    } finally {
        if (!result || result.aborted) await claimTurn({...data, release: true});
    }
    if (!result || result.aborted || !result.failedSaves?.has(target) || result.saves?.has(target)) return;
    if (!result.targetSaveDetails?.[target.document.uuid]?.saveRoll) {
        ui.notifications.warn("Shield Bash needs a resolved Strength save. Resolve the outcome manually.");
        return;
    }
    let valid = () => current() && target.actor === recipient && inReach(token, target);
    if (!valid()) return;
    session.valid = valid;
    let scene = target.document.parent;
    let distance = sceneFeet(scene, 5);
    let destination = () => pushDestination(token, target, distance);
    let options = [["Knock Prone", "prone"]];
    if (destination()) options.push(["Push " + feetLabel(5, scene), "push"]);
    let outcome = await buttons(session, "Shield Bash",
        `<p><strong>${foundry.utils.escapeHTML(target.name)}</strong> failed the save. Choose the effect of the bash.</p>`,
        options, {reaction: banner(item, "impact")});
    if (!valid()) return;
    if (outcome === "prone") await chrisPremades.utils.effectUtils.applyConditions(recipient, ["prone"]);
    if (outcome === "push" && options.some(([, key]) => key === "push")) {
        let point = destination();
        if (!point) return ui.notifications.info("There is no open space for the shield push.");
        let length = Math.hypot(point.x - target.document.x, point.y - target.document.y);
        await pushInScene(token, target, length * canvas.grid.distance / canvas.grid.size);
    }
}

function preventable(workflow, row) {
    if (!row.saved || row.superSaver || row.semiSuperSaver || !(row.healingAdjustedTotalDamage > 0)) return 0;
    let other = workflow.saveActivity === workflow.otherActivity;
    if (row.damageSelector === "otherDamage") return other ? row.totalDamage : 0;
    let combined = MidiQOL.configSettings().singleConcentrationRoll;
    if (other && !combined) return 0;
    let amount = other ? qualifiedDamageTotal(row.damageDetails.otherDamage) : row.totalDamage;
    return Math.min(amount, row.totalDamage);
}

async function interpose({trigger: {entity: item, token}, workflow, ditem: row}) {
    let save = workflow.saveActivity;
    if (!save?.save || save.damage?.onSave !== "half" || workflow.workflowOptions?.noProvokeReaction ||
        workflow.item.flags["midi-qol"]?.noProvokeReaction || row.targetUuid !== token.document.uuid ||
        !workflow.saves.has(token) || !preventable(workflow, row)) return;
    let roll = workflow.targetSaveDetails?.[row.targetUuid]?.saveRoll;
    if (!roll) return;
    let chosen = roll.options.midiChosenId;
    if (chosen ? chosen !== "dex" : save.save.ability.size !== 1 || !save.save.ability.has("dex")) return;
    let actor = token.actor;
    let phase = workflow.currentAction;
    let valid = () => !workflow.aborted && workflow.currentAction === phase && onScene(token) && token.actor === actor &&
        actor.items.get(item.id) === item && equipped(actor) && workflow.saves.has(token) &&
        !MidiQOL.checkIncapacitated(actor, false, false) && !MidiQOL.hasUsedReaction(actor) && preventable(workflow, row) > 0;
    let seen = defended.get(workflow) ?? new Set();
    if (seen.has(actor.uuid) || !valid()) return;
    seen.add(actor.uuid);
    defended.set(workflow, seen);
    let {mode, viewers} = rollAudience(workflow);
    let session = sessionFor(actor, valid, mode === "publicroll" ? roll.options.rollMode ?? mode : mode,
        token.document.hidden || roll.options.rollMode === "blindroll");
    let spend = {action: feature, actorUuid: actor.uuid};
    let choice = await buttons(session, "Interpose Shield",
        "<p>Your Dexterity save succeeded. Spend your <strong>Reaction</strong> to take no damage from the saved effect?</p>",
        [["Interpose Shield", "use"], ["Keep Reaction", "skip"]], {spend, reaction: banner(item, "interpose")});
    if (choice !== "use" || !valid() || !await spendReaction(actor, feature, spend.proof)) return;
    let amount = preventable(workflow, row);
    if (!amount || workflow.aborted || workflow.currentAction !== phase) return;
    reduceCalculatedDamage(actor, row, amount, "Interpose Shield");
    if (session.rollMode === "publicroll") void animate(item, token, "interpose", viewers).catch(error => console.warn("Interpose Shield", error));
}

registerItemMacros({identifier: feature, name: "Shield Master", version: "1.0", midi: {actor: [
    {pass: "attackRollComplete", priority: 50, macro: bash},
    {pass: "targetApplyDamage", priority: 10, macro: interpose}
]}});
