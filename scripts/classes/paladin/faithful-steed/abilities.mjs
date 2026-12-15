import {withinFeet, feetLabel} from "../../../lib/utilities/distance.mjs?mmm=e2c636f045d744196ea5";
import {itemBy, localToken} from "../../shared/permanent-companions.mjs?mmm=e2c636f045d744196ea5";
import {registerItemMacros} from "../../../items/shared/register-item-macros.mjs?mmm=e2c636f045d744196ea5";
import {state, forms, bondIdentifier, health, active, string, riderIds, pendingNotice, pair, syncProfile, pickPosition, animate, featureUse, maintainAtTurn, resetPowers} from "./faithful-steed.mjs?mmm=e2c636f045d744196ea5";

function recordHealing(workflow, token, damage) {
    if (workflow.item?.type !== "spell" || !token?.actor || state(token.actor).role !== "paladin" ||
        chrisPremades.utils.workflowUtils.getCastLevel(workflow) < 1 || !(damage?.newHP > damage?.oldHP)) return;
    workflow.faithfulSteedHealing ??= new Map();
    workflow.faithfulSteedHealing.set(token.document.uuid, damage.newHP - damage.oldHP);
}

async function resolveHealing(workflow, token) {
    let healing = token?.document && workflow.faithfulSteedHealing?.get(token.document.uuid);
    if (!healing || workflow.aborted) return;
    workflow.faithfulSteedHealing.delete(token.document.uuid);
    let {steed} = await pair(token.actor);
    if (!active(steed)) return;
    let target = localToken(steed, token.document.parent);
    if (!target) return;
    let distance = chrisPremades.utils.tokenUtils.getDistance(token, target);
    if (!withinFeet(distance, 5)) return;
    let hp = health(steed);
    let gain = Math.min(healing, (hp.effectiveMax ?? hp.max) - hp.value);
    if (gain <= 0) return;
    await chrisPremades.utils.genericUtils.update(steed, {"system.attributes.hp.value": hp.value + gain});
    let lifeBond = itemBy(steed, "faithfulSteedLifeBond");
    if (lifeBond) void animate(lifeBond, target, "effectAnimation");
    await pendingNotice("Life Bond", steed, target, `<p><strong>${string(steed.name)}</strong> regains ${gain} HP through the bond.</p>`);
}

async function powerGuard(workflow, form) {
    let {paladin, steed} = await pair(workflow.actor);
    if (!paladin || !active(steed)) {
        ui.notifications.warn("Bind and summon the steed before using its abilities.");
        return true;
    }
    if (form && state(steed).form !== form) {
        ui.notifications.warn(forms[form].ability + " requires " + forms[form].label + " form.");
        return true;
    }
    if (form && Object.values(forms).some(entry => itemBy(steed, entry.power)?.system.uses.spent > 0)) {
        ui.notifications.warn("The steed's special ability has already been used since its last Long Rest or summon.");
        return true;
    }
    if (!form && !MidiQOL.checkIncapacitated(paladin, false, false) && workflow.token?.document) {
        let rider = riderIds(workflow.token.document).map(id => workflow.token.document.parent.tokens.get(id));
        if (rider.some(doc => doc?.actor?.uuid === paladin.uuid)) {
            ui.notifications.warn("A controlled steed can Dash, Disengage, or Dodge with its Action. Dismount to use Otherworldly Slam.");
            return true;
        }
    }
    if (form === "fiend") {
        let target = workflow.targets.first();
        let distance = target && workflow.token && chrisPremades.utils.tokenUtils.getDistance(workflow.token, target);
        if (workflow.targets.size !== 1 || !workflow.token || !withinFeet(distance, 60) || !chrisPremades.utils.tokenUtils.canSee(workflow.token, target)) {
            ui.notifications.warn(`Choose a visible creature within ${feetLabel(60)} for Fell Glare.`);
            return true;
        }
    }
    if (form === "fiend" || !form) await syncProfile(paladin, steed);
    if (form === "fey") {
        let token = workflow.token;
        if (!token?.document) return true;
        let doc = token.document;
        let riders = riderIds(doc);
        let position = await pickPosition(token, doc, new Set([doc.id, ...riders]), 60, steed.img, "Where should the steed reappear?");
        if (!position) return true;
        workflow.faithfulSteedStep = {position, riders, sceneId: doc.parent.id};
    }
}

let resolvedPowers = new WeakSet();

async function finishPower(workflow, form) {
    if (workflow.aborted || resolvedPowers.has(workflow)) return;
    resolvedPowers.add(workflow);
    let token = workflow.token;
    if (form === "fey" && workflow.faithfulSteedStep && token?.document) {
        let {position, riders, sceneId} = workflow.faithfulSteedStep;
        let doc = token.document;
        if (doc.parent.id !== sceneId) return;
        let dx = position.x - doc.x, dy = position.y - doc.y;
        let updates = [{_id: doc.id, ...position}];
        let movement = {[doc.id]: {waypoints: [{...position, action: "blink"}], autoRotate: false}};
        for (let id of riders.filter(id => riderIds(doc).includes(id))) {
            let rider = doc.parent.tokens.get(id);
            if (!rider) continue;
            let end = {x: rider.x + dx, y: rider.y + dy, elevation: rider.elevation};
            updates.push({_id: id, ...end});
            movement[id] = {waypoints: [{...end, action: "blink"}], autoRotate: false};
        }
        await chrisPremades.utils.genericUtils.updateEmbeddedDocuments(doc.parent, "Token", updates, {movement});
        void animate(workflow.item, token, "effectAnimation");
    } else if (form === "fiend") {
        let {paladin} = await pair(workflow.actor);
        if (!paladin) return;
        let combat = game.combat;
        let bond = itemBy(paladin, bondIdentifier);
        let tracked = Boolean(bond && combat?.started && combat.combatants.some(entry => entry.actor?.uuid === paladin.uuid));
        for (let target of workflow.failedSaves ?? []) {
            if (!target.actor || chrisPremades.utils.actorUtils.checkTrait(target.actor, "ci", "frightened")) continue;
            let effect = (await ActiveEffect.implementation.fromStatusEffect("frightened")).toObject();
            delete effect._id;
            effect.name = "Fell Glare";
            effect.origin = workflow.item.uuid;
            effect.duration = tracked ? {seconds: 18} : {seconds: 12};
            if (tracked) effect.flags = {...effect.flags,
                dnd5e: {...effect.flags?.dnd5e, dependentOn: bond.uuid},
                world: {faithfulSteedFellGlare: {
                    paladinUuid: paladin.uuid, combatId: combat.id, round: combat.round, turn: combat.turn
                }}
            };
            await chrisPremades.utils.genericUtils.createEmbeddedDocuments(target.actor, "ActiveEffect", [effect]);
            void animate(workflow.item, target, "effectAnimation");
        }
    } else {
        let targets = form === "celestial" ? workflow.targets : workflow.hitTargets;
        for (let target of targets ?? []) void animate(workflow.item, target, "effectAnimation");
    }
}

async function expireGlare(trigger, ended = false) {
    let combat = trigger.combat ?? game.combat;
    if (!ended && !combat) return;
    for (let effect of dnd5e.registry.dependents.get(trigger.entity.uuid)) {
        let glare = effect.flags.world?.faithfulSteedFellGlare;
        if (!glare || glare.paladinUuid !== trigger.token?.actor?.uuid) continue;
        if (ended || (glare.combatId === combat.id && (trigger.previousRound > glare.round ||
            (trigger.previousRound === glare.round && trigger.previousTurn > glare.turn)))) {
            await chrisPremades.utils.genericUtils.remove(effect);
        }
    }
}

registerItemMacros({
    identifier: "mmmFaithfulSteed", name: "Faithful Steed",
    combat: [
        {pass: "turnStart", priority: 50, macro: ({trigger}) => maintainAtTurn(trigger)},
        {pass: "turnEnd", priority: 50, macro: ({trigger}) => expireGlare(trigger)},
        {pass: "combatEnd", priority: 50, macro: ({trigger}) => expireGlare(trigger, true)}
    ],
    rest: [
        {pass: "long", priority: 50, macro: ({actor}) => resetPowers(actor)}
    ],
    midi: {item: [
        {pass: "rollFinished", priority: 50, macro: featureUse}
    ], actor: [
        {pass: "targetApplyDamage", priority: 100, macro: ({workflow, trigger, ditem}) => recordHealing(workflow, trigger.token, ditem)},
        {pass: "targetRollFinished", priority: 50, macro: ({workflow, trigger}) => resolveHealing(workflow, trigger.token)}
    ]}
});

registerItemMacros({
    identifier: "mmmFaithfulSteedSlam", name: "Otherworldly Slam",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: ({workflow}) => powerGuard(workflow)},
        {pass: "rollFinished", priority: 50, macro: ({workflow}) => finishPower(workflow)}
    ]}
});

registerItemMacros({
    identifier: "mmmFaithfulSteedFeyStep", name: "Fey Step",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: ({workflow}) => powerGuard(workflow, "fey")},
        {pass: "rollFinished", priority: 50, macro: ({workflow}) => finishPower(workflow, "fey")}
    ]}
});

registerItemMacros({
    identifier: "mmmFaithfulSteedHealingTouch", name: "Healing Touch",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: ({workflow}) => powerGuard(workflow, "celestial")},
        {pass: "rollFinished", priority: 50, macro: ({workflow}) => finishPower(workflow, "celestial")}
    ]}
});

registerItemMacros({
    identifier: "mmmFaithfulSteedFellGlare", name: "Fell Glare",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: ({workflow}) => powerGuard(workflow, "fiend")},
        {pass: "rollFinished", priority: 50, macro: ({workflow}) => finishPower(workflow, "fiend")}
    ]}
});
