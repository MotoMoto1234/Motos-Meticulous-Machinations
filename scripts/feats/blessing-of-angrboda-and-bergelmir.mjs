import {registerMedkitRule} from "../lib/utilities/medkit.mjs?mmm=c2c558221e75cd487e16";
import {checkBrowserSource, showSpellBrowser} from "../lib/utilities/spell-browser.mjs?mmm=c2c558221e75cd487e16";
import {waitForLinkedSpell} from "../items/shared/configured-cast-spells.mjs?mmm=c2c558221e75cd487e16";
import {refundRejectedCast} from "../classes/sorcerer/metamagic-options.mjs?mmm=c2c558221e75cd487e16";

let mod = "motos-meticulous-machinations";
let identifier = "blessingOfAngrbodaAndBergelmir";
let chooserId = "attackProVisfNe1";
let castId = "PropheticCast024";
let damageId = "damageThuStrfNe0";
let selected = new WeakSet();
let queues = new WeakMap();
let browsing = new WeakSet();
let visions = new WeakMap();

function blessing(item) {
    return item?.flags?.[mod]?.giantBlessing && item.flags["chris-premades"]?.info?.identifier === identifier;
}

function setting(item, key) {
    return chrisPremades.utils.itemUtils.getConfig(item, key);
}

function queue(item) {
    if (!queues.has(item)) queues.set(item, new foundry.utils.Semaphore(1));
    return queues.get(item);
}

function warn(message) {
    ui.notifications.warn(message);
    return false;
}

async function animate(feature, workflow, target) {
    try {
        let token = target ?? workflow.token;
        if (!token || !globalThis.Sequence || !setting(feature, "playAnimation")) return;
        let opacity = Math.clamp(Number(setting(feature, "opacity")) / 100, 0, 1);
        let volume = Math.clamp(Number(setting(feature, "volume")) / 100, 0, 1);
        let card = workflow.chatCard;
        let users = card?.whisper?.length ? [...new Set([...card.whisper, ...(!card.blind ? [game.user.id] : [])])] : null;
        if (token.document.hidden || workflow.token?.document.hidden) {
            users = game.users.filter(u => u.isGM && (!users || users.includes(u.id))).map(u => u.id);
            if (!users.length) return;
        }
        let sequence = new Sequence(), count = 0;
        for (let key of target ? ["thunder"] : ["rune", "vision"]) {
            let file = setting(feature, key)?.trim();
            if (!file || !opacity || (file.startsWith("jb2a.") && !Sequencer.Database.entryExists(file))) continue;
            let part = sequence.effect().file(file).atLocation(token).scaleToObject(key === "rune" ? 1.6 : 2.2)
                .opacity(opacity).duration(2100).fadeIn(140).fadeOut(450);
            if (key === "vision") part.belowTokens();
            if (users) part.forUsers(users);
            count++;
        }
        let sound = setting(feature, target ? "thunderSound" : "visionSound")?.trim();
        if (sound && volume) {
            let part = sequence.sound().file(sound).volume(volume);
            if (users) part.forUsers(users);
            count++;
        }
        if (count) await sequence.play();
    } catch (error) {
        console.warn("Giant blessing media unavailable.", error);
    }
}

function panel(title, text) {
    return `<section style="background:linear-gradient(135deg,#102638,#192535 65%,#34253c);border:1px solid #7da8b8;padding:16px;color:#e2f4ff;line-height:1.5">
        <div style="color:#badfec;letter-spacing:4px;text-align:center">ᛉ ᚨ ᚱ ᚷ ᛟ</div>
        <h2 style="color:#f6d99b;margin:8px 0;border:0">${title}</h2>${text}</section>`;
}

function hits(workflow) {
    return [...new Set([...(workflow.hitTargets ?? []), ...(workflow.hitTargetsEC ?? [])])].filter(t => t.actor);
}

function strikeSource(workflow) {
    if (!workflow?.attackRoll || workflow.aborted || workflow.isFumble || selected.has(workflow) ||
        workflow.activity?.actionType !== "mwak" || workflow.item?.type !== "weapon" ||
        workflow.attackMode?.startsWith("thrown") || !hits(workflow).length) return;
    return workflow.actor.items.find(item => blessing(item) && item.system.uses.value > 0);
}

async function strike({workflow}) {
    let feature = strikeSource(workflow);
    if (!feature) return "0";
    let targets = hits(workflow), target = targets[0];
    let shared = targets.length > 1;
    if (shared) {
        let choice = await foundry.applications.api.DialogV2.wait({
            window: {title: "Thunderous Strike"}, modal: false, rejectClose: false,
            content: panel("Bergelmir’s Thunder", "Choose the hit that receives the extra Thunder damage."),
            buttons: [{action: "cancel", label: "Cancel", default: true}, ...targets.map((t, i) =>
                ({action: "hit" + i, label: foundry.utils.escapeHTML(t.name)}))]
        });
        target = targets.find((t, i) => choice === "hit" + i);
        if (!target) return "0";
    }
    return queue(feature).add(async () => {
        let current = hits(workflow);
        if (strikeSource(workflow) !== feature || !current.includes(target) || (!shared && current.length !== 1)) return "0";
        selected.add(workflow);
        if (shared) {
            let activity = feature.system.activities.get(damageId);
            let result = await chrisPremades.utils.workflowUtils.syntheticActivityRoll(activity, [target], {
                consumeUsage: true, consumeResources: true, options: {isCritical: workflow.isCritical, workflowOptions: {targetConfirmation: "never"}}
            });
            if (!result || result.aborted) return "0";
        } else {
            let spent = feature.system.uses.spent;
            await chrisPremades.utils.genericUtils.update(feature, {"system.uses.spent": spent + 1});
            if (feature.system.uses.spent !== spent + 1) return "0";
        }
        void animate(feature, workflow, target);
        return shared ? "0" : "1d6[thunder]";
    });
}

Hooks.once("ready", () => {
    CONFIG.MachinationsGiantBlessing = {eligible: workflow => !!strikeSource(workflow), strike};
});

function limit(feature) {
    let actor = feature.actor;
    let half = Math.min(9, Math.floor(actor.system.details.level / 2));
    if (!Number.isInteger(half)) return -1;
    if (setting(feature, "visionRule") === "half") return half;
    let highest = -1;
    for (let [key, slot] of Object.entries(actor.system.spells)) {
        if (/^(spell[1-9]|pact)$/.test(key) && slot.max > 0 && Number.isInteger(slot.level)) highest = Math.max(highest, slot.level);
    }
    for (let spell of actor.itemTypes.spell) {
        if (spell.flags.dnd5e?.cachedFor || spell.system.linkedActivity) continue;
        if (!spell.system.level || ["innate", "atwill"].includes(spell.system.method)) highest = Math.max(highest, spell.system.level);
    }
    return Math.min(half, highest);
}

function eligibleSpell(spell, max) {
    let data = spell?.system;
    return spell?.type === "spell" && data.school === "div" && Number.isInteger(data.level) && data.level >= 0 &&
        data.level <= max && data.activation?.type === "action" && Number(data.activation.value ?? 1) === 1;
}

function sourcePack() {
    let id = chrisPremades.utils.genericUtils.getCPRSetting("spellCompendium");
    let pack = game.packs.get(id);
    if (!pack?.visible || pack.documentName !== "Item") return warn("Prophetic Vision needs access to CPR’s Spell Compendium.");
    if (checkBrowserSource(pack)) return pack;
}

function ready(feature) {
    let link = feature.system.activities.get(castId);
    return feature.isOwner && feature.actor.items.get(feature.id) === feature && (!link || link.uses.value > 0);
}

function castData(spell) {
    return {_id: castId, name: "Prophetic Vision · " + spell.name, type: "cast", sort: 2000,
        spell: {uuid: spell.uuid, level: spell.system.level, ability: "wis", properties: [], spellbook: true},
        activation: {override: false}, target: {override: false}, range: {override: false}, duration: {override: false},
        uses: {spent: 0, max: "1", recovery: [{period: "lr", type: "recoverAll"}]},
        consumption: {spellSlot: false, targets: [{type: "activityUses", target: "", value: "1"}]}};
}

async function chooseVision(feature) {
    if (!ready(feature)) return warn("Prophetic Vision is unavailable until your next Long Rest.");
    let max = limit(feature);
    if (max < 0) return warn("No spellcasting ability found. The Medkit’s Half character level option allows noncasters.");
    let pack = sourcePack();
    if (!pack) return;
    let index = await pack.getIndex({fields: ["system.school", "system.level", "system.activation.type", "system.activation.value"]});
    let allowed = new Set(index.filter(entry => eligibleSpell(entry, max)).map(entry => entry._id));
    if (!allowed.size) return warn("No eligible one-action Divination spells in CPR’s Spell Compendium.");
    let result = await showSpellBrowser({title: "Prophetic Vision · Divination", spellBrowser: {
        collection: pack.collection, min: 0, max, allowed}}, {expired: () => false});
    if (result.status !== "answered") return;
    let id = result.response.split(".").at(-1);
    if (!allowed.has(id) || pack.getUuid(id) !== result.response) return;
    let spell = await pack.getDocument(id);
    if (!ready(feature) || !eligibleSpell(spell, limit(feature)) || sourcePack() !== pack) return warn("Prophetic Vision changed. Choose again.");
    let label = spell.system.level ? "Level " + spell.system.level : "Cantrip";
    let choice = await foundry.applications.api.DialogV2.wait({
        window: {title: "Prophetic Vision"}, modal: false, rejectClose: false, position: {width: 410},
        content: panel("Angrboda’s Vision", `<strong>${foundry.utils.escapeHTML(spell.name)}</strong> · ${label}
            <p>Cast with Wisdom without spending a slot. Normal components and concentration apply. Casting spends your one vision until you finish a Long Rest.</p>`),
        buttons: [{action: "cancel", label: "Cancel", default: true}, {action: "cast", label: "Cast spell"}]
    });
    if (choice !== "cast") return;
    let link = await queue(feature).add(async () => {
        if (!ready(feature) || sourcePack() !== pack || !eligibleSpell(spell, limit(feature))) return;
        let current = feature.system.activities.get(castId);
        let changing = current?.spell.uuid !== spell.uuid;
        if (changing) {
            await feature.update({["system.activities." + castId]: castData(spell),
                "flags.chris-premades.castActivities": [{name: spell.name, activityId: castId}]});
        }
        let bound = feature.system.activities.get(castId);
        if (bound?.spell.uuid !== spell.uuid) return;
        if (changing && !await waitForLinkedSpell(bound)) return;
        return bound;
    });
    if (!link || !ready(feature)) return warn("The spell link or use changed. Retry Prophetic Vision from the feat.");
    return link.use();
}

function visionLink(activity) {
    let item = activity.item;
    if (item?.type !== "spell" || !item.flags.dnd5e?.cachedFor) return;
    let link = item.system.linkedActivity;
    if (link?.id === castId && blessing(link.item)) return link;
}

function valid(plan, workflow) {
    let {feature, uuid, level} = plan;
    let link = feature.system.activities.get(castId);
    return !workflow.aborted && !plan.paid && ready(feature) && link?.spell.uuid === uuid &&
        link.spell.level === level && link.spell.ability === "wis" && limit(feature) >= level;
}

Hooks.on("midi-qol.preTargeting", async ({activity, config}) => {
    if (activity.id === chooserId && blessing(activity.item)) {
        let feature = activity.actor.items.get(activity.item.id);
        if (!blessing(feature) || browsing.has(feature)) return false;
        browsing.add(feature);
        try {
            await chooseVision(feature);
        } catch (error) {
            console.error("Prophetic Vision", error);
            warn("Prophetic Vision could not complete. Check the spell source and your feat.");
        } finally {
            browsing.delete(feature);
        }
        return false;
    }
    let link = visionLink(activity);
    if (!link) return;
    let workflow = config.workflow, options = workflow.workflowOptions;
    if (activity.isOverTimeFlag || options.isOverTime || options.isTriggered || options.triggeringWorkflowId ||
        activity.midiProperties?.automationOnly || chrisPremades.utils.workflowUtils.isSustainedRoll(workflow)) return;
    let feature = link.item;
    if (!ready(feature)) return warn("Prophetic Vision is unavailable until your next Long Rest.");
    let plan = {feature, uuid: link.spell.uuid, level: link.spell.level};
    if (!valid(plan, workflow) || activity.item._stats.compendiumSource !== plan.uuid || activity.activation.type !== "action") {
        return warn("That spell is no longer eligible. Select another spell through Prophetic Vision.");
    }
    try {
        let pack = sourcePack();
        if (!pack) return false;
        let id = plan.uuid.split(".").at(-1);
        let original = pack.getUuid(id) === plan.uuid && await pack.getDocument(id);
        if (!eligibleSpell(original, plan.level) || original.system.level !== plan.level || !valid(plan, workflow)) {
            return warn("The selected Divination is unavailable. Choose again through Prophetic Vision.");
        }
    } catch (error) {
        console.warn("Prophetic Vision", error);
        return warn("Could not verify this Divination in CPR’s Spell Compendium.");
    }
    visions.set(workflow, plan);
    config.cause = {activity: link.relativeUUID, resources: [0]};
    config.scaling = 0;
});

Hooks.on("dnd5e.preUseActivity", (activity, config) => {
    let plan = visions.get(config.workflow);
    if (!plan || !visionLink(activity)) return;
    let scale = activity._prepareUsageScaling.bind(activity);
    activity._prepareUsageScaling = async (usage, message, item) => {
        usage.scaling = 0;
        usage.spell = {...usage.spell, slot: "spell" + plan.level};
        await scale(usage, message, item);
        let scaled = item.system.activities.get(activity.id);
        let consume = scaled.consume.bind(scaled);
        scaled.consume = (cast, card) => queue(plan.feature).add(async () => {
            let link = visionLink(scaled);
            if (!link || !valid(plan, cast.workflow)) return warn("Prophetic Vision changed. Start the cast again.");
            cast.cause = {activity: link.relativeUUID, resources: [0]};
            cast.consume = {action: true, resources: true, ...(typeof cast.consume === "object" ? cast.consume : {}), spellSlot: false};
            let previous = card.data?.flags?.dnd5e?.use?.consumed;
            let result = await consume(cast, card);
            if (result === false) await refundRejectedCast(scaled, card, previous);
            else plan.paid = true;
            return result;
        });
    };
});

Hooks.on("dnd5e.activityConsumption", (activity, config, _message, updates) => {
    let plan = visions.get(config.workflow);
    if (!plan || !visionLink(activity)) return;
    let change = updates.item.find(entry => entry._id === plan.feature.id);
    let key = "system.activities." + castId;
    let cost = change?.[key]?.uses?.spent ?? change?.system?.activities?.[castId]?.uses?.spent;
    if (!valid(plan, config.workflow) || cost !== 1 || updates.actor.system?.spells) return warn("Prophetic Vision could not verify the casting cost.");
});

Hooks.on("midi-qol.premades.postPreambleComplete", workflow => {
    let plan = visions.get(workflow);
    if (!plan?.paid || plan.played || workflow.aborted || !workflow.itemUseComplete) return;
    plan.played = true;
    void animate(plan.feature, workflow);
});

registerMedkitRule(identifier, [], (item, changes) => {
    let saved = item.flags["chris-premades"], next = changes.flags["chris-premades"];
    for (let key of Object.keys(next.config ?? {})) if (Object.hasOwn(saved.config ?? {}, key)) next.config[key] = saved.config[key];
    let cast = item.system.activities.get(castId);
    if (cast && changes.system.activities) {
        changes.system.activities[castId] = cast.toObject();
        next.castActivities = saved.castActivities?.filter(entry => entry.activityId === castId) ?? [];
    }
    for (let entry of changes.system.advancement ?? []) {
        let previous = item.advancement.byId[entry._id];
        if (previous?.value) entry.value = previous.toObject().value;
    }
});
