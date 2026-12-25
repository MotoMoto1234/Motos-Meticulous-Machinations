import {registerItemMacros} from "../../items/shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {buttons, promptSession} from "../../lib/utilities/prompts.mjs?mmm=4f20b322f76d35425579";
import {claim} from "../../lib/utilities/effect.mjs?mmm=4f20b322f76d35425579";
import {withinFeet} from "../../lib/utilities/distance.mjs?mmm=4f20b322f76d35425579";
import {animate, cpr, feature, ownTurn, privateRoll, rangedAttack, risk, turn} from "./risk.mjs?mmm=4f20b322f76d35425579";

let id = "pinballShot";
let pending = new Set();

function available(actor, item) {
    return feature(actor, id) === item && item.system.uses.value > 0 && (!turn() || item.flags[cpr].pinballTurn !== turn());
}

async function restore({workflow, trigger}) {
    let {actor} = workflow;
    let item = trigger.entity;
    if (workflow.aborted || !claim(workflow, "restorePinball") || pending.has(actor.uuid)) return;
    let pool = risk(actor);
    if (item.system.uses.spent !== 1 || !(pool?.system.uses.value >= 2)) {
        ui.notifications.info("Restore Pinball Shot requires an expended use and two available Risk Dice.");
        return;
    }
    pending.add(actor.uuid);
    try {
        await actor.updateEmbeddedDocuments("Item", [
            {_id: item.id, "system.uses.spent": 0},
            {_id: pool.id, "system.uses.spent": pool.system.uses.spent + 2}
        ]);
    } finally {
        pending.delete(actor.uuid);
    }
}

function candidate(origin, target, seen, viewer) {
    if (!target?.actor || !["character", "npc"].includes(target.actor.type) || seen.has(target.actor.uuid) ||
        target.actor.statuses.has("dead") || (target.document.hidden && !viewer?.isGM)) return false;
    let scene = origin.document.parent;
    if (scene.tokens.get(target.id)?.object !== target || scene.tokens.get(origin.id)?.object !== origin) return false;
    let distance = MidiQOL.getDistance(origin, target, {wallsBlock: true, includeCover: false});
    return withinFeet(distance, 30, scene);
}

function bounceActivity(workflow) {
    let weapon = workflow.item;
    let key = "system.activities." + workflow.activity.id;
    let properties = new Set(weapon.system.properties);
    properties.delete("amm");
    if (properties.has("thr")) properties.add("ret");
    let ammo = workflow.ammunition?.system;
    let bonus = workflow.activity.attack.bonus;
    if (ammo?.magicAvailable && ammo.magicalBonus) bonus = [bonus, ammo.magicalBonus].filter(Boolean).join(" + ");
    let clone = weapon.clone({
        _id: foundry.utils.randomID(),
        "system.properties": [...properties],
        [key + ".range"]: {override: true, units: "any", value: null, long: null, reach: null},
        [key + ".activation"]: {type: "special", override: true, value: 1},
        [key + ".consumption.targets"]: [],
        [key + ".attack.bonus"]: bonus ?? "",
        [key + ".ammunition"]: "",
        ["flags.dnd5e.last." + workflow.activity.id + ".ammunition"]: "",
        ["flags.dnd5e.last." + workflow.activity.id + ".attackMode"]: workflow.attackMode
    }, {keepId: true});
    let activity = clone.system.activities.get(workflow.activity.id);
    if (workflow.ammunition) activity.ammunitionItem = workflow.ammunition;
    return activity;
}

async function pinball({workflow, trigger}) {
    let {actor, token} = workflow;
    let item = trigger.entity;
    if (workflow.aborted || workflow.workflowOptions?.mmmPinball || !token || !workflow.attackRoll ||
        workflow.hitTargets.size !== 1 || !rangedAttack(workflow) || !ownTurn(actor) ||
        pending.has(actor.uuid) || !available(actor, item) || !claim(workflow, id)) return;
    let origin = workflow.hitTargets.first();
    if (!["character", "npc"].includes(origin.actor?.type)) return;
    let seen = new Set([origin.actor.uuid, actor.uuid]);
    let key = turn();
    let valid = () => !workflow.aborted && ownTurn(actor) && turn() === key && feature(actor, id) === item &&
        token.document.parent.tokens.get(token.id)?.object === token && !MidiQOL.checkIncapacitated(actor, false, false);
    let session = promptSession(actor, valid);
    let viewer = game.users.get(session.userId);
    if (privateRoll(workflow)) session.rollMode = "blindroll";
    pending.add(actor.uuid);
    try {
        for (let count = 2; count <= 5 && valid(); count++) {
            if (origin.document.hidden && !viewer?.isGM) break;
            if (origin.document.hidden || token.document.hidden) session.rollMode = "blindroll";
            let candidates = origin.document.parent.tokens.map(t => t.object).filter(t => candidate(origin, t, seen, viewer));
            if (!candidates.length) break;
            let options = candidates.map(t => [t.name, t.id, {image: t.document.texture.src}]);
            let choice = await buttons(session, "Pinball Shot",
                "<p>Attack <strong>" + count + " of 5</strong> · Choose a new target within 30 feet of " +
                foundry.utils.escapeHTML(origin.name) + ".</p>" + (count === 2 ? "<p>Choosing a target spends Pinball Shot.</p>" : ""),
                [...options, ["Stop", "stop"]], {reaction: {feature: id, stage: "bounce", img: item.img}});
            let target = candidates.find(t => t.id === choice);
            if (!valid() || !candidate(origin, target, seen, viewer)) break;
            let activity = bounceActivity(workflow);
            if (count === 2) {
                if (!available(actor, item)) break;
                let changes = {"system.uses.spent": 1};
                if (key) changes["flags.chris-premades.pinballTurn"] = key;
                await item.update(changes);
            }
            seen.add(target.actor.uuid);
            void animate(item, origin, target, workflow);
            let result = await chrisPremades.utils.workflowUtils.syntheticActivityRoll(activity, [target], {
                config: {consume: false}, dialog: {configure: false},
                message: {rollMode: workflow.attackRoll.options.rollMode},
                options: {ignoreUserTargets: true, workflowOptions: {mmmPinball: true, targetConfirmation: "none",
                    autoRollDamage: "onHit", notBonusAction: true, notReaction: true}}
            });
            if (!result || result.aborted || !result.hitTargets?.has(target)) break;
            origin = target;
        }
    } finally {
        pending.delete(actor.uuid);
    }
}

registerItemMacros({identifier: id, name: "Pinball Shot", version: "1.0", midi: {
    actor: [{pass: "rollFinished", priority: 95, macro: pinball}],
    item: [{pass: "rollFinished", priority: 50, macro: restore}]
}});
