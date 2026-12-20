import {registerItemMacros} from "../items/shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";
import {buttons, promptSession} from "../lib/utilities/prompts.mjs?mmm=c2c558221e75cd487e16";
import {registerMedkitRule} from "../lib/utilities/medkit.mjs?mmm=c2c558221e75cd487e16";
import {registerRequest, requestUser} from "../lib/utilities/user-requests.mjs?mmm=c2c558221e75cd487e16";
import {ownsActor} from "../lib/utilities/spend-permissions.mjs?mmm=c2c558221e75cd487e16";
import {withinFeet, rangeInFeet} from "../lib/utilities/distance.mjs?mmm=c2c558221e75cd487e16";

let mod = "motos-meticulous-machinations", cpr = "chris-premades", identifier = "firthersShadow";
let macro = "mmmFirthersShadow", initial = "saveFirtheShadow", probe = "probeFirtherMind";
let casts = new WeakMap(), pending = new Set(), ended = new WeakSet();
let state = focus => focus?.flags?.[mod]?.[identifier];
let config = (item, key) => chrisPremades.utils.itemUtils.getConfig(item, key);
let escape = text => foundry.utils.escapeHTML(String(text));
let gms = () => game.users.filter(user => user.isGM).map(user => user.id);
let present = focus => focus?.active && focus.parent.effects.get(focus.id) === focus;
let requestGM = (event, data) => requestUser(game.users.activeGM?.id, identifier + event, data);

registerMedkitRule(identifier, [], (item, changes) => {
    let old = item.flags[cpr].config ?? {};
    let next = changes.flags[cpr];
    next.config ??= {};
    for (let field of next.customConfig ?? []) next.config[field.value] = old[field.value] ?? next.config[field.value] ?? field.default;
});

function label(group, key) {
    let entry = CONFIG.DND5E[group]?.[key];
    return game.i18n.localize(entry?.label ?? entry?.name ?? key);
}

function trait(data, group) {
    let bypasses = Array.from(data?.bypasses ?? [], key => label("itemProperties", key));
    let entries = Array.from(data?.value ?? [], key => {
        let name = label(group, key);
        if (bypasses.length && CONFIG.DND5E[group]?.[key]?.isPhysical) name += " (bypassed by " + bypasses.join(" or ") + ")";
        return name;
    });
    if (data?.custom?.trim()) entries.push(data.custom.trim());
    return entries.join(", ") || "None";
}

function proficiencies(system, group, field) {
    return Object.entries(system[group] ?? {}).filter(([, data]) => data[field] >= 1)
        .map(([key, data]) => label(group, key) + (data[field] >= 2 ? " (Expertise)" : "")).join(", ") || "None";
}

async function reveal(actor, caster, recipient) {
    let die = await chrisPremades.utils.rollUtils.rollDice("1d6");
    let face = die.total;
    let title = ["", "Name", "Fear", "Desire", "Condition immunities", "Damage defenses", "Proficiencies"][face];
    let {system} = actor, rows;
    if (face === 1) rows = [["", actor.name]];
    if (face === 2 || face === 3) {
        let verb = face === 2 ? "fear" : "desire";
        let answer = await foundry.applications.api.DialogV2.wait({
            window: {title: "Firther’s Shadow · " + title, icon: "fa-solid fa-eye"},
            classes: ["mmm-shadow-dialog"], position: {width: 430}, modal: false, rejectClose: false,
            content: `<section class="mmm-shadow-memory"><small>GM only · d6 rolled ${face}</small>
                <h3>What does ${escape(actor.name)} ${verb}?</h3>
                <p>Share one memory with ${escape(caster.name)} and the GMs.</p>
                <textarea aria-label="${title}" name="memory" rows="4" maxlength="1600"></textarea></section>`,
            buttons: [
                {action: "share", label: "Whisper memory", callback: (_event, button) => button.form.elements.memory.value.trim()},
                {action: "later", label: "Answer in play", callback: () => ""}
            ]
        });
        rows = [["", answer || "The GM will describe this memory in play."]];
    }
    if (face === 4) rows = [["", trait(system.traits.ci, "conditionTypes")]];
    if (face === 5) rows = [["Vulnerabilities", "dv"], ["Resistances", "dr"], ["Immunities", "di"]]
        .map(([name, field]) => [name, trait(system.traits[field], "damageTypes")]);
    if (face === 6) rows = [["Skills", proficiencies(system, "skills", "value")],
        ["Saving throws", proficiencies(system, "abilities", "proficient")]];
    let whisper = gms();
    if (recipient && !recipient.isGM && ownsActor(recipient, caster)) whisper.push(recipient.id);
    let body = rows.map(([key, value]) => `<p>${key ? "<strong>" + key + "</strong><br>" : ""}${escape(value)}</p>`).join("");
    await ChatMessage.create({speaker: {alias: "Firther’s Shadow"}, whisper,
        content: `<section class="mmm-shadow-memory"><small>Private memory · d6 rolled ${face}</small><h3>${title}</h3>${body}</section>`});
}

registerRequest(identifier + "Memory", async (sender, {cardId}) => {
    if (game.user.id !== game.users.activeGM?.id || pending.has(cardId)) return false;
    let card = game.messages.get(cardId);
    let caster = card?.getAssociatedActor();
    let activity = card?.getAssociatedActivity();
    if (!caster || !ownsActor(sender, caster) || (!sender.isGM && sender.id !== card.author?.id) ||
        ![initial, probe].includes(activity?.id) || activity.item.actor?.uuid !== caster.uuid ||
        !activity.item.flags[cpr]?.macros?.midi?.item?.includes(macro) || card.getFlag(mod, "memoryDrawn")) return false;
    pending.add(cardId);
    try {
        let result = card.flags["midi-qol"];
        for (let i = 0; i < 15 && (!result?.failedSaveUuids?.length || !result.sourceActorUuid); i++) {
            await chrisPremades.utils.genericUtils.sleep(100);
            result = card.flags["midi-qol"];
        }
        let failed = result?.failedSaveUuids;
        if (failed?.length !== 1 || result.saveUuids?.length || result.sourceActorUuid !== caster.uuid) return false;
        let victim = fromUuidSync(failed[0], {strict: false});
        if (!victim?.actor?.system.isCreature || victim.parent.id !== card.speaker.scene ||
            (activity.id === probe && activity.item.flags[mod]?.target !== victim.uuid)) return false;
        let recipient = sender.isGM ? chrisPremades.utils.socketUtils.firstOwner(caster) : sender;
        await card.setFlag(mod, "memoryDrawn", true);
        reveal(victim.actor, caster, recipient).catch(error => {
            console.error("Firther’s Shadow private memory", error);
            ui.notifications.warn("Firther’s Shadow could not send the private memory. Resolve it privately in play.");
        });
        return true;
    } finally {
        pending.delete(cardId);
    }
});

async function memory(card) {
    try {
        if (card && await requestGM("Memory", {cardId: card.id})) return;
    } catch (error) {
        console.warn("Firther’s Shadow GM unavailable", error);
    }
    ui.notifications.warn("Firther’s Shadow could not verify the save with the GM. Resolve the memory privately.");
}

function media(item, card) {
    if (!config(item, "playAnimation")) return;
    let ratio = key => Math.clamp(Number(config(item, key)) / 100, 0, 1);
    let users = card?.blind ? gms() : card?.whisper?.length ? [...new Set([...card.whisper, game.user.id])] : null;
    let settings = {users, volume: ratio("volume"), opacity: ratio("opacity"), tetherOpacity: ratio("tetherOpacity")};
    for (let phase of ["beam", "tether", "pulse", "shatter"]) {
        settings[phase] = config(item, phase + "File")?.trim();
        if (phase !== "tether") settings[phase + "Sound"] = config(item, phase + "Sound")?.trim();
    }
    return settings;
}

async function play(settings, phase, source, target, focus) {
    if (!settings || !globalThis.Sequence || !target) return;
    let tether = phase === "tether", beam = phase === "beam";
    if (tether && (!present(focus) || source === target)) return;
    try {
        let users = source?.document.hidden || target.document.hidden ? gms() : settings.users;
        let seq = new Sequence(), file = settings[phase], sound = settings[phase + "Sound"], ready = false;
        let opacity = tether ? settings.tetherOpacity : settings.opacity;
        if (file && opacity && (!file.startsWith("jb2a.") || Sequencer.Database.entryExists(file))) {
            let part = seq.effect().file(file).opacity(opacity);
            if (tether) part.origin(focus.uuid).attachTo(source, {bindAlpha: true}).stretchTo(target, {attachTo: true})
                .belowTokens().fadeIn(300).fadeOut(200).persist().loopOptions({loops: 0})
                .tieToDocuments([focus, source.document, target.document]);
            else if (beam && source !== target) {
                part.atLocation(source).stretchTo(target).tint(0x21132b);
                if (users) part.forUsers(users);
                part = seq.effect().file(file).atLocation(source).stretchTo(target).opacity(opacity).tint(0xb26dff).delay(120);
            }
            else part.atLocation(target).scaleToObject(1.8).tint(phase === "shatter" ? 0xbc83ff : 0xe9bdff);
            if (users) part.forUsers(users);
            ready = true;
        }
        if (sound && settings.volume) {
            let part = seq.sound().file(sound).volume(settings.volume);
            if (users) part.forUsers(users);
            ready = true;
        }
        if (ready) await seq.play();
    } catch (error) {
        console.warn("Firther’s Shadow media unavailable", error);
    }
}

function turn(sourceUuid) {
    let combat = game.combat;
    if (!combat?.started || !combat.turns.some(entry => entry.token?.uuid === sourceUuid)) return null;
    if (combat.combatant?.token?.uuid !== sourceUuid) return false;
    return [combat.id, combat.round, combat.combatant.id].join("/");
}

function available(focus, key) {
    let data = state(focus);
    return present(focus) && data && key !== false && key === turn(data.source) &&
        (!key || (key !== data.castTurn && key !== data.probeTurn)) &&
        !MidiQOL.checkIncapacitated(focus.parent, false, false);
}

function inRange(source, target, range) {
    let distance = MidiQOL.getDistance(source, target, {wallsBlock: false, includeCover: false, includeElevation: true});
    return distance >= 0 && withinFeet(distance, range, source.document.parent);
}

function outsidePath(source, target, range, moved, waypoints) {
    if (!waypoints?.length || source === target) return false;
    let token = moved === source.document.uuid ? source : target;
    for (let {x, y, elevation} of waypoints) {
        if (x === token.document.x && y === token.document.y && elevation === token.document.elevation) continue;
        let preview = token.document.clone({x, y, elevation}, {keepId: true}).object;
        if (!inRange(token === source ? preview : source, token === target ? preview : target, range)) return true;
    }
    return false;
}

async function connection(focus, moved, waypoints) {
    let data = state(focus);
    if (!data || !present(focus)) return;
    let source = fromUuidSync(data.source, {strict: false}), target = fromUuidSync(data.target, {strict: false});
    if (source && target && source.parent === target.parent && game.time.worldTime < data.endsAt) {
        if (source.parent !== canvas.scene || !source.object || !target.object) return;
        if (inRange(source.object, target.object, data.range) &&
            !outsidePath(source.object, target.object, data.range, moved, waypoints)) {
            return {source: source.object, target: target.object, data};
        }
    }
    if (present(focus)) await focus.parent.endConcentration(focus);
}

async function checkLinks(doc, movement, removed = false) {
    let scene = doc.parent;
    let gm = game.users.activeGM;
    let ownerCheck = !removed && gm?.viewedScene && gm.viewedScene !== scene.id;
    if (ownerCheck ? scene !== canvas.scene : game.user.id !== gm?.id) return;
    let actors = new Set([doc.actor]);
    for (let token of scene.tokens) actors.add(token.actor);
    for (let actor of actors) {
        for (let focus of actor?.effects ?? []) {
            let data = state(focus);
            if (!data || (doc.uuid !== data.source && doc.uuid !== data.target) || !present(focus)) continue;
            if (ownerCheck && chrisPremades.utils.socketUtils.firstOwner(actor, true) !== game.user.id) continue;
            if (removed) await actor.endConcentration(focus);
            else await connection(focus, doc.uuid, movement?.passed?.waypoints);
        }
    }
}

Hooks.on("moveToken", (doc, movement) => checkLinks(doc, movement));
Hooks.on("updateToken", (doc, changes, options) => {
    if (changes.elevation !== undefined && !options?._movement) return checkLinks(doc);
});
Hooks.on("deleteToken", doc => checkLinks(doc, null, true));

Hooks.on("deleteActiveEffect", focus => {
    let data = state(focus);
    if (!data || game.user.id !== game.users.activeGM?.id || ended.has(focus)) return;
    ended.add(focus);
    let source = fromUuidSync(data.source, {strict: false})?.object;
    let target = fromUuidSync(data.target, {strict: false})?.object;
    void play(data.media, "shatter", source, target ?? source);
});

function probeItem(item, focus, data) {
    let activity = {
        _id: probe, type: "save", name: "Probe Memories",
        activation: {type: "action", value: 1, override: true},
        consumption: {spellSlot: false, targets: [], scaling: {allowed: false}},
        duration: {units: "inst", concentration: false, override: true},
        range: {units: "any", override: true},
        target: {override: true, affects: {type: "creature", count: "1", choice: false}, template: {}, prompt: false},
        save: {ability: ["int"], dc: {formula: String(data.dc), calculation: ""}},
        damage: {onSave: "half", parts: [{number: data.dice, denomination: 6, types: ["psychic"], bonus: "",
            custom: {enabled: false, formula: ""}, scaling: {mode: "", number: null, formula: ""}}]},
        midiProperties: {magicEffect: true, magicDamage: true, confirmTargets: "never", autoTargetType: "none",
            ignoreFullCover: true, otherActivityCompatible: false}
    };
    return {type: "feat", name: "Firther’s Shadow — Probe Memories", img: item.img,
        system: {identifier: "firthers-shadow-probe", type: {value: "spellFeature"}, source: {rules: "2024"},
            activities: {[probe]: activity}},
        flags: {dnd5e: {dependentOn: focus.uuid}, [mod]: {target: data.target},
            [cpr]: {macros: {midi: {item: [macro]}}, activityIdentifiers: {firthersProbe: probe}, spellActivities: ["firthersProbe"]},
            autoanimations: {isEnabled: false, isCustomized: false, fromAmmo: false, version: 5}}};
}

function focusFor(item) {
    let focus = fromUuidSync(item.flags.dnd5e?.dependentOn, {strict: false});
    if (focus?.parent === item.actor && state(focus)?.probe === item.id) return focus;
}

async function aim({activity, token, config, dialog}) {
    if (activity.id !== probe) return;
    let focus = focusFor(activity.item);
    let link = await connection(focus);
    if (!link || token !== link.source || !available(focus, turn(link.data.source))) {
        ui.notifications.warn("Probe Memories requires a live link and an unused probe on a subsequent turn.");
        return true;
    }
    config.midiOptions ??= {};
    config.midiOptions.targetsToUse = new Set([link.target]);
    config.midiOptions.workflowOptions ??= {};
    let options = {targetConfirmation: "none", autoRollDamage: "always", fastForwardDamage: true};
    Object.assign(config.midiOptions.workflowOptions, options);
    if (config.workflow) Object.assign(config.workflow.workflowOptions, options);
    dialog.configure = false;
}

async function validate({workflow}) {
    let {activity, item, token, targets} = workflow;
    if (workflow.aborted || ![initial, probe].includes(activity.id)) return;
    let target = targets.first(), key = token && turn(token.document.uuid);
    let valid = token && targets.size === 1 && target?.actor?.system.isCreature &&
        target.document.parent === token.document.parent && target.document.parent.tokens.has(target.id);
    let focus;
    if (activity.id === initial) {
        if (!valid || (token !== target && !chrisPremades.utils.tokenUtils.canSee(token, target)) ||
            MidiQOL.checkActivityRange(activity, token, targets, false).result === "fail") {
            ui.notifications.warn("Choose one creature you can see within range of Firther’s Shadow.");
            return true;
        }
    } else {
        focus = focusFor(item);
        let link = await connection(focus);
        if (!valid || link?.target !== target || link?.source !== token || !available(focus, key)) return true;
    }
    workflow.workflowOptions.ignoreUserTargets = true;
    casts.set(workflow, {target, focus, key, start: game.time.worldTime});
}

registerRequest(identifier + "Turn", async (sender, {uuid, key, cardId, release}) => {
    if (game.user.id !== game.users.activeGM?.id || !key || !cardId || pending.has(uuid)) return false;
    let focus = fromUuidSync(uuid, {strict: false}), data = state(focus);
    if (!data || !present(focus) || !ownsActor(sender, focus.parent)) return false;
    if (release ? data.probeCard !== cardId || data.probeTurn !== key : !available(focus, key)) return false;
    pending.add(uuid);
    try {
        let path = "flags." + mod + "." + identifier;
        await focus.update({[path + ".probeTurn"]: release ? null : key, [path + ".probeCard"]: release ? null : cardId});
        return true;
    } finally {
        pending.delete(uuid);
    }
});

async function releaseTurn(workflow) {
    let cast = casts.get(workflow);
    if (!cast?.reservation || cast.resolved) return;
    let reservation = cast.reservation;
    delete cast.reservation;
    await requestGM("Turn", {...reservation, release: true});
}

Hooks.on("midi-qol.preAbort", releaseTurn);

Hooks.on("midi-qol.preCheckSaves", async workflow => {
    let cast = casts.get(workflow);
    if (!cast || workflow.aborted) return;
    let {target, focus, key} = cast;
    if (focus) {
        let link = await connection(focus);
        if (link?.target !== target || link.source !== workflow.token || !available(focus, key) ||
            workflow.targets.size !== 1 || !workflow.targets.has(target)) {
            workflow.aborted = true;
            return;
        }
        if (key) {
            let reservation = {uuid: focus.uuid, key, cardId: workflow.chatCard?.id};
            try {
                if (!await requestGM("Turn", reservation)) {
                    workflow.aborted = true;
                    return;
                }
                cast.reservation = reservation;
            } catch (error) {
                workflow.aborted = true;
                ui.notifications.warn("Could not confirm the Probe Memories action with the GM.");
                return;
            }
        }
        if (link.data.heightened) workflow.workflowOptions.mmmHeightenedSpell = {
            spellUuid: workflow.item.uuid, castId: workflow.itemCardUuid || workflow.id,
            tokenUuid: target.document.uuid, actorUuid: target.actor.uuid
        };
    }
    let intelligence = target.actor.system.abilities.int.value;
    if (!workflow.hitTargets.has(target) || !Number.isFinite(intelligence) || intelligence > 4) return;
    cast.automatic = true;
    workflow.hitTargets = new Set();
    workflow.hitTargetsEC = new Set();
});

Hooks.on("midi-qol.postCheckSaves", workflow => {
    let cast = casts.get(workflow);
    if (!cast?.automatic) return;
    workflow.hitTargets = new Set([cast.target]);
    workflow.saves = new Set([cast.target]);
    workflow.failedSaves = new Set();
    workflow.saveDisplayFlavor = "Firther’s Shadow · Automatic Intelligence save success";
});

async function establish(workflow, cast, focus, settings) {
    let {item, token, actor, chatCard} = workflow;
    let uuid = cast.target.document.uuid;
    let dc = Number(workflow.targetSaveDetails?.[uuid]?.rollDC ?? workflow.activity.save.dc.value);
    if (!Number.isFinite(dc) || dc <= 0) {
        ui.notifications.warn("Firther’s Shadow needs a valid save DC to grant Probe Memories.");
        return;
    }
    let duration = chatCard?.getFlag(mod, "extendedSpell")?.seconds || focus.duration.seconds ||
        focus.duration.rounds * CONFIG.time.roundTime || 60;
    let data = {source: token.document.uuid, target: uuid, castTurn: cast.key,
        endsAt: cast.start + duration, range: rangeInFeet(chatCard?.getFlag(mod, "distantSpellRange") ?? workflow.activity.range, 90),
        dice: 4 + Math.max(0, (workflow.spellLevel || 3) - 3), dc, media: settings ?? null,
        heightened: workflow.workflowOptions.mmmHeightenedSpell?.tokenUuid === uuid, offer: config(item, "offerProbe") !== false};
    let {itemUtils, genericUtils} = chrisPremades.utils;
    let [feature] = await itemUtils.createItems(actor, [probeItem(item, focus, data)]);
    if (!feature) return ui.notifications.warn("Could not grant Probe Memories.");
    if (!present(focus)) return genericUtils.remove(feature);
    data.probe = feature.id;
    let combat = focus.flags[cpr]?.macros?.combat ?? [];
    await focus.update({["flags." + mod + "." + identifier]: data,
        ["flags." + cpr + ".macros.combat"]: [...new Set([...combat, macro])]});
    let link = await connection(focus);
    if (link) void play(settings, "tether", token, link.target, focus);
}

async function resolve({workflow}) {
    let cast = casts.get(workflow);
    if (!cast || cast.resolved || workflow.aborted) return;
    let {actor, item, chatCard, token} = workflow;
    let {target} = cast, uuid = target.document.uuid;
    let id = chatCard?.getFlag("dnd5e", "use.concentrationId");
    let focus = cast.focus ?? (id ? actor.effects.get(id) : chrisPremades.utils.effectUtils.getConcentrationEffect(actor, item));
    let success = cast.automatic || workflow.saves.has(target) || workflow.workflowOptions.mmmCarefulSpellTargets?.includes(uuid);
    if (!success && (!workflow.failedSaves.has(target) || !workflow.tokenSaves?.[uuid])) {
        await releaseTurn(workflow);
        ui.notifications.warn("Firther’s Shadow needs a resolved Intelligence save. Check the spell card.");
        return;
    }
    cast.resolved = true;
    let settings = cast.focus ? state(focus)?.media : media(item, chatCard);
    void play(settings, cast.focus ? "pulse" : "beam", token, target);
    if (success) {
        if (present(focus)) await actor.endConcentration(focus);
        return;
    }
    await memory(chatCard);
    if (cast.focus) return;
    if (!present(focus)) {
        ui.notifications.warn("Firther’s Shadow has no active concentration to sustain Probe Memories.");
        return;
    }
    await establish(workflow, cast, focus, settings);
}

async function offer({trigger}) {
    let focus = trigger.entity, data = state(focus);
    if (!data?.offer || data.source !== trigger.token?.document.uuid) return;
    let key = turn(data.source);
    if (!key || !available(focus, key) || data.offered === key) return;
    let actor = focus.parent;
    let activity = actor.items.get(data.probe)?.system.activities.get(probe);
    if (!activity || !await connection(focus)) return;
    await focus.update({["flags." + mod + "." + identifier + ".offered"]: key});
    let valid = () => available(focus, key) && actor.items.has(data.probe) && !actor.flags?.["midi-qol"]?.actions?.action;
    let session = promptSession(actor, valid);
    async function choose() {
        let answer = await buttons(session, "Firther’s Shadow",
            `<p>Use your <strong>action</strong> to probe the linked creature for <strong>${data.dice}d6 psychic damage</strong> and another memory.</p>
            <p>A successful Intelligence save halves the damage and breaks the link. You can also choose Probe Memories later this turn.</p>`,
            [["Probe memories", "probe"], ["Later", "pass"]], {reaction: {feature: identifier, stage: "probe", img: activity.item.img}});
        if (answer !== "probe" || !valid() || !await connection(focus)) return;
        await MidiQOL.completeActivityUse(activity.uuid, {midiOptions: {
            asUser: session.fallback ? game.user.id : session.userId, targetUuids: [data.target],
            ignoreUserTargets: true, workflowOptions: {targetConfirmation: "none"}
        }}, {configure: false});
    }
    void choose().catch(error => console.warn("Firther’s Shadow turn offer unavailable", error));
}

registerItemMacros({
    identifier: macro, name: "Firther’s Shadow",
    midi: {item: [{pass: "preTargeting", priority: 50, macro: aim},
        {pass: "preItemRoll", priority: 50, macro: validate},
        {pass: "rollFinished", priority: 50, macro: resolve}]},
    combat: [{pass: "turnStart", priority: 50, macro: offer}]
});
