import {sceneFeet} from "../../lib/utilities/distance.mjs?mmm=e2c636f045d744196ea5";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=e2c636f045d744196ea5";

async function onReviewBeadExplosionTargets({workflow}) {
    let {dialogUtils, socketUtils, workflowUtils} = chrisPremades.utils;
    function beadPanel(title, body) {
        return `<div style="box-sizing:border-box;max-width:100%;padding:18px;border:1px solid #b8b0cf;border-radius:14px;background:radial-gradient(ellipse at top right,#444052,#14141f 65%);color:#f2eef9;white-space:normal;overflow-wrap:anywhere"><div style="color:#c6bfdf;letter-spacing:2px;font-size:10px">BEAD OF FORCE · THE UNBROKEN SPHERE</div><h2 style="color:#fff;margin:12px 0">${title}</h2>${body}</div>`;
    }
    function beadEscape(value) {
        return foundry.utils.escapeHTML(String(value));
    }
    function beadGeometry(token, template) {
        let radius = Number(template.distance) * canvas.dimensions.size / canvas.dimensions.distance;
        let nearestX = Math.max(token.x, Math.min(template.x, token.x + token.w));
        let nearestY = Math.max(token.y, Math.min(template.y, token.y + token.h));
        let intersects = Math.hypot(nearestX - template.x, nearestY - template.y) < radius;
        let contained = [[token.x, token.y], [token.x + token.w, token.y], [token.x, token.y + token.h], [token.x + token.w, token.y + token.h]]
            .every(([x, y]) => Math.hypot(x - template.x, y - template.y) <= radius);
        return {radius, intersects, contained};
    }

    if (workflow.beadTargetsReviewed || !workflow.template) return;
    workflow.beadTargetsReviewed = true;
    let gmId = socketUtils.gmID();
    if (!game.users.get(gmId)?.active) {
        ui.notifications.warn("Bead of Force needs an active GM to review its area.");
        workflow.aborted = true;
        return;
    }
    let candidates = canvas.tokens.placeables.filter(token => token.actor && beadGeometry(token, workflow.template).intersects);
    if (!candidates.length) {
        await workflowUtils.updateTargets(workflow, []);
        return;
    }
    let selected = await dialogUtils.selectTargetDialog("Bead of Force — Affected Creatures",
        beadPanel("At the Moment of Impact", "<p>Check creatures affected by the explosion. Suggestions use <strong>2D token footprints</strong>, including partial overlaps. Confirm elevation, walls and the sphere’s actual position.</p><p>Selected creatures make a <strong>DC 15 Dexterity save</strong>: failure deals <strong>5d4 Force</strong>; success deals no damage.</p><p>A second review follows for trapping and outward pushes. Cancelling this review aborts resolution; verify the bead’s consumption if cancelling after it was thrown.</p>"),
        candidates, {type: "multiple", skipDeadAndUnconscious: false, displayDistance: false,
            preselected: Object.fromEntries(candidates.map(token => [token.id, true])), userId: gmId});
    if (!selected) {
        workflow.aborted = true;
        return;
    }
    await workflowUtils.updateTargets(workflow, selected[0] ?? []);

}

async function onResolveTransparentForceSphere({workflow}) {
    let {dialogUtils, effectUtils, genericUtils, socketUtils} = chrisPremades.utils;
    function beadPanel(title, body) {
        return `<div style="box-sizing:border-box;max-width:100%;padding:18px;border:1px solid #b8b0cf;border-radius:14px;background:radial-gradient(ellipse at top right,#444052,#14141f 65%);color:#f2eef9;white-space:normal;overflow-wrap:anywhere"><div style="color:#c6bfdf;letter-spacing:2px;font-size:10px">BEAD OF FORCE · THE UNBROKEN SPHERE</div><h2 style="color:#fff;margin:12px 0">${title}</h2>${body}</div>`;
    }
    function beadEscape(value) {
        return foundry.utils.escapeHTML(String(value));
    }
    function beadGeometry(token, template) {
        let radius = Number(template.distance) * canvas.dimensions.size / canvas.dimensions.distance;
        let nearestX = Math.max(token.x, Math.min(template.x, token.x + token.w));
        let nearestY = Math.max(token.y, Math.min(template.y, token.y + token.h));
        let intersects = Math.hypot(nearestX - template.x, nearestY - template.y) < radius;
        let contained = [[token.x, token.y], [token.x + token.w, token.y], [token.x, token.y + token.h], [token.x + token.w, token.y + token.h]]
            .every(([x, y]) => Math.hypot(x - template.x, y - template.y) <= radius);
        return {radius, intersects, contained};
    }

    async function beadPushOutside(token, template) {
        let start = {x: token.center.x, y: token.center.y};
        let dx = start.x - template.x;
        let dy = start.y - template.y;
        let length = Math.hypot(dx, dy);
        if (length < 0.01) return `${token.name}: at the exact center; choose a direction and move manually.`;
        let radius = beadGeometry(token, template).radius;
        let at = distance => ({x: start.x + dx / length * distance, y: start.y + dy / length * distance});
        let inside = point => {
            let x = point.x - token.w / 2, y = point.y - token.h / 2;
            let nearestX = Math.max(x, Math.min(template.x, x + token.w));
            let nearestY = Math.max(y, Math.min(template.y, y + token.h));
            return Math.hypot(nearestX - template.x, nearestY - template.y) < radius + 0.5;
        };
        let lower = 0, upper = radius * 2 + Math.hypot(token.w, token.h);
        for (let iteration = 0; iteration < 24; iteration++) {
            let middle = (lower + upper) / 2;
            if (inside(at(middle))) lower = middle;
            else upper = middle;
        }
        let destination = at(upper);
        let bounds = canvas.dimensions.sceneRect;
        if (destination.x - token.w / 2 < bounds.x || destination.y - token.h / 2 < bounds.y ||
            destination.x + token.w / 2 > bounds.x + bounds.width || destination.y + token.h / 2 > bounds.y + bounds.height)
            return `${token.name}: the destination is outside the scene; resolve manually.`;
        if (token.checkCollision(destination, {origin: start, type: "move", mode: "any"}))
            return `${token.name}: a wall blocks the outward push; resolve manually.`;
        let overlaps = (point, other) => point.x - token.w / 2 < other.x + other.w - 0.01 && point.x + token.w / 2 > other.x + 0.01 &&
            point.y - token.h / 2 < other.y + other.h - 0.01 && point.y + token.h / 2 > other.y + 0.01;
        let blockers = canvas.tokens.placeables.filter(other => other.id !== token.id &&
            Math.abs(Number(other.document.elevation ?? 0) - Number(token.document.elevation ?? 0)) < 0.01 && !overlaps(start, other));
        let steps = Math.max(1, Math.ceil(upper));
        for (let step = 1; step <= steps; step++) {
            if (blockers.some(other => overlaps(at(upper * step / steps), other)))
                return `${token.name}: another creature blocks the outward push; resolve manually.`;
        }
        let grapples = effectUtils.getAllEffectsByIdentifier(token.actor, "grappled").concat(effectUtils.getAllEffectsByIdentifier(token.actor, "grappling"));
        for (let effect of grapples) await genericUtils.remove(effect);
        if (grapples.length) await genericUtils.sleep(250);
        await genericUtils.updateEmbeddedDocuments(token.document.parent, "Token", [{_id: token.id}], {
            movement: {[token.id]: {waypoints: [{x: destination.x - token.w / 2, y: destination.y - token.h / 2,
                elevation: token.document.elevation, action: "displace"}], autoRotate: false, showRuler: false}}
        });
    }



    if (workflow.aborted || workflow.beadSphereCreated || !workflow.template) return;
    workflow.beadSphereCreated = true;
    let sourceTemplate = workflow.template;
    let expiresAt = game.time.worldTime + 60;
    let [template] = await genericUtils.createEmbeddedDocuments(sourceTemplate.parent, "MeasuredTemplate", [{
        t: "circle", x: sourceTemplate.x, y: sourceTemplate.y, distance: sceneFeet(sourceTemplate.parent, 10), direction: 0,
        borderColor: "#c4bfd6", fillColor: "#79728b", user: game.user.id,
        flags: {levels: foundry.utils.deepClone(sourceTemplate.flags.levels ?? {}), "chris-premades": {
            template: {name: "Bead of Force — Transparent Sphere"},
            macros: {template: ["mmmRareBeadOfForceRemoveSphereOccupantEffects"]},
            beadOfForce: {expiresAt, effectUuids: [], controllerUuid: null}
        }}
    }]);
    if (!template) return;
    let controller;
    try {
        controller = await effectUtils.createEffect(workflow.actor, {
            name: "Bead of Force — Sphere", img: workflow.item.img, origin: workflow.item.uuid,
            transfer: false, duration: {seconds: 60, startTime: expiresAt - 60},
            changes: [{key: "flags.dae.deleteUuid", mode: 0, value: template.uuid, priority: 20}]
        }, {identifier: "beadOfForceDuration"});
        if (!controller) throw new Error("Sphere duration effect could not be created.");
        if (!template.parent.templates.has(template.id)) {
            await genericUtils.remove(controller);
            return;
        }
        await genericUtils.update(template, {"flags.chris-premades.beadOfForce.controllerUuid": controller.uuid});
    } catch (error) {
        console.error("Bead of Force duration setup", error);
        if (controller && workflow.actor.effects.has(controller.id)) await genericUtils.remove(controller);
        if (template.parent.templates.has(template.id)) await genericUtils.remove(template);
        ui.notifications.warn("Bead of Force could not create its duration tracker. Resolve the sphere manually.");
        return;
    }
    await genericUtils.remove(sourceTemplate);
    let targets = Array.from(workflow.targets).filter(token => token.actor);
    let known = targets.filter(token => workflow.failedSaves.has(token) || workflow.saves.has(token));
    let unresolved = targets.filter(token => !known.includes(token));
    let details = targets.map(token => {
        let failed = workflow.failedSaves.has(token), saved = workflow.saves.has(token);
        let full = beadGeometry(token, template).contained;
        return `<li><strong>${beadEscape(token.name)}</strong>: ${failed ? "failed save" : saved ? "successful save" : "save unresolved"}; ${full ? "fully inside in 2D" : "partially inside in 2D"}.</li>`;
    }).join("");
    let content = beadPanel("Seal the Sphere", `<p>The explosion has resolved. Review the barrier’s occupants below.</p><ul>${details}</ul><p><strong>Checked = trapped. Unchecked = pushed fully outside.</strong> Fully enclosed creatures that failed their saves start checked. Confirm height and actual containment before applying.</p>${unresolved.length ? "<p>Unresolved saves are excluded from automatic trapping and pushing. Resolve those creatures manually.</p>" : ""}<p>Only breathable air passes through. No attack or other effect crosses the barrier. It lasts <strong>1 minute</strong> and weighs <strong>1 pound</strong> with its occupants.</p><p>Walls and blocking tokens prevent automatic pushes; you will receive a report for manual resolution. No collision damage is added. Cancel leaves the sphere in place for manual resolution.</p>`);
    let gmId = socketUtils.gmID();
    let choice;
    if (known.length) choice = await dialogUtils.selectTargetDialog("Bead of Force — GM Sphere Review", content, known, {
        type: "multiple", skipDeadAndUnconscious: false, displayDistance: false, userId: gmId,
        preselected: Object.fromEntries(known.map(token => [token.id, workflow.failedSaves.has(token) && beadGeometry(token, template).contained]))
    });
    else await dialogUtils.buttonDialog("Bead of Force — GM Sphere Review", content, [["Understood", "ok"]], {userId: gmId});
    if (!choice || !template.parent.templates.has(template.id) || game.time.worldTime >= expiresAt) return;
    let trapped = choice[0] ?? [];
    let effectUuids = [];
    let failures = [];
    for (let token of known) {
        if (!canvas.tokens.get(token.id)) continue;
        if (trapped.includes(token)) {
            let effect = await effectUtils.createEffect(token.actor, {
                name: "Bead of Force — Enclosed", img: workflow.item.img, origin: template.uuid,
                description: "", changes: [], statuses: [],
                duration: {seconds: Math.max(0, expiresAt - game.time.worldTime), startTime: game.time.worldTime},
                flags: {dae: {showIcon: true}, "chris-premades": {beadTemplateUuid: template.uuid, macros: {combat: ["mmmRareBeadOfForceForceSphereBarrierReminder"]}}}
            }, {identifier: "beadOfForceEnclosed"});
            if (effect) effectUuids.push(effect.uuid);
        } else {
            let issue = await beadPushOutside(token, template);
            if (issue) failures.push(issue);
        }
    }
    if (template.parent.templates.has(template.id)) await genericUtils.update(template, {"flags.chris-premades.beadOfForce.effectUuids": effectUuids});
    else for (let uuid of effectUuids) {
        let effect = await fromUuid(uuid);
        if (effect) await genericUtils.remove(effect);
    }
    await ChatMessage.implementation.create({
        speaker: ChatMessage.implementation.getSpeaker({actor: workflow.actor, token: workflow.token}),
        content: beadPanel("The Force Holds", `<p><strong>Enclosed:</strong> ${trapped.length ? trapped.map(token => beadEscape(token.name)).join(", ") : "None"}.</p><p>Only breathable air passes through the transparent barrier; no attack or other effect can cross it. Enclosed creatures may use a <strong>Utilize action</strong> to move the sphere up to half their Speed.</p><p><strong>GM:</strong> moving or carrying the sphere is manual. Move its template and enclosed tokens together. No physical walls are created.</p>`)
    });
    if (failures.length) await dialogUtils.buttonDialog("Bead of Force — Pushes Need Review",
        beadPanel("No Clear Path", `<ul>${failures.map(text => `<li>${beadEscape(text)}</li>`).join("")}</ul><p>These tokens were not moved or marked enclosed. Resolve their displacement manually.</p>`),
        [["I’ll Resolve These", "ok"]], {userId: gmId});

}

registerItemMacros({
    identifier: "mmmRareBeadOfForce",
    name: "Bead of Force",
    midi: {
        item: [
            {pass: "preambleComplete", priority: 50, macro: onReviewBeadExplosionTargets},
            {pass: "rollFinished", priority: 50, macro: onResolveTransparentForceSphere}
        ]
    }
});

async function onRemoveSphereOccupantEffects({trigger}) {
    let {genericUtils} = chrisPremades.utils;
    let state = trigger.entity.flags["chris-premades"]?.beadOfForce;
    if (!state) return;
    for (let uuid of state.effectUuids ?? []) {
        let effect = await fromUuid(uuid);
        if (effect?.flags["chris-premades"]?.beadTemplateUuid === trigger.entity.uuid) await genericUtils.remove(effect);
    }
    let controller = state.controllerUuid && await fromUuid(state.controllerUuid);
    if (controller) await genericUtils.remove(controller);
}

registerItemMacros({
    identifier: "mmmRareBeadOfForceRemoveSphereOccupantEffects",
    name: "Remove Sphere Occupant Effects",
    template: [
        {
            pass: "deleted",
            priority: 50,
            macro: onRemoveSphereOccupantEffects
        }
    ]
});

async function onForceSphereBarrierReminder({trigger, token}) {
    let {dialogUtils, genericUtils, socketUtils} = chrisPremades.utils;
    function beadPanel(title, body) {
        return `<div style="box-sizing:border-box;max-width:100%;padding:18px;border:1px solid #b8b0cf;border-radius:14px;background:radial-gradient(ellipse at top right,#444052,#14141f 65%);color:#f2eef9;white-space:normal;overflow-wrap:anywhere"><div style="color:#c6bfdf;letter-spacing:2px;font-size:10px">BEAD OF FORCE · THE UNBROKEN SPHERE</div><h2 style="color:#fff;margin:12px 0">${title}</h2>${body}</div>`;
    }
    function beadEscape(value) {
        return foundry.utils.escapeHTML(String(value));
    }
    function beadGeometry(token, template) {
        let radius = Number(template.distance) * canvas.dimensions.size / canvas.dimensions.distance;
        let nearestX = Math.max(token.x, Math.min(template.x, token.x + token.w));
        let nearestY = Math.max(token.y, Math.min(template.y, token.y + token.h));
        let intersects = Math.hypot(nearestX - template.x, nearestY - template.y) < radius;
        let contained = [[token.x, token.y], [token.x + token.w, token.y], [token.x, token.y + token.h], [token.x + token.w, token.y + token.h]]
            .every(([x, y]) => Math.hypot(x - template.x, y - template.y) <= radius);
        return {radius, intersects, contained};
    }

    let template = await fromUuid(trigger.entity.flags["chris-premades"]?.beadTemplateUuid);
    if (!template) return await genericUtils.remove(trigger.entity);
    await dialogUtils.buttonDialog("Bead of Force — Enclosed",
        beadPanel("Beyond the Transparent Wall", "<p>You are enclosed in a sphere of force. <strong>Only breathable air passes through its wall. No attack or other effect can pass through.</strong></p><p>You can move within the sphere; this does not impose Restrained.</p><p>You may take a <strong>Utilize action</strong> to push the sphere up to <strong>half your Speed</strong>. Ask the GM to move the template and its occupants together. The sphere weighs only <strong>1 pound</strong>, including everyone inside.</p><p>The barrier is enforced manually. This reminder does not spend an action.</p>"),
        [["Understood", "ok"]], {userId: socketUtils.firstOwner(trigger.token.actor, true)});
}

registerItemMacros({
    identifier: "mmmRareBeadOfForceForceSphereBarrierReminder",
    name: "Force Sphere Barrier Reminder",
    combat: [
        {
            pass: "turnStart",
            priority: 50,
            macro: onForceSphereBarrierReminder
        }
    ]
});
