export async function findConfiguredMonster(item, name, fallbackUuid, notify = true) {
    let {genericUtils, compendiumUtils} = chrisPremades.utils;
    let id = genericUtils.getCPRSetting("monsterCompendium");
    let pack = game.packs.get(id);
    let actor;
    let setting = "chris-premades.monsterCompendium";
    let useFallback = fallbackUuid && (!id || (id === game.settings.settings.get(setting)?.default &&
        !game.settings.storage.get("world").getSetting(setting)));
    if (useFallback) actor = await fromUuid(fallbackUuid);
    else if (pack?.visible && pack.documentName === "Actor") {
        for (let rules of [genericUtils.getRules(item), undefined]) {
            actor = await compendiumUtils.getItemFromCompendium(id, name, {rules, matchType: "npc", ignoreNotFound: true});
            if (actor) break;
        }
    }
    if (!actor || actor.type !== "npc" || actor.visible === false) {
        let source = useFallback ? "the system monster pack" : "CPR’s Monster Compendium (" + id + ")";
        if (notify) ui.notifications.warn("Missing " + name + " in " + source + ".");
        return false;
    }
    return actor;
}

export async function bindMonsterProfile(item, activity, name, fallbackUuid) {
    let actor = await findConfiguredMonster(item, name, fallbackUuid);
    if (!actor) return false;
    if (activity.profiles.some(profile => profile.uuid === actor.uuid)) return true;
    await item.update({["system.activities." + activity.id + ".profiles"]: [{_id: foundry.utils.randomID(), name: actor.name, uuid: actor.uuid, count: "1"}]});
    ui.notifications.info(name + " is bound. Use the summon activity again to place it.");
    return false;
}

export async function findConfiguredSpells(item, names, {user = game.user, warn = message => ui.notifications.warn(message)} = {}) {
    let {genericUtils, compendiumUtils} = chrisPremades.utils;
    let configured = genericUtils.getCPRSetting("spellCompendium");
    let rules = genericUtils.getRules(item);
    let systemPack = rules === "modern" ? "dnd5e.spells24" : "dnd5e.spells";
    let missing = new Set(names);
    let matches = new Map();
    let options = {matchType: "spell", ignoreNotFound: true};
    for (let id of new Set([configured, systemPack])) {
        if (!missing.size) break;
        let pack = game.packs.get(id);
        if (!pack?.visible || pack.documentName !== "Item") continue;
        if (user !== game.user && !pack.testUserPermission(user, "OBSERVER")) continue;
        for (let name of missing) {
            let spell;
            try {
                if (id === configured) spell = await compendiumUtils.getItemFromCompendium(id, name, {...options, rules});
                spell ??= await compendiumUtils.getItemFromCompendium(id, name, options);
            } catch {
                continue;
            }
            if (spell?.type !== "spell" || spell.visible === false) continue;
            matches.set(name, spell);
            missing.delete(name);
        }
    }
    if (missing.size) {
        let sources = "CPR’s Spell Compendium (" + (configured || "unset") + ")";
        if (configured !== systemPack) sources += " and the D&D 5e spell pack (" + systemPack + ")";
        warn(item.name + " needs " + [...missing].join(", ") + ". No accessible match in " + sources + ". Check the spell names and pack permissions.");
    }
    return matches;
}

export async function findConfiguredSpell(item, name) {
    return (await findConfiguredSpells(item, [name])).get(name);
}
