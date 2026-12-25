import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {registerMedkitRule} from "../../lib/utilities/medkit.mjs?mmm=4f20b322f76d35425579";
import {buttons} from "../../lib/utilities/prompts.mjs?mmm=4f20b322f76d35425579";
import {moduleId} from "../../lib/utilities/item.mjs?mmm=4f20b322f76d35425579";
import {warn} from "../../lib/utilities/activity.mjs?mmm=4f20b322f76d35425579";
import {distanceInFeet} from "../../lib/utilities/token.mjs?mmm=4f20b322f76d35425579";
import {currentClientId, registerRequest, requestUser} from "../../lib/utilities/user-requests.mjs?mmm=4f20b322f76d35425579";

let present = "saveRoakClayUrnI";
let breakSeal = "1429cbd4d6c84ceb";
let plans = new WeakMap();
let approvals = new Map();
let busy = new Set();
let seal = item => item.flags[moduleId]?.sealedSpirit;
let isUrn = item => item?.flags?.[moduleId]?.spiritItem === "urn";
let live = t => !!t?.actor && t.parent?.tokens.get(t.id) === t;
let label = t => t.name + " · " + t.id.slice(-4);
let cr = t => Number.isFinite(t.actor.system.details.cr) ? t.actor.system.details.cr : null;

function eligible(bearer, target) {
    if (!live(target) || target.actor.system.details.type?.value !== "undead") return false;
    let scene = bearer.parent;
    let path = scene.grid.measurePath([bearer.getCenterPoint(), target.getCenterPoint()]);
    return distanceInFeet(path.distance, scene) <= 30;
}

function valid(user, {bearer, item, activityId, record}) {
    return game.users.activeGM?.isSelf && user.active && live(bearer) && isUrn(item) &&
        bearer.actor.items.get(item.id) === item && bearer.actor.testUserPermission(user, "OWNER") &&
        item.system.activities.has(activityId) && (activityId === breakSeal
            ? !!record && seal(item) === record
            : activityId === present && !item.system.uses.spent && !seal(item));
}

async function review(user, data, deleting = false) {
    let {itemUuid, tokenUuid, activityId, targetId} = data;
    if (!game.users.activeGM?.isSelf) return;
    let item = await fromUuid(itemUuid, {strict: false});
    let bearer = await fromUuid(tokenUuid, {strict: false});
    if (!isUrn(item) || bearer?.documentName !== "Token") return;
    let plan = {item, bearer, activityId, record: seal(item), userId: user.id};
    let session = {userId: game.user.id, valid: () => valid(user, plan)};
    if (!session.valid()) return;
    let source = foundry.utils.escapeHTML(bearer.name);
    if (activityId === breakSeal) {
        if (deleting && data.record !== plan.record) return;
        if (deleting && user.id === game.user.id) return plan;
        let text = deleting ? " is deleting the sealed urn. Release the spirit beside the bearer and allow deletion?"
            : " is breaking the seal. Release the spirit beside the bearer?";
        let choice = await buttons(session, item.name, source + text, [
            [deleting ? "Release and allow deletion" : "Release spirit", "release"], ["Cancel", "cancel"]
        ]);
        return choice === "release" && session.valid() ? plan : undefined;
    }
    let list = bearer.parent.tokens.filter(t => eligible(bearer, t));
    if (!list.length) return;
    let nominated = list.find(t => t.id === targetId);
    let text = "Choose the spirit " + source + " is presenting the urn to. Confirm it can see or hear the bearer. " +
        "CR 3 or higher succeeds automatically.";
    if (nominated) text += " Selected target: " + foundry.utils.escapeHTML(label(nominated)) + ".";
    let id = await buttons(session, item.name, text, [
        ...list.map(t => [label(t) + " · CR " + (cr(t) ?? "?"), t.id]), ["Approve none", "none"]
    ]);
    plan.target = list.find(t => t.id === id);
    if (!plan.target || !session.valid() || !eligible(bearer, plan.target)) return;
    if (cr(plan.target) === null) {
        let choice = await buttons(session, item.name, "This spirit has no listed CR. Which rule applies?", [
            ["Roll the save", "save"], ["Automatic success", "auto"]
        ]);
        if (!choice) return;
        plan.automatic = choice === "auto";
    }
    return session.valid() && eligible(bearer, plan.target) ? plan : undefined;
}

registerRequest("reviewClayUrn", async (user, data) => {
    let plan = await review(user, data);
    if (!plan) return;
    let key = foundry.utils.randomID();
    plan.timer = setTimeout(() => approvals.delete(key), 600000);
    approvals.set(key, plan);
    return {key, clientId: currentClientId()};
});

async function prepare(workflow, gmId) {
    let bearer = workflow.token?.document;
    if (!gmId || !bearer) return warn("The urn needs a placed bearer and an active GM.");
    let activityId = workflow.activity.id;
    let data = {itemUuid: workflow.item.uuid, tokenUuid: bearer.uuid, activityId};
    if (activityId === present && game.user.targets.size === 1) data.targetId = game.user.targets.first().id;
    let approval = await requestUser(gmId, "reviewClayUrn", data);
    if (!approval || game.users.activeGM?.id !== gmId || workflow.aborted) return warn("The urn was not used.");
    return {...approval, gmId, activityId, bearer};
}

function onRoakesClayUrn({workflow}) {
    if (workflow.aborted) return true;
    if (!plans.has(workflow)) plans.set(workflow, prepare(workflow, game.users.activeGM?.id).catch(error => {
        console.warn("MMM urn review failed", error);
        return warn("The urn could not be approved.");
    }));
    return plans.get(workflow).then(plan => plan === true);
}

async function onRoakesClayUrnEvent({workflow}) {
    let pending = plans.get(workflow);
    plans.delete(workflow);
    if (!pending || workflow.aborted) return;
    let plan = await pending;
    if (plan === true) return;
    try {
        if (game.users.activeGM?.id === plan.gmId && workflow.activity.id === plan.activityId &&
            workflow.token?.document === plan.bearer &&
            await requestUser(plan.gmId, "resolveClayUrn", plan.key, plan.clientId)) return;
    } catch (error) {
        console.warn("MMM urn resolution failed", error);
    }
    warn("The urn action could not be confirmed. Have the GM check the urn before retrying.");
}

registerRequest("resolveClayUrn", async (user, key) => {
    let plan = approvals.get(key);
    if (!plan || plan.userId !== user.id) return false;
    approvals.delete(key);
    clearTimeout(plan.timer);
    return resolveUrn(user, plan);
});

async function resolveUrn(user, plan) {
    if (!valid(user, plan)) return false;
    let key = plan.record ?? plan.item.uuid;
    if (busy.has(key)) return false;
    busy.add(key);
    try {
        return plan.record ? await release(user, plan) : await capture(user, plan);
    } finally {
        busy.delete(key);
    }
}

async function capture(user, plan) {
    let {item, bearer, target} = plan;
    if (!eligible(bearer, target)) return false;
    if (plan.automatic || cr(target) >= 3) {
        await ChatMessage.create({
            content: foundry.utils.escapeHTML(label(target)) + " automatically succeeds against the urn.",
            whisper: game.users.filter(u => u.isGM).map(u => u.id)
        });
        return true;
    }
    let [roll] = await target.actor.rollSavingThrow(
        {ability: "wis", rolls: [{options: {target: 13}}]}, {configure: false}, target.hidden ? {rollMode: "gmroll"} : {}
    ) ?? [];
    if (!Number.isFinite(roll?.total)) return false;
    if (roll.total >= 13) return true;
    if (!valid(user, plan) || !eligible(bearer, target) || cr(target) >= 3) return false;
    let record = await JournalEntry.create({
        name: item.name + " · " + target.name,
        ownership: {default: 0},
        flags: {[moduleId]: {sealedToken: target.toObject()}}
    });
    if (!record) return false;
    try {
        if (!valid(user, plan) || !eligible(bearer, target)) {
            await record.delete();
            return false;
        }
        await item.update({"system.uses.spent": 1, ["flags." + moduleId + ".sealedSpirit"]: record.uuid});
        if (seal(item) !== record.uuid || !item.system.uses.spent) throw new Error("The urn did not seal.");
        await target.delete();
        if (live(target)) throw new Error("The spirit token is still on the scene.");
        return true;
    } catch (error) {
        if (live(target)) {
            if (seal(item) === record.uuid) await item.update({"system.uses.spent": 0, ["flags." + moduleId + ".-=sealedSpirit"]: null});
            await record.delete();
        }
        throw error;
    }
}

async function release(user, plan) {
    let {item, bearer} = plan;
    let record = await fromUuid(plan.record, {strict: false});
    let data = record?.flags?.[moduleId]?.sealedToken;
    if (record?.documentName !== "JournalEntry" || !data || !valid(user, plan)) return false;
    let scene = bearer.parent;
    let token = scene.tokens.find(t => t.flags[moduleId]?.releasedFrom === record.uuid);
    if (!token) {
        let pos = destination(scene, data, bearer.getCenterPoint());
        if (!pos) {
            warn("There is no unoccupied space near the urn. Its spirit remains sealed.");
            return false;
        }
        let copy = foundry.utils.deepClone(data);
        delete copy._id;
        foundry.utils.setProperty(copy, "flags." + moduleId + ".releasedFrom", record.uuid);
        [token] = await scene.createEmbeddedDocuments("Token", [{...copy, ...pos}], {dnd5e: {autoRollNPCHP: "no"}});
    }
    if (!token || !valid(user, plan)) return false;
    await item.update({["flags." + moduleId + ".-=sealedSpirit"]: null});
    if (seal(item)) return false;
    await record.delete();
    return true;
}

registerRequest("releaseDeletedUrn", async (user, data) => {
    let plan = await review(user, {...data, activityId: breakSeal}, true);
    return !!plan && resolveUrn(user, plan);
});

Hooks.once("ready", () => {
    libWrapper.register(moduleId, "CONFIG.Item.documentClass.prototype.deleteDialog", function (wrapped, options = {}, ...args) {
        if (!this.actor || !isUrn(this) || !seal(this)) return wrapped(options, ...args);
        let record = seal(this);
        return wrapped({...options, modal: false, rejectClose: false,
            content: "<p>This urn holds a spirit. Release it beside the bearer and delete the urn?</p>",
            yes: {label: "Release and delete", callback: async () => {
                let gm = game.users.activeGM;
                let tokens = this.actor.getActiveTokens(false, true).filter(t => t.actor === this.actor);
                if (!gm || tokens.length !== 1) {
                    warn("Keep the urn until a GM and one bearer token are available, or use Break Seal first.");
                    return false;
                }
                try {
                    let released = await requestUser(gm.id, "releaseDeletedUrn", {
                        itemUuid: this.uuid, tokenUuid: tokens[0].uuid, record
                    });
                    if (released && this.actor.items.get(this.id) === this && !seal(this)) return this.delete();
                } catch (error) {
                    console.warn("MMM could not confirm the spirit's release", error);
                }
                warn("The urn was kept. Have the GM check the seal before deleting it.");
                return false;
            }}
        }, ...args);
    }, "WRAPPER");
});

function open(scene, t, x, y, z) {
    let {sizeX, sizeY} = scene.grid,
        w = t.width * sizeX,
        h = t.height * sizeY,
        b = scene.dimensions;
    if (x < b.sceneX || y < b.sceneY || x + w > b.sceneX + b.sceneWidth || y + h > b.sceneY + b.sceneHeight)
        return false;
    return !scene.tokens.some(
        (o) =>
            o.elevation === z &&
            x < o.x + o.width * sizeX &&
            x + w > o.x &&
            y < o.y + o.height * sizeY &&
            y + h > o.y
    );
}

function destination(scene, t, origin) {
    let g = scene.grid,
        b = scene.dimensions,
        z = origin.elevation ?? 0;
    let positions = [],
        nearest = Infinity;
    let consider = (p) => {
        let x = Math.round(p.x - (t.width * g.sizeX) / 2),
            y = Math.round(p.y - (t.height * g.sizeY) / 2);
        let d = distanceInFeet(g.measurePath([origin, {...p, elevation: z}]).distance, scene);
        if (!Number.isFinite(d) || d > nearest + 0.001 || !open(scene, t, x, y, z)) return;
        if (d < nearest - 0.001) {
            nearest = d;
            positions = [];
        }
        positions.push({x, y, elevation: z});
    };
    if (g.isGridless) {
        let step = Math.max(g.size / 2, (t.width * g.sizeX) / 2);
        let limit = Math.hypot(b.sceneWidth, b.sceneHeight);
        for (let r = 0; r <= limit; r += step) {
            for (let i = 0; i < 72; i++) {
                let a = (i * Math.PI) / 36;
                consider({x: origin.x + r * Math.cos(a), y: origin.y + r * Math.sin(a)});
            }
            if (positions.length) break;
        }
    } else {
        let box = {x: b.sceneX, y: b.sceneY, width: b.sceneWidth, height: b.sceneHeight};
        let [i0, j0, i1, j1] = g.getOffsetRange(box);
        for (let i = i0; i < i1; i++) for (let j = j0; j < j1; j++) consider(g.getCenterPoint({i, j}));
    }
    return positions.length ? positions[Math.floor(CONFIG.Dice.randomUniform() * positions.length)] : null;
}

registerItemMacros({
    identifier: "mmmUncommonRoakesClayUrn",
    name: "Roake's Clay Urn",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: onRoakesClayUrn},
            {pass: "rollFinished", priority: 50, macro: onRoakesClayUrnEvent}
        ]
    }
});

registerMedkitRule("roakesClayUrn", ["sealedSpirit"]);
