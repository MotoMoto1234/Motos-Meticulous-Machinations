import {registerItemMacros} from "../items/shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";
import {claim, remove, update} from "../lib/utilities/effect.mjs?mmm=809d70322e7e450942f5";
import {afterSlickFloor} from "./hide-in-plain-sight.mjs?mmm=809d70322e7e450942f5";

let moduleId = "motos-meticulous-machinations";
let cpr = "chris-premades";
let queues = new WeakMap();

async function slickSave(activity, token, dc) {
    let settings = MidiQOL.configSettings();
    if (settings.autoCheckSaves === "none") {
        let userId = chrisPremades.utils.socketUtils.firstOwner(token.actor, true);
        if (!userId) return;
        let blind = settings.rollSavesBlind?.some(entry => entry === "all" || entry === "dex");
        let [roll] = await MidiQOL.socket().executeAsUser("rollAbility", userId, {
            saveDetails: {actorUuid: token.actor.uuid, rollType: "save", rollAbilities: ["dex"], rollDC: dc, saveItemUuid: activity.item.uuid},
            displayOptions: {chatMessage: true, rollMode: blind ? "blindroll" : "gmroll"}
        }) ?? [];
        if (typeof roll?.isSuccess === "boolean") return !roll.isSuccess;
        if (Number.isFinite(roll?.total)) return roll.total < dc;
        return;
    }
    let save = chrisPremades.utils.activityUtils.duplicateActivity(activity);
    save.updateSource({"save.dc.calculation": "", "save.dc.formula": String(dc)});
    save.prepareData();
    save.prepareFinalData();
    let result = await MidiQOL.completeActivityUse(save, {consume: false, midiOptions: {
        configureDialog: false, ignoreUserTargets: true, targetUuids: [token.document.uuid]
    }}, {configure: false});
    if (!result || result.aborted || !result.saveResults?.some(roll => Number.isFinite(roll?.total))) return;
    if (result.saves?.has(token)) return false;
    if (result.failedSaves?.has(token)) return true;
}

function slickEnemy(source, target) {
    if (!target?.actor || target.actor.uuid === source.actor?.uuid || target.actor.statuses.has("dead")) return false;
    return source.disposition * target.document.disposition < 0;
}

function slickMovementKey(template) {
    let combat = game.combat;
    return combat?.started && (!combat.scene || combat.scene.id === template.parent.id) ? `${combat.id}/${combat.round}/${combat.turn}`
        : String(game.time.worldTime);
}

async function slickTargets(template, candidates, turn) {
    if (!queues.has(template)) queues.set(template, new foundry.utils.Semaphore());
    await queues.get(template).add(async () => {
        let state = template.flags[moduleId]?.slickFloor;
        if (!state || !template.parent.templates.has(template.id)) return;
        let item = await fromUuid(state.itemUuid);
        let source = template.parent.tokens.get(state.sourceTokenId);
        if (!source || !item) return;
        let activity = chrisPremades.utils.activityUtils.getActivityByIdentifier(item, "slickSave");
        if (!activity) return;
        let entered = state.entered?.turn === turn ? [...state.entered.tokens] : [];
        for (let token of candidates) {
            if (!template.parent.templates.has(template.id)) break;
            if (!slickEnemy(source, token) || token.document.elevation !== template.elevation || entered.includes(token.id)) continue;
            let failure = await slickSave(activity, token, state.dc);
            if (failure === undefined) continue;
            if (turn !== null && template.parent.templates.has(template.id)) {
                entered.push(token.id);
                await update(template, {[`flags.${moduleId}.slickFloor.entered`]: {turn, tokens: entered}});
            }
            if (!failure || token.actor.statuses.has("prone") || chrisPremades.utils.actorUtils.checkTrait(token.actor, "ci", "prone")) continue;
            await chrisPremades.utils.effectUtils.applyConditions(token.actor, ["prone"]);
        }
    });
}

async function slickEntry({entity: template, token}, landing = false) {
    if (landing) {
        let origin = token.document.movement?.origin?.elevation;
        if (origin === undefined || origin === template.elevation) return;
    }
    await slickTargets(template, [token], slickMovementKey(template));
}

async function slickCast({workflow}) {
    let {actor, item, token, template} = workflow;
    if (workflow.aborted || !token || !template?.object || !claim(workflow, "mmmSlickFloor")) return;
    let {activityUtils, effectUtils, templateUtils} = chrisPremades.utils;
    let dc = activityUtils.getActivityByIdentifier(item, "slickSave")?.save.dc.value;
    if (!Number.isFinite(dc)) return;
    let combat = token.document.combatant?.combat;
    let duration = combat?.started
        ? {startRound: combat.round, startTurn: combat.turn, combat: combat.id}
        : {seconds: CONFIG.time.roundTime, startTime: game.time.worldTime};
    let lifetime = await effectUtils.createEffect(actor, {
        name: "Slick Floor", img: item.img, origin: item.uuid, transfer: false, duration,
        flags: {dae: {stackable: "multi", specialDuration: ["turnStart", "combatEnd"]}}
    }, {animate: false});
    if (!lifetime) return;
    try {
        let macros = new Set(template.flags[cpr]?.macros?.template);
        macros.add("mmmSlickFloorTemplate");
        await update(template, {
            "flags.dnd5e.dependentOn": lifetime.uuid,
            [`flags.${cpr}.template.name`]: `Slick Floor ${template.id}`,
            [`flags.${cpr}.macros.template`]: [...macros],
            [`flags.${moduleId}.slickFloor`]: {itemUuid: item.uuid, sourceTokenId: token.id, dc}
        });
    } catch (error) {
        await remove(lifetime);
        throw error;
    }
    await slickTargets(template, templateUtils.getTokensInTemplate(template), null);
    await afterSlickFloor(workflow);
}

async function rechargeSlick({trigger}) {
    let {entity: item, currentRound, previousRound, currentTurn, previousTurn} = trigger;
    if (currentRound < previousRound || (currentRound === previousRound && currentTurn <= previousTurn)) return;
    if (!item.system.uses.spent) return;
    if (game.settings.get("dnd5e", "autoRecharge") !== "no") {
        if (item.actor.type === "npc") return;
        if (item.actor.type === "character" && game.modules.get("the-hurt-locker")?.active) return;
    }
    await item.system.uses.rollRecharge({apply: true}, {configure: false});
}

registerItemMacros({
    identifier: "mmmSlickFloor", name: "Slick Floor",
    midi: {item: [{pass: "rollFinished", activities: ["slickCast"], priority: 50, macro: slickCast}]},
    combat: [{pass: "turnStart", priority: 50, macro: rechargeSlick}]
});

registerItemMacros({
    identifier: "mmmSlickFloorTemplate", name: "Slick Floor Template",
    template: ["enter", "passedThrough", "stay"].map(pass => ({
        pass, priority: 50, macro: ({trigger}) => slickEntry(trigger, pass === "stay")
    }))
});
