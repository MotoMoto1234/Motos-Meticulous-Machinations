let aliases = new Map([
    ["feet", "ft"], ["foot", "ft"], ["miles", "mi"], ["mile", "mi"],
    ["meters", "m"], ["metres", "m"], ["meter", "m"], ["metre", "m"],
    ["kilometers", "km"], ["kilometres", "km"], ["kilometer", "km"], ["kilometre", "km"]
]);

export function lengthUnit(units) {
    let unit = String(units ?? "").trim().toLowerCase().replace(/\.$/, "");
    return aliases.get(unit) ?? (unit || "ft");
}

export function convertDistance(value, from, to) {
    from = lengthUnit(from);
    to = lengthUnit(to);
    if (!Number.isFinite(value)) return NaN;
    if (from === to) return value;
    return dnd5e.utils.convertLength(value, from, to);
}

export function sceneFeet(scene, feet) {
    return convertDistance(feet, "ft", scene?.grid?.units);
}

export function distanceInFeet(distance, scene) {
    let units = lengthUnit(scene?.grid?.units);
    if (units !== "ft" && !CONFIG.DND5E.movementUnits[units]) return NaN;
    return convertDistance(distance, units, "ft");
}

export function withinFeet(distance, feet, scene = globalThis.canvas?.scene) {
    return Number.isFinite(distance) && distance >= 0 && distanceInFeet(distance, scene) <= feet;
}

export function rangeInFeet(range, fallback, long = false) {
    let value = Number(long && range.long ? range.long : range.value);
    return value > 0 ? convertDistance(value, range.units, "ft") : fallback;
}

export function feetLabel(feet, scene = globalThis.canvas?.scene) {
    return Number(sceneFeet(scene, feet).toPrecision(10)) + " " + lengthUnit(scene?.grid?.units);
}

export async function aimInScene(options) {
    let {token, maxRange, centerpoint, crosshairsConfig, validityFunctions = []} = options;
    let scene = token.document.parent;
    let unit = lengthUnit(scene?.grid?.units);
    let {crosshairUtils} = chrisPremades.utils;
    if (unit === "ft") return crosshairUtils.aimCrosshair(options);
    let offset = centerpoint ? 0 : Math.floor(token.document.width / 2) * scene.grid.distance;
    let label = [crosshairsConfig?.label, maxRange + " " + unit].filter(Boolean).join(" · ");
    let point = await crosshairUtils.aimCrosshair({
        ...options, trackDistance: false, crosshairsConfig: {...crosshairsConfig, label},
        fudgeDistance: token.document.width % 2 ? sceneFeet(scene, 2.5) : 0
    });
    if (!point || point.cancelled || point.valid === false) return point;
    if (scene !== canvas.scene) return {...point, valid: false};
    let distance = canvas.grid.measurePath([centerpoint ?? token.center, point]).distance;
    let valid = distance >= 0 && distance <= maxRange + offset + 1e-6 &&
        !token.checkCollision(point, {origin: token.center, type: "move", mode: "any"}) &&
        validityFunctions.every(check => check(point));
    if (!valid) ui.notifications.warn("That destination is out of range, blocked or unavailable.");
    return {...point, valid};
}

export function pushInScene(source, target, distance, ray) {
    if (!Number.isFinite(distance) || distance <= 0) return;
    let step = sceneFeet(target.document.parent, 5);
    if (step > 0 && step !== 5 && distance > step) {
        let angle = ray?.angle ?? Math.atan2(target.center.y - source.center.y, target.center.x - source.center.x);
        while (distance > step) {
            let pixels = distance * canvas.dimensions.distancePixels;
            let end = {x: target.center.x + Math.cos(angle) * pixels, y: target.center.y + Math.sin(angle) * pixels};
            if (!target.checkCollision(end, {origin: target.center, type: "move", mode: "any"})) break;
            distance -= step;
        }
    }
    let {tokenUtils} = chrisPremades.utils;
    return ray ? tokenUtils.moveTokenAlongRay(target, ray, distance) : tokenUtils.pushToken(source, target, distance);
}
