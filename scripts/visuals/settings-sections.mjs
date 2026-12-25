let moduleId = "motos-meticulous-machinations";
let sections = [
    ["Encounters", "swords", ["excludeZeroHP", "linkCombatScene", "deselectCombatTokens", "openCombatTracker",
        "closeCombatTracker", "skipDeadTurns", "disableTrackerGrouping", "combatAmmunitionReminder"]],
    ["Dialogs", "comments", ["enhancedMidiDialogs", "castActivitySpellTooltips", "activityOnlyChatCardTitles", "pendingDialogSound"]],
    ["Reactions", "rotate-left", ["reactionIconMenu", "countercharmRequests", "deftDeflectionRequests",
        "flashOfGeniusRequests", "freeCounterspellAgainstSpellAttacks"]],
    ["Health", "heart-pulse", ["manageBleedingOut", "bleedingOutImage", "bleedingOutTokenArt", "reviewConcentration", "forceSpellCurses", "specialConditions"]],
    ["Rules", "dice-d20", ["weaponMasteryEnhancementsMenu", "cinematicHeroPointsMenu", "pointBlankVolumetricCones"]],
    ["CPR", "books", ["preferMMM", "customMedkitColors", "medkitShortcuts", "cprSummonArt"]]
];

Hooks.on("renderSettingsConfig", (app, element) => {
    let tab = element.querySelector(`section[data-category="${moduleId}"]`);
    if (!tab || tab.querySelector(".mmm-settings-section")) return;
    let doc = tab.ownerDocument;
    let groups = [];
    for (let [name, icon, keys] of sections) {
        let rows = keys.map(key => tab.querySelector(`[name="${moduleId}.${key}"], [data-key="${moduleId}.${key}"]`)?.closest(".form-group")).filter(Boolean);
        if (!rows.length) continue;
        let section = doc.createElement("details");
        section.className = "mmm-settings-section";
        let summary = doc.createElement("summary");
        summary.innerHTML = `<i class="fa-solid fa-${icon}" inert></i><span></span><small></small><i class="fa-solid fa-chevron-right" inert></i>`;
        summary.querySelector("span").textContent = game.i18n.localize(`MMM.SettingsSections.${name}`);
        let count = summary.querySelector("small");
        count.textContent = rows.length;
        section.append(summary, ...rows);
        tab.append(section);
        groups.push({section, rows, count});
    }

    let search = element.querySelector("aside input[type=search]");
    if (!search) return;
    let filtering = false;
    function updateFilter() {
        let active = Boolean(search.value.trim());
        for (let group of groups) {
            let matches = group.rows.filter(row => !row.hidden).length;
            group.count.textContent = matches;
            group.section.hidden = !matches;
            if (active && !filtering) group.wasOpen = group.section.open;
            if (active) group.section.open = matches > 0;
            else if (filtering) group.section.open = group.wasOpen;
        }
        filtering = active;
    }
    let observer = new MutationObserver(updateFilter);
    for (let {rows} of groups) {
        for (let row of rows) observer.observe(row, {attributeFilter: ["hidden"]});
    }
    updateFilter();
});
