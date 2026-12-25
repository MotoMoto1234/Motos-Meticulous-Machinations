import {inscriptionIdentifier} from "../../lib/utilities/medkit.mjs?mmm=4f20b322f76d35425579";
import {includeReadyGunk, isReadyGunk} from "../uncommon/ready-gunk.mjs?mmm=4f20b322f76d35425579";
import {shareMedkitCheck} from "../../visuals/medkit-colors.mjs?mmm=4f20b322f76d35425579";

let moduleId = "motos-meticulous-machinations";
let pack = moduleId + ".machinations-items";

function inscriptionTemplate(item, rules) {
    return chrisPremades.utils.compendiumUtils.getItemFromCompendium(pack, inscriptionIdentifier(item), {
        byIdentifier: true, matchType: item.type, rules, ignoreNotFound: true
    });
}

Hooks.once("ready", function registerMedkitLookup() {
    let path = "chrisPremades.utils.compendiumUtils.";
    libWrapper.register(moduleId, path + "getAllAutomations", async function(wrapped, item, options = {}) {
        let entries = await wrapped(item, options);
        if (item.actor && !["character", "npc"].includes(item.actor.type)) return entries;
        if (isReadyGunk(item)) return includeReadyGunk(entries, item, options);
        let id = inscriptionIdentifier(item);
        if (!id || entries.some(row => row.source === pack && row.document.flags["chris-premades"]?.info?.identifier === id)) return entries;
        entries = entries.filter(row => row.source !== pack);
        let priority = chrisPremades.utils.genericUtils.getCPRSetting("additionalCompendiums")?.[pack];
        if (priority == null) return entries;
        let document = await inscriptionTemplate(item, options.rules);
        if (document) entries.push({document, source: pack, priority, version: document.flags["chris-premades"].info.version});
        return entries.sort((a, b) => a.priority - b.priority);
    }, "WRAPPER");
    libWrapper.register(moduleId, path + "getPreferredAutomation", async function(wrapped, item, options) {
        if (!isReadyGunk(item) && !inscriptionIdentifier(item)) return wrapped(item, options);
        return (await chrisPremades.utils.compendiumUtils.getAllAutomations(item, options))[0]?.document;
    }, "MIXED");
    libWrapper.register(moduleId, path + "getAppliedOrPreferredAutomation", async function(wrapped, item, options) {
        if (!inscriptionIdentifier(item)) return wrapped(item, options);
        let source = item.flags["chris-premades"].info.source;
        if (source && source !== pack) return wrapped(item, options);
        let doc = source ? await inscriptionTemplate(item, options?.rules) :
            await chrisPremades.utils.compendiumUtils.getPreferredAutomation(item, options);
        if (doc?.pack !== pack || doc.flags["chris-premades"].info.source) return doc;
        return doc.clone({"flags.chris-premades.info.source": pack}, {keepId: true});
    }, "MIXED");
    libWrapper.register(moduleId, "chrisPremades.utils.itemUtils.isUpToDate", function(wrapped, item) {
        let check = checkVersion(wrapped, item);
        shareMedkitCheck(item, check);
        return check;
    }, "WRAPPER");
});

async function checkVersion(wrapped, item) {
    let status = await wrapped(item);
    if (status !== -1 || !inscriptionIdentifier(item)) return status;
    let info = item.flags["chris-premades"].info;
    if (info.source !== pack || !info.version) return status;
    let doc = await inscriptionTemplate(item);
    let version = doc?.flags["chris-premades"].info.version;
    if (!version) return status;
    return chrisPremades.utils.genericUtils.isNewerVersion(version, info.version) ? 0 : 1;
}
