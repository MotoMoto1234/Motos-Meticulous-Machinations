import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";
import {registerMedkitRule} from "../../lib/utilities/medkit.mjs?mmm=c2c558221e75cd487e16";
import {ask, buttons, promptSession} from "../../lib/utilities/prompts.mjs?mmm=c2c558221e75cd487e16";
import {feetLabel, withinFeet} from "../../lib/utilities/distance.mjs?mmm=c2c558221e75cd487e16";
import {canSeePoint} from "../../lib/utilities/token.mjs?mmm=c2c558221e75cd487e16";
import {spendReaction} from "../../game-mechanics/reaction-casts.mjs?mmm=c2c558221e75cd487e16";
import {consumedSlots} from "../../spells/counterspell-casting.mjs?mmm=c2c558221e75cd487e16";
import {linkBolts, spellDamageGroup} from "../../classes/sorcerer/empowered-spell.mjs?mmm=c2c558221e75cd487e16";

let identifier = "dragonTouchedFocusStirring", cpr = "chris-premades";
let config = (item, key) => chrisPremades.utils.itemUtils.getConfig(item, key);
let banner = (item, stage) => ({feature: identifier, img: item.img, stage});
let choosing = new WeakSet(), casts = new WeakMap(), workflows = new WeakMap(), saves = new WeakSet();
let elements = new Set(["acid", "cold", "fire", "lightning", "poison"]);

function owned(item) {
    return item?.flags?.[cpr]?.info?.identifier === identifier && item.actor?.items.get(item.id) === item &&
        item.system.attuned && item.system.quantity > 0;
}

function active(item, family) {
    return owned(item) && item.system.equipped && config(item, "family") === family &&
        item.effects.some(effect => effect.transfer && effect.active);
}

async function attune(item, userId) {
    let valid = () => owned(item) && config(item, "family") === "choose";
    if (userId !== game.user.id || choosing.has(item) || !valid()) return;
    choosing.add(item);
    try {
        let choice = await buttons(promptSession(item.actor, valid), item.name,
            "<p>Which dragon’s hoard awakened this focus? You can change the family in its configuration.</p>",
            [["Chromatic · Elemental damage", "chromatic"], ["Gem · Teleport", "gem"], ["Metallic · Saving throw ward", "metallic"]],
            {reaction: banner(item, "family")});
        if (valid() && ["chromatic", "gem", "metallic"].includes(choice)) await chrisPremades.utils.itemUtils.setConfig(item, "family", choice);
    } finally {
        choosing.delete(item);
    }
}

Hooks.on("createItem", (item, options, userId) => attune(item, userId));
Hooks.on("updateItem", (item, changes, options, userId) => {
    if (changes.system?.attuned || changes.system?.equipped) return attune(item, userId);
});

registerMedkitRule(identifier, [], (item, changes) => {
    let old = item.flags[cpr].config ?? {};
    let next = changes.flags[cpr];
    next.config ??= {};
    for (let entry of next.customConfig ?? []) next.config[entry.value] = old[entry.value] ?? next.config[entry.value] ?? entry.default;
});

async function animate(item, key, token, card, point) {
    try {
        if (!globalThis.Sequence || !token || !config(item, "playAnimation")) return;
        let users;
        if (token.document.hidden || card?.blind) users = game.users.filter(u => u.isGM).map(u => u.id);
        else if (card?.whisper?.length) users = [...new Set([...card.whisper, card.author?.id ?? game.user.id])];
        if (users?.length === 0) return;
        let sequence = new Sequence(), play = false;
        let asset = config(item, key)?.trim(), sound = config(item, key + "Sound")?.trim();
        let opacity = Math.clamp(Number(config(item, "opacity")) / 100, 0, 1);
        let volume = Math.clamp(Number(config(item, "volume")) / 100, 0, 1);
        if (asset && opacity && (!asset.startsWith("jb2a.") || Sequencer.Database.entryExists(asset))) {
            let part = sequence.effect().file(asset).atLocation(point ?? token).opacity(opacity);
            if (point) part.size(Math.max(token.w, token.h) * 2);
            else part.scaleToObject(1.8);
            if (key === "ward") part.tint("#ffce54");
            if (point) part.tint("#cd9aff");
            if (users) part.forUsers(users);
            play = true;
        }
        if (sound && volume) {
            let part = sequence.sound().file(sound).volume(volume);
            if (users) part.forUsers(users);
            play = true;
        }
        if (play) await sequence.play();
    } catch (error) {
        console.warn("Dragon-Touched Focus media unavailable", error);
    }
}

function bind({config: {workflow}, trigger: {entity: item}}) {
    if (workflow.item?.type !== "spell" || !(active(item, "chromatic") || active(item, "gem"))) return;
    let group = spellDamageGroup(workflow, damage);
    if (!group) return;
    if (!casts.has(group)) casts.set(group, {queue: new foundry.utils.Semaphore(1), seen: new WeakSet()});
    workflows.set(workflow, casts.get(group));
}

function confirmCast({workflow, trigger: {entity: item}}) {
    let cast = workflows.get(workflow), options = workflow.workflowOptions;
    if (!cast || cast.item || workflow.aborted || !workflow.itemUseComplete || !(workflow.item.system.level > 0) ||
        options.isOverTime || options.isTriggered || options.triggeringWorkflowId || Number.isInteger(options[cpr]?.multiWorkflowAttack) ||
        chrisPremades.utils.workflowUtils.isSustainedRoll(workflow) || !consumedSlots(workflow).length) return;
    let family = config(item, "family");
    if (active(item, family)) Object.assign(cast, {item, family, original: workflow});
}

async function damage(workflow) {
    let cast = workflows.get(workflow);
    if (cast?.family !== "chromatic" || workflow.activity.type === "heal" ||
        (workflow.activity.attack && !workflow.hitTargets.size && !workflow.hitTargetsEC?.size)) return;
    await cast.queue.add(async () => {
        let {item} = cast;
        let valid = () => !cast.used && !workflow.aborted && !cast.original.aborted && active(item, "chromatic");
        if (!valid()) return;
        let choices = [];
        for (let field of ["damageRolls", "otherDamageRolls"]) {
            for (let [index, roll] of (workflow[field] ?? []).entries()) {
                let type = roll.options.type || workflow.defaultDamageType;
                if (!elements.has(type) || cast.seen.has(roll)) continue;
                cast.seen.add(roll);
                choices.push({field, index, roll, type});
            }
        }
        if (!choices.length) return;
        let pick = choices[0];
        if (config(item, "chooseDamage")) {
            let rows = choices.map(({type, roll}, i) => [`Roll ${i+1} · ${type} · ${roll.total} damage`, "roll" + i]);
            let answer = await buttons(promptSession(item.actor, valid), item.name,
                `<p>Which roll of <strong>${foundry.utils.escapeHTML(workflow.item.name)}</strong> gains the d6? You can wait for another roll from this casting.</p>`,
                [...rows, ["Wait or skip", "skip"]], {reaction: banner(item, "chromatic")});
            pick = choices.find((choice, i) => answer === "roll" + i);
        }
        if (!pick || !valid()) return;
        let {roll, type, field, index} = pick;
        let bonus = await new CONFIG.Dice.DamageRoll("1d6", {}, {type, properties: roll.options.properties,
            isCritical: roll.options.isCritical ?? workflow.isCritical}).evaluate();
        if (!valid() || workflow[field]?.[index] !== roll) return;
        let revised = [...workflow[field]];
        revised[index] = MidiQOL.addRollTo(roll, bonus);
        if (field === "damageRolls") await workflow.setDamageRolls(revised);
        else await workflow.setOtherDamageRolls(revised);
        cast.used = true;
        let targets = new Set([...workflow.hitTargets, ...(workflow.hitTargetsEC ?? [])]);
        if (!targets.size) targets.add(workflow.token);
        for (let target of targets) void animate(item, type, target, workflow.chatCard);
    });
}

function vacant(scene, token, x, y) {
    let {sceneX, sceneY, sceneWidth, sceneHeight} = scene.dimensions;
    return x >= sceneX && y >= sceneY && x + token.w <= sceneX + sceneWidth && y + token.h <= sceneY + sceneHeight &&
        !scene.tokens.some(doc => doc !== token.document && x < doc.x + doc.width * scene.grid.size &&
            x + token.w > doc.x && y < doc.y + doc.height * scene.grid.size && y + token.h > doc.y);
}

async function finished({workflow}) {
    let cast = workflows.get(workflow);
    if (!cast?.item) return;
    if (cast.family === "chromatic") return linkBolts({workflow});
    if (cast.family !== "gem" || cast.original !== workflow || cast.used) return;
    cast.used = true;
    let {item} = cast, token = workflow.token, doc = token?.document, scene = doc?.parent;
    if (!scene) return;
    let start = {x: token.center.x, y: token.center.y}, elevation = doc.elevation;
    let valid = () => active(item, "gem") && !workflow.aborted && canvas.scene === scene && scene.tokens.get(doc.id) === doc &&
        token.center.x === start.x && token.center.y === start.y && doc.elevation === elevation;
    let label = "Teleport up to " + feetLabel(15, scene);
    let position = await ask(promptSession(item.actor, valid), {title: item.name, reaction: banner(item, "gem"),
        content: `<p>${label} to a visible, unoccupied space at your elevation? Cancel to stay here.</p>`,
        point: {sceneId: scene.id, size: scene.grid.distance, label, icon: item.img}});
    if (!position || !valid()) return;
    let {x, y} = canvas.grid.getSnappedPoint({x: position.x - token.w / 2, y: position.y - token.h / 2},
        {mode: CONST.GRID_SNAPPING_MODES.TOP_LEFT_CORNER});
    let end = {x: x + token.w / 2, y: y + token.h / 2};
    if (x === doc.x && y === doc.y) return;
    if (!withinFeet(canvas.grid.measurePath([start, end]).distance, 15, scene) || !vacant(scene, token, x, y) || !canSeePoint(token, end)) {
        ui.notifications.warn("The destination must be visible, unoccupied and within " + feetLabel(15, scene) + ".");
        return;
    }
    await chrisPremades.utils.genericUtils.update(doc, {x, y}, {teleport: true});
    void animate(item, "departure", token, workflow.chatCard, start);
    void animate(item, "arrival", token, workflow.chatCard, end);
}

function canAid(source, target, item) {
    let scene = target.document.parent, actor = source.actor;
    if (canvas.scene !== scene || scene.tokens.get(source.id)?.object !== source || scene.tokens.get(target.id)?.object !== target ||
        !actor || actor !== item.actor || !active(item, "metallic") || MidiQOL.checkIncapacitated(actor, false, false) ||
        chrisPremades.utils.actorUtils.hasUsedReaction(actor)) return false;
    if (source === target) return config(item, "self") && !source.document.hasStatusEffect(CONFIG.specialStatusEffects.BLIND);
    if (actor === target.actor || !config(item, "allowRequests") || source.document.hidden || target.document.hidden) return false;
    return withinFeet(MidiQOL.getDistance(source, target, {wallsBlock: false, includeCover: false}), 30, scene) &&
        chrisPremades.utils.tokenUtils.canSee(source, target);
}

async function protect(target, valid, card, abilities, mode) {
    if (!target?.actor || !valid() || target.document.parent !== canvas.scene) return false;
    let options = [], actors = new Set();
    let blind = MidiQOL.configSettings().rollSavesBlind ?? [];
    if (target.document.hidden || card?.blind || blind.includes("all") || abilities.some(a => blind.includes(a))) mode = "blindroll";
    let session = promptSession(target.actor, valid);
    if (mode === "blindroll") session.userId = game.users.activeGM?.id;
    if (!session.userId) return false;
    session.rollMode = mode;
    for (let doc of canvas.scene.tokens) {
        let source = doc.object;
        if (!source?.actor || actors.has(source.actor) || source.actor === target.actor && source !== target) continue;
        let item = source.actor.items.find(entry => entry.flags?.[cpr]?.info?.identifier === identifier && canAid(source, target, entry));
        if (!item) continue;
        if (source !== target) {
            let owner = game.users.get(promptSession(source.actor).userId);
            if (!owner?.isGM && (mode === "blindroll" || mode === "selfroll" && owner?.id !== session.userId ||
                card?.whisper?.length && !card.whisper.includes(owner?.id) && card.author?.id !== owner?.id)) continue;
        }
        options.push({source, item});
        actors.add(source.actor);
    }
    if (!options.length) return false;
    let selected = options[0];
    if (options.length > 1 || selected.source !== target) {
        let choices = options.map(({source}, index) => [source === target ? "Use my focus" :
            "Ask " + foundry.utils.escapeHTML(source.name), "ward" + index]);
        let pick = await buttons(session, selected.item.name, "<p>Would you like a Metallic ward for this saving throw?</p>",
            [...choices, ["Roll without help", "pass"]], {reaction: banner(selected.item, "aid")});
        selected = options.find((entry, i) => pick === "ward" + i);
        if (!selected) return false;
    }
    let {item, source} = selected;
    let pending = () => valid() && canAid(source, target, item);
    let owner = promptSession(source.actor, pending);
    if (mode === "blindroll") owner.userId = game.users.activeGM?.id;
    owner.rollMode = mode;
    let spend = {action: identifier, actorUuid: source.actor.uuid};
    let who = source === target ? "yourself" : foundry.utils.escapeHTML(target.name);
    let choice = await buttons(owner, item.name, `<p>Spend your Reaction to give <strong>${who}</strong> advantage on this saving throw?</p>`,
        [["Grant advantage", "protect"], ["Decline", "pass"]], {reaction: banner(item, "owner"), spend});
    if (choice !== "protect" || !pending() || !await spendReaction(source.actor, identifier, spend.proof)) return false;
    let audience = card;
    if (mode === "blindroll") audience = {blind: true};
    else if (!card?.whisper?.length && ["gmroll", "selfroll"].includes(mode)) {
        let gms = mode === "gmroll" ? game.users.filter(u => u.isGM).map(u => u.id) : [];
        audience = {whisper: [session.userId, ...gms], author: {id: session.userId}};
    }
    void animate(item, "ward", target, audience);
    return true;
}

function benefits(tracker) {
    return !tracker?.hasAdvantage && !tracker?.advantage.isSuppressed && !tracker?.attribution.FAIL && !tracker?.attribution.SUCCESS;
}

function needsWard(details) {
    let choices = Object.values(details.advantageByChoice ?? {});
    if (choices.length) return choices.some(choice => !choice.hasAdvantage && benefits(choice.tracker));
    return !details.advantage && benefits(details.modifierTracker);
}

Hooks.on("midi-qol.preTargetSave", async (target, workflow, details) => {
    if (details.rollType !== "save" || workflow.simulateSave || saves.has(details) ||
        workflow.workflowOptions?.noProvokeReaction || workflow.item?.flags?.["midi-qol"]?.noProvokeReaction) return;
    saves.add(details);
    let action = workflow.currentAction;
    let valid = () => !workflow.aborted && workflow.currentAction === action &&
        workflow.targetSaveDetails?.[target.document.uuid] === details && needsWard(details);
    if (!valid() || workflow.workflowOptions?.mmmCarefulSpellTargets?.includes(target.document.uuid) ||
        workflow.checkSculptOrCarefulSpells?.(target) ||
        !await protect(target, valid, workflow.chatCard, details.rollAbilities, workflow.rollMode)) return;
    let tracker = details.modifierTracker;
    tracker?.advantage.add(identifier, "Metallic Focus");
    details.advantage = tracker?.hasAdvantage ?? true;
    if (!details.advantageByChoice && tracker && details.rollAbilities.length === 1) {
        details.advantageByChoice = {[details.rollAbilities[0]]: {tracker, hasDisadvantage: !!details.disadvantage}};
    }
    for (let choice of Object.values(details.advantageByChoice ?? {})) {
        if (choice.tracker !== tracker) choice.tracker.advantage.add(identifier, "Metallic Focus");
        choice.hasAdvantage = choice.tracker.hasAdvantage;
        choice.defaultButton = choice.hasAdvantage === choice.hasDisadvantage ? "normal" : choice.hasAdvantage ? "advantage" : "disadvantage";
    }
    if (details.advantage) {
        workflow.disadvantageSaves?.delete(target);
        if (!details.disadvantage) workflow.advantageSaves?.add(target);
    }
});

async function standalone({trigger}) {
    let {config, options, saveId} = trigger;
    if (config.midiOptions?.workflowId || config.midiOptions?.saveItemUuid || config.midiOptions?.workflowOptions?.mmmAcceptedSaveReactions ||
        config.workflowOptions?.mmmAcceptedSaveReactions || config.simulate || saves.has(config)) return;
    saves.add(config);
    let target = chrisPremades.utils.actorUtils.getFirstToken(trigger.sourceActor ?? trigger.actor);
    let valid = () => !options.advantage && !config.advantage && !config.rolls?.some(roll => roll.options?.advantage);
    if (!target || !valid()) return;
    let {tracker} = await MidiQOL.computeAbilityAdvantage(target.actor, "save", saveId, config.midiOptions ?? {});
    if (benefits(tracker) && await protect(target, valid, null, [saveId], options.rollMode ?? trigger.message?.rollMode)) options.advantage = true;
}

registerItemMacros({
    identifier: "mmmDragonTouchedFocusStirring", name: "Dragon-Touched Focus (Stirring)",
    midi: {
        actor: [
            {pass: "preTargeting", priority: 6, macro: bind},
            {pass: "preambleComplete", priority: 100, macro: confirmCast},
            {pass: "damageRollComplete", priority: 70, macro: async ({workflow}) => {await damage(workflow);}},
            {pass: "rollFinished", priority: 1, macro: finished}
        ],
        item: [{pass: "preItemRoll", priority: 10, macro: () => {
            ui.notifications.info("Metallic is offered automatically before an eligible saving throw.");
            return true;
        }}]
    },
    save: ["situational", "sceneSituational"].map(pass => ({pass, priority: 1, macro: standalone}))
});
