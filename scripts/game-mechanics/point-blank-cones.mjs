let moduleId = "motos-meticulous-machinations";
let levelsModule = "levelsvolumetrictemplates";
let setting = "pointBlankVolumetricCones";
let activeCone;

function prepareCone(document) {
    if (document?.t !== "cone" || !canvas.grid?.isGridless || game.Levels3DPreview?._active) return;
    let flags = document.flags?.["midi-qol"];
    if (!flags?.anchorToToken || !flags.sourceTokenUuid || !game.settings.get(moduleId, setting)) return;
    if (!(document.distance > 0 && document.angle > 0 && document.angle < 180)) return;
    return {document, sourceUuid: flags.sourceTokenUuid, targets: new Set()};
}

function checkCone(wrapped, template, ...args) {
    let previous = activeCone;
    activeCone = prepareCone(template?.document ?? template);
    try {
        return wrapped(template, ...args);
    } finally {
        activeCone = previous;
    }
}

function coneGeometry(document, unitToPx, elevation) {
    let origin = {x: document.x, y: document.y, z: elevation};
    let heading = Math.toRadians(document.direction);
    let aperture = Math.toRadians(document.angle);
    let length = document.distance * unitToPx;
    let edges = [heading - aperture / 2, heading + aperture / 2].map(angle => ({
        dx: Math.cos(angle) * length, dy: Math.sin(angle) * length
    }));
    let fudge = globalThis.MidiQOL?.configSettings()?.gridlessFudge ?? 0;
    return {origin, heading, aperture, length, edges, maxGap: Math.max(1, fudge * unitToPx)};
}

function crossesRectangle(shape, origin, {dx, dy}) {
    let entry = 0;
    let exit = 1;
    for (let [start, delta, size] of [[origin.x, dx, shape.width], [origin.y, dy, shape.height]]) {
        if (Math.abs(delta) < 1e-8) {
            if (start <= 0 || start >= size) return false;
            continue;
        }
        let first = -start / delta;
        let last = (size - start) / delta;
        entry = Math.max(entry, Math.min(first, last));
        exit = Math.min(exit, Math.max(first, last));
    }
    return entry < exit;
}

function crossesEllipse(shape, origin, {dx, dy}) {
    let radiusX = shape.radius ?? shape.width;
    let radiusY = shape.radius ?? shape.height;
    let x = (origin.x - shape.x) / radiusX;
    let y = (origin.y - shape.y) / radiusY;
    dx /= radiusX;
    dy /= radiusY;
    let closest = Math.max(0, Math.min(1, -(x * dx + y * dy) / (dx * dx + dy * dy)));
    return Math.hypot(x + dx * closest, y + dy * closest) < 1;
}

function bothEdgesCross(token, {origin, edges}) {
    let localOrigin = {x: origin.x - token.document.x, y: origin.y - token.document.y};
    let shape = token.getShape();
    let crosses = shape instanceof PIXI.Rectangle ? crossesRectangle : crossesEllipse;
    return edges.every(edge => crosses(shape, localOrigin, edge));
}

function isPointBlankTarget(token, points, cone, unitToPx) {
    let {origin, heading, length, aperture, maxGap} = cone;
    let gapX = Math.max(token.x - origin.x, origin.x - (token.x + token.w), 0);
    let gapY = Math.max(token.y - origin.y, origin.y - (token.y + token.h), 0);
    if (Math.hypot(gapX, gapY) > maxGap || !bothEdgesCross(token, cone)) return false;

    if (origin.z >= token.document.elevation * unitToPx && origin.z <= token.losHeight * unitToPx) return true;
    return points.some(point => VolumetricTemplates.computeCone(origin, heading, length, point, aperture));
}

function collectPointBlankTarget(wrapped, token, unitToPx, precision, elevation) {
    let points = wrapped(token, unitToPx, precision, elevation);
    if (!activeCone || !LevelsVolumetricTemplates.tools.toggleVolumetric || token.document.uuid === activeCone.sourceUuid) {
        return points;
    }

    activeCone.geometry ??= coneGeometry(activeCone.document, unitToPx, elevation);
    if (isPointBlankTarget(token, points, activeCone.geometry, unitToPx)) activeCone.targets.add(token.id);
    return points;
}

function includePointBlankTargets(wrapped, targetIds, ...args) {
    let cone = activeCone;
    if (this !== game.user || !cone?.targets.size || !Array.isArray(targetIds)) return wrapped(targetIds, ...args);
    activeCone = undefined;
    try {
        return wrapped([...new Set([...targetIds, ...cone.targets])], ...args);
    } finally {
        activeCone = cone;
    }
}

Hooks.once("init", () => {
    if (!game.modules.get(levelsModule)?.active) return;
    game.settings.register(moduleId, setting, {
        name: "MMM.PointBlankCones.Name", hint: "MMM.PointBlankCones.Hint",
        scope: "world", config: true, type: Boolean, default: false
    });
});

Hooks.once("ready", () => {
    if (!game.modules.get(levelsModule)?.active || typeof LevelsVolumetricTemplates === "undefined" ||
        typeof VolumetricTemplates === "undefined" || !VolumetricTemplates.compute3Dtemplate ||
        !VolumetricTemplates.getTokenPoints || !VolumetricTemplates.computeCone) return;

    libWrapper.register(moduleId, "VolumetricTemplates.getTokenPoints", collectPointBlankTarget, "WRAPPER");
    libWrapper.register(moduleId, "CONFIG.User.documentClass.prototype._onUpdateTokenTargets", includePointBlankTargets, "WRAPPER");
    libWrapper.register(moduleId, "VolumetricTemplates.compute3Dtemplate", checkCone, "WRAPPER");
});
