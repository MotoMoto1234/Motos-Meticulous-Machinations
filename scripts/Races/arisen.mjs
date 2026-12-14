import {registerItemMacros} from "../items/shared/register-item-macros.mjs?mmm=24370fded662eafe645f";
import {grantRolledAdvantage} from "../feats/luck-feats.mjs?mmm=24370fded662eafe645f";
import {buttons} from "../lib/utilities/prompts.mjs?mmm=24370fded662eafe645f";

export const inuredOption = "flags.midi-qol.optional.mmmArisenInured";
const pendingApproval = new WeakMap();
const cpr = "chris-premades";
const exhaustionPath = "system.attributes.exhaustion";
const tempMaxPath = "system.attributes.hp.tempmax";
const maxHpPaths = new Set([tempMaxPath, "system.attributes.hp.max",
    "system.attributes.hp.bonuses.overall", "system.attributes.hp.bonuses.level"]);

function canGainAdvantage(roll) {
    if (!roll?.validD20Roll || roll.hasAdvantage || roll.options.mmmLuckCancelledDisadvantage ||
        (!roll.hasDisadvantage && roll.options.disadvantage)) return false;
    if (roll.isSuccess === true) return false;
    return roll.d20.results.some(result => result.active && !result.discarded && !result.rerolled && result.result !== 20);
}

function eligible(messageData) {
    if (messageData?.flags?.["midi-qol"]?.isConcentrationCheck || messageData?.flags?.dnd5e?.roll?.type === "death") return false;
    if (!game.user.isGM && messageData?.blind) return false;
    const raw = messageData?.rolls?.[0];
    if (!raw) return true;
    try {
        const roll = typeof raw === "string" ? Roll.fromJSON(raw) : raw instanceof Roll ? raw : Roll.fromData(raw);
        if (!game.user.isGM && roll.options.rollMode === "blindroll") return false;
        return canGainAdvantage(roll);
    } catch (error) {
        console.warn("Machinations could not read the Inured to the Elements save", error);
        return false;
    }
}

export async function withInuredApproval(roll, valid, submit) {
    pendingApproval.set(roll, valid);
    try {
        return await submit();
    } finally {
        pendingApproval.delete(roll);
    }
}

async function requestAdvantage({actor, args}) {
    const roll = args?.[0]?.roll;
    if (!actor || !canGainAdvantage(roll)) return roll;
    if (!game.user.isGM && roll.options.rollMode === "blindroll") return roll;
    const valid = () => pendingApproval.get(roll)?.() && canGainAdvantage(roll) &&
        Boolean(foundry.utils.getProperty(actor, `${inuredOption}.save.con`));
    if (!valid()) return roll;
    if (!game.user.isGM) {
        const gm = game.users.activeGM;
        if (!gm?.active) {
            ui.notifications.warn("Inured to the Elements needs a GM to confirm the hazard.");
            return roll;
        }
        const name = foundry.utils.escapeHTML(actor.name);
        const content = `<section style="padding:16px;border:1px solid #8db4c0;border-radius:10px;background:linear-gradient(125deg,#182f3b,#452921);color:#f7f3e8;overflow-wrap:anywhere">
            <h2 style="margin:0 0 8px;border:0;color:#f1cca6">Between Frost and Flame</h2>
            <p style="margin:0"><strong>${name}</strong> is making a Constitution save. Is it against extreme environmental cold or heat?</p>
        </section>`;
        const result = await buttons({userId: gm.id, actorName: actor.name, valid}, "Inured to the Elements", content,
            [["Approve Advantage", "approve"], ["Keep the Roll", "decline"]], {notice: true});
        if (result !== "approve" || !valid()) return roll;
    }
    const updated = Roll.fromData(roll.toJSON());
    if (roll.flags) updated.flags = foundry.utils.deepClone(roll.flags);
    return await grantRolledAdvantage(updated, valid) ? updated : roll;
}

function isTimed(effect) {
    const {seconds, rounds, turns} = effect.duration;
    const special = effect.flags.dae?.specialDuration;
    return [seconds, rounds, turns].some(value => value > 0) ||
        (Array.isArray(special) && special.some(duration => duration && duration.toLowerCase() !== "none"));
}

function isMaxHpReduction({key, mode, value}, baseMax) {
    if (!maxHpPaths.has(key) || String(value).trim() === "") return false;
    const amount = Number(value);
    if (!Number.isFinite(amount)) return false;
    const {ADD, DOWNGRADE, MULTIPLY, OVERRIDE} = CONST.ACTIVE_EFFECT_MODES;
    if (mode === MULTIPLY) return amount >= 0 && amount < 1;
    if (key === "system.attributes.hp.max" && (mode === OVERRIDE || mode === DOWNGRADE)) {
        return Number.isFinite(baseMax) && amount < baseMax;
    }
    return amount < 0 && [ADD, DOWNGRADE, OVERRIDE].includes(mode);
}

async function recoverOnLongRest(item, rest) {
    const actor = item?.actor;
    if (!actor?.isOwner || !rest?.longRest || item.flags[cpr]?.config?.recoverExhaustionAndMaxHp !== true) return;
    const {value: previousHp, effectiveMax} = actor.system.attributes.hp;
    const fullHealth = previousHp > 0 && previousHp === effectiveMax;
    const source = actor._source.system.attributes;
    const updates = [];
    const removals = [];
    for (const effect of actor.effects) {
        if (!effect.active || effect.transfer || !isTimed(effect)) continue;
        const changes = effect.changes.filter(change => !isMaxHpReduction(change, source.hp.max));
        const statuses = Array.from(effect.statuses).filter(status => status !== "halfHealth");
        if (changes.length === effect.changes.length && statuses.length === effect.statuses.size) continue;
        // Keep other mechanics on mixed effects, including embedded macros and their document links.
        if (!changes.length && !statuses.length && !effect.flags[cpr]?.embeddedMacros?.length &&
            !effect.flags.effectmacro && !effect.getDependents?.().length && !effect.flags.dae?.macroRepeat) {
            removals.push(effect.id);
        } else updates.push({_id: effect.id, changes, statuses});
    }
    if (updates.length) await actor.updateEmbeddedDocuments("ActiveEffect", updates);
    if (removals.length) await actor.deleteEmbeddedDocuments("ActiveEffect", removals);
    const fields = {};
    if (actor.system.attributes.exhaustion > 0 || source.exhaustion > 0) fields[exhaustionPath] = 0;
    if (source.hp.tempmax < 0) fields[tempMaxPath] = 0;
    if (Object.keys(fields).length) await actor.update(fields, {isRest: true});
    const hp = actor.system.attributes.hp;
    if (fullHealth && hp.value === previousHp && hp.effectiveMax > hp.value) {
        await actor.update({"system.attributes.hp.value": hp.effectiveMax}, {isRest: true});
    }
}

Hooks.once("ready", () => {
    CONFIG.MachinationsArisen = {eligible, requestAdvantage};
});

registerItemMacros({
    identifier: "mmmUnnaturalHealer", name: "Unnatural Healer",
    rest: [{pass: "long", priority: 50, macro: ({trigger}) => recoverOnLongRest(trigger.entity, trigger.data)}]
});
