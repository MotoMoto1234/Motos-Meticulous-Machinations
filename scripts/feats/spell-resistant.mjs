import {registerSpellResistance} from "../game-mechanics/save-reactions.mjs?mmm=c2c558221e75cd487e16";
import {registerMedkitRule} from "../lib/utilities/medkit.mjs?mmm=c2c558221e75cd487e16";
import {buttons, promptSession} from "../lib/utilities/prompts.mjs?mmm=c2c558221e75cd487e16";
import {canSpend} from "../lib/utilities/spend-permissions.mjs?mmm=c2c558221e75cd487e16";
import {registerRequest, requestUser} from "../lib/utilities/user-requests.mjs?mmm=c2c558221e75cd487e16";

let mod = "motos-meticulous-machinations";
let cpr = "chris-premades";
let identifier = "spellResistant";
let types = new Map([["necrotic", "Necrotic"], ["psychic", "Psychic"], ["radiant", "Radiant"], ["thunder", "Thunder"]]);
let choosing = new WeakSet();
let reviewed = new WeakSet();
let manualWards = new WeakSet();
let spends = new WeakMap();

function isFeat(item) {
    return item?.flags?.[mod]?.spellResistant && item.flags[cpr]?.info?.identifier === identifier;
}

function setting(item, key) {
    return chrisPremades.utils.itemUtils.getConfig(item, key);
}

function banner(item, stage) {
    return {feature: identifier, stage, img: item.img};
}

function effectChanges(item, choice) {
    let changes = [];
    for (let effect of item.effects) {
        let type = effect.flags[mod]?.resilience;
        if (!types.has(type)) continue;
        let disabled = type !== choice;
        if (effect.disabled !== disabled) changes.push({_id: effect.id, disabled});
    }
    return changes;
}

async function syncResilience(item, prompt) {
    let actor = item.actor;
    let current = () => actor.items.get(item.id) === item && isFeat(item) && item.isOwner;
    if (!current()) return;
    let choice = setting(item, "resistance");
    let changes = effectChanges(item, choice);
    if (changes.length) await item.updateEmbeddedDocuments("ActiveEffect", changes);
    if (!prompt || types.has(choice) || choosing.has(item)) return;
    let valid = () => current() && !types.has(setting(item, "resistance"));
    choosing.add(item);
    try {
        let selected = await buttons(promptSession(actor, valid), "Magical Resilience",
            `<p>Choose one resistance for <strong>${foundry.utils.escapeHTML(actor.name)}</strong>. You can change it in the feat’s Medkit.</p>`,
            [...types].map(([key, label]) => [label, key]), {reaction: banner(item, "choose")});
        if (!types.has(selected) || !valid()) return;
        await chrisPremades.utils.itemUtils.setConfig(item, "resistance", selected);
    } finally {
        choosing.delete(item);
    }
}

function synchronize(item, userId, prompt) {
    if (userId !== game.user.id || !item.actor || !isFeat(item)) return;
    return syncResilience(item, prompt).catch(error => {
        console.error("Magical Resilience", error);
        ui.notifications.warn("Check Magical Resilience in the Spell Resistant Medkit.");
    });
}

Hooks.on("createItem", (item, options, userId) => synchronize(item, userId, true));

Hooks.on("updateItem", (item, changes, options, userId) => {
    if (!changes.flags?.[cpr] && !changes.flags?.["==" + cpr] && !changes.effects) return;
    let config = (changes.flags?.[cpr] ?? changes.flags?.["==" + cpr])?.config;
    return synchronize(item, userId, config?.resistance === "choose" || (options.diff === false && options.recursive === false));
});

registerMedkitRule(identifier, [], (item, changes) => {
    let previous = item.flags[cpr].config ?? {};
    let next = changes.flags[cpr];
    next.config ??= {};
    for (let field of next.customConfig ?? []) {
        next.config[field.value] = previous[field.value] ?? next.config[field.value] ?? field.default;
    }
    for (let effect of changes.effects ?? []) {
        let type = effect.flags?.[mod]?.resilience;
        if (types.has(type)) effect.disabled = type !== next.config.resistance;
    }
    for (let entry of changes.system.advancement ?? []) {
        let saved = item.advancement?.byId?.[entry._id];
        if (saved?.value) entry.value = saved.toObject().value;
    }
});

async function commit(sender, {actorUuid, itemId, proof}) {
    let actor = await fromUuid(actorUuid);
    let item = actor?.items?.get(itemId);
    if (!isFeat(item)) return false;
    if (!spends.has(actor)) spends.set(actor, new foundry.utils.Semaphore(1));
    return spends.get(actor).add(async () => {
        if (!await canSpend(sender, actor, identifier, itemId, proof) || actor.items.get(itemId) !== item ||
            !isFeat(item) || !(item.system.uses.value > 0)) return false;
        let spent = item.system.uses.spent + 1;
        await item.update({"system.uses.spent": spent});
        return item.system.uses.spent === spent;
    });
}

registerRequest("spendSpellResistant", (sender, data) => game.user.id === game.users.activeGM?.id && commit(sender, data));

function spend(authorization) {
    let gm = game.users.activeGM;
    if (gm && gm.id !== game.user.id) return requestUser(gm.id, "spendSpellResistant", authorization);
    return commit(game.user, authorization);
}

function viewers(target, mode, rollerId) {
    let gms = game.users.filter(user => user.isGM).map(user => user.id);
    if (target.document.hidden || mode === "blindroll") return gms;
    if (mode === "selfroll") return [rollerId];
    if (mode === "gmroll") return [...new Set([...gms, rollerId])];
}

async function ward(item, target, users) {
    if (!globalThis.Sequence || !setting(item, "playAnimation") || users?.length === 0) return;
    let file = setting(item, "ward")?.trim();
    let sound = setting(item, "sound")?.trim();
    let opacity = Math.clamp(Number(setting(item, "opacity")) / 100, 0, 1);
    let volume = Math.clamp(Number(setting(item, "volume")) / 100, 0, 1);
    let sequence = new Sequence(), play = false;
    if (file && opacity && (!file.startsWith("jb2a.") || Sequencer.Database.entryExists(file))) {
        let effect = sequence.effect().file(file).atLocation(target).scaleToObject(1.7).opacity(opacity).duration(2100).fadeOut(350);
        if (users) effect.forUsers(users);
        play = true;
    }
    if (sound && volume) {
        let audio = sequence.sound().file(sound).volume(volume);
        if (users) audio.forUsers(users);
        play = true;
    }
    if (play) await sequence.play();
}

async function offer({workflow, target, result, details, mode, rollerId, valid, getSave}) {
    let actor = target.actor;
    let item = actor.items.find(isFeat);
    if (!item || reviewed.has(details)) return;
    reviewed.add(details);
    let roll = result[0];
    let pending = () => valid() && details.isMagicSave &&
        result[0] === roll && target.actor === actor && actor.items.get(item.id) === item && isFeat(item) && item.system.uses.value > 0;
    if (!pending() || !await getSave()) return;
    let session = promptSession(actor, pending);
    if (mode === "blindroll" || target.document.hidden) session.userId = game.users.activeGM?.id;
    else if (mode === "selfroll" && rollerId) session.userId = rollerId;
    if (!session.userId) return;
    session.rollMode = mode;
    let authorization = {action: identifier, actorUuid: actor.uuid, itemId: item.id};
    let remaining = item.system.uses.value;
    let name = foundry.utils.escapeHTML(actor.name);
    let answer = await buttons(session, "Magic Resistant",
        `<p><strong>${name}</strong> would fail a saving throw against magic. Spend one use to add <strong>1d6</strong> to the save?</p>
        <p>${remaining} use${remaining === 1 ? "" : "s"} remaining. All uses return after a Long Rest.</p>`,
        [["Add 1d6", "resist"], ["Keep the roll", "decline"]], {reaction: banner(item, "resist"), spend: authorization});
    if (answer !== "resist" || !pending() || !await getSave()) return;
    let bonus = await new Roll("1d6[Magic Resistant]").evaluate();
    let adjusted = MidiQOL.addRollTo(roll, bonus);
    if (!pending() || !await spend(authorization)) return;
    result[0] = adjusted;
    let index = workflow.saveResults?.indexOf(roll) ?? -1;
    if (index >= 0) workflow.saveResults[index] = adjusted;
    let users = viewers(target, mode, rollerId ?? session.userId);
    void ward(item, target, users).catch(error => console.warn("Spell Resistant ward unavailable", error));
    if (users?.length === 0) return;
    let data = {speaker: ChatMessage.implementation.getSpeaker({actor, token: target.document}), flavor: "Magic Resistant"};
    if (users) data.whisper = users;
    let rollMode = mode === "blindroll" || target.document.hidden ? "blindroll" : users ? "gmroll" : "publicroll";
    await bonus.toMessage(data, {rollMode}).catch(error => console.warn("Could not display the Magic Resistant die", error));
}

registerSpellResistance(offer);

Hooks.on("midi-qol.RollComplete", workflow => {
    if (workflow.activity?.id !== "utilitySpeRefeat" || !isFeat(workflow.item) || !workflow.token ||
        workflow.aborted || !workflow.itemUseComplete || manualWards.has(workflow)) return;
    manualWards.add(workflow);
    let card = workflow.chatCard;
    let users = workflow.token.document.hidden || card?.blind ? viewers(workflow.token, "blindroll") :
        card?.whisper?.length ? [...new Set([...card.whisper, game.user.id])] : undefined;
    void ward(workflow.item, workflow.token, users).catch(error => console.warn("Spell Resistant ward unavailable", error));
});
