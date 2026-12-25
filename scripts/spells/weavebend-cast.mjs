import {withinFeet, sceneFeet, feetLabel, lengthUnit} from "../lib/utilities/distance.mjs?mmm=4f20b322f76d35425579";
import {registerItemMacros} from "../items/shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {registerRequest, requestUser} from "../lib/utilities/user-requests.mjs?mmm=4f20b322f76d35425579";
import {confirmGMAction} from "../lib/utilities/spend-permissions.mjs?mmm=4f20b322f76d35425579";

let moduleId = "motos-meticulous-machinations";
let casting = new Set();
let pendingCasts = new Map();

function claimPendingCast(id) {
    let pending = pendingCasts.get(id);
    if (!pending || pending.claimed) return false;
    pending.claimed = true;
    return pending.valid();
}

async function castOnGM(sender, {spellUuid, reactorUuid, slotKey, request}) {
    if (game.user.id !== game.users.activeGM?.id || !game.user.isGM || !request?.id || typeof slotKey !== "string") return false;
    let [spell, reactor, source] = await Promise.all([
        fromUuid(spellUuid), fromUuid(reactorUuid), fromUuid(request.sourceTokenUuid)
    ]);
    let actor = reactor?.actor;
    let activity = spell?.system?.activities?.get("weavebendCast001");
    let {actorUtils, genericUtils, itemUtils, tokenUtils} = chrisPremades.utils;
    let {FRIENDLY, HOSTILE} = CONST.TOKEN_DISPOSITIONS;
    if (!activity || !actor || genericUtils.getIdentifier(spell) !== "weavebendCustom" || actor.uuid !== spell.actor?.uuid
        || casting.has(actor.uuid)) return false;
    let available = () => {
        let enemies = (reactor.disposition === FRIENDLY && source?.disposition === HOSTILE)
            || (reactor.disposition === HOSTILE && source?.disposition === FRIENDLY);
        if (!enemies || !reactor.object || !source?.object || reactor.parent.id !== source.parent.id ||
            actorUtils.hasUsedReaction(actor) || MidiQOL.checkIncapacitated(actor, false, false) || !itemUtils.canUse(spell)) return false;
        let distance = tokenUtils.getDistance(reactor.object, source.object);
        if (!withinFeet(distance, 60, reactor.parent) || !tokenUtils.canSee(reactor.object, source.object)) return false;
        if (!activity.requiresSpellSlot) return slotKey === "innate";
        let slot = actor.system.spells?.[slotKey];
        let level = slotKey === "pact" ? Number(slot?.level) : Number(slotKey.match(/^spell([1-9])$/)?.[1]);
        return slot?.value > 0 && level >= spell.system.level;
    };
    if (!available()) return false;
    casting.add(actor.uuid);
    let saved;
    try {
        let hostId = sender.id;
        if (!game.users.get(hostId)?.active || !await confirmGMAction(sender, actor, "Run Weavebend as GM using the selected payment and the caster's Reaction")) return false;
        let approved = hostId === game.user.id ? claimPendingCast(request.id)
            : await requestUser(hostId, "claimWeavebend", request.id);
        if (!approved || game.user.id !== game.users.activeGM?.id || !available()) return false;
        saved = Array.from(game.user.targets, token => token.id);
        let slot = slotKey !== "innate";
        let result = await activity.use({
            spell: slot ? {slot: slotKey} : undefined,
            consume: {spellSlot: slot, resources: true},
            midiOptions: {
                targetsToUse: new Set([reactor.object]),
                workflowOptions: {
                    forceCompletion: true, noProvokeReaction: true, weavebendRequest: {...request, managed: true}
                }
            }
        }, {configure: false});
        return Boolean(result);
    } finally {
        casting.delete(actor.uuid);
        let targets = game.user.targets;
        if (saved && (!targets.size || (targets.size === 1 && targets.has(reactor.object)))) game.user.updateTokenTargets(saved);
    }
}

async function castManagedWeavebend(payload, valid = () => true) {
    let gm = game.users.activeGM;
    let id = payload.request?.id;
    if (!id || !gm?.active || !valid() || pendingCasts.has(id)) return false;
    pendingCasts.set(id, {valid, claimed: false});

    try {
        if (game.user.id === gm.id) return await castOnGM(game.user, payload);
        return await requestUser(gm.id, "castWeavebend", payload);
    } finally {
        pendingCasts.delete(id);
    }
}

registerRequest("castWeavebend", castOnGM);
registerRequest("claimWeavebend", (sender, id) => sender.id === game.users.activeGM?.id && claimPendingCast(id));
Hooks.once("ready", () => {
    let mod = game.modules.get(moduleId);
    mod.api = {...mod.api, castManagedWeavebend};
});

let weaveId = "weavebendCustom";
let weaveEscape = value => foundry.utils.escapeHTML(String(value ?? ""));
function weaveBanner(stage, subtitle, img) {
    return {feature: weaveId, stage, subtitle, img: img ?? "icons/magic/control/energy-stream-link-spiral-teal.webp"};
}
let weaveAutomatic = (incoming, slot) => incoming <= 3 || (slot >= 5 && incoming < slot);
function weaveScripted(entity) {
    let flags = entity?.flags ?? {};
    return !!(flags["chris-premades"]?.embeddedMacros?.length || Object.keys(flags["chris-premades"]?.macros ?? {}).length
        || Object.keys(flags["chris-premades"]?.embeddedActivityMacros ?? {}).length || flags["midi-qol"]?.onUseMacroName
        || flags.itemacro?.macro || flags.dae?.macro || entity?.macroData?.command);
}
function weaveMode(workflow) {
    let attack = workflow.activity?.attack?.type;
    let ranged = attack?.value === "ranged" && attack?.classification === "spell";
    let templates = workflow.templateUuids?.length > 0;
    let activities = Array.from(workflow.item.system.activities);
    let potential = ranged || templates || !!workflow.activity.target?.template?.type
        || activities.some(a => a.attack?.type?.value === "ranged" && a.attack?.type?.classification === "spell");
    if (!potential) return null;
    let scripted = weaveScripted(workflow.item) || weaveScripted(workflow.activity)
        || !!workflow.otherActivity || workflow.activity.type === "summon"
        || workflow.item.effects.some(e => weaveScripted(e) || e.changes.some(c => /macro|OverTime|ActivityOverTime/i.test(c.key)))
        || ["always", "true"].includes(String(workflow.activity.attackRollPerTarget))
        || !!workflow.activity.midiProperties?.triggeredActivityId && workflow.activity.midiProperties.triggeredActivityId !== "none";
    if (scripted || (templates && ranged) || (templates && workflow.templateUuids.length !== 1)) return "manual";
    if (templates) return "area";
    if (ranged && workflow.targets.size) return "attack";
    return "manual";
}
function weaveIsEnemy(reactor, source) {
    let {FRIENDLY, HOSTILE} = CONST.TOKEN_DISPOSITIONS;
    return (reactor?.disposition === FRIENDLY && source?.disposition === HOSTILE)
        || (reactor?.disposition === HOSTILE && source?.disposition === FRIENDLY);
}
function weaveCanReact(token, spell, source) {
    if (!token?.actor || !source?.actor || token.actor.uuid === source.actor.uuid) return false;
    if (!weaveIsEnemy(token.document, source.document)) return false;
    if (MidiQOL.checkIncapacitated(token.actor, false, false) || chrisPremades.utils.actorUtils.hasUsedReaction(token.actor) || !chrisPremades.utils.itemUtils.canUse(spell)) return false;
    if (!withinFeet(chrisPremades.utils.tokenUtils.getDistance(token, source), 60, source.document.parent) || !chrisPremades.utils.tokenUtils.canSee(token, source)) return false;
    if (token.actor.type === "character" && CONFIG.DND5E.spellcasting[spell.system.method]?.prepares && spell.system.prepared === 0) return false;
    if (spell.system.method === "spell" && !Object.entries(token.actor.system.spells ?? {}).some(([key, slot]) => {
        let level = key === "pact" ? Number(slot.level) : Number(key.replace("spell", ""));
        return level >= 4 && slot.value > 0;
    })) return false;
    return true;
}
async function weaveGM(workflow, title, body) {
    let prompts = game.modules.get("motos-meticulous-machinations")?.api?.prompts;
    let gm = game.users.activeGM;
    if (!prompts || !gm?.active) return ui.notifications.warn("Weavebend needs an active GM to finish resolving the spell.");
    let phase = workflow.currentAction;
    let session = prompts.promptSession(workflow.actor, () => !workflow.aborted && workflow.currentAction === phase);
    session.userId = gm.id;
    return prompts.buttons(session, "Weavebend - " + title, body, [["Understood - Resolve the Redirection", "ok"]],
        {reaction: weaveBanner("review", title)});
}
async function weaveAnimation(spell, source, destination) {
    if (!chrisPremades.utils.itemUtils.getConfig(spell, "playAnimation")) return;
    let file = String(chrisPremades.utils.itemUtils.getConfig(spell, "redirectAnimation") || "jb2a.energy_strands.range.standard.purple.04").trim();
    try {
        if (file.startsWith("jb2a.") && !Sequencer.Database.entryExists(file)) {
            console.warn("Weavebend animation unavailable:", file);
            return;
        }
        await new Sequence().effect().file(file).atLocation(source).stretchTo(destination).play();
    } catch (error) { console.warn("Weavebend animation", error); }
}


function weaveApi() {
    return game.modules.get(moduleId)?.api;
}

function weaveSlotOptions(spell, actor) {
    let activity = spell.system.activities.get("weavebendCast001");
    if (!activity) return [];
    if (!activity.requiresSpellSlot) return [{key: "innate", label: "Cast Weavebend"}];
    let options = [];
    for (let [key, slot] of Object.entries(actor.system.spells ?? {})) {
        let level = key === "pact" ? Number(slot.level) : Number(key.match(/^spell([1-9])$/)?.[1]);
        if (level >= spell.system.level && slot.value > 0) {
            options.push({key, label: key === "pact" ? "Pact Slot (Level " + level + ")" : "Level " + level + " Slot"});
        }
    }
    return options;
}

async function weaveCompleteManagedReaction(workflow, reactor, spell, request, session, key) {
    let ready = () => session.valid() && weaveCanReact(reactor, spell, workflow.token);
    let slot = weaveSlotOptions(spell, reactor.actor).find(choice => choice.key === key);
    let gm = game.users.activeGM;
    if (!slot || !gm?.active || !ready()) return;

    let result = await weaveApi().castManagedWeavebend({
        spellUuid: spell.uuid, reactorUuid: reactor.document.uuid, slotKey: slot.key, request
    }, ready);
    let receipt = reactor.actor.flags["chris-premades"]?.weavebendReceipts?.[request.id];
    if (receipt) await chrisPremades.utils.genericUtils.update(reactor.actor, {[`flags.chris-premades.weavebendReceipts.-=${request.id}`]: null});
    if (!result || !receipt || !session.valid()) return;
    if (!receipt.success || request.mode === "manual") return receipt;

    if (request.mode === "attack") {
        receipt.replacements = {};
        for (let uuid of request.targets) {
            let original = (await fromUuid(uuid))?.object;
            if (!original || original.document.parent.id !== canvas.scene?.id) return {...receipt, manual: true};
            let replacement = await weavePickReplacement(session, original, spell.img);
            if (!replacement) return {...receipt, manual: true};
            receipt.replacements[uuid] = replacement;
        }
        return receipt;
    }

    let destination = await weavePickDestination(session, request.template, spell.img);
    return destination ? {...receipt, destination} : {...receipt, manual: true};
}

function weaveValidReplacement(original, candidate) {
    if (!candidate?.actor || candidate.document.hidden || candidate.document.uuid === original.document.uuid
        || candidate.document.parent.id !== original.document.parent.id) return false;
    let distance = chrisPremades.utils.tokenUtils.getDistance(original, candidate);
    return withinFeet(distance, 10, original.document.parent);
}

async function weavePickReplacement(session, original, img) {
    let feedback = "";
    while (session.valid()) {
        let candidates = canvas.tokens.placeables.filter(token => weaveValidReplacement(original, token));
        if (!candidates.length) return;
        let picked = await weaveApi().prompts.ask(session, {
            title: "Weavebend - Redirect the Attack",
            reaction: weaveBanner("redirect", "A Different Fate", img),
            content: `<p>Choose another creature within ${feetLabel(10, original.document.parent)} of <strong>${weaveEscape(original.name)}</strong>. Weavebend has been cast. Cancel to let the GM resolve the redirection.${feedback}</p>`,
            inputs: [["radio", candidates.map(token => ({
                label: weaveEscape(token.name), name: token.document.uuid, options: {image: token.document.texture?.src}
            })), {radioName: "replacement", displayAsRows: true}]],
            requiredRadio: {name: "replacement", buttons: ["true"]},
            buttons: "okCancel"
        });
        if (!picked?.buttons) return;
        let selected = candidates.find(token => token.document.uuid === picked.replacement);
        let replacement = selected && (await fromUuid(selected.document.uuid))?.object;
        if (session.valid() && weaveValidReplacement(original, replacement)) return picked.replacement;
        feedback = " That target is no longer available. Choose another.";
    }
}

async function weavePickDestination(session, original, img) {
    let template = original && await fromUuid(original.uuid);
    if (!template || template.parent.id !== canvas.scene?.id) return;
    let valid = () => session.valid() && template.x === original.x && template.y === original.y
        && (Number(template.elevation) || 0) === original.elevation;
    let pending = {...session, valid};
    let scale = template.parent.grid.distance / template.parent.grid.size;
    let unit = lengthUnit(template.parent.grid.units);
    let limit = sceneFeet(template.parent, 10.001);
    let maximum = feetLabel(10, template.parent);
    let feedback = "";
    while (valid()) {
        let point = await weaveApi().prompts.ask(pending, {
            title: "Weavebend - Choose the New Origin",
            reaction: weaveBanner("redirect", "Move the Weave", img),
            content: `<p>Pick a new origin up to ${maximum} away. Size and direction stay the same. Cancel to let the GM resolve the redirection.${feedback}</p>`,
            point: {sceneId: template.parent.id, size: 0.5, drawOutline: true,
                rememberControlled: true, label: "Weavebend - New Origin (" + maximum + " maximum)"}
        });
        if (!point || point.buttons === false || !valid()) return;
        let horizontal = Math.hypot(point.x - original.x, point.y - original.y) * scale;
        if (!(horizontal <= limit)) {
            feedback = " That point was more than " + maximum + " away.";
            continue;
        }
        let elevationFeedback = "";
        while (valid()) {
            let height = await weaveApi().prompts.ask(pending, {
                title: "Weavebend - Area Elevation",
                reaction: weaveBanner("redirect", "Lift or Lower the Threads", img),
                content: `<p>The origin shifted <strong>${horizontal.toFixed(1)} ${unit}</strong> horizontally. Enter the new elevation. The combined shift can be at most ${maximum}.${elevationFeedback}</p>`,
                inputs: [["text", [{name: "elevation", label: "New elevation (" + unit + ")", options: {currentValue: original.elevation}}]]],
                buttons: "okCancel"
            });
            if (!height?.buttons || !valid()) return;
            let elevation = Number(String(height.elevation).replace(",", "."));
            if (height.elevation != null && String(height.elevation).trim() !== "" && Math.hypot(horizontal, elevation - original.elevation) <= limit) {
                return {...point, elevation};
            }
            elevationFeedback = " That elevation would exceed the limit. Choose another or cancel.";
        }
    }
}

async function offerWeavebend({workflow}) {
    if (!weaveApi()?.prompts) return;
    if (workflow.aborted || workflow.workflowOptions?.mmmDualTarget || workflow.weavebendReviewed || !workflow.token || workflow.item.type !== "spell"
        || chrisPremades.utils.genericUtils.getIdentifier(workflow.item) === weaveId || workflow.workflowOptions?.isOverTime
        || (workflow.item.system.method === "spell" && workflow.item.system.level > 0 && workflow.activity.consumption?.spellSlot === false)
        || workflow.options?.["chris-premades"]?.multiWorkflowAttack !== undefined
        || workflow.item.flags["midi-qol"]?.syntheticItem || workflow.activity.midiProperties?.automationOnly) return;
    if (!["vocal", "somatic", "material"].some(component => workflow.item.system.properties.has(component))) return;
    let mode = weaveMode(workflow);
    if (!mode) return;
    workflow.weavebendReviewed = true;
    let sourceLevel = Math.max(0, chrisPremades.utils.workflowUtils.getCastLevel(workflow));
    if (!Number.isFinite(sourceLevel)) return;
    let candidates = [];
    let seen = new Set();
    for (let document of workflow.token.document.parent.tokens) {
        let candidate = document.object;
        if (!candidate?.actor || seen.has(candidate.actor.uuid)) continue;
        let spell = candidate.actor.items.find(item => chrisPremades.utils.genericUtils.getIdentifier(item) === weaveId);
        if (!spell || !weaveCanReact(candidate, spell, workflow.token)) continue;
        seen.add(candidate.actor.uuid);
        candidates.push({token: candidate, spell});
    }
    let phase = workflow.currentAction;
    let source = workflow.token;
    let valid = () => !workflow.aborted && !workflow.weavebendRedirected && workflow.currentAction === phase
        && workflow.token === source && canvas.scene?.id === source.document.parent.id;
    for (let candidate of candidates) {
        if (!valid()) return;
        let {token: reactor, spell} = candidate;
        let session = weaveApi().prompts.promptSession(reactor.actor, valid);
        let choices = weaveSlotOptions(spell, reactor.actor);
        if (!choices.length) continue;
        let selected = await weaveApi().prompts.buttons(session, "Weavebend - Catch the Threads?",
            `<p><strong>${weaveEscape(workflow.token.name)}</strong> is casting <strong>${weaveEscape(workflow.item.name)}</strong>.</p>
            <p>Use your <strong>Reaction</strong> to redirect the casting. Choose how to pay for Weavebend below. A 4th-level Weavebend automatically redirects spells of 3rd level or lower. Higher slots automatically redirect spells below the slot level used; otherwise make a spellcasting ability check against <strong>DC 10 + the incoming spell's level</strong>.</p>
            <p>${mode === "area" ? `Shift the area up to ${feetLabel(10)} in any direction without changing its shape or orientation.` : `Choose a different target within ${feetLabel(10)} of each original target. This applies to all attacks from this casting.`}</p>
            ${mode === "manual" ? "<p><strong>This spell has custom or multiple-stage mechanics.</strong> On success the GM will handle the whole redirection, including every attack or linked area. No custom consequences will be silently moved or duplicated.</p>" : ""}`,
            [...choices.map(({label, key}) => [label, key]), ["Let the Spell Proceed", "decline"]],
            {reaction: weaveBanner("owner", "Catch the Threads?", spell.img)});
        if (!choices.some(choice => choice.key === selected) || !valid() || !weaveCanReact(reactor, spell, workflow.token)) continue;
        let template = mode === "area" ? await fromUuid(workflow.templateUuids[0]) : null;
        if (!valid()) return;
        if (mode === "area" && !template) continue;
        let request = {
            id: foundry.utils.randomID(), mode, sourceLevel, sourceName: workflow.item.name,
            sourceTokenUuid: workflow.token.document.uuid, sourceSpellUuid: workflow.item.uuid,
            targets: Array.from(workflow.targets).map(t => t.document.uuid),
            template: template ? {uuid: template.uuid, x: template.x, y: template.y, elevation: Number(template.elevation) || 0} : null
        };
        let receipt;
        try {
            receipt = await weaveCompleteManagedReaction(workflow, reactor, spell, request, session, selected);
        } catch (error) {
            console.error("Weavebend reaction", error);
            ui.notifications.warn("Weavebend did not return a completed result. Review its cast card; the original spell is unchanged.");
            continue;
        }
        if (!valid()) return;
        if (receipt?.unresolved) {
            await weaveGM(workflow, "Ability Check Still Required", `<p>${weaveEscape(reactor.name)} cast Weavebend, but the spellcasting ability check was not completed.</p><p>Resolve <strong>DC ${10 + sourceLevel}</strong>. Only on success may they redirect all attacks or shift the area. The original workflow has not been changed; resolve this manually before continuing.</p>`);
            return;
        }
        if (!receipt?.success) continue;
        if (mode === "manual" || receipt.manual) {
            await weaveAnimation(spell, reactor, workflow.token);
            await weaveGM(workflow, "Redirect the Entire Casting", `<p><strong>${weaveEscape(reactor.name)}</strong> successfully used Weavebend on <strong>${weaveEscape(request.sourceName)}</strong>. The Reaction has been spent.</p>
                <p>For <strong>every ranged spell attack from this casting</strong>, let the Weavebend caster choose a different target within ${feetLabel(10)} of that attack's original target. Resolve against the new target's defenses. For an area, shift the whole area up to ${feetLabel(10)} while retaining its shape and orientation.</p>
                <p>Coordinate this with the spell's custom dialogs, secondary attacks, regions or summons as they resolve. The automation has <strong>not changed this custom spell's targets or documents</strong>. Closing this dialog resumes its workflow.</p>`);
            workflow.weavebendRedirected = true;
            return;
        }
        try {
            if (mode === "attack") {
                let mapped = [];
                for (let original of workflow.targets) {
                    let replacementUuid = receipt.replacements?.[original.document.uuid];
                    let replacement = replacementUuid ? (await fromUuid(replacementUuid))?.object : null;
                    if (!weaveValidReplacement(original, replacement)) throw new Error("A replacement target is no longer valid.");
                    mapped.push(replacement);
                }
                if (!mapped.length) throw new Error("There are no replacement targets.");
                if (new Set(mapped.map(t => t.document.uuid)).size !== mapped.length) throw new Error("Multiple attacks now share a target; the GM must preserve each separate attack and damage application.");
                if (!valid()) return;
                workflow.setTargets(new Set(mapped));
                await chrisPremades.utils.genericUtils.updateTargets(mapped);
                workflow.hitTargets = new Set();
                workflow.hitTargetsEC = new Set();
                await weaveAnimation(spell, reactor, mapped[0]);
            } else {
                let live = await fromUuid(request.template.uuid);
                if (!live || live.x !== request.template.x || live.y !== request.template.y || (Number(live.elevation) || 0) !== request.template.elevation) throw new Error("The area changed while Weavebend was being resolved.");
                let destination = receipt.destination;
                let unitsPerPixel = live.parent.grid.distance / live.parent.grid.size;
                if (!destination || ![destination.x, destination.y, destination.elevation].every(Number.isFinite)
                    || Math.hypot((destination.x - live.x) * unitsPerPixel, (destination.y - live.y) * unitsPerPixel, destination.elevation - (Number(live.elevation) || 0)) > sceneFeet(live.parent, 10.001)) throw new Error(`The shift exceeds ${feetLabel(10)}.`);
                if (!valid()) return;
                let originalTargets = new Set(workflow.targets);
                await chrisPremades.utils.genericUtils.update(live, destination);
                try {
                    let autoTarget = workflow.activity.midiProperties?.autoTargetAction;
                    if (!autoTarget || autoTarget === "default") autoTarget = MidiQOL.configSettings().autoTarget;
                    if (!autoTarget || autoTarget === "none") autoTarget = "always";
                    workflow.selectAllTemplateTargets({item: workflow.item, actor: workflow.actor, target: workflow.activity.target,
                        midiProperties: {...workflow.activity.midiProperties, autoTargetAction: autoTarget}});
                } catch (error) {
                    await chrisPremades.utils.genericUtils.update(live, {x: request.template.x, y: request.template.y, elevation: request.template.elevation});
                    workflow.setTargets(originalTargets);
                    await chrisPremades.utils.genericUtils.updateTargets(originalTargets);
                    throw error;
                }
                await weaveAnimation(spell, reactor, {x: live.x, y: live.y});
            }
            workflow.weavebendRedirected = true;
            await ChatMessage.implementation.create({speaker: ChatMessage.implementation.getSpeaker({actor: reactor.actor}),
                content: `<p><strong>Weavebend:</strong> ${weaveEscape(request.sourceName)} was redirected ${mode === "area" ? "by shifting its area and recalculating affected targets" : "to the replacement targets before its attacks resolve"}.</p>`});
        } catch (error) {
            console.error("Weavebend redirection", error);
            await weaveGM(workflow, "Successful Weavebend - Manual Completion", `<p>The Reaction succeeded, but its redirection could not be completed automatically: <strong>${weaveEscape(error.message)}</strong>.</p><p>Resolve the new targets for all attacks, or the area shift, manually before continuing.</p>`);
            workflow.weavebendRedirected = true;
        }
        return;
    }
}

async function prepareWeavebend({workflow}) {
    if (workflow.workflowOptions?.weavebendRequest?.managed) return;
    if (chrisPremades.utils.actorUtils.hasUsedReaction(workflow.actor) || MidiQOL.checkIncapacitated(workflow.actor, false, false)) {
        ui.notifications.warn("Weavebend requires an available Reaction and the ability to act.");
        return true;
    }
    if (!game.users.activeGM?.active) {
        ui.notifications.warn("Weavebend requires an active GM for fallback resolution.");
        return true;
    }
    let request = workflow.workflowOptions?.weavebendRequest;
    if (request) {
        let source = (await fromUuid(request.sourceTokenUuid))?.object;
        if (!weaveIsEnemy(workflow.token?.document, source?.document)) {
            ui.notifications.warn("Weavebend requires an enemy spellcaster.");
            return true;
        }
        if (!workflow.token || !source || !withinFeet(chrisPremades.utils.tokenUtils.getDistance(workflow.token, source), 60, source.document.parent) || !chrisPremades.utils.tokenUtils.canSee(workflow.token, source)) {
            ui.notifications.warn(`You must see the spellcaster within ${feetLabel(60)} to use Weavebend.`);
            return true;
        }
        return;
    }
    let prompts = game.modules.get("motos-meticulous-machinations")?.api?.prompts;
    let gm = game.users.activeGM;
    if (!prompts || !gm?.active) return true;
    let phase = workflow.currentAction;
    let valid = () => !workflow.aborted && workflow.currentAction === phase && !chrisPremades.utils.actorUtils.hasUsedReaction(workflow.actor)
        && !MidiQOL.checkIncapacitated(workflow.actor, false, false);
    let proceed = await prompts.buttons(prompts.promptSession(workflow.actor, valid), "Weavebend - Manual Intervention",
        `<p>Confirm you can see the enemy caster within ${feetLabel(60)} and can take your Reaction. The GM will supply the incoming spell level and handle any successful redirection.</p>`,
        [["Continue to Cast", "continue"], ["Cancel", "cancel"]],
        {reaction: weaveBanner("owner", "Manual Intervention", workflow.item.img)});
    if (proceed !== "continue" || !valid()) return true;
    let session = prompts.promptSession(workflow.actor, valid);
    session.userId = gm.id;
    while (valid()) {
        let answer = await prompts.ask(session, {
            title: "Weavebend - Incoming Spell Level",
            reaction: weaveBanner("review", "Read the Threads", workflow.item.img),
            content: "<p>Enter the incoming spell's cast level, from 0 for a cantrip to 9.</p>",
            inputs: [["number", [{name: "level", label: "Incoming spell level", options: {min: 0, max: 9, step: 1, value: 4}}]]],
            buttons: "okCancel"
        });
        if (!answer?.buttons || !valid()) return true;
        let level = Number(answer.level);
        if (answer.level != null && answer.level !== "" && Number.isInteger(level) && level >= 0 && level <= 9) {
            workflow.weavebendManualLevel = level;
            return;
        }
    }
    return true;
}

async function resolveWeavebend({workflow}) {
    if (workflow.aborted || workflow.weavebendResolved) return;
    workflow.weavebendResolved = true;
    let request = workflow.workflowOptions?.weavebendRequest;
    let sourceLevel = request?.sourceLevel ?? workflow.weavebendManualLevel;
    if (!Number.isFinite(sourceLevel)) return;
    let {actorUtils} = chrisPremades.utils;
    if (!workflow.itemUsesReaction && !workflow.workflowOptions?.castUsesReaction && !actorUtils.hasUsedReaction(workflow.actor)) {
        await actorUtils.setReactionUsed(workflow.actor);
    }
    let slot = chrisPremades.utils.workflowUtils.getCastLevel(workflow);
    let success = weaveAutomatic(sourceLevel, slot);
    let total;
    if (!success) {
        let ability = workflow.item.abilityMod;
        let rolls;
        try {
            if (ability) rolls = await workflow.actor.rollAbilityCheck({ability, target: 10 + sourceLevel}, {configure: false}, {create: true, data: {flavor: "Weavebend - Spellcasting Ability Check"}});
        } catch (error) { console.warn("Weavebend ability check", error); }
        total = rolls?.[0]?.total;
        if (!Number.isFinite(total)) {
            if (request) await chrisPremades.utils.genericUtils.update(workflow.actor, {[`flags.chris-premades.weavebendReceipts.${request.id}`]: {success: false, unresolved: true}});
            else await weaveGM(workflow, "Resolve the Missing Ability Check", `<p>${weaveEscape(workflow.actor.name)} cast Weavebend, but the required check did not return a result.</p><p>Resolve a spellcasting ability check against <strong>DC ${10 + sourceLevel}</strong>. <strong>Redirection is not established until that check succeeds.</strong> Handle its outcome and redirection manually.</p>`);
            return;
        }
        success = total >= 10 + sourceLevel;
    }
    await ChatMessage.implementation.create({speaker: ChatMessage.implementation.getSpeaker({actor: workflow.actor, token: workflow.token}),
        content: `<p><strong>Weavebend:</strong> ${success ? "Success" : "Failure"}. ${total === undefined ? `The ${slot}th-level slot redirects this level-${sourceLevel} spell automatically.` : `Spellcasting ability check: <strong>${total}</strong> (modifiers included) against <strong>DC ${10 + sourceLevel}</strong>.`} ${success ? "Resolve the redirection." : "The incoming spell proceeds unchanged."}</p>`});
    if (!request) {
        if (success) await weaveGM(workflow, "Manual Redirection", `<p>Weavebend succeeded. Redirect <strong>all ranged spell attacks from this casting</strong>, choosing a different target within ${feetLabel(10)} of each original target, or shift the spell's area up to ${feetLabel(10)} without changing its shape or orientation.</p>`);
        return;
    }
    await chrisPremades.utils.genericUtils.update(workflow.actor, {["flags.chris-premades.weavebendReceipts." + request.id]: {success}});
}

registerItemMacros({
    identifier: "mmmWeavebend", name: "Weavebend",
    midi: {
        actor: [{pass: "scenePreambleComplete", priority: 25, macro: offerWeavebend}],
        item: [{pass: "preItemRoll", priority: 25, macro: prepareWeavebend},
            {pass: "rollFinished", priority: 25, macro: resolveWeavebend}]
    }
});
