import {registerD20Wrapper} from "../lib/utilities/roll.mjs?mmm=c2c558221e75cd487e16";
import {buttons, promptSession} from "../lib/utilities/prompts.mjs?mmm=c2c558221e75cd487e16";
import {registerItemMacros} from "../items/shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";
import {getLuckFeat, luckPoints, spendLuckPoint} from "./luck-points.mjs?mmm=c2c558221e75cd487e16";
import {bendRolledD20, clearTides, hasTidesReady} from "../classes/sorcerer/wild-magic/wild-magic-luck.mjs?mmm=c2c558221e75cd487e16";
import {offerIndomitableDeathSave} from "../classes/fighter/indomitable.mjs?mmm=c2c558221e75cd487e16";
import {stampSaveReactionRolls} from "../game-mechanics/save-reactions.mjs?mmm=c2c558221e75cd487e16";

const moduleId = "motos-meticulous-machinations";
const luckyId = "luckyOrigin";
const protectedId = "protectedOrigin";
const shieldAnimation = "jb2a.shield.02.complete.01.white";
const pendingChoices = new WeakSet();
const defaultThreshold = 12;

function findFeats(actor) {
    const lucky = getLuckFeat(actor, luckyId);
    const protector = getLuckFeat(actor, protectedId);
    return {lucky, protector};
}

async function offer(item, heading, detail, action, valid = () => true, userId, authorization = {}, rollMode) {
    const eligible = () => valid() && luckPoints(item) > 0;
    if (!eligible()) return false;
    const guardian = item.flags["chris-premades"].info.identifier === protectedId;
    const accent = guardian ? "#a6dbeb" : "#edce80";
    const background = guardian ? "#152937" : "#172e26";
    const remaining = luckPoints(item);
    const content = `<section style="padding:16px;border:1px solid ${accent};border-radius:12px;background:${background};color:#f7f3e8;line-height:1.5;overflow-wrap:anywhere">
        <div style="color:${accent};font-size:11px;letter-spacing:.1em;text-transform:uppercase">${foundry.utils.escapeHTML(item.actor.name)} &bull; ${remaining} Luck Point${remaining === 1 ? "" : "s"} left</div>
        <h2 style="margin:8px 0;color:${accent};border:0">${heading}</h2><p style="margin:0">${detail}</p>
    </section>`;
    const session = promptSession(item.actor, eligible);
    if (userId) session.userId = userId;
    Object.assign(authorization, {action: "luck", actorUuid: item.actor.uuid, itemId: item.id});
    const selection = await buttons(session, item.name, content, [
        [action, "spend"], ["Keep my Luck Point", "decline"]
    ], {spend: authorization, rollMode});
    return selection === "spend" && eligible();
}

const keptResult = roll => roll?.d20?.results.find(result => result.active && !result.discarded && !result.rerolled);
const dieValue = result => result.count ?? result.result;
const firstResult = roll => roll.d20.results.find(result => !result.rerolled);
const itemId = item => item.flags["chris-premades"].info.identifier;

function targetNumber(roll, workflow) {
    if (!workflow?.targets?.size) return roll.options.target;
    let target = 0;
    for (const token of workflow.targets) {
        const descriptor = workflow.targetDescriptors?.find(entry => entry.uuid === token.actor?.uuid);
        if (descriptor?.ac === null) continue;
        const ac = descriptor?.ac ?? token.actor?.system.attributes.ac?.value;
        if (!Number.isFinite(ac)) return roll.options.target;
        target = Math.max(target, ac);
    }
    // Midi treats targets with a null AC descriptor as behind total cover.
    return target || Infinity;
}

function getNoDCThreshold(item) {
    const configured = item.flags["chris-premades"].config?.noDCThreshold;
    const threshold = configured === "" ? defaultThreshold : Number(configured);
    return Number.isFinite(threshold) ? threshold : defaultThreshold;
}

function canUseOwnLuck(item, roll, workflow) {
    const kept = keptResult(roll);
    if (!item || !kept || workflow?.aborted || kept.result === 20 || luckPoints(item) < 1) return false;
    const id = itemId(item);
    const tracker = workflow?.tracker;
    if (roll.options.mmmLuckOptionsUsed?.includes(id) || tracker?.modifiers?.willFail ||
        tracker?.modifiers?.willSucceed || roll.d20.options.maximum === 1) return false;
    if (workflow && (roll.isCritical || workflow.isCritical)) return false;
    if (id === protectedId) {
        if (kept.result < 1 || kept.result > 9) return false;
    } else {
        if (roll.hasAdvantage || roll.options.mmmLuckCancelledDisadvantage ||
            (!roll.hasDisadvantage && roll.options.disadvantage)) return false;
        if (roll.hasDisadvantage) {
            const first = firstResult(roll);
            if (!first || dieValue(first) <= dieValue(kept)) return false;
        }
    }
    const dc = targetNumber(roll, workflow);
    if (dc === Infinity) return false;
    if (Number.isFinite(dc)) return kept.result === 1 || roll.total < dc;
    if (id === protectedId) return true;
    const threshold = getNoDCThreshold(item);
    return threshold !== 0 && (kept.result === 1 || roll.total <= threshold);
}

function canUseNativeOption(id, workflow, messageData) {
    try {
        const actor = workflow?.actor ?? ChatMessage.implementation.getSpeakerActor(messageData?.speaker);
        const raw = messageData?.rolls?.[0];
        const roll = workflow?.attackRoll ?? (typeof raw === "string" ? Roll.fromJSON(raw) : undefined);
        if (!game.user.isGM && (messageData?.blind || roll?.options.rollMode === "blindroll")) return false;
        return canUseOwnLuck(getLuckFeat(actor, id), roll, workflow);
    } catch (error) {
        console.warn("Machinations could not read the roll for a Luck Point option", error);
        return false;
    }
}

function addedDie(roll, number, allowHalflingLuck = true) {
    const modifiers = roll.d20.modifiers.filter(modifier => /^min|max/.test(modifier) ||
        (allowHalflingLuck && modifier === "r1=1"));
    return new CONFIG.Dice.D20Die({number, modifiers});
}

async function keepResult(roll, kept, mode = roll.options.advantageMode) {
    const die = roll.d20;
    die.applyAdvantage(mode);
    roll.options.advantageMode = mode;
    for (const result of die.results) {
        if (result.rerolled) continue;
        result.active = result === kept;
        result.discarded = !result.active;
    }
    roll.resetFormula();
    roll._total = await roll._evaluateASTAsync(CONFIG.Dice.parser.toAST(roll.terms));
}

export async function grantRolledAdvantage(roll, authorize) {
    const kept = keptResult(roll);
    if (!kept || roll.hasAdvantage) return false;
    const {ADVANTAGE, NORMAL} = CONFIG.Dice.D20Roll.ADV_MODE;
    if (roll.hasDisadvantage) {
        if (!await authorize()) return false;
        await keepResult(roll, firstResult(roll), NORMAL);
    } else {
        const extra = await addedDie(roll, roll.d20.options.elvenAccuracy ? 2 : 1).evaluate();
        if (!await authorize()) return false;
        roll.d20.results.push(...extra.results);
        const best = extra.results.filter(candidate => candidate.active && !candidate.rerolled)
            .reduce((current, candidate) => dieValue(current) >= dieValue(candidate) ? current : candidate, kept);
        await keepResult(roll, best, ADVANTAGE);
    }
    return true;
}

async function imposeDisadvantage(workflow, roll, mode) {
    if (!workflow || workflow.targets?.size !== 1 || workflow.aborted) return;
    const defender = workflow.targets.first();
    const feat = getLuckFeat(defender?.actor, luckyId);
    if (!feat || defender.actor === workflow.actor || !roll.validD20Roll) return;
    const {DISADVANTAGE, NORMAL} = CONFIG.Dice.D20Roll.ADV_MODE;
    if (roll.hasDisadvantage || (roll.options.advantageMode === NORMAL && workflow.tracker.hasDisadvantage)) return;
    const valid = () => !workflow.aborted && workflow.targets?.size === 1 && workflow.targets.has(defender);
    let authorization = {};
    if (!await offer(feat, "Turn the Odds",
        "A creature is about to attack you. Spend 1 Luck Point to impose Disadvantage on this attack roll?",
        "Impose Disadvantage", valid, undefined, authorization, roll.options.rollMode ?? mode) || !await spendLuckPoint(feat, authorization.proof)) return;
    if (roll.hasAdvantage) roll.options.mmmLuckCancelledDisadvantage = true;
    roll.options.disadvantage = true;
    roll.options.advantageMode = roll.hasAdvantage ? NORMAL : DISADVANTAGE;
    roll.configureModifiers();
    workflow.tracker.disadvantage.add("luckyOrigin", feat.name);
}

async function applyOwnLuck(item, roll, valid = () => true, proof) {
    const kept = keptResult(roll);
    if (!kept || !valid()) return false;
    const id = itemId(item);
    if (id === luckyId) {
        if (!await grantRolledAdvantage(roll, () => valid() && spendLuckPoint(item, proof))) return false;
    } else {
        const reroll = await addedDie(roll, 1, false).evaluate();
        if (!valid() || !await spendLuckPoint(item, proof)) return false;
        roll.d20.results.push(...reroll.results);
        kept.rerolled = true;
        kept.active = false;
        await keepResult(roll, reroll.results.find(candidate => candidate.active));
    }
    roll.options.mmmLuckOptionsUsed = [...(roll.options.mmmLuckOptionsUsed ?? []), id];
    return true;
}

async function useNativeOption(id, {actor, args, workflow}) {
    const roll = args?.[0]?.roll;
    const attack = workflow?.attackRoll ? workflow : undefined;
    const item = getLuckFeat(actor, id);
    const valid = () => canUseOwnLuck(item, roll, attack);
    if (!valid() || pendingChoices.has(roll)) return roll;
    pendingChoices.add(roll);
    try {
        const updated = Roll.fromData(roll.toJSON());
        if (roll.flags) updated.flags = foundry.utils.deepClone(roll.flags);
        if (!await applyOwnLuck(item, updated, valid)) return roll;
        // Preserve the choice on the original too, in case a second click is already queued.
        roll.options.mmmLuckOptionsUsed = updated.options.mmmLuckOptionsUsed;
        return updated;
    } catch (error) {
        console.warn("Machinations could not apply the Luck Point option", error);
        return roll;
    } finally {
        pendingChoices.delete(roll);
    }
}

async function finishD20(roll, {lucky, protector}, workflow, mode) {
    let userId = rollRecipient(mode);
    let authorization = {};
    if (lucky) {
        const valid = () => canUseOwnLuck(lucky, roll, workflow);
        if (valid() && await offer(lucky, "Tilt the Odds",
            `Your total was <strong>${roll.total}</strong>. ${roll.hasDisadvantage
                ? "Spend 1 Luck Point to cancel Disadvantage and use the first die rolled?"
                : "Spend 1 Luck Point to gain Advantage on this test?"}`, "Use Lucky", valid, userId, authorization, mode)) {
            await applyOwnLuck(lucky, roll, valid, authorization.proof);
        }
    }
    if (protector) {
        const valid = () => canUseOwnLuck(protector, roll, workflow);
        if (valid() && await offer(protector, "A Guardian's Second Chance",
            `Your kept d20 showed <strong>${keptResult(roll).result}</strong>. Spend 1 Luck Point to reroll that die? You must use the new result.`,
            "Reroll the d20", valid, userId, authorization, mode)) {
            await applyOwnLuck(protector, roll, valid, authorization.proof);
        }
    }
}

function rollRecipient(mode) {
    if (mode === "blindroll") return game.users.activeGM?.id ?? game.user.id;
    if (mode === "selfroll" || (mode === "gmroll" && game.user.isGM)) return game.user.id;
}

async function evaluateD20(wrapped, rolls, config = {}, message = {}) {
    const bypass = config.evaluate === false || config.simulate || config.midiOptions?.simulate || config.workflow?.aborted ||
        !config.hookNames?.includes("d20Test") || !rolls?.some(roll => roll.validD20Roll);
    if (bypass) return wrapped(rolls, config, message);
    const workflow = config.workflow;
    const attack = config.hookNames.includes("attack");
    const actor = config.subject?.actor ?? config.subject ?? workflow?.actor;
    const tides = hasTidesReady(actor);
    if (attack) await imposeDisadvantage(workflow, rolls[0], message.rollMode ?? game.settings.get("core", "rollMode"));
    if (config.disadvantage || workflow?.tracker?.hasDisadvantage) {
        for (const roll of rolls) if (!roll.hasDisadvantage) roll.options.mmmLuckCancelledDisadvantage = true;
    }
    const result = await wrapped(rolls, config, message);
    let deferSaveReactions = stampSaveReactionRolls(rolls, config, message);
    const feats = findFeats(actor);
    if (feats.lucky || feats.protector) {
        const mode = message.rollMode ?? game.settings.get("core", "rollMode");
        const standardPicker = !config.hookNames.includes("deathSave") && (!attack || workflow);
        for (const roll of rolls) {
            const rollMode = roll.options.rollMode ?? mode;
            const native = standardPicker && (game.user.isGM || rollMode !== "blindroll");
            const fallback = {
                lucky: native && feats.lucky?.flags[moduleId]?.nativeLuckOption ? undefined : feats.lucky,
                protector: native && feats.protector?.flags[moduleId]?.nativeLuckOption ? undefined : feats.protector
            };
            await finishD20(roll, fallback, attack ? workflow : undefined, rollMode);
        }
    }
    try {
        if (actor && !deferSaveReactions) {
            let mode = message.rollMode ?? game.settings.get("core", "rollMode");
            let blindAttack = attack && (mode === "blindroll" || message.data?.blind || message.data?.flags?.["midi-qol"]?.obscureRoll);
            for (let roll of rolls) {
                if ((roll.isCritical || roll.isFumble) && (attack || config.hookNames.includes("deathSave") ||
                    config.hookNames.includes("SavingThrow") && MidiQOL.checkRule("criticalSaves"))) continue;
                let token = attack ? workflow?.token : roll.data?.token?.object ?? roll.data?.token;
                await bendRolledD20(roll, actor, token?.document && token.actor?.uuid === actor.uuid ? token : undefined,
                    blindAttack ? "blindroll" : roll.options.rollMode ?? mode,
                    {valid: () => !workflow?.aborted, attack: attack ? workflow : undefined});
            }
        }
    } catch (error) {
        console.warn("Machinations could not apply Bend Luck", error);
    }
    if (config.hookNames.includes("deathSave") && rolls[0]) {
        const mode = message.rollMode ?? game.settings.get("core", "rollMode");
        try {
            rolls[0] = await offerIndomitableDeathSave(actor, rolls[0], mode);
        } catch (error) {
            console.warn("Machinations could not resolve Indomitable on a death save", error);
        }
    }
    if (tides && rolls.some(roll => roll.validD20Roll && roll._evaluated)) {
        await clearTides(actor).catch(error=>console.warn("Machinations could not clear Tides of Chaos",error));
    }
    return result;
}

function configureInitiative(wrapped, formula) {
    const roll = wrapped(formula);
    if (!roll?.validD20Roll || !this.actor) return roll;
    const feats = findFeats(this.actor);
    const evaluate = roll.evaluate.bind(roll);
    roll.evaluate = async options => {
        const wasEvaluated = roll._evaluated;
        const tides = hasTidesReady(this.actor);
        const result = await evaluate(options);
        if (!wasEvaluated && !options?.minimize && !options?.maximize) {
            const mode = this.hidden ? "gmroll" : game.settings.get("core", "rollMode");
            try {
                if (feats.lucky || feats.protector) await finishD20(roll, feats, undefined, mode);
            } catch (error) {
                console.warn("Machinations could not adjust initiative",error);
            }
            if (tides) await clearTides(this.actor).catch(error=>console.warn("Machinations could not clear Tides of Chaos",error));
        }
        return result;
    };
    return roll;
}

function lethalDamage(actor, workflow, damage) {
    if (!damage?.damageDetail || !damage.rawDamageDetail || workflow.aborted || damage.isHit === false || damage.wasHit === false ||
        damage.oldHP < 1 || damage.newHP !== 0 || damage.hpDamage <= 0 || actor.statuses.has("dead")) return false;
    const hp = actor.system.attributes.hp;
    const damageToHP = damage.healingAdjustedTotalDamage - damage.oldTempHP;
    return hp.value === damage.oldHP && damageToHP >= damage.oldHP && damageToHP - damage.oldHP < (hp.effectiveMax ?? hp.max);
}

async function animateStabilize(item, token) {
    const {itemUtils, animationUtils} = chrisPremades.utils;
    if (!token || !itemUtils.getConfig(item, "playAnimation") || !animationUtils.jb2aCheck() || !globalThis.Sequence) return;
    const file = itemUtils.getConfig(item, "stabilizeAnimation")?.trim() || shieldAnimation;
    try {
        await new Sequence().effect().file(file).atLocation(token).scaleToObject(1.35).play();
    } catch (error) {
        console.warn("Machinations could not play the Protected animation", error);
    }
}

async function stabilize({trigger: {entity: item, token}, workflow, ditem: damage}) {
    const actor = item.actor;
    const valid = () => lethalDamage(actor, workflow, damage);
    let authorization = {};
    if (!valid() || !await offer(item, "Held at the Threshold",
        "This damage would put you at 0 HP. Spend 1 Luck Point to stay at 1 HP?",
        "Stay at 1 HP", valid, undefined, authorization) || !await spendLuckPoint(item, authorization.proof)) return;

    // Preserve temporary HP loss, other damage types, and any simultaneous healing.
    const reduction = damage.healingAdjustedTotalDamage - (damage.oldHP - 1 + damage.oldTempHP);
    const adjustment = {type: "none", value: -reduction, damage: -reduction, active: {multiplier: 1}};
    damage.damageDetail.push(adjustment);
    damage.rawDamageDetail.push({...adjustment});
    damage.totalDamage -= reduction;
    damage.healingAdjustedTotalDamage -= reduction;
    damage.hpDamage = damage.oldHP - 1;
    damage.newHP = 1;
    void animateStabilize(item, token);
}

registerItemMacros({
    identifier: protectedId,
    name: "Protected",
    version: "1.2",
    midi: {actor: [{pass: "targetApplyDamage", priority: 90, macro: stabilize}]}
});

Hooks.once("ready", () => {
    CONFIG.MachinationsLuckFeats = {
        eligible: canUseNativeOption,
        luckyReroll: data => useNativeOption(luckyId, data),
        protectedReroll: data => useNativeOption(protectedId, data)
    };
    registerD20Wrapper("luck", evaluateD20);
    libWrapper.register(moduleId, "CONFIG.Combatant.documentClass.prototype.getInitiativeRoll", configureInitiative, "WRAPPER");
});
