import {ask, buttons, promptSession} from "./prompts.mjs";

export const devilsDueCastId = "devilsDueCast001";
export const devilsDueTrigger = "machinationsDevilsDue";
const pending = new Set();
const escape = text => foundry.utils.escapeHTML(String(text));

export function hitDicePools(actor) {
    if (actor.type === "npc") {
        const hpFormula = actor.system.attributes.hp.formula ?? "";
        const die = /\b(?:\d+)?d([1-9]\d*)\b/i.exec(hpFormula);
        return die ? [{faces: Number(die[1]), count: 9}] : [];
    }
    return Object.values(actor.classes ?? {}).flatMap(item => {
        const hd = item.system.hd;
        const faces = Number(hd?.denomination?.slice(1));
        const count = Number(hd?.value);
        return faces >= 2 && count > 0 ? [{item, faces, count}] : [];
    });
}

export function dueCosts(item) {
    if (!item?.actor || (item.system.method === "spell" && !item.system.prepared)) return [];
    const {method, uses, level} = item.system;
    const usesCost = uses?.max > 0 && uses.value > 0
        ? [{key: "use", level, label: `Spend one limited use (${uses.value} left)`}] : [];
    if (["innate", "atwill"].includes(method)) {
        return uses?.max > 0 ? usesCost : [{key: "innate", level, label: "Cast using innate spellcasting"}];
    }
    return usesCost.concat(Object.entries(item.actor.system.spells ?? {}).flatMap(([key, slot]) => {
        const standard = /^spell[1-9]$/.test(key);
        const slotLevel = key === "pact" ? Number(slot.level) : standard ? Number(key.slice(5)) : 0;
        if (slotLevel < level || !(slot.value > 0)) return [];
        return [{key, level: slotLevel, label: `Spend a level ${slotLevel} ${key === "pact" ? "Pact Magic" : "spell"} slot`}];
    }).sort((a, b) => a.level - b.level));
}

function panel(message) {
    return `<section style="padding:13px;border:1px solid #be646e;border-radius:10px;background:linear-gradient(140deg,#3d1822,#211721);color:#ffeced;overflow-wrap:anywhere">${message}</section>`;
}

async function chooseDice(session, pools, max) {
    if (pools.length === 1) {
        const [pool] = pools;
        if (max === 1) return [{...pool, count: 1}];
        const choices = Array.from({length: Math.min(max, pool.count)}, (_, i) =>
            [`Roll ${i + 1}d${pool.faces}`, String(i + 1)]);
        choices.push(["Cancel", "cancel"]);
        const count = Number(await buttons(session, "Devil's Due - Hit Dice",
            panel("Choose how many Hit Dice to use."), choices));
        return Number.isInteger(count) && count > 0 && count <= max && count <= pool.count
            ? [{...pool, count}] : undefined;
    }
    const totals = pools.reduce((sum, pool) => sum + pool.count, 0);
    const budget = Math.min(max, totals);
    const result = await ask(session, {
        title: "Devil's Due - Hit Dice",
        content: panel(`Choose the Hit Dice to expend. This casting allows up to <strong>${budget}</strong>.`),
        inputs: [["selectAmount", pools.map((pool, index) => ({
            name: String(index), label: `${pool.item.name} (d${pool.faces})`,
            options: {minAmount: 0, maxAmount: Math.min(budget, pool.count), currentAmount: index === 0 ? 1 : 0}
        })), {displayAsRows: true, totalMax: budget}]],
        buttons: "okCancel"
    });
    if (!result?.buttons) return;
    const plan = pools.map((pool, index) => ({...pool, count: Number(result[index] ?? 0)}));
    const count = plan.reduce((sum, pool) => sum + pool.count, 0);
    if (count >= 1 && count <= budget && plan.every((pool, index) =>
        Number.isInteger(pool.count) && pool.count >= 0 && pool.count <= pools[index].count)) {
        return plan.filter(pool => pool.count > 0);
    }
}

function eligible(source, target, item) {
    if (source.actor.uuid === target.actor.uuid || !source.actor.items.has(item.id) ||
        MidiQOL.hasUsedReaction(source.actor) || MidiQOL.checkIncapacitated(source.actor, false, false)) return false;
    const hp = source.actor.system.attributes.hp;
    if (hp.value >= (hp.effectiveMax ?? hp.max)) return false;
    const distance = MidiQOL.getDistance(source, target, {wallsBlock: false, includeCover: false});
    return distance >= 0 && distance <= 60 && !!dueCosts(item).length && !!hitDicePools(source.actor).length;
}

export async function offerDevilsDue(source, target, item, critical, animate) {
    const actor = source.actor;
    const uuid = actor.uuid;
    const scene = source.document.parent;
    const valid = () => canvas.scene === scene && scene.tokens.has(source.id) && scene.tokens.has(target.id) &&
        eligible(source, target, item);
    if (pending.has(uuid) || !valid()) return;
    pending.add(uuid);
    try {
        const session = promptSession(actor, valid);
        if (target.document.hidden) session.userId = game.users.activeGM?.id;
        const costs = dueCosts(item);
        const key = await buttons(session, "Devil's Due",
            panel(`<p><strong>${escape(target.name)}</strong> took damage${critical ? " from a Critical Hit" : ""}.</p>
                <p>Spend your Reaction to draw healing from it.${critical ? " The healing total will be doubled." : ""}</p>`),
            [...costs.map(cost => [cost.label, cost.key]), ["Decline", "decline"]]);
        const cost = dueCosts(item).find(entry => entry.key === key);
        if (!valid() || !cost) return;
        const plan = await chooseDice(session, hitDicePools(actor), cost.level);
        if (!plan || !valid() || plan.some(({item, count}) => item && !(item.system.hd.value >= count))) return;
        const isSlot = /^(?:pact|spell[1-9])$/.test(key);
        const used = Number(actor.getFlag("midi-qol", "actions")?.reactionsUsed ?? 0);
        const previousSlot = actor.system.spells?.[key]?.value;
        const previousSpent = item.system.uses.spent ?? 0;
        const activity = item.system.activities.get(devilsDueCastId);
        const use = await MidiQOL.completeActivityUse(activity.uuid, {
            ...(isSlot ? {spell: {slot: key}} : {}),
            scaling: isSlot ? cost.level - item.system.level : false,
            consume: {spellSlot: isSlot, resources: key === "use" ? [0] : false},
            midiOptions: {ignoreUserTargets: true, targetUuids: [source.document.uuid],
                workflowOptions: {[devilsDueTrigger]: true, targetConfirmation: "never"}}
        }, {configure: false});
        if (!use || use.aborted || (isSlot && !(actor.system.spells?.[key]?.value < previousSlot)) ||
            (key === "use" && item.system.uses.spent <= previousSpent)) return;
        // Midi marks the Reaction on the native activity. Outside an encounter its normal tracking can be inactive.
        if (actor.inCombat && (actor.getFlag("midi-qol", "actions")?.reactionsUsed ?? 0) <= used) {
            await MidiQOL.setReactionUsed(actor);
        }
        const spend = plan.flatMap(({item, count}) => item ? [
            {_id: item.id, "system.hd.spent": Number(item.system.hd.spent ?? 0) + count}
        ] : []);
        if (spend.length) await actor.updateEmbeddedDocuments("Item", spend);

        const ability = item.abilityMod ?? actor.system.attributes.spellcasting;
        const mod = Number(actor.system.abilities[ability]?.mod) || 0;
        const formula = plan.map(({faces, count}) => `${count}d${faces}`).join(" + ");
        const roll = await new Roll(`(${formula} ${mod < 0 ? "-" : "+"} ${Math.abs(mod)})${critical ? " * 2" : ""}`).evaluate();
        const amount = Math.max(0, roll.total);
        void animate(item, target, source, "beam");
        await roll.toMessage({speaker: ChatMessage.implementation.getSpeaker({token: source.document}),
            flavor: "Devil's Due - Healing",
            ...(target.document.hidden ? {whisper: ChatMessage.implementation.getWhisperRecipients("GM").map(user => user.id)} : {})});
        if (amount) await MidiQOL.applyTokenDamageMany([
            {token: source, totalDamage: -amount, damageDetail: [{type: "healing", value: amount, properties: new Set()}]}
        ], item);
    } finally {
        pending.delete(uuid);
    }
}
