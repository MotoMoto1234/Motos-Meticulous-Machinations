import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {active, idOf, moduleId, state, utils} from "../../legendary-consumables.mjs";
import {buttons, promptSession} from "../../prompts.mjs";

async function endBreath(marker, options) {
    if (state(marker).secondBreath && state(marker).saves > 0)
        await marker.parent.update({
            "system.attributes.exhaustion": Math.min(
                6,
                (marker.parent.system.attributes.exhaustion ?? 0) + state(marker).saves
            )
        });
}

let breathClaims = new Set();

let spendingBreath = new Set();

let socket;

let breathDamage = new WeakSet();

function lethal(token, damage) {
    return (
        damage &&
        damage.targetUuid === token.document.uuid &&
        damage.oldHP > 0 &&
        damage.healingAdjustedTotalDamage >= damage.oldHP + (damage.oldTempHP ?? 0)
    );
}

function replaceBreathDamage(damage, hp, temp) {
    let changeHP = damage.oldHP - hp;
    let changeTemp = (damage.oldTempHP ?? 0) - temp;
    let total = changeHP + changeTemp;
    let detail =
        total === 0
            ? []
            : [
                  {
                      type: total < 0 ? "healing" : "none",
                      value: total,
                      properties: new Set(),
                      active: {multiplier: 1}
                  }
              ];
    Object.assign(damage, {
        damageDetail: detail,
        rawDamageDetail: foundry.utils.deepClone(detail),
        newHP: hp,
        newTempHP: temp,
        hpDamage: changeHP,
        tempDamage: changeTemp,
        totalDamage: Math.max(0, total),
        healingAdjustedTotalDamage: total
    });
}

async function spendBreath(tokenUuid, itemId, oldHP, oldTempHP) {
    let doc = await fromUuid(tokenUuid);
    let actor = doc?.actor,
        item = actor?.items.get(itemId);
    if (
        !actor?.isOwner ||
        idOf(item) !== "draughtOfTheSecondBreath" ||
        spendingBreath.has(actor.uuid) ||
        actor.system.attributes.hp.value !== oldHP ||
        (actor.system.attributes.hp.temp ?? 0) !== (oldTempHP ?? 0) ||
        item.system.uses.value < 1 ||
        active(actor, "secondBreath") ||
        utils().actorUtils.hasUsedReaction(actor) ||
        MidiQOL.checkIncapacitated(actor, false, false)
    )
        return false;
    spendingBreath.add(actor.uuid);
    try {
        let result = await utils().workflowUtils.completeActivityUse(
            item.system.activities.contents[0],
            {
                midiOptions: {
                    targetUuids: [tokenUuid],
                    workflowOptions: {mmmSecondBreath: true, targetConfirmation: "none"}
                },
                consume: {resources: true, spellSlot: false}
            },
            {configure: false}
        );
        if (!result || result.aborted) return false;
        if (game.combat?.started) await utils().actorUtils.setReactionUsed(actor);
        return true;
    } finally {
        spendingBreath.delete(actor.uuid);
    }
}

async function offerBreath(item, token, workflow, damage) {
    let actor = token.actor;
    let available = () =>
        lethal(token, damage) &&
        !workflow.aborted &&
        !active(actor, "secondBreath") &&
        !utils().actorUtils.hasUsedReaction(actor) &&
        !MidiQOL.checkIncapacitated(actor, false, false) &&
        actor.items.get(item.id)?.system.uses.value > 0;
    if (!available() || breathClaims.has(actor.uuid) || breathDamage.has(damage)) return;
    breathClaims.add(actor.uuid);
    try {
        let answer = await buttons(
            promptSession(actor, available),
            item.name,
            "This damage would reduce you to zero. Drink the draught as your reaction?",
            [
                ["Drink", "drink"],
                ["Decline", "decline"]
            ]
        );
        if (answer !== "drink" || !available()) return;
        let args = [token.document.uuid, item.id, damage.oldHP, damage.oldTempHP];
        let gm = game.users.activeGM;
        let spent =
            gm && !gm.isSelf
                ? await socket?.executeAsUser("spendLegendarySecondBreath", gm.id, ...args)
                : await spendBreath(...args);
        if (!spent) return;
        breathDamage.add(damage);
        replaceBreathDamage(
            damage,
            actor.system.attributes.hp.effectiveMax ?? actor.system.attributes.hp.max,
            damage.oldTempHP ?? 0
        );
        for (let status of ["charmed", "frightened", "paralyzed", "poisoned", "stunned"]) {
            if (actor.statuses.has(status))
                await MidiQOL.socket().executeAsGM("toggleStatusEffect", {
                    actorUuid: actor.uuid,
                    statusId: status,
                    options: {active: false}
                });
        }
    } finally {
        breathClaims.delete(actor.uuid);
    }
}

async function holdBreath(marker, token, damage) {
    if (!lethal(token, damage) || breathDamage.has(damage)) return;
    breathDamage.add(damage);
    let dc = 5 + Math.floor(damage.healingAdjustedTotalDamage);
    let rolls = await utils().rollUtils.requestRoll(token, "save", "con", {target: dc});
    if (!(rolls?.[0]?.total >= dc)) return;
    replaceBreathDamage(damage, 1, 0);
    await utils().genericUtils.setFlag(marker, moduleId, "saves", (state(marker).saves ?? 0) + 1);
}

Hooks.once("socketlib.ready", () => {
    socket = globalThis.socketlib?.registerModule(moduleId);
    socket?.register("spendLegendarySecondBreath", spendBreath);
});

export {endBreath, holdBreath, offerBreath};

async function onOfferSecondBreath({workflow, trigger, ditem}) {
    await offerBreath(trigger.entity,trigger.token,workflow,ditem);
}

async function onRequireLethalDamage({workflow}) {
    if (!workflow.workflowOptions?.mmmSecondBreath) { ui.notifications.warn("Second Breath is offered when incoming damage would reduce you to zero."); return true; }
}

async function onHoldAtOneHitPoint({trigger, ditem}) {
    await holdBreath(trigger.entity,trigger.token,ditem);
}

registerItemMacros({
    identifier: "mmmLegendaryDraughtOfTheSecondBreath",
    name: "Draught of the Second Breath",
    midi: {
        actor: [
            {pass: "targetApplyDamage", priority: 95, macro: onOfferSecondBreath}
        ],
        item: [
            {pass: "preItemRoll", priority: 10, macro: onRequireLethalDamage}
        ]
    }
});

registerItemMacros({
    identifier: "mmmLegendaryDraughtOfTheSecondBreathSecondBreathEffect",
    name: "Draught of the Second Breath",
    midi: {
        actor: [
            {pass: "targetApplyDamage", priority: 96, macro: onHoldAtOneHitPoint}
        ]
    }
});
