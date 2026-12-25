let moduleId = "motos-meticulous-machinations";
let pending = new WeakMap();
let enabled = key => game.settings.get(moduleId, key);
let dead = combatant => combatant?.actor?.statuses.has("dead");

function supportsGrouping() {
    if (typeof CONFIG.ui?.combat?.prototype.renderGroups === "function") return true;
    if (enabled("disableTrackerGrouping")) ui.notifications.warn("MMM.Encounters.noGroups", {localize: true});
    return false;
}

function refreshTracker() {
    if (supportsGrouping()) ui.combat?.render();
}

Hooks.once("init", () => {
    for (let key of ["excludeZeroHP", "linkCombatScene", "deselectCombatTokens", "openCombatTracker",
        "closeCombatTracker", "skipDeadTurns", "disableTrackerGrouping"]) {
        let prefix = `MMM.Encounters.${key}`;
        game.settings.register(moduleId, key, {
            name: `${prefix}.Name`, hint: `${prefix}.Hint`,
            scope: "world", config: true, type: Boolean, default: false,
            onChange: key === "disableTrackerGrouping" ? refreshTracker : undefined
        });
    }
});

Hooks.once("setup", () => {
    if (!supportsGrouping()) return;
    libWrapper.register(moduleId, "CONFIG.ui.combat.prototype.renderGroups", (wrapped, ...args) => {
        if (!enabled("disableTrackerGrouping")) return wrapped(...args);
    }, "MIXED");
});

Hooks.on("preCreateCombatant", combatant => {
    if (!game.user.isGM || !combatant.combat || combatant.combat.started || !enabled("excludeZeroHP")) return;
    if (combatant.token?.actor?.system?.attributes?.hp?.value === 0) return false;
});

Hooks.on("combatStart", (combat, updateData) => {
    if (!game.user.isGM || !enabled("linkCombatScene")) return;
    let scene = game.scenes.viewed;
    if (!scene) return ui.notifications.warn("MMM.Encounters.noScene", {localize: true});
    if (combat.combatants.some(entry => entry.sceneId && entry.sceneId !== scene.id)) {
        return ui.notifications.warn("MMM.Encounters.mixedScenes", {localize: true});
    }
    updateData.scene = scene.id;
});

Hooks.on("createCombat", async combat => {
    let deselect = game.user.isGM && enabled("deselectCombatTokens");
    let open = enabled("openCombatTracker");
    if (!deselect && !open) return;
    await new Promise(resolve => setTimeout(resolve, 150));
    if (game.combats.get(combat.id) !== combat) return;
    if (deselect && canvas.ready && enabled("deselectCombatTokens")) canvas.tokens.releaseAll();
    if (open && enabled("openCombatTracker")) await ui.combat?.renderPopout();
});

Hooks.on("deleteCombat", combat => {
    pending.delete(combat);
    if (enabled("closeCombatTracker")) return ui.combat?.popout?.close();
});

function currentTurn(combat, state) {
    return combat.round === state.round && combat.turn === state.turn && (combat.combatant?.id ?? null) === state.combatantId;
}

function canSkip(combat) {
    return game.user.isActiveGM && combat.started && enabled("skipDeadTurns") && dead(combat.combatant) &&
        combat.turns.some(entry => !dead(entry) && (!combat.settings.skipDefeated || !entry.isDefeated));
}

Hooks.on("combatTurnChange", async (combat, previous, current) => {
    if (!currentTurn(combat, current)) return;
    pending.delete(combat);
    let forward = current.round > previous.round ||
        (current.round === previous.round && current.turn > (previous.turn ?? -1));
    if (current.turn === null || !forward || !canSkip(combat)) return;
    let turn = {...current};
    pending.set(combat, turn);
    await new Promise(resolve => setTimeout(resolve, 500));
    if (pending.get(combat) !== turn) return;
    pending.delete(combat);
    if (game.combats.get(combat.id) !== combat || !currentTurn(combat, turn) || !canSkip(combat)) return;
    await combat.nextTurn();
});
