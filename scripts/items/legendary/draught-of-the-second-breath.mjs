import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=e2c636f045d744196ea5";
import {findItemEffect, state} from "../../lib/utilities/effect.mjs?mmm=e2c636f045d744196ea5";
import {identifier, moduleId} from "../../lib/utilities/item.mjs?mmm=e2c636f045d744196ea5";
import {warn} from "../../lib/utilities/activity.mjs?mmm=e2c636f045d744196ea5";
import {buttons, promptSession} from "../../lib/utilities/prompts.mjs?mmm=e2c636f045d744196ea5";
import {registerRequest, requestUser} from "../../lib/utilities/user-requests.mjs?mmm=e2c636f045d744196ea5";
import {confirmGMAction} from "../../lib/utilities/spend-permissions.mjs?mmm=e2c636f045d744196ea5";

Hooks.on("deleteActiveEffect", async marker => {
    if (!game.users.activeGM?.isSelf || !marker.parent) return;
    let {secondBreath, saves = 0} = state(marker);
    if (!secondBreath || saves <= 0) return;
    let actor = marker.parent;
    await actor.update({"system.attributes.exhaustion": Math.min(6, (actor.system.attributes.exhaustion ?? 0) + saves)});
});

let breathClaims = new Set();
let spendingBreath = new Set();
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

function canDrink(actor, item) {
    return identifier(item) === "draughtOfTheSecondBreath" &&
        item.system.uses.value > 0 &&
        !findItemEffect(actor, "secondBreath") &&
        !chrisPremades.utils.actorUtils.hasUsedReaction(actor) &&
        !MidiQOL.checkIncapacitated(actor, false, false);
}

async function spendBreath(sender, tokenUuid, itemId, oldHP, oldTempHP) {
    let doc = await fromUuid(tokenUuid);
    let actor = doc?.actor;
    let item = actor?.items.get(itemId);
    let available = () => actor?.isOwner && actor.items.get(itemId) === item &&
        actor.system.attributes.hp.value === oldHP &&
        (actor.system.attributes.hp.temp ?? 0) === (oldTempHP ?? 0) &&
        canDrink(actor, item);
    if (!available() || spendingBreath.has(actor.uuid)) return false;
    spendingBreath.add(actor.uuid);
    try {
        if (sender.id !== game.user.id) {
            let message = "Run the Draught of the Second Breath activity as GM and spend its use and Reaction";
            if (!await confirmGMAction(sender, actor, message) || !available()) return false;
        }
        let result = await chrisPremades.utils.workflowUtils.completeActivityUse(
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
        if (game.combat?.started) await chrisPremades.utils.actorUtils.setReactionUsed(actor);
        return true;
    } finally {
        spendingBreath.delete(actor.uuid);
    }
}

async function offerBreath({trigger: {entity: item, token}, workflow, ditem: damage}) {
    let actor = token.actor;
    let available = () => lethal(token, damage) && !workflow.aborted && canDrink(actor, actor.items.get(item.id));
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
                ? await requestUser(gm.id, "secondBreath", args)
                : await spendBreath(game.user, ...args);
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

async function holdBreath({trigger: {entity: marker, token}, ditem: damage}) {
    if (!lethal(token, damage) || breathDamage.has(damage)) return;
    breathDamage.add(damage);
    let dc = 5 + Math.floor(damage.healingAdjustedTotalDamage);
    let rolls = await chrisPremades.utils.rollUtils.requestRoll(token, "save", "con", {target: dc});
    if (!(rolls?.[0]?.total >= dc)) return;
    replaceBreathDamage(damage, 1, 0);
    await chrisPremades.utils.genericUtils.setFlag(marker, moduleId, "saves", (state(marker).saves ?? 0) + 1);
}

registerRequest("secondBreath", (sender, args) => game.user.id === game.users.activeGM?.id && spendBreath(sender, ...args));

function requireLethalDamage({workflow}) {
    if (!workflow.workflowOptions?.mmmSecondBreath)
        return warn("Second Breath is offered when incoming damage would reduce you to zero.");
}

registerItemMacros({
    identifier: "mmmLegendaryDraughtOfTheSecondBreath",
    name: "Draught of the Second Breath",
    midi: {
        actor: [
            {pass: "targetApplyDamage", priority: 95, macro: offerBreath}
        ],
        item: [
            {pass: "preItemRoll", priority: 10, macro: requireLethalDamage}
        ]
    }
});

registerItemMacros({
    identifier: "mmmLegendaryDraughtOfTheSecondBreathSecondBreathEffect",
    name: "Draught of the Second Breath",
    midi: {
        actor: [
            {pass: "targetApplyDamage", priority: 96, macro: holdBreath}
        ]
    }
});
