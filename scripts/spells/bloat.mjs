import {sceneFeet, feetLabel} from "../lib/utilities/distance.mjs?mmm=24370fded662eafe645f";
import {registerItemMacros} from "../items/shared/register-item-macros.mjs?mmm=24370fded662eafe645f";
import {animate} from "./necromancy-animation.mjs?mmm=24370fded662eafe645f";
import {calculatedNecroticDamage, visibleTarget} from "./drakkenheim-helpers.mjs?mmm=24370fded662eafe645f";
import {registerRequest, requestUser} from "../lib/utilities/user-requests.mjs?mmm=24370fded662eafe645f";

let moduleId = "motos-meticulous-machinations";
let lifts = new WeakMap();
let damageRows = new WeakMap();

export function recordBloatDamage({workflow, ditem}) {
    if (!workflow.aborted && ditem?.damageSelector === "combinedDamage" && !damageRows.has(workflow))
        damageRows.set(workflow, ditem);
}

export async function finishBloatCast(workflow) {
    let row = damageRows.get(workflow);
    if (!row) return;
    damageRows.set(workflow, null);
    if (workflow.aborted || !workflow.token) return;
    let target = fromUuidSync(row.targetUuid)?.object;
    if (!target?.actor || target.document.parent !== workflow.token.document.parent) return;
    let constitution = target.actor.system.abilities.con.value;
    if (!(constitution > 0 && calculatedNecroticDamage(row) >= constitution) || target.actor.statuses.has("dead")) return;
    let gm = game.users.activeGM;
    if (gm?.isSelf) return liftTarget(workflow.item, workflow.token, target);
    if (gm) await requestUser(gm.id, "liftBloatTarget", {
        casterUuid: workflow.token.document.uuid, targetUuid: row.targetUuid, cardUuid: workflow.itemCardUuid
    });
}

registerRequest("liftBloatTarget", async (sender, {casterUuid, targetUuid, cardUuid}) => {
    if (!game.users.activeGM?.isSelf) return;
    let card = cardUuid && fromUuidSync(cardUuid);
    let item = card?.getAssociatedItem?.();
    let caster = fromUuidSync(casterUuid)?.object, target = fromUuidSync(targetUuid)?.object;
    if (item?.flags?.["chris-premades"]?.info?.identifier !== "bloat" || !caster?.actor || !target?.actor ||
        item.actor?.uuid !== caster.actor.uuid || !caster.actor.testUserPermission(sender, "OWNER") ||
        caster.document.parent !== target.document.parent || !card.flags.dnd5e?.targets?.some(t => t.uuid === target.actor.uuid)) return;
    await liftTarget(item, caster, target);
});

async function liftTarget(item, caster, target) {
    let doc = target.document;
    let previous = lifts.get(doc) ?? Promise.resolve();
    let next = previous.catch(() => {}).then(() => suspend(item, caster, target));
    lifts.set(doc, next);
    try {
        await next;
    } finally {
        if (lifts.get(doc) === next) lifts.delete(doc);
    }
}

async function suspend(item, caster, target) {
    let doc = target.document;
    if (target.actor.statuses.has("dead")) return;
    let existing = Array.from(target.actor.appliedEffects).find(effect => effect.flags[moduleId]?.bloat?.tokenUuid === doc.uuid);
    if (existing) {
        await existing.update({origin:item.uuid,duration:{startRound:game.combat?.round,startTurn:game.combat?.turn,
            startTime:game.time.worldTime}});
        return;
    }
    let template = item.effects.find(effect => effect.name === "Bloat: Suspended");
    if (!template) return;
    let data = template.toObject();
    delete data._id;
    data.origin = item.uuid;
    let elevation = doc.elevation;
    let lift = sceneFeet(doc.parent, 5);
    data.flags[moduleId] = {bloat:{tokenUuid:doc.uuid,elevation}};
    let movement = target.actor.system.attributes.movement;
    data.changes.push({key:"system.attributes.movement.climb",mode:5,priority:105,
        value:String(Math.max(Number(movement.walk) || 0, Number(movement.climb) || 0))});
    let effect = await chrisPremades.utils.effectUtils.createEffect(target.actor,data);
    if (!effect) return;
    try {
        await doc.update({elevation:elevation + lift},{teleport:true});
    } catch (error) {
        await effect.delete();
        throw error;
    }
    void animate(item,caster,target);
    let owner = chrisPremades.utils.socketUtils.firstOwner(target.actor, true);
    await ChatMessage.implementation.create({
        speaker: ChatMessage.implementation.getSpeaker({token: doc}),
        whisper: [...new Set([owner, game.users.activeGM?.id].filter(Boolean))],
        content: `<p><strong>${foundry.utils.escapeHTML(target.name)}</strong> rises ${feetLabel(5)}. While suspended, the creature can move only by pushing or pulling against a fixed surface within reach.</p>`
    });
}

export async function finishBloat(effect) {
    let data = effect.flags[moduleId]?.bloat;
    if (!data) return;
    let token = await fromUuid(data.tokenUuid);
    if (token?.actor?.uuid === effect.parent?.uuid && token.elevation !== data.elevation) {
        await token.update({elevation:data.elevation},{teleport:true});
    }
}

export function guardBloat(context) {
    return !visibleTarget(context);
}

registerItemMacros({
    identifier: "mmmBloat", name: "Bloat",
    midi: {item: [{pass: "preTargeting", priority: 50, macro: guardBloat},
        {pass: "applyDamage", priority: 50, macro: recordBloatDamage},
        {pass: "rollFinished", priority: 50, macro: ({workflow}) => finishBloatCast(workflow)}]}
});
registerItemMacros({
    identifier: "mmmBloatSuspended", name: "Bloat: Suspended",
    effect: [{pass: "deleted", priority: 50, macro: ({trigger}) => finishBloat(trigger.entity)}]
});
