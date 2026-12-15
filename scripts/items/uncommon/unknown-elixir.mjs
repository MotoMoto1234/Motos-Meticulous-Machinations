import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";

let mod = "motos-meticulous-machinations";
let cpr = "chris-premades";
let plans = new WeakMap(), busy = new Set(), socket;
let rule = item => item?.flags?.[mod]?.elixir;

function available(item) {
    return rule(item) && item.actor?.items.get(item.id) === item && item.system.quantity > 0 && item.system.uses.spent === 0;
}

function reachable(source, target) {
    if (!source || !target || source.document.parent !== target.document.parent) return false;
    let distance = chrisPremades.utils.tokenUtils.getDistance(source,target,{wallsBlock:true});
    return distance >= 0 && distance <= source.document.parent.grid.distance;
}

function prepare(w) {
    let item = w.actor.items.get(w.item.id);
    let config = rule(item);
    if (!config || ![config.drink,config.feed].includes(w.activity.id)) return;
    if (!available(item) || w.aborted) return true;
    let feed = w.activity.id === config.feed;
    let target = feed && w.targets.size === 1 ? w.targets.first() : null;
    if (feed && (!target?.actor || !reachable(w.token,target))) {
        ui.notifications.warn("Choose one creature within touch range.");
        return true;
    }
    plans.set(w,{item, quantity:item.system.quantity, target});
}

async function chooseSpell(item) {
    let setting = "entity-spell-compendium";
    let packId = item.flags[cpr]?.config?.spellPack?.trim() ||
        (game.settings.settings.has("ddb-importer." + setting) && game.settings.get("ddb-importer",setting));
    let pack = packId && game.packs.get(packId);
    if (!packId) {
        let matches = game.packs.filter(p => p.metadata.name.toLowerCase() === "ddb-spells");
        if (matches.length === 1) pack = matches[0];
    }
    if (pack?.documentName !== "Item") throw new Error("Set the master spell compendium ID in the potion’s Medkit configuration.");
    let index = await pack.getIndex({fields:["type","system.level"]});
    let spells = index.filter(row => row.type === "spell" && row.system?.level >= 1 && row.system.level <= 6);
    if (!spells.length) throw new Error("The master spell compendium has no level 1–6 spells.");
    let roll = await new Roll("1d" + spells.length).evaluate();
    return pack.getDocument(spells[roll.total-1]._id);
}

async function createGrant(actor, template, spell) {
    let data = template.toObject();
    delete data._key;
    delete data.folder;
    delete data.ownership;
    data._id = foundry.utils.randomID();
    data._stats = {compendiumSource:template.uuid};
    data.name = template.name + " (" + spell.name + ")";
    delete data.flags[cpr]?.info;
    data.flags[mod] = {...data.flags[mod], elixirGrant:template.uuid};
    let activities = Object.values(data.system.activities);
    if (activities.length !== 1 || activities[0].type !== "cast") throw new Error("The Granted Items template needs exactly one Cast activity.");
    let [cast] = activities;
    let castId = cast._id;
    cast.spell.uuid = spell.uuid;
    let draft = new CONFIG.Item.documentClass(data,{parent:actor});
    let cached = await draft.system.activities.get(castId).getCachedSpellData();
    if (!cached) throw new Error("The selected spell could not be loaded for the spellbook.");
    cached._id = foundry.utils.randomID();
    let ids = [data._id,cached._id];
    try {
        await actor.createEmbeddedDocuments("Item",[data,cached],{keepId:true});
        let grant = actor.items.get(data._id);
        if (grant?.system.activities.get(castId)?.cachedSpell?.id !== cached._id) throw new Error("The spellbook entry could not be linked to its grant.");
        return ids;
    } catch (error) {
        await removeGrant(actor,ids);
        throw error;
    }
}

async function removeGrant(actor,ids) {
    let present = ids.filter(id => actor.items.has(id));
    if (present.length) await actor.deleteEmbeddedDocuments("Item",present);
}

async function commit(sender, itemUuid, quantity, sourceUuid, targetUuid) {
    if (busy.has(itemUuid)) return {error:"Another use of this potion is already resolving."};
    busy.add(itemUuid);
    try {
        let item = await fromUuid(itemUuid), user = game.users.get(sender);
        if (!available(item) || !user || !item.actor.testUserPermission(user,"OWNER")) return {error:"The potion is unavailable."};
        let gm = game.users.activeGM;
        if (gm && gm.id !== game.user.id) return {error:"The active GM changed. Try drinking the potion again."};
        let source = sourceUuid && await fromUuid(sourceUuid), target = targetUuid && await fromUuid(targetUuid);
        let actor = targetUuid ? target?.actor : item.actor;
        let valid = () => available(item) && item.system.quantity === quantity && actor?.isOwner && item.isOwner &&
            (!targetUuid || (source?.actor === item.actor && target?.actor === actor && reachable(source.object,target.object)));
        if (!valid()) return {error:"The dose or its recipient is no longer available."};
        let template = await fromUuid(rule(item).template);
        if (template?.type !== "consumable") return {error:"The Stored Elixir Spell template is missing from Machinations Granted Items."};
        let spell = await chooseSpell(item);
        if (spell?.type !== "spell" || !valid()) return {error:"The spell or dose is unavailable."};
        let ids = await createGrant(actor,template,spell);
        let spent = false;
        try {
            if (!valid()) return {error:"The potion or target changed before the dose could be spent."};
            if (quantity === 1) {
                await item.delete();
                spent = !item.actor?.items.has(item.id);
            } else {
                spent = !!await item.update({"system.quantity":quantity-1}) && item.system.quantity === quantity-1;
            }
            return spent ? {spell:spell.name,actor:actor.name} : {error:"The dose could not be spent."};
        } finally {
            if (!spent) await removeGrant(actor,ids);
        }
    } catch (error) {
        console.error("Unknown Elixir",error);
        return {error:error.message};
    } finally {
        busy.delete(itemUuid);
    }
}

async function drink(w) {
    let plan = plans.get(w);
    plans.delete(w);
    if (!plan || w.aborted) return;
    let {item,quantity,target} = plan;
    if (target && (w.targets.size !== 1 || !w.targets.has(target))) return;
    let host = game.users.activeGM?.id ?? chrisPremades.utils.socketUtils.firstOwner(w.actor,true);
    let args = [item.uuid,quantity,target ? w.token?.document.uuid : null,target?.document.uuid];
    let result = host && host !== game.user.id ? await socket.executeAsUser("mmmDrinkUnknownElixir",host,...args) : await commit(game.user.id,...args);
    if (!result?.spell) return ui.notifications.warn(result?.error ?? "Unknown Elixir could not complete.");
    let text = result.actor + " gained one casting of " + result.spell + ".";
    ui.notifications.info(text);
    let card = w.chatCard;
    if (card) await ChatMessage.create({speaker:card.speaker,whisper:card.toObject().whisper,blind:card.blind,content:foundry.utils.escapeHTML(text)});
}

function medkitUpdate(item,changes,options) {
    if (!item.actor || options.diff !== false || options.recursive !== false || !changes.system?.activities || !changes.flags?.[cpr]?.info) return;
    if (item.flags[mod]?.elixirGrant) return false;
}
Hooks.on("preUpdateItem",medkitUpdate);
Hooks.once("socketlib.ready",() => {
    socket = socketlib.registerModule(mod);
    socket.register("mmmDrinkUnknownElixir",function(...args){return commit(this.socketdata?.userId,...args);});
});
registerItemMacros({
    identifier: "mmmUnknownElixir",
    name: "Unknown Elixir",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: ({workflow}) => prepare(workflow)},
        {pass: "rollFinished", priority: 50, macro: ({workflow}) => drink(workflow)}
    ]}
});
