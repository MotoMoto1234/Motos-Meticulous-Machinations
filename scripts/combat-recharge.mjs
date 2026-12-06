const moduleId = "motos-meticulous-machinations";
const npcSetting = "rechargeNPCsAtCombatStart";
const characterSetting = "autoRechargeCharacters";

function isSpentRecharge(uses) {
    return uses?.spent > 0 && uses.recovery?.some(profile => profile.period === "recharge");
}

function reportError(subject, error) {
    console.warn(`Machinations could not recharge ${subject.name}`, error);
}

async function rollRecharge(subject, uses, keyPath, mode) {
    try {
        const result = await uses.rollRecharge({apply: false}, {configure: false}, {create: mode === "yes"});
        return result?.updates?.[keyPath] === 0;
    } catch (error) {
        reportError(subject, error);
        return false;
    }
}

async function rechargeActor(actor, mode) {
    const updates = [];
    for (const item of actor.items) {
        if (item.dependentOrigin?.active === false) continue;
        const update = {_id: item.id};
        const uses = item.system.uses;
        if (isSpentRecharge(uses) && (!mode || await rollRecharge(item, uses, "system.uses.spent", mode))) {
            update["system.uses.spent"] = 0;
        }
        for (const activity of item.system.activities ?? []) {
            if (activity.dependentOrigin?.active === false || !isSpentRecharge(activity.uses)) continue;
            if (!mode || await rollRecharge(activity, activity.uses, "uses.spent", mode)) {
                update[`system.activities.${activity.id}.uses.spent`] = 0;
            }
        }
        if (Object.keys(update).length > 1) updates.push(update);
    }
    if (updates.length) await actor.updateEmbeddedDocuments("Item", updates);
}

async function startCombat(wrapped, ...args) {
    if (game.user.isGM && !this.started && game.settings.get(moduleId, npcSetting)) {
        const actors = new Map();
        for (const {actor} of this.combatants) {
            if (actor?.type === "npc") actors.set(actor.uuid, actor);
        }
        // Finish the resets before the system can roll recharge for the first combatant.
        await Promise.all([...actors.values()].map(actor => rechargeActor(actor).catch(error => reportError(actor, error))));
    }
    return wrapped(...args);
}

async function startTurn(wrapped, combatant, ...args) {
    const actor = combatant.actor;
    if (actor?.type === "character" && !combatant.isDefeated && game.settings.get(moduleId, characterSetting)) {
        const mode = game.settings.get("dnd5e", "autoRecharge");
        if (mode === "yes" || mode === "silent") {
            await rechargeActor(actor, mode).catch(error => reportError(actor, error));
        }
    }
    return wrapped(combatant, ...args);
}

Hooks.once("init", () => {
    game.settings.register(moduleId, npcSetting, {
        name: "MMM.CombatRecharge.NPCName", hint: "MMM.CombatRecharge.NPCHint",
        scope: "world", config: true, type: Boolean, default: false
    });
    game.settings.register(moduleId, characterSetting, {
        name: "MMM.CombatRecharge.CharacterName", hint: "MMM.CombatRecharge.CharacterHint",
        scope: "world", config: true, type: Boolean, default: false
    });
});

Hooks.once("ready", () => {
    libWrapper.register(moduleId, "CONFIG.Combat.documentClass.prototype.startCombat", startCombat, "WRAPPER");
    libWrapper.register(moduleId, "CONFIG.Combat.documentClass.prototype._onStartTurn", startTurn, "WRAPPER");
});
