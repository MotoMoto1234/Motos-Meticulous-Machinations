export const movementTypes = new Set(["walk", "fly", "climb", "swim", "burrow", "crawl", "jump"]);

function position(point, scale) {
    return [point.x, point.y, (point.elevation ?? 0) * scale];
}

const vector = (a, b) => b.map((value, index) => value - a[index]);
const dot = (a, b) => a.reduce((sum, value, index) => sum + value * b[index], 0);
const squaredDistance = (a, b) => dot(vector(a, b), vector(a, b));

export function chargeDistance(history, {measure, scale = 1, target, barrier, distanceOnly = false}) {
    if (history.length < 2) return 0;
    if (distanceOnly) {
        let distance = 0;
        let path = [history[0]];
        for (const waypoint of history.slice(1)) {
            if (movementTypes.has(waypoint.action) && !waypoint.forced) {
                path.push(waypoint);
            } else {
                if (path.length > 1) distance += measure(path);
                path = [waypoint];
            }
        }
        if (path.length > 1) distance += measure(path);
        return distance;
    }
    if (!target) return 0;
    const last = history.length - 1;
    const stop = barrier ? history.findLastIndex(point => point.movementId === barrier) : 0;
    const destination = position(target, scale);
    let start = last;
    let direction;
    for (let index = last; index > Math.max(0, stop); index--) {
        const waypoint = history[index];
        if (!movementTypes.has(waypoint.action) || waypoint.forced) break;
        const from = position(history[index - 1], scale);
        const to = position(waypoint, scale);
        const segment = vector(from, to);
        const length = Math.sqrt(dot(segment, segment));
        if (!length) continue;
        if (squaredDistance(to, destination) >= squaredDistance(from, destination)) break;
        const unit = segment.map(value => value / length);
        if (dot(unit, vector(to, destination)) < -0.001) break;
        if (direction && dot(unit, direction) < 0.999) break;
        direction = unit;
        start = index - 1;
    }
    return start < last ? measure(history.slice(start)) : 0;
}

export function pushDestination(source, target, distance) {
    const scene = target.document.parent;
    if (canvas.scene !== scene || source.document.parent !== scene) return;
    const grid = canvas.grid;
    const from = target.center;
    const away = {x: from.x - source.center.x, y: from.y - source.center.y};
    const length = Math.hypot(away.x, away.y);
    if (!length || !grid.distance) return;
    const scale = grid.size / grid.distance;
    const step = grid.isGridless ? Math.min(1, distance) : grid.distance;
    for (let amount = distance; amount > 0; amount -= step) {
        const position = {
            x: from.x + (away.x * amount * scale / length) - target.w / 2,
            y: from.y + (away.y * amount * scale / length) - target.h / 2
        };
        const point = grid.isGridless ? position : grid.getSnappedPoint(position, {mode: CONST.GRID_SNAPPING_MODES.TOP_LEFT_CORNER});
        const center = {x: point.x + target.w / 2, y: point.y + target.h / 2};
        const measured = grid.measurePath([from, center]).distance;
        if (measured <= 0 || measured > distance + 0.01 ||
            target.checkCollision(center, {origin: from, type: "move", mode: "any"})) continue;
        const bounds = canvas.dimensions.sceneRect;
        if (!bounds.contains(point.x, point.y) || !bounds.contains(point.x + target.w - 1, point.y + target.h - 1)) continue;
        const occupied = scene.tokens.some(document => {
            if (document === target.document || document.elevation !== target.document.elevation) return false;
            const width = document.width * grid.size;
            const height = document.height * grid.size;
            return document.x < point.x + target.w && document.x + width > point.x &&
                document.y < point.y + target.h && document.y + height > point.y;
        });
        if (!occupied) return point;
    }
}
