import {registerRequest, requestUser} from "../../lib/utilities/user-requests.mjs?mmm=24370fded662eafe645f";
import {canSpend} from "../../lib/utilities/spend-permissions.mjs?mmm=24370fded662eafe645f";
import {buttons, promptSession} from "../../lib/utilities/prompts.mjs?mmm=24370fded662eafe645f";
import {registerItemMacros} from "../../items/shared/register-item-macros.mjs?mmm=24370fded662eafe645f";

let moduleId = "motos-meticulous-machinations";
let cpr = "chris-premades";
let identifier = "mmmIndomitable2024";
let reviewed = "mmmIndomitableReviewed";
let option = "flags.midi-qol.optional.mmmIndomitable";
let oldGpsId = "7ca704b5-7d13-4240-a4dc-fa908dc7bd10";
let spends = new Map();
let guardedDialogs = new WeakSet();

let fighterLevel = actor => Number(actor?.classes?.fighter?.system.levels) || 0;
let isFeature = item => item?.flags[cpr]?.info?.identifier === identifier;
let indomitable = actor => actor?.items?.find(isFeature);
let escape = value => foundry.utils.escapeHTML(String(value));

function targetDC(roll, target) {
    let dc = roll.options.target ?? target;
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

function canChoose(data) {
    let roll = data.currentRoll;
    return fighterLevel(data.actor) && indomitable(data.actor)?.system.uses.value > 0 &&
        eligible(roll, targetDC(roll, data.targetObject.roll.options.target), {confirmed: true});
}

function prepareSaveChoices(wrapped, ...args) {
    let data = this.data;
    if (!data.flagSelector?.startsWith("save.fail.") || !(guardedDialogs.has(this) || data.flags.includes(option))) return wrapped(...args);
    if (data.currentRoll.options.rollMode === "blindroll" && !game.user.isGM) data.content = "Hidden Roll";
    if (!canChoose(data)) data.flags = data.flags.filter(flag => flag !== option);
    if (!guardedDialogs.has(this)) {
        guardedDialogs.add(this);
        let callback = data.callback;
        let pending = false;
        let closed = false;
        data.callback = async (dialog, button) => {
            if (pending || closed || !data.flags.includes(button.key)) return;
            if (button.key === option && !canChoose(data)) return dialog.render({force: true});
            pending = true;
            let close = dialog.close;
            let deferred;
            dialog.close = (...args) => { deferred = args; };
            try {
                await callback(dialog, button);
            } finally {
                dialog.close = close;
                pending = false;
                if (deferred) {
                    closed = true;
                    await dialog.close(...deferred);
                }
            }
        };
    }
    return wrapped(...args);
}

async function commit(sender, {actorUuid, itemId, proof}) {
    let previous = spends.get(actorUuid) ?? Promise.resolve();
    let task = previous.catch(() => {}).then(async () => {
        let actor = await fromUuid(actorUuid);
        let item = actor?.items.get(itemId);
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
    let gm = game.users.activeGM;
    if (gm && gm.id !== game.user.id) return requestUser(gm.id, "spendIndomitable", {actorUuid: actor.uuid, itemId: item.id, proof});
    return commit(game.user, {actorUuid: actor.uuid, itemId: item.id, proof});
}

function promptContent(actor, roll, dc, remaining, level) {
    let outcome = `<strong>${escape(actor.name)}</strong> failed a death save. The total was <strong>${roll.total}</strong>` +
        (dc === undefined ? "." : ` against <strong>DC ${dc}</strong>.`);
    return `<section class="mmm-indomitable">
        <div class="mmm-indomitable-resolve"><i class="fa-solid fa-shield-halved" aria-hidden="true"></i>
            ${remaining} use${remaining === 1 ? "" : "s"} remaining</div>
        <h2>Stand Unbroken</h2><p>${outcome}</p>
        <p>Spend one use to reroll with <strong>+${level}</strong> from your Fighter level. You must keep the new result.</p>
    </section>`;
}

async function rerollWithLevel(roll, level) {
    let reroll = await roll.reroll();
    let bonus = await new Roll(String(level) + "[Indomitable]").evaluate();
    let result = MidiQOL.addRollTo(reroll, bonus);
    result.options = {...result.options, [reviewed]: true};
    if (roll.flags) result.flags = foundry.utils.deepClone(roll.flags);
    return result;
}

async function showReroll(result, mode) {
    try {
        await MidiQOL.displayDSNForRoll?.(result, "save", mode);
    } catch (error) {
        console.warn("Machinations could not animate the Indomitable reroll", error);
    }
}

async function rerollSave({actor, args}) {
    let roll = args[0].roll;
    let result = await rerollWithLevel(roll, fighterLevel(actor));
    await showReroll(result, roll.options.rollMode);
    return result;
}

export async function offerIndomitableDeathSave(actor, roll, mode) {
    let item = indomitable(actor);
    let level = fighterLevel(actor);
    let dc = roll ? targetDC(roll, 10) : undefined;
    if (!item || !level || !(item.system.uses.value > 0) || !eligible(roll, dc, {death: true})) return roll;
    roll.options[reviewed] = true;
    let valid = () => isFeature(actor.items.get(item.id)) && actor.items.get(item.id).system.uses.value > 0 &&
        actor.system.attributes.hp.value === 0;
    let rollMode = mode === "blindroll" ? mode : (roll.options.rollMode ?? mode ?? game.settings.get("core", "rollMode"));
    let session = promptSession(actor, valid);
    session.rollMode = rollMode;
    if (["blindroll", "selfroll"].includes(rollMode) || (rollMode === "gmroll" && game.user.isGM)) {
        let recipient = rollMode === "blindroll" ? game.users.activeGM?.id : game.user.id;
        if (!recipient) return roll;
        session.userId = recipient;
    }
    let authorization = {action: "indomitable", actorUuid: actor.uuid, itemId: item.id};
    let answer = await buttons(session, "Indomitable", promptContent(actor, roll, dc, item.system.uses.value, level),
        [[`Reroll with +${level}`, "reroll"], ["Keep the Original", "keep"]],
        {notice: rollMode === "selfroll", spend: authorization});
    if (answer !== "reroll" || !valid()) return roll;

    let result;
    try {
        result = await rerollWithLevel(roll, level);
        result.options.mmmIndomitableReroll = true;
        result.options.rollMode = rollMode;
        if (!valid() || !await spend(actor, item, authorization.proof)) return roll;
    } catch (error) {
        console.warn("Machinations could not apply Indomitable", error);
        return roll;
    }
    await showReroll(result, rollMode);
    return result;
}

function correctDeathFumble(rolls, outcome) {
    let roll = rolls[0];
    if (!roll?.options.mmmIndomitableReroll || !roll.isFumble || roll.total < (roll.options.target ?? 10)) return;
    // D&D 5e 5.2 checks the total first. An Indomitable bonus cannot turn a natural 1 on a death save into a success.
    let failures = Math.min(3, (outcome.subject.system.attributes.death.failure || 0) + 2);
    outcome.updates = {"system.attributes.death.failure": failures};
    outcome.chatString = failures === 3 ? "DND5E.DeathSaveFailure" : undefined;
}

async function cleanGps({trigger: {entity: item}}) {
    if (item?.flags["gambits-premades"]?.gpsUuid === oldGpsId) {
        await item.unsetFlag("gambits-premades", "gpsUuid");
    }
}

registerRequest("spendIndomitable", (sender, data) => game.user.id === game.users.activeGM?.id && commit(sender, data));
registerItemMacros({identifier, name: "Indomitable", version: "1.1",
    item: [{pass: "itemMedkit", priority: 50, macro: cleanGps}]});

Hooks.once("init", () => Hooks.on("dnd5e.rollDeathSave", correctDeathFumble));

Hooks.once("ready", () => {
    CONFIG.MachinationsIndomitable = {rerollSave};
    if (globalThis.libWrapper && MidiQOL.apps?.RollModifyDialog)
        libWrapper.register(moduleId, "MidiQOL.apps.RollModifyDialog.prototype.render", prepareSaveChoices, "WRAPPER");
});
