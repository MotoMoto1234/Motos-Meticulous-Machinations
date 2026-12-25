import {registerItemMacros} from "../../../items/shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {registerMedkitRule} from "../../../lib/utilities/medkit.mjs?mmm=4f20b322f76d35425579";
import {sceneFeet, withinFeet} from "../../../lib/utilities/distance.mjs?mmm=4f20b322f76d35425579";
import {moduleId} from "../metamagic-preferences.mjs?mmm=4f20b322f76d35425579";
import {addMetamagicCost, refundRejectedCast} from "../metamagic-options.mjs?mmm=4f20b322f76d35425579";
import {sorceryPool} from "../wild-magic/wild-magic-luck.mjs?mmm=4f20b322f76d35425579";

let identifier = "theEndIsNigh";
let castId = "saveTheEnINclNe0";
let restoreId = "RestoreNighUse24";
let plans = new WeakMap();
let queues = new WeakMap();
let applied = new WeakMap();
let limited = "The End is Nigh — Resurrection Restricted";
let rule = "Only True Resurrection or Wish can revive this creature.";

function queue(actor) {
    if (!queues.has(actor)) queues.set(actor, new foundry.utils.Semaphore(1));
    return queues.get(actor);
}

function warn(text) {
    ui.notifications.warn(text);
    return false;
}

function matches(item) {
    return item?.flags?.["chris-premades"]?.info?.identifier === identifier;
}

function ready(feature, pool) {
    let actor = feature.actor;
    if (actor.items.get(feature.id) !== feature || !actor.isOwner) return false;
    if (!pool) return feature.system.uses.value === 1;
    return !feature.system.uses.value && sorceryPool(actor) === pool && pool.system.uses.value >= 6;
}

function available(source, target) {
    let scene = source.document.parent;
    if (scene !== canvas.scene || scene.tokens.get(target.id)?.object !== target || !target.actor?.system.isCreature ||
        (!game.user.isGM && (target.document.hidden || !target.visible))) return false;
    return target === source || withinFeet(chrisPremades.utils.tokenUtils.getDistance(source, target, {wallsBlock: true}), 30, scene);
}

async function choose(feature, pool, targets) {
    let escape = foundry.utils.escapeHTML;
    let price = pool ? `Spend 6 Sorcery Points to restore the use. ${pool.system.uses.value - 6} will remain.` : "Spend your Long Rest use.";
    let rows = targets?.map((token, i) => {
        let selected = game.user.targets.has(token);
        return `<label><input type="checkbox" name="victim" value="${i}" ${selected ? "checked" : ""}><img alt="" src="${escape(token.actor.img)}"><span>${escape(token.name)}</span></label>`;
    }).join("");
    let details = targets ? `<p>Choose creatures within 30 feet. Each makes a Wisdom save against DC ${feature.system.activities.get(castId).save.dc.value}. A failure deals 6d6 Psychic and 6d6 Force damage and causes Frightened for 1 minute. A success deals half damage only.</p><div class="mmm-doom-list">${rows}</div>` : "";
    return foundry.applications.api.DialogV2.wait({
        window: {title: feature.name, icon: "fa-solid fa-skull"}, classes: ["mmm-inscription"], modal: false, rejectClose: false,
        position: {width: targets ? 510 : 390},
        content: `<section class="mmm-scribe"><header><i class="fa-solid fa-skull"></i><div><small>${targets ? "30-foot Emanation" : "No action required"}</small><h2>${targets ? "Proclaim the end" : "Restore The End is Nigh"}</h2></div></header>${details}<output>${price}</output></section>`,
        buttons: [{action: "cancel", label: "Cancel", default: true}, {action: "use",
            label: targets ? (pool ? "Restore and cast · 6 SP" : "Proclaim") : "Restore · 6 SP",
            callback: (_event, button) => targets ? [...button.form.querySelectorAll("input[name=victim]:checked")].map(input => targets[Number(input.value)]) : true}]
    });
}

async function prepare({activity, config, dialog}) {
    if (![castId, restoreId].includes(activity.id) || !matches(activity.item)) return;
    let actor = activity.actor, feature = actor.items.get(activity.item.id), workflow = config.workflow;
    if (!matches(feature) || !actor.isOwner || workflow.aborted || plans.has(workflow)) return false;
    let restore = activity.id === restoreId;
    if (restore && feature.system.uses.value) return warn("The End is Nigh is already available.");
    let pool = feature.system.uses.value ? null : sorceryPool(actor);
    if (!ready(feature, pool)) return warn("Restoring The End is Nigh requires 6 Sorcery Points.");
    if (restore) {
        if (await choose(feature, pool) === true) await queue(actor).add(async () => {
            if (!ready(feature, pool)) return warn("The use or Sorcery Points changed. Try again.");
            await actor.updateEmbeddedDocuments("Item", [
                {_id: pool.id, "system.uses.spent": pool.system.uses.spent + 6},
                {_id: feature.id, "system.uses.spent": 0}
            ]);
            ui.notifications.info("The End is Nigh restored for 6 Sorcery Points.");
        });
        return false;
    }
    let source = workflow.token;
    if (!source || source.actor !== actor) return warn("Use The End is Nigh from the caster's token.");
    let candidates = canvas.tokens.placeables.filter(token => available(source, token));
    let chosen = await choose(feature, pool, candidates);
    if (!Array.isArray(chosen)) return false;
    if (!chosen.length) return warn("Choose at least one creature. Nothing was spent.");
    if (!ready(feature, pool) || workflow.aborted || chosen.some(t => !available(source, t))) return warn("The casting changed. Choose again.");
    plans.set(workflow, {feature, pool, source, chosen});
    config.midiOptions.targetsToUse = new Set(chosen);
    config.midiOptions.workflowOptions.targetConfirmation = "never";
    config.consume = {action: true, resources: pool ? [] : [0], spellSlot: false};
    dialog.configure = false;
}

Hooks.on("midi-qol.preTargeting", async context => {
    try {
        return await prepare(context);
    } catch (error) {
        console.error("The End is Nigh", error);
        return warn("The End is Nigh could not be prepared. Check the caster's resources.");
    }
});

function valid(workflow, plan) {
    let {feature, pool, source, chosen} = plan;
    return !workflow.aborted && !plan.paid && ready(feature, pool) && source === workflow.token &&
        workflow.targets.size === chosen.length && chosen.every(t => workflow.targets.has(t) && available(source, t));
}

Hooks.on("dnd5e.preUseActivity", (activity, config) => {
    if (activity.id !== castId || !matches(activity.item)) return;
    let plan = plans.get(config.workflow);
    if (!plan) return false;
    let consume = activity.consume.bind(activity);
    activity.consume = (usage, message) => queue(activity.actor).add(async () => {
        if (!valid(usage.workflow, plan)) return warn("The targets or cost changed. Start again.");
        let previous = message.data?.flags?.dnd5e?.use?.consumed;
        let result = await consume(usage, message);
        if (result === false) await refundRejectedCast(activity, message, previous);
        else plan.paid = true;
        return result;
    });
});

Hooks.on("dnd5e.activityConsumption", (activity, config, _message, updates) => {
    if (activity.id !== castId || !matches(activity.item)) return;
    let plan = plans.get(config.workflow);
    if (!plan || !valid(config.workflow, plan)) return false;
    let use = updates.item.find(entry => entry._id === plan.feature.id);
    if (plan.pool) {
        if (use || !addMetamagicCost(updates, plan.pool, 6, 0)) return false;
    } else if ((use?.["system.uses.spent"] ?? use?.system?.uses?.spent) !== 1) return false;
});

function recipients(card) {
    if (card?.whisper?.length) return [...new Set([...card.whisper, ...(!card.blind ? [card.author.id] : [])])];
}

async function animate(feature, token, targets, users) {
    try {
        if (!token || !globalThis.Sequence || token.document.parent !== canvas.scene) return;
        let setting = key => chrisPremades.utils.itemUtils.getConfig(feature, key);
        if (!setting("playAnimation")) return;
        let opacity = Math.clamp(Number(setting("animationOpacity")) / 100, 0, 1);
        let sequence = new Sequence(), count = 0;
        function audience(section, subject) {
            let restricted = token.document.hidden || subject.document.hidden;
            let ids = restricted ? game.users.filter(u => u.isGM && (!users || users.includes(u.id))).map(u => u.id) : users;
            if (ids) section.forUsers(ids);
        }
        function play(key, subject, scale, delay, duration, wave = false) {
            let file = setting(key)?.trim();
            if (!file || !opacity || (file.startsWith("jb2a.") && !Sequencer.Database.entryExists(file))) return;
            let part = sequence.effect().file(file).atLocation(subject).delay(delay).duration(duration)
                .opacity(opacity).fadeIn(100).fadeOut(400);
            if (wave) part.size(scale, {gridUnits: true}).scaleIn(0.1, 850).belowTokens();
            else part.scaleToObject(scale);
            if (key === "circle") part.belowTokens();
            audience(part, subject);
            count++;
        }
        if (!targets) play("doom", token, 2.4, 0, 2500);
        else {
            let scene = token.document.parent;
            let width = token.document.width + 2 * sceneFeet(scene, 30) / scene.grid.distance;
            play("circle", token, 3, 0, 2700);
            play("crimson", token, width, 380, 2000, true);
            play("violet", token, width, 540, 2100, true);
            for (let target of targets) {
                play("psychic", target, 1.7, 1150, 1200);
                play("force", target, 2, 1400, 1400);
            }
            let sound = setting("sound")?.trim(), volume = Math.clamp(Number(setting("volume")) / 100, 0, 1);
            if (sound && volume) {
                audience(sequence.sound().file(sound).volume(volume), token);
                count++;
            }
        }
        if (count) await sequence.play();
    } catch (error) {
        console.warn("The End is Nigh media unavailable.", error);
    }
}

function proclaim({workflow}) {
    let plan = plans.get(workflow);
    if (!plan?.paid || plan.played || workflow.aborted || workflow.activity.id !== castId) return;
    plan.played = true;
    void animate(plan.feature, plan.source, workflow.targets, recipients(workflow.chatCard));
}

function record({workflow, ditem}) {
    if (workflow.aborted || workflow.activity.id !== castId || !ditem?.wasHit || ditem.damageSelector !== "combinedDamage") return;
    let target = [...workflow.targets].find(t => t.document.uuid === ditem.targetUuid);
    if (!target || !ditem.damageDetails.defaultDamage?.some(d => ["psychic", "force"].includes(d.type) && d.value > 0)) return;
    let mark = {origin: workflow.item.uuid, actor: target.actor.uuid, token: ditem.targetUuid, cast: workflow.itemCardUuid};
    ditem.calcDamageOptions.midi.mmmNigh = mark;
}

registerItemMacros({identifier, name: "The End is Nigh", version: "1.0", midi: {item: [
    {pass: "preambleComplete", priority: 50, macro: proclaim},
    {pass: "applyDamage", priority: 1000, macro: record}
]}});

registerMedkitRule(identifier, [], (item, changes) => {
    let old = item.flags["chris-premades"].config ?? {};
    let next = changes.flags["chris-premades"].config ?? {};
    for (let key of Object.keys(next)) if (Object.hasOwn(old, key)) next[key] = old[key];
});

// Midi's multiplier buttons use updateOptions alone. Preserve the casting reference for that route too.
Hooks.on("preCreateChatMessage", message => {
    let rows = message.flags?.["midi-qol"]?.undoDamage;
    if (message.type !== "midi-qol.damage" || !Array.isArray(rows) || !rows.some(r => r.calcDamageOptions?.midi?.mmmNigh)) return;
    message.updateSource({"flags.midi-qol.undoDamage": rows.map(row => {
        let mark = row.calcDamageOptions?.midi?.mmmNigh;
        return mark && mark.actor === row.actorUuid ? {...row, updateOptions: {...row.updateOptions, mmmNigh: mark}} : row;
    })});
});

function restriction(actor) {
    return actor?.effects.find(e => e.active && e.flags[moduleId]?.nighRestriction);
}

Hooks.on("dnd5e.preApplyDamage", (actor, _amount, updates, options) => {
    let mark = options?.midi?.mmmNigh ?? options?.mmmNigh;
    if (!mark || mark.actor !== actor.uuid || !actor.isOwner) return;
    applied.delete(options);
    let before = actor.system.attributes.hp.value, after = updates["system.attributes.hp.value"];
    if (before > 0 && after === 0) applied.set(options, {actor, mark});
    else if (before === 0 && after > 0 && options.midi?.mmmNigh && (options.multiplier ?? 1) >= 0) {
        let effect = restriction(actor);
        if (effect && effect.flags[moduleId].nighRestriction === mark.cast) applied.set(options, {actor, mark, undo: effect});
    }
});

async function tellGM(actor, message) {
    let whisper = game.users.filter(user => user.isGM).map(user => user.id);
    if (whisper.length) await ChatMessage.implementation.create({whisper,
        content: `<strong>${foundry.utils.escapeHTML(actor.name)} · The End is Nigh</strong><p>${message}</p>`});
}

Hooks.on("dnd5e.applyDamage", (actor, _amount, options) => {
    let entry = applied.get(options);
    if (!entry || entry.actor !== actor) return;
    applied.delete(options);
    let {mark, undo} = entry;
    if (undo) {
        if (actor.system.attributes.hp.value > 0 && restriction(actor) === undo) return undo.delete();
        return;
    }
    if (actor.system.attributes.hp.value !== 0) return;
    return queue(actor).add(async () => {
        if (restriction(actor)) return;
        let feature = fromUuidSync(mark.origin);
        if (!matches(feature)) return;
        let effect = await chrisPremades.utils.effectUtils.createEffect(actor, {
            name: limited, img: "icons/magic/death/skull-humanoid-white-red.webp", origin: feature.uuid,
            description: "<p>" + rule + "</p>", transfer: false, duration: {}, changes: [],
            flags: {[moduleId]: {nighRestriction: mark.cast}, dae: {showIcon: true, transfer: false}}
        }, {animate: false});
        if (!effect) return warn("Could not record the resurrection restriction on " + actor.name + ".");
        let token = fromUuidSync(mark.token)?.object;
        if (token?.actor === actor) void animate(feature, token, null, recipients(fromUuidSync(mark.cast)));
        await tellGM(actor, "Reduced to 0 HP. " + rule + " The restriction remains until removed by the GM.");
    });
});

let blocked = new Set(["revivify", "raise-dead", "resurrection", "reincarnate"]);
let allowed = new Set(["true-resurrection", "wish"]);

function spell(workflow) {
    let item = workflow.item;
    if (item?.type !== "spell") return;
    let id = item.system.identifier;
    if (blocked.has(id) || allowed.has(id)) return id;
    return item.name.trim().toLowerCase().replaceAll(" ", "-");
}

Hooks.on("midi-qol.preItemRollV2", ({workflow}) => {
    if (!blocked.has(spell(workflow))) return;
    if ([...workflow.targets].some(t => restriction(t.actor))) return warn(limited + ". " + rule);
});

Hooks.on("midi-qol.RollComplete", async workflow => {
    let key = spell(workflow);
    if (workflow.aborted || !allowed.has(key)) return;
    for (let target of workflow.targets) {
        if (restriction(target.actor)) await tellGM(target.actor, (key === "wish" ? "Wish" : "True Resurrection") +
            " targeted this creature. If it was revived, remove the Resurrection Restricted effect.");
    }
});
