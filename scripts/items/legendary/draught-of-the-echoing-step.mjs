import {withinFeet, sceneFeet, lengthUnit, feetLabel} from "../../lib/utilities/distance.mjs?mmm=4f20b322f76d35425579";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {buttons, promptSession} from "../../lib/utilities/prompts.mjs?mmm=4f20b322f76d35425579";
import {moduleId as mod} from "../../lib/utilities/item.mjs?mmm=4f20b322f76d35425579";

let grantUuid = "Compendium." + mod + ".machinations-granted-items.Item.MMMEchoingStep01";
let pending = new Map();
let socket;

function serialized(effectUuid, operation) {
    let previous = pending.get(effectUuid) ?? Promise.resolve();
    let next = previous.catch(() => {}).then(operation);
    pending.set(effectUuid, next);
    return next.finally(() => {
        if (pending.get(effectUuid) === next) pending.delete(effectUuid);
    });
}

function echoes(effect) {
    return game.scenes.contents.flatMap(scene => scene.tokens.filter(token => token.flags[mod]?.echoController === effect.uuid))
        .sort((a, b) => a.flags[mod].echoOrder - b.flags[mod].echoOrder);
}

function choices(effect, token, nearby) {
    return echoes(effect).filter(echo => {
        if (echo.parent !== token.document.parent || !echo.object) return false;
        let distance = MidiQOL.getDistance(token, echo.object);
        return Number.isFinite(distance) && (nearby ? withinFeet(distance, 5) : distance > sceneFeet(token.document.parent, 5) && MidiQOL.canSee(token, echo.object));
    });
}

async function prepare({workflow}) {
    let feed = workflow.activity.id === "EchoStepFeed0000";
    let target = feed ? workflow.targets.first() : workflow.token;
    let distance = feed && target && workflow.token ? chrisPremades.utils.tokenUtils.getDistance(workflow.token, target, {wallsBlock: true}) : 0;
    if (!game.users.activeGM || !target?.actor || (feed && (workflow.targets.size !== 1 || target.actor === workflow.actor || !withinFeet(distance, 5))) || !(await fromUuid(grantUuid))) {
        ui.notifications.warn("Echoing Step needs an active GM, its Granted Items template, and a recipient on the scene within reach.");
        return true;
    }
}

async function place({trigger}) {
    let effect = trigger.entity;
    let doc = trigger.token?.document ?? trigger.token;
    if (!doc && effect.parent.isToken) doc = effect.parent.token;
    if (!doc) {
        let placed = game.scenes.active?.tokens.filter(t => t.actor === effect.parent) ?? [];
        if (placed.length === 1) [doc] = placed;
    }
    if (!doc || doc.flags[mod]?.echoController || doc.actor !== effect.parent) return;
    await serialized(effect.uuid, async () => {
        let placed = echoes(effect);
        if (!effect.parent.effects.has(effect.id) || placed.length >= 3) return;
        let data = doc.toObject();
        delete data._id;
        Object.assign(data, {name: "Echo of " + doc.name, alpha: 0.5, actorLink: false, hidden: false, sort: (doc.sort ?? 0) - 1});
        data.sight.enabled = false;
        data.flags ??= {};
        data.flags[mod] = {...data.flags[mod], echoController: effect.uuid, echoOrder: (placed.at(-1)?.flags[mod].echoOrder ?? 0) + 1};
        (data.flags["midi-qol"] ??= {}).echoOf = effect.parent.uuid;
        let base = game.actors.get(doc.actorId);
        data.delta = {effects: [
            ...(base?.effects ?? []).map(e => ({_id: e.id, _tombstone: true})),
            {name: "Echo", img: effect.img, transfer: false, statuses: ["incapacitated"], changes: [],
                flags: {"chris-premades": {macros: {midi: {actor: ["mmmEchoDecoy"]}}}}}
        ]};
        await doc.parent.createEmbeddedDocuments("Token", [data]);
    });
}

async function end({trigger}) {
    let effect = trigger.entity;
    await serialized(effect.uuid, async () => {
        let placed = echoes(effect);
        let last = placed.pop();
        for (let echo of placed) await echo.delete();
        if (last) await last.update({name: "Lingering echo of " + (trigger.token?.name ?? effect.parent.name),
            ["flags." + mod + ".echoExpires"]: game.time.worldTime + 86400,
            ["flags." + mod + ".-=echoController"]: null, "flags.midi-qol.-=echoOf": null});
    });
}

Hooks.on("updateWorldTime", async time => {
    if (!game.users.activeGM?.isSelf) return;
    for (let scene of game.scenes) {
        let ids = scene.tokens.filter(token => {
            let expires = token.flags[mod]?.echoExpires;
            return expires > 0 && expires <= time;
        }).map(token => token.id);
        if (ids.length) await scene.deleteEmbeddedDocuments("Token", ids);
    }
});

function roundKey(token) {
    let combat = game.combats.find(c => c.started && c.combatants.some(entry => entry.token?.uuid === token.uuid));
    return combat ? combat.id + "." + combat.round : null;
}

function stepItem(effect) {
    return effect.parent.items.find(item => item.flags["chris-premades"]?.info?.identifier === "echoingStepGrant" &&
        effect.flags.dae?.itemsToDelete?.includes(item.uuid));
}

function position(doc) {
    return [doc.x, doc.y, doc.elevation, doc.width, doc.height].join("/");
}

function offeredEchoes(effect, doc, nearby, offer) {
    if (doc.object) return choices(effect, doc.object, nearby).filter(echo => offer.echoes.some(e => e.uuid === echo.uuid));
    if (position(doc) !== offer.position) return [];
    return echoes(effect).filter(echo => echo.parent === doc.parent &&
        offer.echoes.some(e => e.uuid === echo.uuid && e.position === position(echo)));
}

async function resolveEcho(sender, operation, uuid, bearer, attacker, offer) {
    if (!game.users.activeGM?.isSelf) return false;
    return serialized(uuid, async () => {
        let effect = await fromUuid(uuid), token = await fromUuid(bearer), source = await fromUuid(attacker);
        let user = game.users.get(sender);
        if (!effect?.active || !token || effect.parent !== token.actor || !source?.actor || !user ||
            !source.actor.testUserPermission(user, "OWNER") || source.parent !== token.parent ||
            !effect.flags["chris-premades"]?.macros?.effect?.includes("mmmEchoController")) return false;
        if (operation === "intercept") {
            let near = offeredEchoes(effect, token, true, offer);
            if (!near.length) return false;
            let roll = await new Roll(near.length + "d6").evaluate();
            await roll.toMessage({speaker: ChatMessage.getSpeaker({actor: token.actor}), flavor: "Echo interception (3 or higher)"});
            if (!roll.dice[0].results.some(r => r.result >= 3)) return false;
            await near[Math.floor(Math.random() * near.length)].delete();
            return true;
        }
        if (operation !== "step") return false;
        let far = offeredEchoes(effect, token, false, offer), round = roundKey(token);
        let free = !round || effect.flags[mod]?.freeStep !== round;
        let valid = () => effect.active && effect.parent.effects.has(effect.id) && stepItem(effect) && round === roundKey(token) &&
            (free || (!MidiQOL.hasUsedReaction(token.actor) && !MidiQOL.checkIncapacitated(token.actor, false, false)));
        if (!far.length || !valid()) return false;
        let choice = await buttons(promptSession(token.actor, valid), "Echoing Step",
            free ? "An attack hits you. Step to an echo for free and deal 3d8 force to the attacker?" : "Spend your reaction to Step and deal 3d8 force to the attacker?",
            [...far.map((echo, index) => ["Echo " + (index + 1) + " at " + offer.echoes.find(e => e.uuid === echo.uuid)?.distance + " " + lengthUnit(token.parent.grid.units), echo.uuid]), ["Take the hit", "decline"]]);
        let echo = offeredEchoes(effect, token, false, offer).find(e => e.uuid === choice);
        if (!echo || !valid()) return false;
        let moved = await token.move({x: echo.x, y: echo.y, elevation: echo.elevation, action: "displace", forced: true},
            {constrainOptions: {ignoreWalls: true, ignoreCost: true, ignoreTokens: true}, animate: false});
        if (!moved) return false;
        await echo.delete();
        if (free && round) await effect.setFlag(mod, "freeStep", round);
        if (!free) await chrisPremades.utils.actorUtils.setReactionUsed(token.actor);
        return true;
    });
}

Hooks.once("socketlib.ready", () => {
    socket = socketlib.registerModule(mod);
    socket.register("resolveEchoingStep", function(...args) { return resolveEcho(this.socketdata.userId, ...args); });
});

function request(...args) {
    let gm = game.users.activeGM;
    if (!gm) return false;
    return gm.isSelf ? resolveEcho(game.user.id, ...args) : socket.executeAsUser("resolveEchoingStep", gm.id, ...args);
}

let handled = new WeakMap();
function claim(workflow, token) {
    if (workflow.aborted || !workflow.activity?.hasAttack || !(workflow.hitTargets.has(token) || workflow.hitTargetsEC?.has(token))) return false;
    if (!handled.has(workflow)) handled.set(workflow, new Set());
    let targets = handled.get(workflow);
    if (targets.has(token.document.uuid)) return false;
    targets.add(token.document.uuid);
    return true;
}

async function miss(workflow, token) {
    workflow.hitTargets.delete(token);
    workflow.hitTargetsEC?.delete(token);
    let display = workflow.hitDisplayData?.[token.document.uuid];
    if (display) Object.assign(display, {isHit: false, hitClass: "failure", hitStyle: "", hitSymbol: "fa-xmark", hitResultNumeric: "--"});
    await workflow.displayHits(workflow.whisperAttackCard, true);
}

async function struck({trigger, workflow}) {
    let token = trigger.token, effect = trigger.entity;
    if (!workflow.token || !effect.active || !claim(workflow, token)) return;
    function resolve(operation, nearby) {
        let candidates = choices(effect, token, nearby);
        if (!candidates.length) return false;
        let offer = {position: position(token.document), echoes: candidates.map(echo => ({
            uuid: echo.uuid, position: position(echo), distance: MidiQOL.getDistance(token, echo.object)
        }))};
        return request(operation, effect.uuid, token.document.uuid, workflow.token.document.uuid, offer);
    }
    if (await resolve("intercept", true)) {
        await miss(workflow, token);
        return;
    }
    let grant = stepItem(effect);
    if (!grant || workflow.aborted || !(await resolve("step", false))) return;
    await miss(workflow, token);
    await chrisPremades.utils.workflowUtils.syntheticActivityRoll(grant.system.activities.get("EchoStepStep0000"), [workflow.token],
        {options: {workflowOptions: {mmmEchoBurst: true}}});
}

async function destroyDecoy({trigger, workflow}) {
    let token = trigger.token;
    if (!(token.document.flags[mod]?.echoController || token.document.flags[mod]?.echoExpires) || !claim(workflow, token)) return;
    await miss(workflow, token);
    await chrisPremades.utils.genericUtils.remove(token.document);
}

function guardBurst({workflow}) {
    if (workflow.workflowOptions?.mmmEchoBurst) return;
    ui.notifications.info(`When an attack hits you, Echoing Step offers any visible echo more than ${feetLabel(5)} away.`);
    return true;
}

async function favorite({trigger}) {
    if (trigger.entity.flags.dae?.DAECreated && game.modules.get("tidy5e-sheet")?.active)
        await chrisPremades.utils.actorUtils.addFavorites(trigger.actor, [trigger.entity]);
}

registerItemMacros({identifier: "mmmEchoingDraught", name: "Draught of the Echoing Step",
    midi: {item: [{pass: "preItemRoll", priority: 50, macro: prepare}]}});
registerItemMacros({identifier: "mmmEchoController", name: "Echoing Step",
    effect: [{pass: "created", priority: 50, macro: place}, {pass: "deleted", priority: 50, macro: end}],
    combat: [{pass: "turnStart", priority: 50, macro: place}],
    midi: {actor: [{pass: "targetAttackRollComplete", priority: 5, macro: struck}]}});
registerItemMacros({identifier: "mmmEchoDecoy", name: "Echo",
    midi: {actor: [{pass: "targetAttackRollComplete", priority: 5, macro: destroyDecoy}]}});
registerItemMacros({identifier: "mmmEchoStepGrant", name: "Echoing Step",
    item: [{pass: "created", priority: 50, macro: favorite}],
    midi: {item: [{pass: "preItemRoll", priority: 50, macro: guardBurst}]}});
