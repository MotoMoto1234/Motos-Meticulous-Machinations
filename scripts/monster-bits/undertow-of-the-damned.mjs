import {registerItemMacros} from "../items/shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {registerMedkitRule} from "../lib/utilities/medkit.mjs?mmm=4f20b322f76d35425579";
import {animationSource} from "../lib/utilities/local-media.mjs?mmm=4f20b322f76d35425579";
import {sceneFeet} from "../lib/utilities/distance.mjs?mmm=4f20b322f76d35425579";
import {change, claim, state, update} from "../lib/utilities/effect.mjs?mmm=4f20b322f76d35425579";
import {moduleId} from "../lib/utilities/item.mjs?mmm=4f20b322f76d35425579";

let cpr = "chris-premades";
let macro = "mmmUndertowOfTheDamned";
let grip = "Undertow · Grip of the Drowned";

registerMedkitRule("undertowOfTheDamned", [], (item, changes) => {
    let old = item.flags[cpr].config ?? {};
    let next = changes.flags[cpr];
    for (let {value} of next.customConfig) next.config[value] = old[value] ?? next.config[value];
});

Hooks.on("dnd5e.preRollSavingThrow", (config, dialog) => {
    let options = config.midiOptions;
    if (!options?.saveActivityUuid?.endsWith(".UndertowSave0001") || options.rollAbilities?.length !== 2 ||
        config.simulate || options.simulate || options.workflowOptions?.simulate) return;
    dialog.configure = true;
    let app = dialog.options ??= {};
    (app.classes ??= []).push("mmm-undertow-save");
    (app.window ??= {}).title = "Undertow of the Damned";
});

function current(effect, radius, time) {
    effect.belowTokens().rotateIn(-320, time, {ease: "easeOutQuad"}).scaleIn(0.14, 350, {ease: "easeOutQuad"});
    effect.shape("circle", {radius, fillColor: 0x062c4d, fillAlpha: 0.45, lineColor: 0x74d9e6, lineSize: radius * 0.008});
    for (let i = 0; i < 9; i++) {
        let points = [];
        for (let side of [1, -1]) {
            for (let j = 0; j <= 24; j++) {
                let t = side > 0 ? j / 24 : 1 - j / 24;
                let angle = 2 * Math.PI * i / 9 + 3.7 * t;
                let r = radius * (0.055 + 0.93 * t + side * Math.sin(t * Math.PI) * 0.044);
                points.push([Math.cos(angle) * r, Math.sin(angle) * r]);
            }
        }
        effect.shape("polygon", {points, fillColor: [0x80efff, 0x2b8bbe, 0x97e0cc][i % 3], fillAlpha: 0.75, lineSize: 0});
    }
}

function spirits(sequence, point, radius, time, opacity) {
    for (let i = 0; i < 6; i++) {
        let angle = i * Math.PI / 3;
        let at = r => ({x: point.x + Math.cos(angle) * radius * r, y: point.y + Math.sin(angle) * radius * r});
        let hand = sequence.effect().atLocation(at(0.87)).moveTowards(at(0.19), {rotate: true, ease: "easeInQuad"})
            .delay(i * 60).duration(time - 360).opacity(opacity * 0.85).fadeIn(220).fadeOut(300);
        let shape = points => hand.shape("polygon", {
            points: points.map(([x, y]) => [x * radius, y * radius]),
            fillColor: 0xc7fff1, lineColor: 0x4397b1, lineSize: radius * 0.005, fillAlpha: 0.84
        });
        shape([[-0.18, 0], [-0.045, -0.038], [0.01, -0.08], [0.08, -0.064], [0.08, 0.065],
            [0, 0.065], [-0.045, 0.035]]);
        for (let j = 0; j < 4; j++) {
            let y = j * 0.036 - 0.054;
            let x = [0.16, 0.2, 0.182, 0.14][j];
            shape([[0.06, y - 0.013], [x, y * 1.48 - 0.01], [x + 0.023, y * 1.17],
                [x - 0.01, y * 1.48 + 0.012], [0.06, y + 0.013]]);
        }
        shape([[-0.026, 0.04], [0.026, 0.111], [0.1, 0.126], [0.052, 0.098], [0.025, 0.04]]);
    }
}

async function cast({workflow}) {
    let {template, item, token, chatCard} = workflow;
    if (workflow.aborted || !template || template.parent !== canvas.scene || !claim(workflow, macro + "Cast")) return;
    let point = {x: template.x, y: template.y};
    workflow.mmmUndertow = {...point, sceneId: template.parent.id};
    if (!globalThis.Sequence || !token || token.document.hidden || template.hidden ||
        item.flags.autoanimations?.isEnabled || chatCard?.blind || chatCard?.whisper?.length) return;
    try {
        let setting = key => chrisPremades.utils.itemUtils.getConfig(item, key);
        let opacity = Math.clamp(Number(setting("opacity")) / 100, 0, 1);
        if (!opacity || !setting("playAnimation")) return;
        let radius = template.distance * canvas.dimensions.distancePixels;
        if (!(radius > 0)) return;
        let flight = Math.clamp(Number(setting("flightTime")) || 500, 150, 1500);
        let time = Math.clamp(Number(setting("vortexTime")) || 2400, 1000, 6000);
        let sequence = new Sequence({softFail: true});
        if (Math.hypot(point.x - token.center.x, point.y - token.center.y) > 1) {
            let orb = sequence.effect().atLocation(token).moveTowards(point, {ease: "easeInQuad"})
                .duration(flight).fadeIn(80).opacity(opacity);
            let file = animationSource(setting("orbFile"));
            let size = radius * 0.13;
            if (file) orb.file(file).size(size * 2.6);
            else {
                orb.shape("circle", {radius: size, fillColor: 0x157fae, fillAlpha: 0.86, lineColor: 0xb6faff, lineSize: size * 0.09})
                    .shape("circle", {radius: size * 0.63, fillColor: 0x7ceefa, fillAlpha: 0.7, lineSize: 0})
                    .shape("circle", {radius: size * 0.2, offset: {x: size * 0.33, y: -size * 0.33},
                        fillColor: 0xffffff, fillAlpha: 0.93, lineSize: 0});
            }
            sequence.wait(flight);
        }
        let whirl = sequence.effect().atLocation(point).duration(time).opacity(opacity).fadeIn(110).fadeOut(450);
        let file = animationSource(setting("vortexFile"));
        if (file) whirl.file(file).size(radius * 2).belowTokens();
        else current(whirl, radius, time);
        if (setting("spirits")) spirits(sequence, point, radius, time, opacity);
        await sequence.play();
    } catch (error) {
        console.warn("Undertow animation unavailable", error);
    }
}

function blockReaction({workflow, trigger: {entity}}) {
    if (!state(entity).undertowGrip || entity.parent !== workflow.actor || !entity.active ||
        workflow.workflowOptions?.isOverTime || !workflow.activity?.activation.type?.startsWith("reaction")) return;
    ui.notifications.warn("The drowned hold your soul. You cannot take reactions until the end of your next turn.");
    return true;
}

async function bind(item, token) {
    let actor = token.actor;
    let combat = token.document.combatant?.combat;
    let duration = combat?.started
        ? {seconds: null, rounds: null, turns: null, startRound: combat.round, startTurn: combat.turn, combat: combat.id}
        : {seconds: CONFIG.time.roundTime, startTime: game.time.worldTime, rounds: null, turns: null, startRound: null, startTurn: null, combat: null};
    let data = {
        name: grip, img: "icons/magic/unholy/hand-claw-fire-blue.webp", origin: item.uuid, transfer: false, duration,
        description: "Spectral hands prevent reactions until the end of this creature’s next turn.",
        changes: [{...change("flags.midi-qol.actions.reactionsMax", 0), priority: 90}],
        flags: {
            dae: {stackable: "multi", specialDuration: ["turnEnd", "combatEnd"]},
            [moduleId]: {undertowGrip: true},
            [cpr]: {macros: {midi: {actor: [macro]}}}
        }
    };
    let previous = actor.effects.find(effect => state(effect).undertowGrip);
    if (previous) await update(previous, {...data, disabled: false});
    else await chrisPremades.utils.effectUtils.createEffect(actor, data, {animate: false});
}

function failures(workflow) {
    let rolls = workflow.tokenSaves;
    let failed = [];
    for (let token of workflow.failedSaves ?? []) {
        if (!workflow.targets.has(token) || workflow.saves.has(token) || !token.actor?.system.isCreature) continue;
        let roll = rolls?.[token.document.uuid];
        if (!Number.isFinite(roll?.total)) continue;
        let dc = Number.isNumeric(roll.options?.target) ? Number(roll.options.target) : workflow.saveDC ?? workflow.activity.save.dc.value;
        failed.push({token, margin: dc - roll.total});
    }
    return failed;
}

async function cling({workflow}) {
    if (workflow.aborted) return;
    for (let {token, margin} of failures(workflow)) {
        if (workflow.aborted || !(margin > 5) || !claim(workflow, macro + token.document.uuid)) continue;
        try {
            await bind(workflow.item, token);
        } catch (error) {
            console.error("Undertow could not restrict reactions", token.document.uuid, error);
            ui.notifications.warn("Check the reaction restriction for a creature caught by Undertow.");
        }
    }
}

function destination(token, point, maximum) {
    let doc = token.document;
    let center = doc.getCenterPoint();
    let length = Math.hypot(point.x - center.x, point.y - center.y);
    if (length < 1) return;
    let dx = (point.x - center.x) / length;
    let dy = (point.y - center.y) / length;
    let {width, height} = doc.getSize();
    let limit = Math.min(length, maximum);
    for (let other of doc.parent.tokens) {
        if (other === doc || !other.actor?.system.isCreature || other.actor.statuses.has("dead") ||
            Math.abs(doc.elevation - other.elevation) >= doc.parent.grid.distance) continue;
        let size = other.getSize();
        let entry = -Infinity;
        let exit = Infinity;
        for (let [velocity, low, high] of [
            [dx, other.x - doc.x - width, other.x + size.width - doc.x],
            [dy, other.y - doc.y - height, other.y + size.height - doc.y]
        ]) {
            if (Math.abs(velocity) < 1e-8) {
                if (low >= 0 || high <= 0) exit = -Infinity;
                continue;
            }
            let a = low / velocity, b = high / velocity;
            entry = Math.max(entry, Math.min(a, b));
            exit = Math.min(exit, Math.max(a, b));
        }
        if (entry >= 0 && entry < exit - 1e-7) limit = Math.min(limit, entry);
    }
    if (limit < 1) return;
    let probes = [center];
    if (dx) {
        let x = doc.x + (dx > 0 ? width - 1 : 1);
        for (let y of [doc.y + 1, center.y, doc.y + height - 1]) probes.push({x, y});
    }
    if (dy) {
        let y = doc.y + (dy > 0 ? height - 1 : 1);
        for (let x of [doc.x + 1, center.x, doc.x + width - 1]) probes.push({x, y});
    }
    let blocked = distance => probes.some(origin => token.checkCollision({
        x: origin.x + dx * distance, y: origin.y + dy * distance
    }, {origin, type: "move", mode: "any"}));
    if (blocked(limit + 1)) {
        let low = 0, high = limit + 1;
        while (high - low > 0.25) {
            let midpoint = (low + high) / 2;
            if (blocked(midpoint)) high = midpoint;
            else low = midpoint;
        }
        limit = Math.max(0, low - 0.5);
    }
    let x = doc.x + Math.trunc(dx * limit), y = doc.y + Math.trunc(dy * limit);
    if (x !== doc.x || y !== doc.y) return {x, y};
}

async function pull({workflow}) {
    if (workflow.aborted || !claim(workflow, macro + "Pull")) return;
    await cling({workflow});
    let failed = failures(workflow);
    if (!failed.length || workflow.aborted) return;
    let point = workflow.mmmUndertow ?? workflow.template;
    let scene = canvas.scene;
    if (!scene || !point || (point.sceneId ?? point.parent?.id) !== scene.id ||
        !Number.isFinite(point.x) || !Number.isFinite(point.y)) {
        ui.notifications.warn("Undertow lost the template center. Resolve the pulls manually.");
        return;
    }
    let maximum = sceneFeet(scene, 15) * canvas.dimensions.distancePixels;
    if (!(maximum > 0 && Number.isFinite(maximum))) {
        ui.notifications.warn("Undertow could not measure 15 feet in this scene. Resolve the pulls manually.");
        return;
    }
    let distance = ({token}) => {
        let center = token.document.getCenterPoint();
        return Math.hypot(point.x - center.x, point.y - center.y);
    };
    failed.sort((a, b) => distance(a) - distance(b) || a.token.id.localeCompare(b.token.id));
    for (let {token} of failed) {
        if (workflow.aborted || canvas.scene !== scene) break;
        let doc = token.document;
        if (doc.parent !== scene || scene.tokens.get(doc.id) !== doc || token.destroyed) continue;
        try {
            let end = destination(token, point, maximum);
            if (!end) continue;
            await update(doc, end);
            await token.movementAnimationPromise;
            if (doc._source.x !== end.x || doc._source.y !== end.y) ui.notifications.warn("Check a blocked Undertow pull.");
        } catch (error) {
            console.error("Undertow pull failed", doc.uuid, error);
            ui.notifications.warn("Undertow could not move a creature. Check its position.");
        }
    }
}

registerItemMacros({
    identifier: macro, name: "Undertow of the Damned", version: "1.0",
    midi: {
        item: [
            {pass: "preambleComplete", activities: ["undertow"], priority: 50, macro: cast},
            {pass: "savesComplete", activities: ["undertow"], priority: 50, macro: cling},
            {pass: "rollFinished", activities: ["undertow"], priority: 50, macro: pull}
        ],
        actor: [{pass: "preItemRoll", priority: 20, macro: blockReaction}]
    }
});
