import {confirmed, realDamage, recordProtection} from "../../uncommon-consumables.mjs";

export function damagedTarget(workflow) {
    let row = workflow.damageItem;
    if (row?.damageSelector !== "combinedDamage") return;
    let target = [...confirmed(workflow)].find(token => token.document.uuid === row.targetUuid);
    if (!target?.actor) return;
    recordProtection(row, target.actor);
    if (realDamage(row)) return target;
}

let pending = new Map();
let shots = new WeakMap();
let beforeApplication = new WeakMap();
let socket;
let option = "mmmAmmunitionDamage";

export function observeDamage(workflow, target, row, resolve) {
    let shot = shots.get(workflow);
    if (!shot) {
        shot = {targets: new Map(), finished: false};
        shots.set(workflow, shot);
    }
    let existing = shot.targets.get(target.actor.uuid);
    if (existing) {
        (row.calcDamageOptions.midi ??= {})[option] = existing.receipt;
        return;
    }
    let id = foundry.utils.randomID();
    let receipt = {id, user: game.user.id};
    (row.calcDamageOptions.midi ??= {})[option] = receipt;
    let entry = {id, receipt, shot, workflow, target, resolve, applied: false};
    shot.targets.set(target.actor.uuid, entry);
    pending.set(id, entry);
}

async function deliver(entry) {
    if (!entry.applied || !entry.shot.finished || !pending.delete(entry.id) || entry.workflow.aborted) return;
    await entry.resolve();
}

export async function finishDamage(workflow) {
    let shot = shots.get(workflow);
    if (!shot) return;
    shot.finished = true;
    for (let entry of shot.targets.values()) await deliver(entry);
}

Hooks.on("preCreateChatMessage", function preserveAmmunitionReceipt(message) {
    let rows = message.flags?.["midi-qol"]?.undoDamage;
    if (!Array.isArray(rows) || !rows.some(row => row.calcDamageOptions?.midi?.[option])) return;
    message.updateSource({"flags.midi-qol.undoDamage": rows.map(row => {
        let receipt = row.calcDamageOptions?.midi?.[option];
        return receipt ? {...row, updateOptions: {...row.updateOptions, [option]: receipt}} : row;
    })});
});

Hooks.on("dnd5e.preApplyDamage", (actor, amount, updates, options) => {
    let receipt = options?.midi?.[option] ?? options?.[option];
    if (!receipt) return;
    let hp = actor.system.attributes.hp;
    if (updates["system.attributes.hp.value"] < hp.value || updates["system.attributes.hp.temp"] < hp.temp)
        beforeApplication.set(options, {actor, value: hp.value, temp: hp.temp, receipt});
});

async function applied(id, actorUuid, userId) {
    let entry = pending.get(id);
    if (!entry || entry.target.actor.uuid !== actorUuid || !entry.target.actor.testUserPermission(game.users.get(userId), "OWNER")) return;
    entry.applied = true;
    await deliver(entry);
}

Hooks.once("socketlib.ready", function registerDamageReceipt() {
    socket = socketlib.registerModule("motos-meticulous-machinations");
    socket.register("mmmAppliedAmmunitionDamage", function (id, actorUuid) {
        return applied(id, actorUuid, this.socketdata.userId);
    });
});

Hooks.on("dnd5e.applyDamage", async (actor, amount, options) => {
    let before = beforeApplication.get(options);
    if (!before || before.actor.uuid !== actor.uuid) return;
    beforeApplication.delete(options);
    let hp = actor.system.attributes.hp;
    if (hp.value >= before.value && hp.temp >= before.temp) return;
    let {id, user} = before.receipt;
    if (user === game.user.id) await applied(id, actor.uuid, game.user.id);
    else if (game.users.get(user)?.active) await socket.executeAsUser("mmmAppliedAmmunitionDamage", user, id, actor.uuid);
});

Hooks.on("deleteChatMessage", message => {
    for (let [id, entry] of pending) {
        if (entry.workflow.itemCardUuid === message.uuid) pending.delete(id);
    }
});
