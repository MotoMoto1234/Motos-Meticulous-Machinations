import {withinFeet, rangeInFeet} from "../lib/utilities/distance.mjs?mmm=24370fded662eafe645f";
import {registerItemMacros} from "../items/shared/register-item-macros.mjs?mmm=24370fded662eafe645f";
import {buttons, promptSession} from "../lib/utilities/prompts.mjs?mmm=24370fded662eafe645f";

let witchBoltScope = "chris-premades";
let witchBoltCastId = "attackWitchBoltI";
let witchBoltDamageId = "addOngoinDamage1";

function witchBoltState(effect) {
    return effect.flags[witchBoltScope]?.witchBoltTether;
}

function witchBoltControllers(actor) {
    return Array.from(actor?.effects ?? []).filter(effect => {
        return !effect.disabled && !effect.isSuppressed && witchBoltState(effect)?.role === "caster";
    });
}

function witchBoltController(item, sourceUuid) {
    return witchBoltControllers(item.actor).find(effect => {
        let state = witchBoltState(effect);
        return state.itemUuid === item.uuid && state.sourceUuid === sourceUuid;
    });
}

function witchBoltCombat(source) {
    let combat = game.combat;
    if (!combat?.started || !combat.turns.some(turn => turn.token?.uuid === source.document.uuid)) return;
    let combatant = combat.combatant;
    if (!combatant) return;
    return {key: [combat.id, combat.round, combatant.id].join(":"), ownTurn: combatant.token?.uuid === source.document.uuid};
}

function witchBoltTurnError(state, combat) {
    if (!combat) return;
    if (!combat.ownTurn || combat.key === state.castTurn) return "Ongoing Damage is available on your subsequent turns.";
    if (combat.key === state.damageTurn) return "You have already used Ongoing Damage this turn.";
}

async function witchBoltCheck(controller, removedUuid) {
    if (!controller || controller.disabled || controller.isSuppressed) return {};
    let state = witchBoltState(controller);
    let concentration = await fromUuid(state.concentrationUuid);
    if (!concentration || concentration.disabled || concentration.isSuppressed) return {};

    let [sourceDoc, targetDoc] = await Promise.all([fromUuid(state.sourceUuid), fromUuid(state.targetUuid)]);
    let reason;
    if (!sourceDoc || !targetDoc || sourceDoc.parent.id !== targetDoc.parent.id
        || [state.sourceUuid, state.targetUuid].includes(removedUuid)) {
        reason = "one of the tethered tokens left the scene";
    } else if (game.time.worldTime >= state.endsAt) {
        reason = "its duration expired";
    } else if (!sourceDoc.object || !targetDoc.object || canvas.scene?.id !== sourceDoc.parent.id) {
        return {};
    } else {
        let {tokenUtils} = chrisPremades.utils;
        let source = sourceDoc.object;
        let target = targetDoc.object;
        let distance = MidiQOL.getDistance(source, target, {includeCover: false});
        if (distance < 0) return {};
        if (!withinFeet(distance, state.range, sourceDoc.parent)) {
            reason = "the target moved out of range";
        } else {
            let options = MidiQOL.configSettings().optionalRules ?? {};
            let totalCover = tokenUtils.checkCover(source, target, {}) >= 999;
            let wallBlocked = (!options.coverCalculation || options.coverCalculation === "none")
                && MidiQOL.getDistance(source, target, {wallsBlock: true}) < 0;
            if (!totalCover && !wallBlocked) return {source, target, state};
            reason = "the target has Total Cover";
        }
    }
    if (await fromUuid(concentration.uuid)) await chrisPremades.utils.genericUtils.remove(concentration);
    return {reason};
}

let witchBoltWallCheck;

function checkWitchBoltWalls(wall) {
    let scene = wall.parent;
    if (!globalThis.chrisPremades?.utils.socketUtils.isTheGM() || scene.id !== canvas.scene?.id) return;
    clearTimeout(witchBoltWallCheck);
    witchBoltWallCheck = setTimeout(async () => {
        if (canvas.scene?.id !== scene.id) return;
        let controllers = new Map();
        for (let token of scene.tokens) {
            for (let effect of witchBoltControllers(token.actor)) {
                if (witchBoltState(effect).sourceUuid === token.uuid) controllers.set(effect.uuid, effect);
            }
        }
        for (let effect of controllers.values()) await witchBoltCheck(effect);
    }, 75);
}

Hooks.on("createWall", checkWitchBoltWalls);
Hooks.on("updateWall", checkWitchBoltWalls);
Hooks.on("updateToken", async (token, changes) => {
    if (changes.elevation === undefined || token.parent.id !== canvas.scene?.id
        || !globalThis.chrisPremades?.utils.socketUtils.isTheGM() || !token.actor) return;
    for (let effect of token.actor.effects) {
        if (effect.disabled || effect.isSuppressed) continue;
        let state = witchBoltState(effect);
        if (!state || (state.sourceUuid !== token.uuid && state.targetUuid !== token.uuid)) continue;
        await witchBoltCheck(await fromUuid(state.controllerUuid));
    }
});

async function witchBoltAnimation(item, source, target, effect) {
    if (source === target || !chrisPremades.utils.itemUtils.getConfig(item, "playAnimation")) return;
    let file = String(chrisPremades.utils.itemUtils.getConfig(item, "tetherAnimation") ?? "").trim();
    let opacity = Number(chrisPremades.utils.itemUtils.getConfig(item, "tetherOpacity") ?? 65);
    if (!file || !Number.isFinite(opacity) || opacity <= 0) return;
    try {
        if (file.startsWith("jb2a.") && !Sequencer.Database.entryExists(file)) {
            ui.notifications.warn("Witch Bolt could not find its tether animation. Check the Medkit animation path.");
            return;
        }
        await new Sequence().effect()
            .name("witchBolt:" + effect.uuid)
            .file(file)
            .attachTo(source, {bindAlpha: true})
            .stretchTo(target, {attachTo: true})
            .opacity(Math.min(opacity, 100) / 100)
            .belowTokens()
            .persist()
            .loopOptions({loops: 0})
            .fadeOut(150)
            .tieToDocuments([effect, source.document, target.document])
            .play();
    } catch (error) {
        console.error("Witch Bolt tether animation", error);
    }
}

async function targetOngoingDamage({activity, token, config, dialog}) {
    if (activity.id !== witchBoltDamageId) return;
    let controller = witchBoltController(activity.item, token?.document.uuid);
    let {source, target, state, reason} = await witchBoltCheck(controller);
    let error = target ? witchBoltTurnError(state, witchBoltCombat(source)) :
        reason ? "The tether ended because " + reason + "." : "There is no active Witch Bolt tether from this token.";
    if (error) {
        ui.notifications.warn("Witch Bolt: " + error);
        return true;
    }
    config.midiOptions ??= {};
    config.midiOptions.targetsToUse = new Set([target]);
    config.midiOptions.workflowOptions ??= {};
    let damageOptions = {targetConfirmation: "none", noProvokeReaction: true, autoRollDamage: "always", fastForwardDamage: true};
    Object.assign(config.midiOptions.workflowOptions, damageOptions);
    if (config.workflow) Object.assign(config.workflow.workflowOptions, damageOptions);
    config.midiOptions.proceedChecks ??= {};
    config.midiOptions.proceedChecks.checkComponents = false;
    config.concentration = {begin: false};
    dialog.configure = false;
}

async function trackTurn({workflow}) {
    if (workflow.aborted) return;
    if (workflow.activity.id === witchBoltCastId && workflow.token) {
        workflow.witchBoltCastTurn = witchBoltCombat(workflow.token)?.key ?? null;
        workflow.witchBoltCastTime = game.time.worldTime;
        return;
    }
    if (workflow.activity.id !== witchBoltDamageId) return;
    let controller = witchBoltController(workflow.item, workflow.token?.document.uuid);
    let {source, target, state} = await witchBoltCheck(controller);
    let combat = source && witchBoltCombat(source);
    if (!target || workflow.targets.size !== 1 || !workflow.targets.has(target) || witchBoltTurnError(state, combat)) {
        workflow.aborted = true;
        return true;
    }
    if (combat) await chrisPremades.utils.genericUtils.update(controller, {"flags.chris-premades.witchBoltTether.damageTurn": combat.key});
}

async function attachTether({workflow}) {
    if (workflow.aborted || workflow.activity.id !== witchBoltCastId || workflow.witchBoltCreated) return;
    let target = workflow.targets.first();
    let source = workflow.token;
    if (!source?.actor || !target?.actor || workflow.targets.size !== 1) return;
    workflow.witchBoltCreated = true;

    let item = workflow.item;
    let concentration = chrisPremades.utils.effectUtils.getConcentrationEffect(workflow.actor, item);
    if (!concentration) {
        ui.notifications.warn("Witch Bolt needs an active Concentrating effect to track Ongoing Damage.");
        return;
    }
    let controllerId = foundry.utils.randomID();
    let startTime = workflow.witchBoltCastTime ?? game.time.worldTime;
    let state = {
        role: "caster",
        itemUuid: item.uuid,
        sourceUuid: source.document.uuid,
        targetUuid: target.document.uuid,
        concentrationUuid: concentration.uuid,
        controllerUuid: workflow.actor.uuid + ".ActiveEffect." + controllerId,
        range: rangeInFeet(workflow.activity.range, 60),
        castTurn: workflow.witchBoltCastTurn ?? null,
        endsAt: startTime + 60
    };
    let duration = {seconds: 60, startTime};
    let controller = await chrisPremades.utils.effectUtils.createEffect(workflow.actor, {
        _id: controllerId,
        name: "Witch Bolt Tether",
        img: item.img,
        description: "",
        duration,
        flags: {[witchBoltScope]: {witchBoltTether: state, macros: {movement: ["mmmWitchBoltTether"], combat: ["mmmWitchBoltTether"]}}}
    }, {concentrationItem: item, keepId: true, animate: false});
    if (!controller || !(await witchBoltCheck(controller)).target) return;

    if (workflow.actor.uuid !== target.actor.uuid) {
        await chrisPremades.utils.effectUtils.createEffect(target.actor, {
            name: "Witch Bolt Target",
            img: item.img,
            description: "",
            duration,
            origin: concentration.uuid,
            flags: {[witchBoltScope]: {
                witchBoltTether: {role: "target", targetUuid: state.targetUuid, controllerUuid: controller.uuid},
                macros: {movement: ["mmmWitchBoltTether"]}
            }}
        }, {parentEntity: controller, animate: false});
    }
    await witchBoltAnimation(item, source, target, controller);
}

async function checkMovement(trigger, witchBoltRemoved) {
    let movedToken = trigger.token;
    if (!movedToken) return;
    let movedUuid = movedToken.document.uuid;
    let relevant = movedToken.actor.effects.filter(effect => {
        let state = witchBoltState(effect);
        return !effect.disabled && !effect.isSuppressed && (state?.sourceUuid === movedUuid || state?.targetUuid === movedUuid);
    });

    for (let uuid of new Set(relevant.map(effect => witchBoltState(effect).controllerUuid))) {
        await witchBoltCheck(await fromUuid(uuid), witchBoltRemoved ? movedUuid : undefined);
    }
}

async function offerSurge({trigger}) {
    let controller = trigger.entity;
    let {source, target, state} = await witchBoltCheck(controller);
    if (!target || source.document.uuid !== trigger.token?.document.uuid) return;
    let combat = witchBoltCombat(source);
    if (!combat?.ownTurn || witchBoltTurnError(state, combat) || state.offerTurn === combat.key) return;
    if (MidiQOL.checkIncapacitated(source.actor, false, false) || MidiQOL.hasUsedBonusAction(source.actor)) return;
    let item = await fromUuid(state.itemUuid);
    let ongoing = item?.system.activities.get(witchBoltDamageId);
    let owner = chrisPremades.utils.socketUtils.firstOwner(source.actor);
    if (!ongoing || !owner?.active || chrisPremades.utils.itemUtils.getConfig(item, "offerOngoingDamage") === false) return;
    await chrisPremades.utils.genericUtils.update(controller, {"flags.chris-premades.witchBoltTether.offerTurn": combat.key});

    async function offerWitchBoltDamage() {
        let targetName = foundry.utils.escapeHTML(target.name);
        let content = `<style>
            .application:has(.witch-bolt-offer) {width:min(440px,calc(100vw - 24px))!important;min-width:0!important}
            .application:has(.witch-bolt-offer) button {height:auto;min-height:38px;white-space:normal}
            .witch-bolt-offer p {margin:0 0 10px}
            .witch-bolt-offer p:last-child {margin-bottom:0}
        </style>
        <section class="witch-bolt-offer" style="padding:16px;border:1px solid #9bafff;border-radius:12px;background:radial-gradient(ellipse at top right,#403780,#1c2346 55%,#121b32);color:#f3f5ff;line-height:1.5;overflow-wrap:anywhere">
            <h2 style="border:0;margin:0 0 10px;color:#d6e5ff"><i class="fa-solid fa-bolt" aria-hidden="true"></i> Send another surge?</h2>
            <p>Use your <strong>Bonus Action</strong> to deal <strong>1d12 Lightning damage</strong> to <strong>${targetName}</strong>.</p>
            <p>If you skip, the tether stays active while you concentrate. You can still use Ongoing Damage from the spell sheet this turn.</p>
        </section>`;
        let valid = () => {
            let current = fromUuidSync(controller.uuid);
            let turn = witchBoltCombat(source);
            return current?.active && turn?.key === combat.key && !witchBoltTurnError(witchBoltState(current), turn)
                && !MidiQOL.checkIncapacitated(source.actor, false, false) && !MidiQOL.hasUsedBonusAction(source.actor);
        };
        let selection = await buttons(promptSession(source.actor, valid), "Witch Bolt", content,
            [["Deal 1d12 Lightning", "surge"], ["Skip This Turn", "skip"]]);
        if (selection !== "surge" || !valid()) return;
        await MidiQOL.completeActivityUse(ongoing.uuid, {midiOptions: {
            asUser: owner.id,
            targetUuids: [state.targetUuid],
            ignoreUserTargets: true,
            workflowOptions: {targetConfirmation: "none", noProvokeReaction: true}
        }}, {configure: false});
    }
    offerWitchBoltDamage().catch(error => console.error("Witch Bolt turn-start offer", error));
}

registerItemMacros({
    identifier: "mmmWitchBolt", name: "Witch Bolt",
    midi: {item: [{pass: "preTargeting", priority: 50, macro: targetOngoingDamage},
        {pass: "preambleComplete", priority: 50, macro: trackTurn},
        {pass: "rollFinished", priority: 50, macro: attachTether}]}
});

registerItemMacros({
    identifier: "mmmWitchBoltTether", name: "Witch Bolt Tether",
    movement: [{pass: "moved", priority: 50, macro: ({trigger}) => checkMovement(trigger, false)},
        {pass: "deleted", priority: 50, macro: ({trigger}) => checkMovement(trigger, true)}],
    combat: [{pass: "turnStart", priority: 50, macro: offerSurge}]
});
