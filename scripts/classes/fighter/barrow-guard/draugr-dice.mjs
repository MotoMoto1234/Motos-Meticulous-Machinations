import {withinFeet} from "../../../lib/utilities/distance.mjs?mmm=24370fded662eafe645f";
import {buttons, promptSession} from "../../../lib/utilities/prompts.mjs?mmm=24370fded662eafe645f";
import {registerRequest, requestUser} from "../../../lib/utilities/user-requests.mjs?mmm=24370fded662eafe645f";
import {confirmGMAction, ownsActor} from "../../../lib/utilities/spend-permissions.mjs?mmm=24370fded662eafe645f";

export let moduleId = "motos-meticulous-machinations";
export let cpr = "chris-premades";
let deathKnight = "barrowGuardDeathKnight";
export let siphoning = "barrowGuardSiphoningSouls";
export let necropolis = "barrowGuardMightOfTheNecropolis";
export let graveLord = "barrowGuardGraveLord";
export let castellan = "barrowGuardTombCastellan";
export let activityIds = {
    summon: "utilityDKDRclNe2", restore: "BarrowRestore001", mount: "BarrowMount00001",
    dismiss: "BarrowDismiss001", soul: "saveDeatKSRclNe1",
    soulSave: "saveBarrGDDclNe0", escape: "BarrowEscape0001"
};
let locks = new Map();

export let utils = () => globalThis.chrisPremades.utils;
export let feature = (actor, id = deathKnight) => actor?.items?.find(item => item.flags[cpr]?.info?.identifier === id);
export let pool = actor => feature(actor)?.system.uses;
export let dc = actor => 8 + actor.system.abilities.con.mod + actor.system.attributes.prof;
export let escape = value => foundry.utils.escapeHTML(String(value));
export let inRange = (a, b, range, wallsBlock = false) => {
    if (!a || !b || a.document.parent !== b.document.parent) return false;
    let distance = MidiQOL.getDistance(a, b, {wallsBlock, includeCover: false});
    return withinFeet(distance, range, a.document.parent);
};
export let canReact = actor => !MidiQOL.hasUsedReaction(actor) && !MidiQOL.checkIncapacitated(actor, false, false);
let activeGM = () => game.users.activeGM;
export let authoritative = () => activeGM()?.id === game.user.id;
export let notify = reason => ui.notifications.warn(reason);

export function draugrDie(actor) {
    let scale = actor.getRollData().scale?.["barrow-guard"]?.["death-knight"];
    let die = String(scale?.die ?? "").replace(/^1d/, "d");
    if (/^d(?:6|8|10|12)$/.test(die)) return "1" + die;
    let level = actor.classes?.fighter?.system?.levels ?? 0;
    return level >= 17 ? "1d12" : level >= 11 ? "1d10" : level >= 5 ? "1d8" : "1d6";
}

export function panel(title, text) {
    return `<section style="padding:14px 16px;border:1px solid #9baa91;border-radius:10px;background:linear-gradient(135deg,#202a27,#281e32);color:#ecf3e6;overflow-wrap:anywhere">
        <h2 style="color:#c8deae;border:0;margin:0 0 8px">${escape(title)}</h2><p style="margin:0">${text}</p></section>`;
}

export function offer(actor, title, text, choices, valid) {
    return buttons(promptSession(actor, valid), title, panel(title, text), choices);
}

export function tell(title, body, token) {
    return ChatMessage.implementation.create({
        speaker: ChatMessage.implementation.getSpeaker({token: token?.document}),
        content: panel(title, body)
    });
}

export async function animate(item, key, target) {
    let config = item?.flags[cpr]?.config;
    let file = config?.[key]?.trim();
    if (!config?.playAnimation || !target || !globalThis.Sequence || !file ||
        (file.startsWith("jb2a.") && !globalThis.Sequencer?.Database?.entryExists(file))) return;
    try {
        await new Sequence().effect().file(file).atLocation(target).scaleToObject(1.4).play();
    } catch (error) {
        console.warn("Machinations could not play a Barrow Guard animation", error);
    }
}

async function commit(sender, actorUuid, operation) {
    let earlier = locks.get(actorUuid) ?? Promise.resolve();
    let task = earlier.catch(() => {}).then(async () => {
        let actor = await fromUuid(actorUuid);
        let item = feature(actor);
        if (!item || !["guard", "shriek", "mortal", "whisper", "summon", "unSummon", "restore", "initiative", "refund", "soul", "dash", "phantom"].includes(operation)) return false;
        if (!ownsActor(sender, actor) && !await confirmGMAction(sender, actor, "Apply the Barrow Guard resource change: " + operation)) return false;
        let {value, spent, max} = item.system.uses;
        let mount = item.system.activities.get(activityIds.summon);
        let reaction = ["guard", "shriek", "mortal"].includes(operation);
        if (reaction && !canReact(actor)) return false;
        if (operation === "shriek" && !feature(actor, castellan)) return false;
        if (operation === "mortal" && !feature(actor, siphoning)) return false;
        if (operation === "whisper" && !feature(actor, siphoning)) return false;
        if (operation === "summon" || operation === "unSummon") {
            let used = mount?.uses.spent ?? 0;
            if (operation === "summon" ? used >= 1 : used < 1) return false;
            await mount.update({"uses.spent": operation === "summon" ? 1 : 0});
            return true;
        }
        if (![value, spent, max].every(Number.isFinite)) return false;
        if (operation === "restore") {
            if (value < 1 || !mount?.uses.spent) return false;
            await item.update({"system.uses.spent": spent + 1, [`system.activities.${mount.id}.uses.spent`]: 0});
            return true;
        }
        let next;
        if (operation === "initiative") {
            if (!feature(actor, necropolis) || value >= 3) return false;
            next = Math.max(0, max - 3);
        } else if (["mortal", "refund"].includes(operation)) {
            if (spent <= 0) return false;
            next = spent - 1;
        } else {
            if (!["soul", "dash", "phantom", "guard", "shriek", "whisper"].includes(operation) || value < 1) return false;
            next = spent + 1;
        }
        await item.update({"system.uses.spent": next});
        if (reaction) {
            try {
                await MidiQOL.setReactionUsed(actor);
            } catch (error) {
                await item.update({"system.uses.spent": spent});
                throw error;
            }
        }
        return true;
    });
    locks.set(actorUuid, task);
    try {
        return await task;
    } finally {
        if (locks.get(actorUuid) === task) locks.delete(actorUuid);
    }
}

export function useResource(actor, operation) {
    let gm = activeGM();
    if (gm && gm.id !== game.user.id) return requestUser(gm.id, "barrowGuard", {actorUuid: actor.uuid, operation});
    return commit(game.user, actor.uuid, operation);
}

export function damage(targets, total, type, item) {
    if (!targets.length || total <= 0) return;
    return MidiQOL.applyTokenDamage([{type, value: total, properties: new Set(["mgc"])}],
        total, new Set(targets), item, new Set(), {forceApply: false});
}

export async function powerSave(item, template, targets, roll, power) {
    let entry = item.system.activities.get(template)?.toObject();
    if (!entry || !targets.length) return;
    let amount = Math.max(0, roll.total + item.actor.system.abilities.con.mod);
    let saveDC = dc(item.actor);
    let settings = MidiQOL.configSettings();
    if (settings.autoCheckSaves === "none") {
        let ability = entry.save.ability[0];
        let blind = settings.rollSavesBlind?.some(key => key === "all" || key === ability);
        let results = {failedSaves: new Set(), saveResults: []};
        for (let target of targets) {
            let userId = utils().socketUtils.firstOwner(target.actor, true) ?? activeGM()?.id;
            if (!userId) continue;
            let [save] = await MidiQOL.socket().executeAsUser("rollAbility", userId, {
                saveDetails: {actorUuid: target.actor.uuid, rollType: "save", rollAbilities: [ability], rollDC: saveDC,
                    isMagicSave: true, isFriendly: false, saveItemUuid: item.uuid},
                displayOptions: {chatMessage: true, fastForward: false, rollMode: blind ? "blindroll" : "gmroll"}
            }) ?? [];
            if (!Number.isFinite(save?.total)) continue;
            results.saveResults.push(save);
            let passed = save.isSuccess ?? save.total >= saveDC;
            if (!passed) results.failedSaves.add(target);
            await damage([target], passed ? Math.floor(amount / 2) : amount, "necrotic", item);
        }
        return results.saveResults.length ? results : undefined;
    }
    entry.save.dc = {calculation: "", formula: String(saveDC)};
    entry.damage.parts[0].custom.formula = String(amount);
    entry.midiProperties.automationOnly = false;
    // Keep the fighter as the save source. Range and sight from the steed are validated before use.
    let synthetic = new CONFIG.Item.documentClass({_id: foundry.utils.randomID(), name: power, type: "feat",
        img: item.img, system: {activities: {[template]: entry}},
        flags: {"midi-qol": {noProvokeReaction: true}}}, {parent: item.actor});
    return MidiQOL.completeActivityUse(synthetic.system.activities.get(template), {
        consume: false, midiOptions: {configureDialog: false, ignoreUserTargets: true,
            targetUuids: targets.map(token => token.document.uuid),
            workflowOptions: {autoRollDamage: "always", autoFastDamage: true, targetConfirmation: "never"}}
    }, {configure: false});
}

registerRequest("barrowGuard", (sender, {actorUuid, operation}) => game.user.id === game.users.activeGM?.id && commit(sender, actorUuid, operation));
