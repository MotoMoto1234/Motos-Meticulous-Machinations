import {registerItemMacros} from "../items/shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {registerMedkitRule} from "../lib/utilities/medkit.mjs?mmm=4f20b322f76d35425579";
import {sceneFeet} from "../lib/utilities/distance.mjs?mmm=4f20b322f76d35425579";

registerMedkitRule("ballLightningBreath", [], (item, changes) => {
    let old = item.flags["chris-premades"].config ?? {};
    let next = changes.flags["chris-premades"];
    for (let {value} of next.customConfig) next.config[value] = old[value] ?? next.config[value];
});

async function burst({workflow}) {
    let {itemUtils} = chrisPremades.utils;
    let {template, item, token, chatCard} = workflow;
    if (workflow.aborted || workflow.mmmBallOrigin || !template || template.parent !== canvas.scene) return;
    let point = {x: template.x, y: template.y};
    workflow.mmmBallOrigin = {...point, sceneId: template.parent.id};
    if (!globalThis.Sequence || !token || token.document.hidden || template.hidden || chatCard?.blind ||
        chatCard?.whisper?.length || item.flags.autoanimations?.isEnabled) return;
    try {
        let setting = key => itemUtils.getConfig(item, key);
        let opacity = Math.clamp(Number(setting("opacity")) / 100, 0, 1);
        if (!setting("playAnimation") || !opacity) return;
        function asset(key) {
            let file = setting(key)?.trim();
            if (file?.startsWith("jb2a.") && !globalThis.Sequencer?.Database?.entryExists(file)) return;
            return file;
        }
        let bolt = asset("boltFile");
        let flash = asset("burstFile");
        let sequence = new Sequence({softFail: true});
        if (bolt && Math.hypot(token.center.x - point.x, token.center.y - point.y) > 1) {
            sequence.effect().file(bolt).atLocation(token).stretchTo(point).opacity(opacity);
            sequence.wait(250);
        }
        if (flash) sequence.effect().file(flash).atLocation(point).size(2 * template.distance * canvas.dimensions.distancePixels).opacity(opacity);
        if (bolt || flash) await sequence.play();
    } catch (error) {
        console.warn("Ball Lightning Breath animation unavailable", error);
    }
}

async function push({workflow}) {
    let {genericUtils, rollUtils, workflowUtils} = chrisPremades.utils;
    if (workflow.aborted || workflow.mmmBallResolved || !workflow.targets.size) return;
    let scene = canvas.scene;
    let origin = workflow.mmmBallOrigin ?? workflow.template;
    if (!origin || !scene || (origin.sceneId ?? origin.parent?.id) !== scene.id) {
        ui.notifications.warn("Ball Lightning Breath needs the original template center. Resolve the pushes manually.");
        return;
    }
    let unit;
    try {
        unit = sceneFeet(scene, 10) * canvas.dimensions.distancePixels;
    } catch (error) {
        console.warn("Ball Lightning Breath could not convert scene units", error);
    }
    if (!(unit > 0 && Number.isFinite(unit))) {
        ui.notifications.warn("Ball Lightning Breath could not convert the scene units. Resolve the pushes manually.");
        return;
    }
    workflow.mmmBallResolved = true;
    let saves = workflow.tokenSaves;
    let distance = doc => Math.hypot(doc.getCenterPoint().x - origin.x, doc.getCenterPoint().y - origin.y);
    let targets = [...workflow.targets].filter(t => t.actor?.system.isCreature && t.document.parent === scene);
    targets.sort((a, b) => distance(b.document) - distance(a.document) || a.id.localeCompare(b.id));

    function contact(doc, size, other, dx, dy) {
        let box = other.getSize();
        let enter = -Infinity;
        let exit = Infinity;
        for (let [v, low, high] of [
            [dx, other.x - doc.x - size.width, other.x + box.width - doc.x],
            [dy, other.y - doc.y - size.height, other.y + box.height - doc.y]
        ]) {
            if (Math.abs(v) < 1e-7) {
                if (low >= 0 || high <= 0) return Infinity;
                continue;
            }
            enter = Math.max(enter, (v > 0 ? low : high) / v);
            exit = Math.min(exit, (v > 0 ? high : low) / v);
        }
        return enter >= 0 && enter < exit - 1e-7 ? enter : Infinity;
    }

    function trace(token, length) {
        let doc = token.document;
        let center = doc.getCenterPoint();
        let size = doc.getSize();
        let angle = distance(doc) < 0.01 ? Math.random() * 2 * Math.PI : Math.atan2(center.y - origin.y, center.x - origin.x);
        let dx = Math.cos(angle);
        let dy = Math.sin(angle);
        let limit = length;
        let hit;
        for (let other of scene.tokens) {
            if (other === doc || !other.actor?.system.isCreature || !other.object || other.actor.statuses.has("dead") ||
                Math.abs(other.elevation - doc.elevation) >= scene.grid.distance) continue;
            let at = contact(doc, size, other, dx, dy);
            if (at > limit) continue;
            limit = at;
            hit = other.object;
        }
        let probes = [center];
        if (Math.abs(dx) > 1e-7) {
            let x = doc.x + (dx > 0 ? size.width - 1 : 1);
            for (let y of [doc.y + 1, center.y, doc.y + size.height - 1]) probes.push({x, y});
        }
        if (Math.abs(dy) > 1e-7) {
            let y = doc.y + (dy > 0 ? size.height - 1 : 1);
            for (let x of [doc.x + 1, center.x, doc.x + size.width - 1]) probes.push({x, y});
        }
        let blocked = length => probes.some(start => token.checkCollision({
            x: start.x + dx * length, y: start.y + dy * length
        }, {origin: start, type: "move", mode: "any"}));
        let wall = blocked(limit + 1);
        if (wall) {
            let low = 0;
            let high = limit + 1;
            while (high - low > 0.25) {
                let mid = (low + high) / 2;
                if (blocked(mid)) high = mid;
                else low = mid;
            }
            limit = Math.max(0, low - 0.5);
            hit = undefined;
        }
        return {x: doc.x + Math.round(dx * limit), y: doc.y + Math.round(dy * limit), hit, wall};
    }

    async function impact(token, hit) {
        let recipients = hit ? [token, hit] : [token];
        let roll = await rollUtils.damageRoll(hit ? "1d6" : "2d6", workflow.actor, {type: "bludgeoning"});
        let hidden = recipients.some(t => t.document.hidden) || workflow.token?.document.hidden;
        let card = workflow.chatCard;
        let rollMode = card?.blind ? "blindroll" : hidden || card?.whisper?.length ? "gmroll" : undefined;
        let flavor = hit ? "Ball Lightning Breath · Creature collision (both)" : "Ball Lightning Breath · Wall impact";
        await roll.toMessage({flavor, speaker: workflow.speaker}, {rollMode});
        await workflowUtils.applyDamage(recipients, roll.total, "bludgeoning");
    }

    let issues = new Map();
    function report(token, reason) {
        if (!issues.has(reason)) issues.set(reason, []);
        let name = token.document.hidden && !game.user.isGM ? "Hidden creature" : token.name;
        issues.get(reason).push(foundry.utils.escapeHTML(name));
    }
    for (let token of targets) {
        let doc = token.document;
        if (workflow.aborted || canvas.scene !== scene) break;
        if (scene.tokens.get(doc.id) !== doc || !doc.object) continue;
        let saved = workflow.saves.has(token);
        if (!saved && (!workflow.failedSaves.has(token) || !saves?.[doc.uuid])) {
            report(token, "No confirmed save result. Resolve the push manually.");
            continue;
        }
        let problem = "Could not calculate the push.";
        try {
            let {x, y, hit, wall} = trace(token, unit * (saved ? 1 : 2));
            if (x !== doc.x || y !== doc.y) {
                problem = "Movement did not reach the planned destination. Check the push.";
                await genericUtils.update(doc, {x, y});
                await token.movementAnimationPromise;
                if (workflow.aborted || canvas.scene !== scene) break;
                if (scene.tokens.get(doc.id) !== doc || doc._source.x !== x || doc._source.y !== y) {
                    report(token, problem);
                    continue;
                }
            }
            if (wall || hit) {
                problem = hit ? "Check the 1d6 bludgeoning damage to both creatures." : "Check the 2d6 bludgeoning damage from the wall.";
                await impact(token, hit);
            }
        } catch (error) {
            report(token, problem);
            console.error("Ball Lightning Breath push failed", doc.uuid, problem, error);
        }
    }
    for (let [reason, names] of issues) ui.notifications.warn("Ball Lightning Breath · " + names.join(", ") + " — " + reason);
}

registerItemMacros({
    identifier: "mmmBallLightningBreath", name: "Ball Lightning Breath", version: "1.1",
    midi: {item: [
        {pass: "preambleComplete", priority: 50, macro: burst},
        {pass: "rollFinished", priority: 50, macro: push}
    ]}
});
