import {defersSaveReactions, knownDC, registerInuredToMagic} from "../../game-mechanics/save-reactions.mjs?mmm=4f20b322f76d35425579";
import {registerItemMacros} from "../../items/shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {buttons, promptSession} from "../../lib/utilities/prompts.mjs?mmm=4f20b322f76d35425579";
import {canSpend} from "../../lib/utilities/spend-permissions.mjs?mmm=4f20b322f76d35425579";
import {registerRequest, requestUser} from "../../lib/utilities/user-requests.mjs?mmm=4f20b322f76d35425579";
import {antimagicShot} from "./gut-shot.mjs?mmm=4f20b322f76d35425579";
import {animate, counterMage} from "./risk.mjs?mmm=4f20b322f76d35425579";

let identifier = "counterMage";
let reviewed = new WeakSet();
let spending = new Set();

function available(actor, item) {
    return item && actor.items.get(item.id) === item && counterMage(actor) === item &&
        !MidiQOL.hasUsedReaction(actor) && !MidiQOL.checkIncapacitated(actor, false, false);
}

async function commit(sender, {actorUuid, itemId, proof}) {
    let actor = await fromUuid(actorUuid);
    let item = actor?.items?.get(itemId);
    if (!available(actor, item) || spending.has(actorUuid)) return false;
    spending.add(actorUuid);
    try {
        if (!await canSpend(sender, actor, identifier, itemId, proof) || !available(actor, item)) return false;
        let used = () => actor.getFlag("midi-qol", "actions")?.reactionsUsed ?? 0;
        let before = used();
        await MidiQOL.setReactionUsed(actor);
        return !["all", "displayOnly", actor.type].includes(MidiQOL.configSettings().enforceReactions) || used() > before;
    } finally {
        spending.delete(actorUuid);
    }
}

registerRequest("spendInured", (sender, data) => game.user.id === game.users.activeGM?.id && commit(sender, data));

async function offer({workflow, target, result, details, mode, rollerId, valid, getSave}) {
    let actor = target.actor;
    let item = counterMage(actor);
    if (!item || reviewed.has(details) || !details.isMagicSave) return;
    reviewed.add(details);
    let roll = result[0];
    let pending = () => valid() && target.actor === actor && result[0] === roll && available(actor, item);
    if (!pending() || !await getSave() || !pending()) return;
    let session = promptSession(actor, pending);
    let gm = game.users.activeGM;
    if (mode === "blindroll" || target.document.hidden) session.userId = gm?.id;
    else if (mode === "selfroll" && rollerId) session.userId = rollerId;
    if (!session.userId) return;
    session.rollMode = mode;
    let spend = {action: identifier, actorUuid: actor.uuid, itemId: item.id};
    let choice = await buttons(session, "Counter-Mage · Inured to Magic",
        `<h3><small>SPELLSLINGER &nbsp; ✦ &nbsp; REACTION</small>Inured to Magic</h3>
        <p><strong>${foundry.utils.escapeHTML(actor.name)}</strong> would fail a saving throw against magic.</p>
        <aside>Spend your <strong>Reaction</strong> to add <strong>1d6</strong> to this save. The bonus could turn the failure into a success.</aside>`,
        [["Roll 1d6 · Reaction", "inured", {image: item.img}], ["Keep the roll", "decline"]],
        {presentation: "counterMage", spend});
    if (choice !== "inured" || !pending() || !await getSave() || !pending()) return;
    let paid = gm && gm.id !== game.user.id ? await requestUser(gm.id, "spendInured", spend) : await commit(game.user, spend);
    if (!paid || !valid() || result[0] !== roll) return;
    let bonus = await new Roll("1d6[Inured to Magic]").evaluate();
    let adjusted = MidiQOL.addRollTo(roll, bonus);
    result[0] = adjusted;
    let index = workflow.saveResults?.indexOf(roll) ?? -1;
    if (index >= 0) workflow.saveResults[index] = adjusted;
    let hidden = target.document.hidden || mode === "blindroll";
    let users = game.users.filter(user => user.isGM).map(user => user.id);
    let roller = rollerId ?? session.userId;
    let whisper = hidden ? users : mode === "selfroll" ? [roller] : mode === "gmroll" ? [...new Set([...users, roller])] : undefined;
    if (!whisper && target.document.uuid) void animate(item, target, target, workflow, "wardAnimation");
    if (!whisper || whisper.length) {
        let speaker = ChatMessage.implementation.getSpeaker({actor, token: target.document.uuid ? target.document : undefined});
        await bonus.toMessage({speaker, flavor: "Inured to Magic", whisper}, {rollMode: hidden ? "blindroll" : mode})
            .catch(error => console.warn("Could not display Inured to Magic", error));
    }
}

async function standalone({trigger: {actor, token, config, message, roll, saveId}}) {
    let options = config.midiOptions;
    if (!options?.isMagicSave || defersSaveReactions(config) || options.simulate || config.simulate ||
        config.workflow?.aborted || !roll.validD20Roll || !knownDC(roll.options.target) ||
        (MidiQOL.checkRule("criticalSaves") && (roll.isCritical || roll.isFumble))) return;
    let failed = () => Number.isFinite(roll.total) && roll.total < Number(roll.options.target);
    if (!failed()) return;
    let mode = roll.options.rollMode ?? message.rollMode ?? game.settings.get("core", "rollMode");
    let blind = MidiQOL.configSettings().rollSavesBlind ?? [];
    if (message.data?.flags?.["midi-qol"]?.obscureRoll || (mode !== "selfroll" &&
        (blind.includes("all") || blind.includes(saveId)))) mode = "blindroll";
    let result = [roll];
    await offer({workflow: config.workflow ?? {}, target: token ?? {actor, document: {}}, result, details: options,
        mode, rollerId: game.user.id, valid: () => !config.workflow?.aborted, getSave: failed});
    return result[0];
}

registerInuredToMagic(offer);
registerItemMacros({identifier, name: "Counter-Mage", version: "1.0",
    save: [{pass: "bonus", priority: 95, macro: standalone}],
    midi: {actor: [{pass: "attackRollComplete", priority: 50, macro: antimagicShot}]}});
