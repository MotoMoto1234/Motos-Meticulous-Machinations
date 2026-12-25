import {registerItemMacros} from "../items/shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {qualifiedDamageTotal, unarmed} from "../lib/utilities/damage.mjs?mmm=4f20b322f76d35425579";

let mod = "motos-meticulous-machinations";
let cpr = "chris-premades";
let drain = "dhampirDrainingAttack";
let savant = "dhampirMagicalSavantCharmPerson";
let savvy = "dhampirMagicalSavvyFriends";
let trait = item => item?.flags?.[mod]?.dhampirTrait;
let config = (item, key) => chrisPremades.utils.itemUtils.getConfig(item, key);
let pending = new WeakMap();
let running = new WeakMap();
let settings = [
    {category: "mechanics", type: "checkbox", value: "needNaturalAttack", default: true, label: "Require the Natural Attack trait"},
    {category: "mechanics", type: "checkbox", value: "limitToLoss", default: false, label: "Limit the drain to HP and temporary HP lost"},
    {category: "mechanics", type: "checkbox", value: "announceDrain", default: true, label: "Announce temporary HP gained or kept"},
    {category: "animation", type: "checkbox", value: "playAnimation", default: true, label: "Play the drain when temporary HP increase"},
    {category: "animation", type: "text", value: "drainFile", default: "icons/svg/blood.svg", label: "Drain effect key or path"},
    {category: "animation", type: "number", value: "drainOpacity", default: 85, label: "Drain opacity (%)"}
];

Hooks.on("applyActiveEffect", (actor, change) => {
    if (change.mode !== 0 || change.key !== "system.attributes.ac.calc" ||
        trait(change.effect?.parent) !== "dhampirWellProtected") return;
    let armored = actor.itemTypes.equipment.some(({system}) => system.equipped &&
        system.type.value !== "shield" && Object.hasOwn(CONFIG.DND5E.armorTypes, system.type.value));
    actor.system.attributes.ac.calc = armored ? "default" : "mage";
});

function speciesSpell(actor, feature, identifier) {
    let origin = feature.flags.dnd5e?.advancementOrigin?.split(".")[0] ?? actor.system.details?.race?.id;
    return actor.items.find(item => item.type === "spell" && item.system.identifier === identifier &&
        !item.flags.dnd5e?.cachedFor && item.flags.dnd5e?.advancementOrigin?.split(".")[0] === origin && origin &&
        (identifier !== "charm-person" || (item.system.method === "innate" && Number(item.system.uses.max) === 1)));
}

function prepareCast(actor, data, previous) {
    let charm = trait(data) === savant;
    let grant = speciesSpell(actor, data, charm ? "charm-person" : "friends");
    let [cast] = Object.values(data.system.activities);
    let ability = previous?.system.activities.get(cast._id)?.spell.ability || grant?.system.ability;
    if (["int", "cha"].includes(ability)) cast.spell.ability = ability;
    if (!charm) return;
    cast.consumption.targets[0].target = grant?.id ?? "";
    if (grant) data.system.uses = {spent: 0, max: "", recovery: []};
}

Hooks.on("preCreateItem", (item, data) => {
    if (!item.actor || ![savant, savvy].includes(trait(item))) return;
    let copy = item.toObject();
    prepareCast(item.actor, copy);
    item.updateSource({system: {activities: copy.system.activities, uses: copy.system.uses}});
});

Hooks.on("preUpdateItem", (item, changes, options) => {
    if (!item.actor || options.diff !== false || options.recursive !== false || !changes.system?.activities) return;
    let id = trait(changes);
    if (id === savvy || id === savant) return prepareCast(item.actor, changes, item);
    if (id !== drain) return;
    let next = changes.flags[cpr];
    let existing = item.flags[cpr];
    let keep = existing?.embeddedMacros?.filter(entry => entry.name !== "DHPDrainingAttack");
    if (keep?.length) next.embeddedMacros = foundry.utils.deepClone(keep);
    next.config ??= {};
    for (let field of settings) next.config[field.value] = existing?.config?.[field.value] ?? next.config[field.value] ?? field.default;
});

Hooks.on("dnd5e.preUseActivity", (activity, usage, dialog, message) => {
    let spell = activity.item;
    if (spell.type !== "spell" || spell.system.identifier !== "charm-person" || spell.system.method !== "innate" ||
        !activity.consumption.spellSlot || activity.consumption.targets.length || usage.consume === false || usage.cause) return;
    let feature = spell.actor?.items.find(item => trait(item) === savant);
    if (!feature || speciesSpell(spell.actor, feature, "charm-person")?.id !== spell.id) return;
    let cast = feature.system.activities.get(feature.flags[cpr].activityIdentifiers.charmPerson);
    if (cast?.consumption.targets[0]?.target !== spell.id) return;
    usage.cause = {activity: cast.relativeUUID, resources: true};
    usage.hasConsumption = message.hasConsumption = true;
});

function qualifies(item, workflow) {
    if (workflow.aborted || workflow.isFumble || workflow.activity?.type !== "attack" || !unarmed(workflow)) return false;
    return !config(item, "needNaturalAttack") || workflow.actor.items.some(feature => feature.type === "feat" &&
        (trait(feature) === "dhampirNaturalAttackFangs" || feature.system.identifier?.startsWith("natural-attack") ||
            /^Natural Attack\b/i.test(feature.name)));
}

function collect({trigger: {entity}, workflow, ditem}) {
    if (ditem?.damageSelector !== "combinedDamage" || !ditem.wasHit || !qualifies(entity, workflow)) return;
    let rows = pending.get(workflow) ?? new Map();
    rows.set(ditem.targetUuid, ditem);
    pending.set(workflow, rows);
}

function amount(row, capped) {
    if (!row?.wasHit) return 0;
    let details = row.damageDetails;
    let parts = [...(details.defaultDamage ?? []), ...(details.bonusDamage ?? [])];
    let damage = Math.floor(Math.min(qualifiedDamageTotal(parts), row.totalDamage));
    return capped ? Math.min(damage, Math.max(0, row.hpDamage) + Math.max(0, row.tempDamage)) : damage;
}

async function animate(item, workflow, targets, viewers) {
    if (!globalThis.Sequence || !config(item, "playAnimation") || !workflow.token) return;
    let file = config(item, "drainFile")?.trim();
    let opacity = Math.clamp(Number(config(item, "drainOpacity")) / 100, 0, 1);
    if (!file || !opacity || (file.startsWith("jb2a.") && !Sequencer.Database.entryExists(file))) return;
    let sequence = new Sequence();
    for (let token of targets) {
        let effect = sequence.effect().file(file).atLocation(token).moveTowards(workflow.token, {ease: "easeInOutCubic"})
            .scaleToObject(file === "icons/svg/blood.svg" ? 0.55 : 1).duration(950).fadeIn(100).fadeOut(200).opacity(opacity);
        if (file === "icons/svg/blood.svg") effect.tint("#dd1642").scaleIn(0.2, 180).scaleOut(0.1, 210);
        if (viewers.length) effect.forUsers(viewers);
    }
    await sequence.play();
}

async function award(item, workflow, targets, total) {
    let actor = workflow.actor;
    if (workflow.aborted || actor.items.get(item.id) !== item) return;
    let current = actor.system.attributes.hp.temp ?? 0;
    let card = workflow.chatCard;
    let privateRoll = card?.blind || workflow.token?.document.hidden || targets.some(token => token.document.hidden);
    let viewers = privateRoll ? game.users.filter(user => user.isGM).map(user => user.id) :
        card?.whisper?.length ? [...new Set([...card.whisper, game.user.id])] : [];
    if (total > current) {
        await chrisPremades.utils.genericUtils.update(actor, {"system.attributes.hp.temp": total});
        animate(item, workflow, targets, viewers).catch(error => console.warn("Draining Attack animation failed", error));
    }
    if (!config(item, "announceDrain")) return;
    let name = foundry.utils.escapeHTML(workflow.token?.name ?? actor.name);
    let result = total > current ? "gains " + total + " temporary HP" + (current ? ", replacing " + current : "") :
        "drains " + total + " and keeps " + current + " temporary HP";
    await ChatMessage.implementation.create({
        speaker: ChatMessage.implementation.getSpeaker({actor, token: workflow.token?.document}),
        content: "<p><strong>Draining Attack</strong> · " + name + " " + result + ".</p>", whisper: viewers, blind: !!card?.blind
    });
}

async function finish({trigger: {entity}, workflow}) {
    let rows = pending.get(workflow);
    pending.delete(workflow);
    if (!rows || !qualifies(entity, workflow)) return;
    let total = 0;
    let targets = [];
    let capped = config(entity, "limitToLoss");
    for (let token of new Set([...(workflow.hitTargets ?? []), ...(workflow.hitTargetsEC ?? [])])) {
        if (!token.actor || token.actor === workflow.actor) continue;
        let row = rows.get(token.document.uuid);
        if (row?.actorUuid !== token.actor.uuid) continue;
        let damage = amount(row, capped);
        if (!(damage > 0)) continue;
        targets.push(token);
        total += damage;
    }
    if (!total) return;
    let actor = workflow.actor;
    let prior = running.get(actor) ?? Promise.resolve();
    let task = prior.catch(() => {}).then(() => award(entity, workflow, targets, total));
    running.set(actor, task);
    try {
        await task;
    } finally {
        if (running.get(actor) === task) running.delete(actor);
    }
}

registerItemMacros({identifier: drain, name: "Draining Attack", version: "1.0", config: settings, midi: {actor: [
    {pass: "applyDamage", priority: 999, macro: collect},
    {pass: "rollFinished", priority: 50, macro: finish}
]}});
