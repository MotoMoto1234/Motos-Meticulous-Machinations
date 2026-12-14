import {registerItemMacros} from "../../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";
﻿import {buttons, promptSession} from "../../../lib/utilities/prompts.mjs?mmm=24370fded662eafe645f";

let mod = "motos-meticulous-machinations";
let state = item => item?.flags?.[mod]?.unbreakableRecovery;
let rollsSeen = new WeakMap(), expected = new WeakMap(), transactions = new Map();
let socket;

function arm(rolls, {subject, ammoUpdate}) {
    let roll = rolls[0];
    if (!roll || rollsSeen.has(roll) || !ammoUpdate || ammoUpdate.id !== roll.options?.ammunition ||
        !subject?.item?.isOwner || subject.item.inCompendium) return;
    let item = subject.actor?.items.get(ammoUpdate.id);
    if (!state(item) || item.system.quantity <= 0 || ammoUpdate.quantity !== item.system.quantity - 1) return;
    ammoUpdate.destroy = false;
    let shot = {item, quantity:ammoUpdate.quantity, committed:false};
    rollsSeen.set(roll, shot);
    let waiting = expected.get(item) ?? new Map();
    waiting.set(shot.quantity, shot);
    expected.set(item, waiting);
}

function observeDebit(item, changes, options, userId) {
    if (userId !== game.user.id) return;
    let waiting = expected.get(item);
    let quantity = changes.system?.quantity;
    let shot = waiting?.get(quantity);
    if (!shot) return;
    waiting.delete(quantity);
    shot.committed = true;
}

async function offer(rolls) {
    let shot = rollsSeen.get(rolls[0]);
    if (!shot || shot.finished) return;
    shot.finished = true;
    let {item, quantity} = shot;
    let waiting = expected.get(item);
    if (waiting?.get(quantity) === shot) waiting.delete(quantity);
    if (!shot.committed || item.actor?.items.get(item.id) !== item) return;
    let id = foundry.utils.randomID();
    let updated = await item.update({["flags." + mod + ".unbreakableRecovery.shots." + id]:item.uuid});
    if (state(updated)?.shots?.[id] !== item.uuid) throw Error("The fired piece was not recorded on its stack.");
    let name = foundry.utils.escapeHTML(item.name);
    await ChatMessage.create({
        speaker:ChatMessage.getSpeaker({actor:item.actor}),
        whisper:game.users.filter(user => user.isGM || item.actor.testUserPermission(user,"OWNER")).map(user => user.id),
        content:"<p><strong>" + name + "</strong> was fired. When you find it intact, return it to its stack.</p>" +
            '<button type="button" data-mmm-retrieve-ammo>Retrieve ammunition</button>',
        flags:{[mod]:{unbreakableShot:{uuid:item.uuid,id}}}
    });
}

function available(item) {
    return Object.entries(state(item)?.shots ?? {}).filter(([,uuid]) => uuid === item.uuid).map(([id]) => id);
}

async function settle(userId, uuid, ids, lost) {
    let item = await fromUuid(uuid), user = game.users.get(userId);
    if (!state(item) || !user || !item.isOwner || !item.actor?.testUserPermission(user,"OWNER") ||
        item.actor.items.get(item.id) !== item || !Array.isArray(ids)) return 0;
    let host = game.users.activeGM?.id ?? chrisPremades.utils.socketUtils.firstOwner(item.actor,true);
    if (host !== game.user.id) return 0;
    let remaining = available(item).filter(id => ids.includes(id));
    if (!remaining.length) return 0;
    let patch = {};
    if (!lost) patch["system.quantity"] = item.system.quantity + remaining.length;
    for (let id of remaining) patch["flags." + mod + ".unbreakableRecovery.shots.-=" + id] = null;
    return await item.update(patch) ? remaining.length : 0;
}

async function enqueue(userId, uuid, ids, lost) {
    let previous = transactions.get(uuid) ?? Promise.resolve();
    let pending = previous.catch(() => {}).then(() => settle(userId, uuid, ids, lost));
    transactions.set(uuid, pending);
    try { return await pending; }
    finally { if (transactions.get(uuid) === pending) transactions.delete(uuid); }
}

async function claim(item, ids, lost = false) {
    let host = game.users.activeGM?.id ?? chrisPremades.utils.socketUtils.firstOwner(item.actor,true);
    let count = host && host !== game.user.id
        ? await socket.executeAsUser("mmmRetrieveAmmunition", host, item.uuid, ids, lost)
        : await enqueue(game.user.id, item.uuid, ids, lost);
    ui.notifications.info(count ? item.name + (lost ? " marked lost" : " retrieved") + " (" + count + ")." : "Already resolved or unavailable.");
    return count;
}

async function retrieve(workflow) {
    let item = workflow.actor?.items.get(workflow.item?.id);
    if (!state(item) || state(item).activity !== workflow.activity?.id || !item.isOwner) return;
    let ids = available(item);
    if (!ids.length) return ui.notifications.info("This stack has no fired ammunition awaiting retrieval.");
    let choices = [["Retrieve one","one"]];
    if (ids.length > 1) choices.push(["Retrieve all (" + ids.length + ")","all"]);
    choices.push(["Mark one lost","lost"],["Leave for later","later"]);
    let answer = await buttons(promptSession(item.actor), item.name,
        "<p>" + ids.length + " fired and still unaccounted for. Retrieve only ammunition you found intact.</p>", choices);
    if (["one","all","lost"].includes(answer)) return claim(item,answer === "all" ? ids : ids.slice(0,1),answer === "lost");
}

Hooks.on("dnd5e.rollAttack", arm);
Hooks.on("updateItem", observeDebit);
Hooks.on("dnd5e.postRollAttack", rolls => offer(rolls).catch(error => {
    console.error("MMM ammunition recovery", error);
    ui.notifications.error("Could not finish recording the shot. Check the ammunition stack before adjusting it.");
}));
Hooks.on("preUpdateItem", (item, changes, options) => {
    let next = changes.flags?.[mod]?.unbreakableRecovery;
    if (!next || !item.actor || !changes.system || options?.diff !== false || options.recursive !== false ||
        item.flags?.["chris-premades"]?.info?.identifier !== changes.flags?.["chris-premades"]?.info?.identifier) return;
    changes.system.quantity = item.system.quantity;
    if (changes.system.uses) changes.system.uses.spent = item.system.uses.spent;
    next.shots = {...state(item)?.shots};
});
Hooks.on("renderChatMessageHTML", (message, html) => {
    let shot = message.flags?.[mod]?.unbreakableShot;
    if (!shot) return;
    let button = html.querySelector("[data-mmm-retrieve-ammo]");
    if (!button) return;
    let item = fromUuidSync(shot.uuid);
    button.disabled = !item?.isOwner || !available(item).includes(shot.id);
    if (button.disabled) button.textContent = "Unavailable for retrieval";
    button.addEventListener("click", async () => {
        button.disabled = true;
        try { await claim(item,[shot.id]); }
        finally {
            button.disabled = !available(item).includes(shot.id);
            if (button.disabled) button.textContent = "Resolved";
        }
    });
});
Hooks.once("socketlib.ready", () => {
    socket = socketlib.registerModule(mod);
    socket.register("mmmRetrieveAmmunition", function(...args) {return enqueue(this.socketdata?.userId,...args);});
});
registerItemMacros({
    identifier: "mmmUnbreakableAmmunition", name: "Unbreakable Ammunition",
    midi: {item: [{pass: "rollFinished", activities: ["retrieveAmmunition"], priority: 50,
        macro: ({workflow}) => retrieve(workflow)}]}
});
