import {withinFeet, feetLabel} from "../lib/utilities/distance.mjs?mmm=4f20b322f76d35425579";
import {registerItemMacros} from "../items/shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {qualifiedDamageTotal} from "../lib/utilities/damage.mjs?mmm=4f20b322f76d35425579";
import {maximizesHitDice} from "../lib/utilities/effect.mjs?mmm=4f20b322f76d35425579";
import {registerNotice, notifyUser} from "../lib/utilities/user-requests.mjs?mmm=4f20b322f76d35425579";
import {animate} from "./necromancy-animation.mjs?mmm=4f20b322f76d35425579";
import {ask, buttons, promptSession} from "../lib/utilities/prompts.mjs?mmm=4f20b322f76d35425579";

export let devilsDueCastId = "devilsDueCast001";
export let devilsDueTrigger = "machinationsDevilsDue";
let pending = new Set();
let damageRows = new WeakMap();
let escape = text => foundry.utils.escapeHTML(String(text));

export function hitDicePools(actor) {
    if (actor.type === "npc") {
        let hd = actor.system.attributes.hd;
        return hd?.value > 0 && hd.denomination >= 2 ? [{faces: hd.denomination, count: hd.value}] : [];
    }
    return Object.values(actor.classes ?? {}).flatMap(item => {
        let hd = item.system.hd;
        let faces = Number(hd?.denomination?.slice(1));
        let count = Number(hd?.value);
        return faces >= 2 && count > 0 ? [{item, faces, count}] : [];
    });
}

export function dueCosts(item) {
    if (!item?.actor || (item.system.method === "spell" && !item.system.prepared)) return [];
    let {method, uses, level} = item.system;
    let usesCost = uses?.max > 0 && uses.value > 0
        ? [{key: "use", level, label: `Spend one limited use (${uses.value} left)`}] : [];
    if (["innate", "atwill"].includes(method)) {
        return uses?.max > 0 ? usesCost : [{key: "innate", level, label: "Cast using innate spellcasting"}];
    }
    return usesCost.concat(Object.entries(item.actor.system.spells ?? {}).flatMap(([key, slot]) => {
        let standard = /^spell[1-9]$/.test(key);
        let slotLevel = key === "pact" ? Number(slot.level) : standard ? Number(key.slice(5)) : 0;
        if (slotLevel < level || !(slot.value > 0)) return [];
        return [{key, level: slotLevel, label: `Spend a level ${slotLevel} ${key === "pact" ? "Pact Magic" : "spell"} slot`}];
    }).sort((a, b) => a.level - b.level));
}

async function chooseDice(session, pools, max, img) {
    let reaction = {feature: "devilsDue", stage: "dice", subtitle: "Choose Your Hit Dice", img};
    if (pools.length === 1) {
        let [pool] = pools;
        if (Math.min(max, pool.count) === 1) return [{...pool, count: 1}];
        let choices = Array.from({length: Math.min(max, pool.count)}, (_, i) =>
            [`Roll ${i + 1}d${pool.faces}`, String(i + 1)]);
        choices.push(["Cancel", "cancel"]);
        let count = Number(await buttons(session, "Devil's Due - Hit Dice",
            "<p>Choose how many Hit Dice to expend for healing.</p>", choices, {reaction}));
        return Number.isInteger(count) && count > 0 && count <= max && count <= pool.count
            ? [{...pool, count}] : undefined;
    }
    let totals = pools.reduce((sum, pool) => sum + pool.count, 0);
    let budget = Math.min(max, totals);
    let result = await ask(session, {
        title: "Devil's Due - Hit Dice",
        reaction,
        content: `<p>Expend up to <strong>${budget} Hit Dice</strong> for healing.</p>`,
        inputs: [["selectAmount", pools.map((pool, index) => ({
            name: String(index), label: `${pool.item.name} (d${pool.faces})`,
            options: {minAmount: 0, maxAmount: Math.min(budget, pool.count), currentAmount: index === 0 ? 1 : 0}
        })), {displayAsRows: true, totalMax: budget}]],
        buttons: "okCancel"
    });
    if (!result?.buttons) return;
    let plan = pools.map((pool, index) => ({...pool, count: Number(result[index] ?? 0)}));
    let count = plan.reduce((sum, pool) => sum + pool.count, 0);
    if (count >= 1 && count <= budget && plan.every((pool, index) =>
        Number.isInteger(pool.count) && pool.count >= 0 && pool.count <= pools[index].count)) {
        return plan.filter(pool => pool.count > 0);
    }
}

function eligible(source, target, item) {
    if (source.actor.uuid === target.actor.uuid || !source.actor.items.has(item.id) ||
        MidiQOL.hasUsedReaction(source.actor) || MidiQOL.checkIncapacitated(source.actor, false, false)) return false;
    let hp = source.actor.system.attributes.hp;
    if (hp.value >= (hp.effectiveMax ?? hp.max)) return false;
    let distance = MidiQOL.getDistance(source, target, {wallsBlock: false, includeCover: false});
    return withinFeet(distance, 60) &&
        !!dueCosts(item).length && !!hitDicePools(source.actor).length;
}

export async function offerDevilsDue(source, target, item, critical) {
    let actor = source.actor;
    let uuid = actor.uuid;
    let scene = source.document.parent;
    let valid = () => canvas.scene === scene && scene.tokens.has(source.id) && scene.tokens.has(target.id) &&
        eligible(source, target, item);
    if (pending.has(uuid) || !valid()) return;
    pending.add(uuid);
    try {
        let session = promptSession(actor, valid);
        if (target.document.hidden) session.userId = game.users.activeGM?.id;
        let costs = dueCosts(item);
        let key = await buttons(session, "Devil's Due",
            `<p><strong>${escape(target.name)}</strong> took damage${critical ? " from a Critical Hit" : ""}.</p>
                <p>Spend your Reaction to heal yourself using <strong>Hit Dice plus your spellcasting modifier</strong>.${critical ? " <strong>Double the healing total.</strong>" : ""}</p>`,
            [...costs.map(cost => [cost.label, cost.key]), ["Decline", "decline"]],
            {reaction: {feature: "devilsDue", stage: "owner", img: item.img}});
        let cost = dueCosts(item).find(entry => entry.key === key);
        if (!valid() || !cost) return;
        let plan = await chooseDice(session, hitDicePools(actor), cost.level, item.img);
        if (!plan || !valid() || !dueCosts(item).some(entry => entry.key === key && entry.level === cost.level) ||
            plan.some(({item, count}) => (item?.system.hd ?? actor.system.attributes.hd).value < count)) return;
        let isSlot = /^(?:pact|spell[1-9])$/.test(key);
        let used = Number(actor.getFlag("midi-qol", "actions")?.reactionsUsed ?? 0);
        let previousSlot = actor.system.spells?.[key]?.value;
        let previousSpent = item.system.uses.spent ?? 0;
        let activity = item.system.activities.get(devilsDueCastId);
        let use = await MidiQOL.completeActivityUse(activity.uuid, {
            ...(isSlot ? {spell: {slot: key}} : {}),
            scaling: isSlot ? cost.level - item.system.level : false,
            consume: {spellSlot: isSlot, resources: key === "use" ? [0] : false},
            midiOptions: {ignoreUserTargets: true, targetUuids: [source.document.uuid],
                workflowOptions: {[devilsDueTrigger]: true, targetConfirmation: "never"}}
        }, {configure: false});
        if (!use || use.aborted || (isSlot && !(actor.system.spells?.[key]?.value < previousSlot)) ||
            (key === "use" && item.system.uses.spent <= previousSpent)) return;
        if (actor.inCombat && (actor.getFlag("midi-qol", "actions")?.reactionsUsed ?? 0) <= used) {
            await MidiQOL.setReactionUsed(actor);
        }
        let spend = plan.flatMap(({item, count}) => item ? [
            {_id: item.id, "system.hd.spent": Number(item.system.hd.spent ?? 0) + count}
        ] : []);
        if (actor.type === "npc") {
            await actor.update({"system.attributes.hd.spent": actor.system.attributes.hd.spent + plan[0].count});
        } else {
            await actor.updateEmbeddedDocuments("Item", spend);
        }

        let ability = item.abilityMod ?? actor.system.attributes.spellcasting;
        let mod = Number(actor.system.abilities[ability]?.mod) || 0;
        let formula = plan.map(({faces, count}) => `${count}d${faces}`).join(" + ");
        let roll = await new Roll(`(${formula} ${mod < 0 ? "-" : "+"} ${Math.abs(mod)})${critical ? " * 2" : ""}`)
            .evaluate({maximize: maximizesHitDice(actor)});
        let amount = Math.max(0, roll.total);
        void animate(item, target, source, "beam");
        await roll.toMessage({speaker: ChatMessage.implementation.getSpeaker({token: source.document}),
            flavor: "Devil's Due - Healing",
            ...(target.document.hidden ? {whisper: ChatMessage.implementation.getWhisperRecipients("GM").map(user => user.id)} : {})});
        if (amount) await MidiQOL.applyTokenDamageMany([
            {token: source, totalDamage: -amount, damageDetail: [{type: "healing", value: amount, properties: new Set()}]}
        ], item, {workflow: use});
    } finally {
        pending.delete(uuid);
    }
}

function offerDamageReactions(targetUuids, critical) {
    let targets = targetUuids.map(uuid => fromUuidSync(uuid)?.object).filter(target =>
        target?.document.parent === canvas.scene && ["character", "npc"].includes(target.actor?.type));
    if (!targets.length) return;
    let seen = new Set();
    for (let source of canvas.tokens.placeables) {
        if (!source.actor || seen.has(source.actor.uuid)) continue;
        let item = source.actor.items.find(item => item.flags?.["chris-premades"]?.info?.identifier === "devilsDue");
        if (!item) continue;
        let target = targets.find(target => eligible(source, target, item));
        if (!target) continue;
        seen.add(source.actor.uuid);
        void offerDevilsDue(source,target,item,critical)
            .catch(error => console.error("Machinations Devil's Due failed",error));
    }
}

Hooks.on("midi-qol.preTargetDamageApplication", (target, {workflow, ditem}) => {
    if (workflow.aborted || !["character", "npc"].includes(target.actor?.type) ||
        ditem?.targetUuid !== target.document.uuid || (workflow.activity?.attack && !ditem.isHit)) return;
    let rows = damageRows.get(workflow);
    if (rows === null) return;
    if (!rows) {
        rows = new Map();
        damageRows.set(workflow, rows);
    }
    rows.set(`${ditem.targetUuid}:${ditem.damageSelector}`, ditem);
});

Hooks.on("midi-qol.RollComplete", workflow => {
    let rows = damageRows.get(workflow);
    if (!rows) return;
    damageRows.set(workflow, null);
    let gm = game.users.activeGM;
    if (workflow.aborted || !gm) return;
    let targets = new Set();
    for (let row of rows.values()) {
        if (qualifiedDamageTotal(row.damageDetail) > 0) targets.add(row.targetUuid);
    }
    if (!targets.size) return;
    let targetUuids = Array.from(targets);
    let critical = !!(workflow.activity?.attack && workflow.isCritical);
    if (gm.id === game.user.id) offerDamageReactions(targetUuids, critical);
    else notifyUser(gm.id, "devilsDueDamage", {actorUuid: workflow.actor.uuid, targetUuids, critical});
});

export function blockDevilsDueCast(config) {
    if (config.midiOptions?.workflowOptions?.[devilsDueTrigger]) return;
    ui.notifications.warn(`Devil's Due is offered when another creature within ${feetLabel(60)} takes damage.`);
    return true;
}

registerItemMacros({
    identifier: "mmmDevilsDue", name: "Devil's Due",
    midi: {item: [{pass: "preTargeting", priority: 50, macro: ({config}) => blockDevilsDueCast(config)}]}
});

registerNotice("devilsDueDamage", (sender, {actorUuid, targetUuids, critical}) => {
    if (game.user.id !== game.users.activeGM?.id) return;
    let actor = fromUuidSync(actorUuid);
    if (!Array.isArray(targetUuids) || actor?.documentName !== "Actor" || !actor.testUserPermission(sender, "OWNER")) return;
    offerDamageReactions(targetUuids, critical === true);
});
