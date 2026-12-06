let moduleId = "motos-meticulous-machinations";
let levelsModule = "levelsvolumetrictemplates";
let setting = "pointBlankVolumetricCones";
let activeCone;

function checkCone(wrapped, template, ...args) {
    let previous = activeCone;
    let document = template?.document ?? template;
    let flags = document?.flags?.["midi-qol"];
    let enabled = flags?.anchorToToken && flags.sourceTokenUuid && document.t === "cone" &&
        canvas.grid?.isGridless && !game.Levels3DPreview?._active && game.settings.get(moduleId, setting);
    let fudge = enabled ? (globalThis.MidiQOL?.configSettings()?.gridlessFudge ?? 0) : 0;
    activeCone = enabled ? {document, sourceUuid: flags.sourceTokenUuid, fudge, targets: new Set()} : undefined;
    try {
        return wrapped(template, ...args);
    } finally {
        activeCone = previous;
    }
}

function edgeCrossesFootprint(shape, origin, direction, length) {
    let dx = Math.cos(direction) * length;
    let dy = Math.sin(direction) * length;
    if (shape instanceof PIXI.Rectangle) {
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

    let radiusX = shape.radius ?? shape.width;
    let radiusY = shape.radius ?? shape.height;
    let x = (origin.x - shape.x) / radiusX;
    let y = (origin.y - shape.y) / radiusY;
    dx /= radiusX;
    dy /= radiusY;
    let closest = Math.max(0, Math.min(1, -(x * dx + y * dy) / (dx * dx + dy * dy)));
    return Math.hypot(x + dx * closest, y + dy * closest) < 1;
}

function bothEdgesCross(token, origin, heading, aperture, length) {
    if (length <= 0 || aperture <= 0 || aperture >= Math.PI) return false;
    let localOrigin = {x: origin.x - token.document.x, y: origin.y - token.document.y};
    let shape = token.getShape();
    let halfAngle = aperture / 2;
    return edgeCrossesFootprint(shape, localOrigin, heading - halfAngle, length) &&
        edgeCrossesFootprint(shape, localOrigin, heading + halfAngle, length);
}

function collectPointBlankTarget(wrapped, token, unitToPx, precision, elevation) {
    let points = wrapped(token, unitToPx, precision, elevation);
    if (!activeCone || !LevelsVolumetricTemplates.tools.toggleVolumetric || token.document.uuid === activeCone.sourceUuid) {
        return points;
    }

    let {x, y, direction, angle, distance} = activeCone.document;
    let gapX = Math.max(token.x - x, x - (token.x + token.w), 0);
    let gapY = Math.max(token.y - y, y - (token.y + token.h), 0);
    let gap = Math.hypot(gapX, gapY);
    if (gap > Math.max(1, activeCone.fudge * unitToPx)) return points;

    let origin = {x, y, z: elevation};
    let heading = Math.toRadians(direction);
    let aperture = Math.toRadians(angle);
    let length = distance * unitToPx;
    let crosses = bothEdgesCross(token, origin, heading, aperture, length);
    let atConeHeight = elevation >= token.document.elevation * unitToPx && elevation <= token.losHeight * unitToPx;
    if ((crosses && atConeHeight) || ((gap <= 1 || crosses) &&
        points.some(point => VolumetricTemplates.computeCone(origin, heading, length, point, aperture)))) {
        activeCone.targets.add(token.id);
    }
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
