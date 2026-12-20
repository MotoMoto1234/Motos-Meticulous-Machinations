export function browserSourceEnabled(pack) {
    return game.settings.get("dnd5e", "packSourceConfiguration")[pack.collection] !== false;
}

function enableSourceMessage(pack) {
    return "Enable " + foundry.utils.escapeHTML(pack.collection) + " in the D&D 5e Compendium Browser under Configure Sources.";
}

export function warnCompendiumSetup() {
    if (!game.user.isGM) return;
    let issues = [];
    for (let [key, label] of [["spellCompendium", "Spell Compendium"], ["itemCompendium", "Item Compendium"]]) {
        let id = chrisPremades.utils.genericUtils.getCPRSetting(key);
        let pack = game.packs.get(id);
        if (pack?.documentName !== "Item") {
            let detail = id ? " (" + foundry.utils.escapeHTML(id) + ")" : "";
            issues.push("Set CPR’s " + label + detail + " to an available Item pack.");
            continue;
        }
        if (!browserSourceEnabled(pack)) issues.push(enableSourceMessage(pack));
        let levels = CONST.DOCUMENT_OWNERSHIP_LEVELS;
        if (!(levels[pack.ownership.PLAYER] >= levels.OBSERVER)) {
            issues.push("Give Players Observer access to " + foundry.utils.escapeHTML(id) + " under Configure Ownership.");
        }
    }
    if (issues.length) ui.notifications.warn(["MMM compendium setup", ...new Set(issues)].join("<br>"), {permanent: true});
}

export function checkBrowserSource(pack) {
    if (browserSourceEnabled(pack)) return true;
    ui.notifications.warn(enableSourceMessage(pack));
    return false;
}

export async function showSpellBrowser(spec, control) {
    let {collection, min, max, allowed} = spec.spellBrowser;
    let id = chrisPremades.utils.genericUtils.getCPRSetting("spellCompendium");
    let pack = game.packs.get(id);
    let closed = {status: "closed"};
    if (collection !== id || pack?.documentName !== "Item" || !pack.visible) {
        ui.notifications.warn("Ask the GM to check CPR’s Spell Compendium and give Players Observer access.");
        return closed;
    }
    if (!checkBrowserSource(pack)) return closed;
    let index;
    try { index = await pack.getIndex({fields: ["system.level"]}); }
    catch {
        ui.notifications.warn("Could not read CPR’s Spell Compendium. Ask the GM to check pack access.");
        return closed;
    }
    if (control.expired()) return {status: "expired"};
    let eligible = new Set(index.filter(entry => entry.type === "spell" && Number.isInteger(entry.system?.level) &&
        entry.system.level >= min && entry.system.level <= max && (!allowed || allowed.has(entry._id))).map(entry => pack.getUuid(entry._id)));
    if (!eligible.size) {
        ui.notifications.warn("No eligible spells in CPR’s Spell Compendium for level " + min + (min === max ? "" : "–" + max) + ".");
        return closed;
    }
    let browser = new dnd5e.applications.CompendiumBrowser({
        tab: "spells", window: {title: spec.title},
        hint: "Choose a spell from " + pack.title + " and click Select.",
        selection: {min: 1, max: 1},
        filters: {locked: {documentClass: "Item", types: new Set(["spell"]),
            additional: {level: {min, max}}, arbitrary: [{k: "uuid", o: "in", v: eligible}]}}
    });
    return new Promise(resolve => {
        let hook = Hooks.on("dnd5e.compendiumBrowserSelection", (app, selected) => {
            if (app !== browser || selected.size !== 1 || control.expired()) return;
            let [uuid] = selected;
            if (eligible.has(uuid)) finish({status: "answered", response: uuid});
        });
        function finish(result) {
            Hooks.off("dnd5e.compendiumBrowserSelection", hook);
            resolve(result);
        }
        control.cancel = () => {
            finish({status: "expired"});
            return browser.close();
        };
        browser.addEventListener("render", () => {
            if (control.expired()) browser.close();
            else control.opened?.();
        }, {once: true});
        browser.addEventListener("close", () => finish(control.expired() ? {status: "expired"} : closed), {once: true});
        browser.render({force: true}).catch(error => {
            console.error("MMM could not open the spell browser", error);
            ui.notifications.warn("Could not open the D&D 5e spell browser.");
            finish(closed);
        });
    });
}
