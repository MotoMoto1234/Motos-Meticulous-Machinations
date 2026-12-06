import {registerRequest, requestUser} from "./user-requests.mjs";
import {canSpend} from "./spend-permissions.mjs";
import {buttons, promptSession} from "./prompts.mjs";

const moduleId = "motos-meticulous-machinations";
const cpr = "chris-premades";
const identifier = "mmmIndomitable2024";
const reviewed = "mmmIndomitableReviewed";
const oldGpsId = "7ca704b5-7d13-4240-a4dc-fa908dc7bd10";
const spends = new Map();


const fighterLevel = actor => Number(actor?.classes?.fighter?.system.levels) || 0;
const isFeature = item => item?.flags[cpr]?.info?.identifier === identifier;
const indomitable = actor => actor?.items?.find(isFeature);
const escape = value => foundry.utils.escapeHTML(String(value));

function targetDC(roll, target) {
    const dc = roll.options.target ?? target;
    return dc !== undefined && dc !== null && dc !== "" && Number.isFinite(Number(dc)) && Number(dc) > 0
        ? Number(dc) : undefined;
}

function eligible(roll, dc, {confirmed = false, death = false} = {}) {
    if (!roll?.validD20Roll || !Number.isFinite(roll.total) || roll.options[reviewed] ||
        Number(roll.d20.options.maximum) <= 1) return false;
    if (death || MidiQOL.checkRule("criticalSaves")) {
        if (roll.isCritical) return false;
        if (roll.isFumble) return true;
    }
    return dc === undefined ? confirmed : roll.total < dc;
}

function nativeEligible(messageData) {
    const raw = messageData?.rolls?.[0];
    if (!raw) return true;
    try {
        const roll = typeof raw === "string" ? Roll.fromJSON(raw) : raw instanceof Roll ? raw : Roll.fromData(raw);
        // With a DC, the callback uses Midi's live roll, which can include other bonuses added since this snapshot.
        return !roll.options[reviewed];
    } catch {
        return true;
    }
}

async function commit(sender, {actorUuid, itemId, proof}) {
    const previous = spends.get(actorUuid) ?? Promise.resolve();
    const task = previous.catch(() => {}).then(async () => {
        const actor = await fromUuid(actorUuid);
        const item = actor?.items.get(itemId);
        if (!isFeature(item) || !await canSpend(sender, actor, "indomitable", itemId, proof) || !fighterLevel(actor) || !(item.system.uses.value > 0)) return false;
        await item.update({"system.uses.spent": item.system.uses.spent + 1});
        return true;
    });
    spends.set(actorUuid, task);
    try {
        return await task;
    } finally {
        if (spends.get(actorUuid) === task) spends.delete(actorUuid);
    }
}

function spend(actor, item, proof) {
    const gm = game.users.activeGM;
    if (gm && gm.id !== game.user.id) return requestUser(gm.id, "spendIndomitable", {actorUuid: actor.uuid, itemId: item.id, proof});
    return commit(game.user, {actorUuid: actor.uuid, itemId: item.id, proof});
}

function promptContent(actor, roll, dc, remaining, level, death) {
    const kind = death ? "death save" : "saving throw";
    const outcome = `<strong>${escape(actor.name)}</strong> failed a ${kind}. The total was <strong>${roll.total}</strong>` +
        (dc === undefined ? "." : ` against <strong>DC ${dc}</strong>.`);
    return `<section class="mmm-indomitable">
        <div class="mmm-indomitable-resolve"><i class="fa-solid fa-shield-halved" aria-hidden="true"></i>
            ${remaining} use${remaining === 1 ? "" : "s"} remaining</div>
        <h2>Stand Unbroken</h2><p>${outcome}</p>
        <p>Spend one use to reroll with <strong>+${level}</strong> from your Fighter level. You must keep the new result.</p>
    </section>`;
}

async function offer(item, roll, {target, mode, confirmed, death, workflow} = {}) {
    const actor = item?.actor;
    const level = fighterLevel(actor);
    const dc = roll ? targetDC(roll, target) : undefined;
    if (!actor || !level || workflow?.aborted || !(item.system.uses.value > 0) || !eligible(roll, dc, {confirmed, death})) return roll;
    // Midi and CPR may see the same result in succession. Roll options survive their rehydration and socket handoffs.
    roll.options[reviewed] = true;
    const valid = () => !workflow?.aborted && isFeature(actor.items.get(item.id)) && actor.items.get(item.id).system.uses.value > 0 &&
        (!death || actor.system.attributes.hp.value === 0);
    const rollMode = mode === "blindroll" ? mode : (roll.options.rollMode ?? mode ?? game.settings.get("core", "rollMode"));
    const session = promptSession(actor, valid);
    if (["blindroll", "selfroll"].includes(rollMode) || (rollMode === "gmroll" && game.user.isGM)) {
        const recipient = rollMode === "blindroll" ? game.users.activeGM?.id : game.user.id;
        if (!recipient) return roll;
        session.userId = recipient;
    }
    let authorization = {action: "indomitable", actorUuid: actor.uuid, itemId: item.id};
    const answer = await buttons(session, "Indomitable", promptContent(actor, roll, dc, item.system.uses.value, level, death),
        [[`Reroll with +${level}`, "reroll"], ["Keep the Original", "keep"]],
        {notice: rollMode === "selfroll", spend: authorization});
    if (answer !== "reroll" || !valid()) return roll;

    let result;
    try {
        const reroll = await roll.reroll();
        const bonus = await new Roll(String(level) + "[Indomitable]").evaluate();
        result = MidiQOL.addRollTo(reroll, bonus);
        result.options = {...result.options, [reviewed]: true, mmmIndomitableReroll: true, rollMode};
        if (roll.flags) result.flags = foundry.utils.deepClone(roll.flags);
        if (!valid() || !await spend(actor, item, authorization.proof)) return roll;
    } catch (error) {
        console.warn("Machinations could not apply Indomitable", error);
        return roll;
    }
    try {
        await MidiQOL.displayDSNForRoll?.(result, "save", rollMode);
    } catch (error) {
        console.warn("Machinations could not animate the Indomitable reroll", error);
    }
    return result;
}

async function afterSave(trigger) {
    const {entity, roll, config, options, message} = trigger;
    if (config?.simulate || config?.midiOptions?.simulate || config?.hookNames?.includes("deathSave")) return;
    return offer(entity, roll, {target: options?.targetValue ?? config?.target,
        mode: message?.data?.blind ? "blindroll" : (message?.rollMode ?? options?.rollMode),
        workflow: config?.midiOptions?.workflow});
}

export function offerIndomitableDeathSave(actor, roll, mode) {
    return offer(indomitable(actor), roll, {target: 10, mode, death: true});
}

function nativeReroll({actor, args, workflow}) {
    return offer(indomitable(actor), args?.[0]?.roll, {confirmed: true, workflow});
}

function correctDeathFumble(rolls, outcome) {
    const roll = rolls[0];
    if (!roll?.options.mmmIndomitableReroll || !roll.isFumble || roll.total < (roll.options.target ?? 10)) return;
    // D&D 5e 5.2 checks the total first. An Indomitable bonus cannot turn a natural 1 on a death save into a success.
    const failures = Math.min(3, (outcome.subject.system.attributes.death.failure || 0) + 2);
    outcome.updates = {"system.attributes.death.failure": failures};
    outcome.chatString = failures === 3 ? "DND5E.DeathSaveFailure" : undefined;
}

async function cleanGps(item) {
    if (item?.flags["gambits-premades"]?.gpsUuid === oldGpsId) {
        await item.unsetFlag("gambits-premades", "gpsUuid");
    }
}

registerRequest("spendIndomitable", (sender, data) => game.user.id === game.users.activeGM?.id && commit(sender, data));

Hooks.once("init", () => Hooks.on("dnd5e.rollDeathSave", correctDeathFumble));

Hooks.once("ready", () => {
    const module = game.modules.get(moduleId);
    module.api = {...module.api, indomitable: {afterSave, cleanGps}};
    CONFIG.MachinationsIndomitable = {nativeEligible, nativeReroll};
});
