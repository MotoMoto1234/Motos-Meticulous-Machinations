import {prepareConsumableTrigger, resolveConsumableTrigger} from "../shared/consumable-activity.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {mod, owned, pick, state, warn} from "../shared/consumable-activity.mjs";

async function prepareGlyph(w, p) {
    let item = owned(w);

    if (w.activity.name === "Link Circle Regions") {
        if (!w.token || !item) return warn("Use this from the creator’s token beside the circle.");
        let grid = w.token.document.parent.grid,
            step = grid.size / grid.distance;
        let circles = w.token.document.parent.regions.filter((region) => {
            let center = {...w.token.center, elevation: w.token.document.elevation};
            if (region.testPoint(center)) return true;
            for (let r = 2.5; r <= 10; r += 2.5)
                for (let angle = 0; angle < 360; angle += 15) {
                    let rad = (angle * Math.PI) / 180;
                    if (
                        region.testPoint({
                            x: center.x + Math.cos(rad) * r * step,
                            y: center.y + Math.sin(rad) * r * step,
                            elevation: center.elevation
                        })
                    )
                        return true;
                }
            return false;
        });
        let regions = game.scenes.contents.flatMap((scene) => scene.regions.contents);
        let options = regions.map((region) => [region.parent.name + " · " + region.name, region.uuid]);
        if (!circles.length) return warn("Stand within 10 feet of the origin circle’s scene region.");
        let origin = await pick(
            w,
            "Choose the origin circle within 10 feet of the creator.",
            circles.map((d) => [d.name, d.uuid])
        );
        if (!origin) return true;
        let destination = await pick(w, "Choose the predetermined destination region.", options);
        if (destination) await item.setFlag(mod, "circle", {origin, destination});
        return true;
    }
    let link = state(item).circle;
    let origin = link && (await fromUuid(link.origin)),
        dest = link && (await fromUuid(link.destination));
    if (
        !w.token ||
        !origin ||
        !dest ||
        origin.parent !== w.token.document.parent ||
        !origin.testPoint({...w.token.center, elevation: w.token.document.elevation})
    )
        return warn("Stand inside the linked origin circle. Use Link Circle Regions to configure this tile.");
    if (origin.parent !== dest.parent && !(game.user.can("TOKEN_CREATE") && game.user.can("TOKEN_DELETE")))
        return warn("A GM can use this tile for a cross-scene trip.");
    p.dest = dest;
}

async function applyGlyph(w, p) {
    await p.dest.teleportToken(w.token.document);
}

export {applyGlyph, prepareGlyph};

export let glyphActivities = {preItemRoll: prepareGlyph, rollFinished: applyGlyph};

registerItemMacros({
    identifier: "mmmCommonGlyphOfWaywardTravels",
    name: "Glyph of Wayward Travels",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareConsumableTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveConsumableTrigger}
        ]
    }
});
