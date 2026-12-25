import {registerItemMacros} from "../items/shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {registerMedkitRule} from "../lib/utilities/medkit.mjs?mmm=4f20b322f76d35425579";
import {attachGrantedItem, moduleId, identifier} from "../lib/utilities/item.mjs?mmm=4f20b322f76d35425579";
import {claim, remove, update} from "../lib/utilities/effect.mjs?mmm=4f20b322f76d35425579";
import {animationSource} from "../lib/utilities/local-media.mjs?mmm=4f20b322f76d35425579";
import {promptSession, ask, buttons} from "../lib/utilities/prompts.mjs?mmm=4f20b322f76d35425579";
import {feetLabel, sceneFeet} from "../lib/utilities/distance.mjs?mmm=4f20b322f76d35425579";
import {warn} from "../lib/utilities/activity.mjs?mmm=4f20b322f76d35425579";
import {registerRequest, requestUser} from "../lib/utilities/user-requests.mjs?mmm=4f20b322f76d35425579";

let cpr = "chris-premades";
let biteId = "massiveGargantuanMimicKeelmawBite";
let swallowId = "massiveGargantuanMimicSwallow";
let grantUuid = "Compendium." + moduleId + ".machinations-granted-items.Item.KeelmawEscapeAct";
let swallowMacro = "mmmMimicSwallow";
let state = effect => effect?.flags?.[moduleId]?.swallowed;
let queues = new WeakMap();
let ticking = new WeakSet();
let inside = 1000;

for (let id of [biteId, swallowId]) registerMedkitRule(id, [], (item, changes) => {
    let old = item.flags[cpr].config ?? {};
    let next = changes.flags[cpr];
    for (let {value} of next.customConfig) next.config[value] = old[value] ?? next.config[value];
});

async function animate(item, target, acid = false) {
    if (!globalThis.Sequence || item.flags.autoanimations?.isEnabled || target.document.hidden) return;
    try {
        let setting = key => chrisPremades.utils.itemUtils.getConfig(item, key);
        let opacity = Math.clamp(Number(setting("opacity")) / 100, 0, 1);
        if (!setting("playAnimation") || !opacity) return;
        let size = Math.max(target.w, target.h) * Math.clamp(Number(setting("size")) || 145, 50, 300) / 100;
        let file = animationSource(setting(acid ? "acidFile" : "mawFile"));
        let sequence = new Sequence({softFail: true});
        let location = {x: target.center.x, y: target.center.y};
        if (file) sequence.effect().file(file).atLocation(location).size(size).opacity(opacity);
        else if (acid) {
            for (let i = 0; i < 9; i++) {
                let x = Math.sin(i * 2.4) * size * 0.32;
                let y = (i % 3) * size * 0.11;
                sequence.effect().atLocation(location).duration(740).fadeIn(120).fadeOut(300).opacity(opacity)
                    .shape("circle", {radius: size * (0.035 + 0.014 * (i % 4)), offset: {x, y},
                        fillColor: 0x71b829, fillAlpha: 0.65, lineColor: 0xdbff85, lineSize: size * 0.012})
                    .animateProperty("spriteContainer", "position.y", {from: 0, to: -size * (0.28 + i * 0.05), duration: 710});
            }
        } else {
            let gulp = identifier(item) === swallowId;
            for (let side of [-1, 1]) {
                let jaw = sequence.effect().atLocation(location).duration(gulp ? 950 : 640).opacity(opacity)
                    .fadeIn(100).fadeOut(230).animateProperty("spriteContainer", "position.y", {
                        from: side * size * 0.53, to: 0, duration: gulp ? 520 : 255, ease: "easeInQuad"
                    });
                let plate = (points, fillColor) => jaw.shape("polygon", {
                    points: points.map(([x, y]) => [x * size, y * size * side]),
                    fillColor, fillAlpha: 1, lineColor: 0x341b22, lineSize: size * 0.015
                });
                plate([[-0.52, 0.04], [-0.31, 0.29], [0, 0.36], [0.31, 0.29], [0.52, 0.04],
                    [0.2, 0.115], [0, 0.13], [-0.2, 0.115]], gulp ? 0x702238 : 0x874235);
                for (let i = -3; i <= 3; i++) {
                    let x = i * 0.134 + side * 0.025;
                    let y = 0.17 - Math.abs(i) * 0.028;
                    plate([[x - 0.058, y], [x + 0.059, y], [x + 0.033, 0.032],
                        [x - 0.04, i % 2 ? -0.095 : -0.03]], 0xffebc1);
                }
            }
        }
        await sequence.play();
    } catch (error) {
        console.warn("Keelmaw animation unavailable", error);
    }
}

function swallowed(doc) {
    return doc?.actor?.effects.find(e => state(e)?.target === doc.uuid);
}

function biteHold(source, target) {
    if (!source || !target?.actor?.system.isCreature || source === target || source.actor.statuses.has("dead") ||
        source.document.parent !== target.document.parent || swallowed(target.document)) return;
    return target.actor.effects.find(effect => {
        let mark = effect.flags[moduleId]?.keelmawBite;
        if (!effect.active || mark?.source !== source.document.uuid || mark.target !== target.document.uuid ||
            identifier(source.actor.items.get(mark.item)) !== biteId || effect.flags[cpr]?.grapple?.tokenId !== source.id) return false;
        let pair = fromUuidSync(effect.flags[cpr].parentEntityUuid);
        return pair?.active && pair.parent === source.actor && pair.flags[cpr]?.grapple?.tokenId === target.id;
    });
}

async function bite({workflow}) {
    let {token, targets, actor} = workflow;
    let item = actor.items.get(workflow.item.id);
    if (!token || !item || workflow.aborted || !workflow.attackRoll || targets.size !== 1 || !claim(workflow, "mmmKeelmawBite")) return;
    let [target] = targets;
    if (MidiQOL.configSettings().autoCheckHit === "none") {
        let answer = await buttons(promptSession(actor, () => !workflow.aborted && !target.destroyed),
            item.name, "<p>Did Keelmaw Bite hit the target?</p>", [["Hit", "hit"], ["Miss", "miss"]]);
        if (answer !== "hit") return;
    } else if (!workflow.hitTargets.has(target) && !workflow.hitTargetsEC?.has(target)) return;
    if (!token.document.hidden && !workflow.chatCard?.blind && !workflow.chatCard?.whisper?.length) void animate(item, target);
    if (!target.actor?.system.isCreature || target.actor === actor || target.actor.statuses.has("dead") ||
        actor.statuses.has("dead") || swallowed(target.document) || biteHold(token, target)) return;
    let {tokenUtils, actorUtils} = chrisPremades.utils;
    if (actorUtils.checkTrait(target.actor, "ci", "grappled")) return;
    let previous = new Set(target.actor.effects.keys());
    await tokenUtils.grappleHelper(token, target, item, {
        noContest: true, ignoreSizeLimit: true, flatDC: actor.system.abilities.str.dc
    });
    let effect = target.actor.effects.find(e => !previous.has(e.id) && identifier(e) === "grappled" &&
        e.flags[cpr].grapple?.tokenId === token.id && e.flags[cpr].parentEntityUuid);
    if (!effect) {
        ui.notifications.warn("Keelmaw Bite could not establish a grapple. Check the CPR Grapple: Escape compendium entry.");
        return;
    }
    await update(effect, {["flags." + moduleId + ".keelmawBite"]: {
        source: token.document.uuid, target: target.document.uuid, item: item.id
    }});
}

function queue(doc, action) {
    if (!queues.has(doc)) queues.set(doc, new foundry.utils.Semaphore());
    return queues.get(doc).add(action);
}

function occupants(source) {
    return dnd5e.registry.dependents.get(source.uuid).filter(effect => state(effect)?.source === source.uuid);
}

function move(doc, position, animate = false) {
    return doc.update(position, {animate, mmmKeelmaw: true, RidingMovement: true, [cpr]: {movement: {ignore: true}}});
}

function follow(source, doc, animate) {
    let center = source.getCenterPoint();
    let pivot = doc.getCenterPoint({x: 0, y: 0});
    return move(doc, {x: Math.round(center.x - pivot.x), y: Math.round(center.y - pivot.y), elevation: inside}, animate);
}

Hooks.on("preMoveToken", (doc, movement, options) => {
    if (doc.elevation === inside && !options?.mmmKeelmaw && swallowed(doc)) return false;
});

Hooks.on("updateToken", (source, changes, options) => {
    if (!game.users.activeGM?.isSelf || options?.mmmKeelmaw ||
        !["x", "y", "width", "height"].some(key => key in changes)) return;
    for (let effect of occupants(source)) {
        let doc = fromUuidSync(state(effect).target);
        if (doc) void queue(doc, async () => {
            if (swallowed(doc) === effect) await follow(source, doc, options?.animate !== false);
        });
    }
});

async function restore({trigger: {entity}}) {
    let data = state(entity);
    let doc = data && fromUuidSync(data.target, {strict: false});
    if (!doc || doc.actor !== entity.parent || doc.elevation !== inside || data.placed) return;
    await queue(doc, async () => {
        if (!swallowed(doc) && doc.elevation === inside) await move(doc, data.original);
    });
}

async function prepareSwallow({workflow}) {
    let [target] = workflow.targets;
    if (workflow.targets.size !== 1 || !biteHold(workflow.token, target))
        return warn("Choose one creature grappled by this mimic’s Keelmaw Bite.");
    if (!game.users.activeGM || !await fromUuid(grantUuid)) return warn("Swallow needs an active GM and Escape the Keelmaw in Machinations Granted Items.");
}

async function swallow({workflow}) {
    let [target] = workflow.targets;
    if (workflow.aborted || workflow.targets.size !== 1 || !workflow.token || !game.users.activeGM ||
        !claim(workflow, swallowMacro)) return;
    let hold = biteHold(workflow.token, target);
    if (!hold) return;
    await requestUser(game.users.activeGM.id, swallowMacro, {
        source: workflow.token.document.uuid, target: target.document.uuid, itemId: workflow.item.id, grapple: hold.id,
        quiet: Boolean(workflow.chatCard?.blind || workflow.chatCard?.whisper?.length)
    });
}

async function detachGrapple(source, doc) {
    let rideable = game.modules.get("Rideable");
    if (!rideable?.active || !doc.flags.Rideable?.GrappledFlag || !source.flags.Rideable?.RidersFlag?.includes(doc.id)) return;
    let {UnMountRequest} = await import(foundry.utils.getRoute("modules/Rideable/scripts/MountingScript.js"));
    await new Promise((resolve, reject) => {
        let hook = Hooks.on("Rideable.UnMount", rider => {
            if (rider.uuid === doc.uuid) finish();
        });
        let timer = setTimeout(() => finish(new Error("Rideable did not release the grapple.")), 4000);
        function finish(error) {
            clearTimeout(timer);
            Hooks.off("Rideable.UnMount", hook);
            if (error) reject(error);
            else resolve();
        }
        try {
            UnMountRequest({pselectedTokenIDs: [doc.id], pSceneID: doc.parent.id, pfromRidden: true});
        } catch (error) {
            finish(error);
        }
    });
}

registerRequest(swallowMacro, async (sender, data) => {
    if (!game.users.activeGM?.isSelf) return;
    let source = fromUuidSync(data.source)?.object;
    let target = fromUuidSync(data.target)?.object;
    let item = source?.actor?.items.get(data.itemId);
    if (!target || !source?.actor?.testUserPermission(sender, "OWNER") || identifier(item) !== swallowId) return;
    await queue(target.document, async () => {
        let grant = (await fromUuid(grantUuid))?.toObject();
        let grapple = biteHold(source, target);
        if (!grant || !grapple || grapple.id !== data.grapple) return;
        let doc = target.document;
        let original = {x: doc.x, y: doc.y, elevation: doc.elevation};
        let dc = source.actor.system.abilities.str.dc;
        let quiet = data.quiet || source.document.hidden || doc.hidden;
        let effect = await chrisPremades.utils.effectUtils.createEffect(target.actor, {
            name: "Swallowed", img: item.img, origin: item.uuid, transfer: false, statuses: ["blinded", "restrained", "coverTotal"],
            description: "<p>Use Escape the Keelmaw to escape. At the end of your turn, take 3d10 acid damage.</p>",
            changes: [{key: "system.attributes.movement.all", mode: 0, value: "0", priority: 100}],
            flags: {
                dnd5e: {dependentOn: source.document.uuid}, dae: {stackable: "multi"},
                [cpr]: {macros: {combat: [swallowMacro], effect: [swallowMacro]}},
                [moduleId]: {swallowed: {source: data.source, target: data.target, original, quiet}}
            }
        }, {animate: false});
        if (!effect) return;
        try {
            delete grant._id;
            grant.system.activities.KeelmawEscape001.save.dc.formula = String(dc);
            let action = await attachGrantedItem(target.actor, grant, effect);
            if (!action || !grapple.active || target.actor.effects.get(grapple.id) !== grapple || source.actor.statuses.has("dead"))
                throw new Error("The grapple changed or the escape action was unavailable.");
            if (!quiet) void animate(item, target);
            await follow(source.document, doc, false);
            if (doc.elevation !== inside) throw new Error("The token could not be moved inside the mimic.");
            await detachGrapple(source.document, doc);
            if (target.actor.effects.has(grapple.id)) await remove(grapple);
            if (doc.elevation !== inside) await follow(source.document, doc, false);
        } catch (error) {
            if (target.actor.effects.has(effect.id)) await remove(effect);
            ui.notifications.warn("Swallow could not finish. Check the grapple and escape action.");
            console.error(error);
            return;
        }
        if (swallowed(doc) !== effect) return;
        for (let binding of target.actor.effects) {
            if (binding.flags[cpr]?.sails?.source === source.document.uuid) await remove(binding);
        }
    });
});

function sourceFor(effect) {
    return fromUuidSync(state(effect).source, {strict: false});
}

function canLeave(effect) {
    let source = sourceFor(effect);
    return state(effect).escaped || !source || source.actor.statuses.has("dead");
}

async function acid(effect, target, dice) {
    let source = sourceFor(effect)?.object;
    if (!source || canLeave(effect) || swallowed(target.document) !== effect) return;
    let {rollUtils, workflowUtils} = chrisPremades.utils;
    let roll = await rollUtils.damageRoll(dice, source.actor, {type: "acid"});
    if (canLeave(effect) || swallowed(target.document) !== effect) return;
    let item = fromUuidSync(effect.origin, {strict: false});
    if (item && !state(effect).quiet && !source.document.hidden) void animate(item, target, true);
    workflowUtils.applyWorkflowDamage(source, roll, "acid", [target], {
        flavor: dice === "6d10" ? "Swallow · Failed escape" : "Swallow · End of turn", sourceItem: item
    });
}

async function digest({trigger}) {
    let {entity: effect, token, previousRound, previousTurn, currentRound, currentTurn} = trigger;
    let combat = game.combat;
    if (!token || !combat?.started || previousRound < 1 || currentRound < previousRound ||
        (currentRound === previousRound && currentTurn <= previousTurn) || swallowed(token.document) !== effect ||
        !effect.active || canLeave(effect) || ticking.has(effect)) return;
    let turn = [combat.id, previousRound, previousTurn].join("/");
    if (state(effect).lastTurn === turn) return;
    ticking.add(effect);
    try {
        await update(effect, {["flags." + moduleId + ".swallowed.lastTurn"]: turn});
        await acid(effect, token, "3d10");
    } finally {
        ticking.delete(effect);
    }
}

function landing(source, doc, point) {
    let scene = doc.parent;
    if (!source || source.parent !== scene || scene !== canvas.scene ||
        !Number.isFinite(point?.x) || !Number.isFinite(point?.y)) return;
    let {width, height} = doc.getSize();
    let {x, y} = doc.getSnappedPosition({x: point.x - width / 2, y: point.y - height / 2});
    let bounds = canvas.dimensions.sceneRect;
    if (!bounds.contains(x, y) || !bounds.contains(x + width - 1, y + height - 1)) return;
    let elevation = source.elevation;
    for (let other of scene.tokens) {
        if (other === doc || other.elevation !== elevation) continue;
        let size = other.getSize();
        if (x < other.x + size.width && x + width > other.x && y < other.y + size.height && y + height > other.y) return;
    }
    let grid = scene.grid;
    let reach = sceneFeet(scene, 5);
    if (grid.isGridless) {
        let hull = source.getSize();
        let dx = Math.max(0, source.x - x - width, x - source.x - hull.width);
        let dy = Math.max(0, source.y - y - height, y - source.y - hull.height);
        if (Math.hypot(dx, dy) > reach * scene.dimensions.distancePixels) return;
    } else {
        let occupied = doc.getOccupiedGridSpaceOffsets({x, y});
        let adjacent = source.getOccupiedGridSpaceOffsets().some(a => occupied.some(b =>
            grid.measurePath([grid.getCenterPoint(a), grid.getCenterPoint(b)]).distance <= reach + 1e-6));
        if (!adjacent) return;
    }
    return {x, y, elevation};
}

registerRequest("mmmKeelmawExit", async (sender, {uuid, point}) => {
    if (!game.users.activeGM?.isSelf) return;
    let effect = fromUuidSync(uuid, {strict: false});
    let data = state(effect);
    if (!data || !effect.parent.testUserPermission(sender, "OWNER")) return;
    let doc = fromUuidSync(data.target);
    if (!doc || doc.actor !== effect.parent) return;
    return queue(doc, async () => {
        if (swallowed(doc) !== effect || !canLeave(effect)) return;
        let position = landing(sourceFor(effect), doc, point);
        if (!position) return false;
        await move(doc, position);
        if (doc.x !== position.x || doc.y !== position.y || doc.elevation !== position.elevation) return false;
        await update(effect, {["flags." + moduleId + ".swallowed.placed"]: true});
        await remove(effect);
        return true;
    });
});

async function place(effect, token) {
    let gm = game.users.activeGM;
    let doc = token.document;
    let scene = doc.parent;
    if (!gm || !sourceFor(effect)) return warn("The GM can remove Swallowed to restore the token’s original position.");
    let session = {userId: gm.id, valid: () => swallowed(doc) === effect && canLeave(effect)};
    let feedback = "";
    while (session.valid()) {
        let point = await ask(session, {
            title: "Escape the Keelmaw", reaction: {feature: "keelmaw", stage: "exit", img: effect.img},
            content: "<p>Place <strong>" + foundry.utils.escapeHTML(token.name) + "</strong> in an unoccupied space within " +
                feetLabel(5, scene) + " of the hull.</p>" + feedback,
            point: {sceneId: scene.id, size: scene.grid.distance, icon: doc.texture.src, label: "Clear of the hull"}
        });
        if (!point) {
            if (session.valid()) warn("Use Escape the Keelmaw again to finish placement without another save.");
            return;
        }
        let moved = await requestUser(gm.id, "mmmKeelmawExit", {uuid: effect.uuid, point});
        if (moved !== false) return;
        feedback = "<p><strong>Choose another space.</strong> That landing is occupied, outside the scene or too far from the hull.</p>";
    }
}

function escapeEffect(token, item) {
    let effect = swallowed(token?.document);
    if (effect && item?.flags[moduleId]?.grantEffect === effect.uuid) return effect;
}

async function chooseSave({activity, token, config}) {
    let effect = escapeEffect(token, activity.item);
    if (!effect || !game.users.activeGM) return warn("Escape the Keelmaw requires the swallowed token and an active GM.");
    if (canLeave(effect)) {
        await place(effect, token);
        return true;
    }
    let source = sourceFor(effect);
    let dc = source.actor.system.abilities.str.dc;
    let valid = () => escapeEffect(token, activity.item) === effect && sourceFor(effect) === source && !token.destroyed;
    let choice = await buttons(promptSession(token.actor, valid), "Escape the Keelmaw",
        "<p>Force the planks apart or slip between the teeth. Make a <strong>DC " + dc +
        "</strong> saving throw. Failure deals <strong>6d10 acid</strong> immediately. You still take <strong>3d10 acid</strong> at the end of your turn if inside.</p>",
        [["Strength", "str"], ["Dexterity", "dex"]], {reaction: {feature: "keelmaw", stage: "save", img: effect.img}});
    if (!valid() || !["str", "dex"].includes(choice)) return true;
    if (canLeave(effect)) {
        await place(effect, token);
        return true;
    }
    if (source.actor.system.abilities.str.dc !== dc || activity.item === token.actor.items.get(activity.item.id))
        return warn("The escape action changed. Reopen it to roll.");
    config.midiOptions.targetsToUse = new Set([token]);
    config.workflow.keelmawSave = {choice, dc};
    let path = "system.activities." + activity.id + ".save.";
    activity.item.updateSource({[path + "ability"]: [choice], [path + "dc.formula"]: String(dc)});
}

function setSave({workflow}) {
    let selection = workflow.keelmawSave;
    if (!selection || !escapeEffect(workflow.token, workflow.item)) {
        workflow.aborted = true;
        return;
    }
    workflow.activity.save.ability = new Set([selection.choice]);
    workflow.activity.save.dc.value = selection.dc;
}

async function resolveSave({workflow}) {
    let {token, item} = workflow;
    let effect = escapeEffect(token, item);
    if (!effect || workflow.aborted || !workflow.keelmawSave || !claim(workflow, "mmmEscapeKeelmaw")) return;
    if (!canLeave(effect)) {
        if (!workflow.tokenSaves?.[token.document.uuid]) {
            ui.notifications.warn("Escape the Keelmaw has no confirmed save result. Resolve the save manually.");
            return;
        }
        if (workflow.saves.has(token)) await update(effect, {["flags." + moduleId + ".swallowed.escaped"]: true});
        else if (workflow.failedSaves.has(token)) return acid(effect, token, "6d10");
        else return;
    }
    await place(effect, token);
}

async function death({trigger}) {
    for (let doc of trigger.actor.getActiveTokens(false, true)) {
        for (let effect of occupants(doc)) {
            if (effect.origin === trigger.entity.uuid)
                await update(effect, {["flags." + moduleId + ".swallowed.escaped"]: true});
        }
    }
}

Hooks.on("deleteToken", async source => {
    if (!game.users.activeGM?.isSelf) return;
    for (let doc of source.parent.tokens) {
        let effect = swallowed(doc);
        if (state(effect)?.source === source.uuid) await remove(effect);
    }
});

registerItemMacros({
    identifier: "mmmKeelmawBite", name: "Keelmaw Bite", version: "1.0",
    midi: {item: [{pass: "rollFinished", activities: ["bite"], priority: 50, macro: bite}]}
});

registerItemMacros({
    identifier: swallowMacro, name: "Swallow", version: "1.1",
    midi: {item: [
        {pass: "preItemRoll", activities: ["swallow"], priority: 20, macro: prepareSwallow},
        {pass: "rollFinished", activities: ["swallow"], priority: 50, macro: swallow}
    ]},
    combat: [{pass: "turnEnd", priority: 50, macro: digest}],
    effect: [{pass: "deleted", priority: 50, macro: restore}],
    death: [{pass: "dead", priority: 50, macro: death}]
});

registerItemMacros({
    identifier: "mmmEscapeKeelmaw", name: "Escape the Keelmaw", version: "1.0",
    midi: {item: [
        {pass: "preTargeting", priority: 20, macro: chooseSave},
        {pass: "preambleComplete", priority: 20, macro: setSave},
        {pass: "rollFinished", priority: 50, macro: resolveSave}
    ]}
});
