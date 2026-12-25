import {registerMedkitRule} from "../../lib/utilities/medkit.mjs?mmm=4f20b322f76d35425579";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {owned, pick, warn} from "../../lib/utilities/activity.mjs?mmm=4f20b322f76d35425579";
import {identifier, moduleId, spendOne} from "../../lib/utilities/item.mjs?mmm=4f20b322f76d35425579";
import {distanceInFeet} from "../../lib/utilities/token.mjs?mmm=4f20b322f76d35425579";

let choices = new WeakMap();
let travelling = new WeakSet();
let linkOf = item => item.flags[moduleId]?.circle;
let usable = item => item && item.system.quantity > 0 && !item.system.uses.spent;
let atToken = token => ({...token.center, elevation: token.document.elevation});

function nearCircle(region, token) {
    if (region.parent !== token.document.parent) return false;
    let point = atToken(token);
    if (region.testPoint(point)) return true;
    let scene = region.parent;
    let dz = distanceInFeet(Math.max(0, (region.elevation.bottom ?? -Infinity) - point.elevation,
        point.elevation - (region.elevation.top ?? Infinity)), scene);
    if (!(dz <= 10)) return false;
    let radius = Math.sqrt(100 - dz ** 2) * scene.grid.size / distanceInFeet(scene.grid.distance, scene);
    return region.polygonTree.testCircle(point, radius) >= 0;
}

function stacks(workflow) {
    let tile = owned(workflow);
    if (!usable(tile)) return [];
    return [tile, ...workflow.actor.items.filter(item =>
        item !== tile && identifier(item) === identifier(tile) && usable(item) && !linkOf(item))];
}

async function trip(workflow, item) {
    let link = linkOf(item);
    let origin = link && await fromUuid(link.origin);
    let destination = link && await fromUuid(link.destination);
    let token = workflow.token;
    if (!token?.document.isOwner || !origin || !destination || origin.parent !== token.document.parent || !origin.testPoint(atToken(token))) return;
    if (origin.parent !== destination.parent && !(game.user.can("TOKEN_CREATE") && game.user.can("TOKEN_DELETE"))) return;
    return destination;
}

async function prepareGlyph({workflow}) {
    let item = owned(workflow);
    if (!usable(item) || !workflow.token) return warn("Use an unspent tile from a token at the circle.");
    if (workflow.activity.name !== "Link Circle Regions") {
        let destination = await trip(workflow, item);
        if (!destination) return warn("Stand in the linked origin circle with an accessible destination. Cross-scene trips require token permissions.");
        choices.set(workflow, {destination: destination.uuid, origin: linkOf(item).origin, travel: true});
        return;
    }
    let circles = workflow.token.document.parent.regions.filter(region => nearCircle(region, workflow.token));
    if (!circles.length) return warn("Stand within 10 feet of an origin circle region.");
    let origin = await pick(workflow, "Choose the origin circle.", circles.map(r => [r.name, r.uuid]));
    if (!origin) return true;
    let regions = game.scenes.contents.flatMap(scene => scene.regions.contents).filter(r => r.uuid !== origin);
    if (!regions.length) return warn("Create a destination region first.");
    let destination = await pick(workflow, "Choose the predetermined destination.", regions.map(r => [r.parent.name + " · " + r.name, r.uuid]));
    if (!destination) return true;
    let max = Math.min(workflow.actor.system.attributes.prof, stacks(workflow).reduce((sum, tile) => sum + tile.system.quantity, 0));
    if (!(max >= 1)) return true;
    let count = max === 1 ? 1 : Number(await pick(workflow, "How many tiles do you link?", Array.from({length: max}, (_, i) => [String(i + 1), String(i + 1)])));
    if (!Number.isInteger(count) || count < 1 || count > max) return true;
    choices.set(workflow, {origin, destination, count});
}

async function finishGlyph({workflow}) {
    let choice = choices.get(workflow);
    choices.delete(workflow);
    let item = owned(workflow);
    if (!choice || workflow.aborted || !usable(item) || travelling.has(workflow.actor)) return;
    travelling.add(workflow.actor);
    try {
        if (choice.travel) {
            let destination = await trip(workflow, item);
            if (destination?.uuid !== choice.destination || linkOf(item)?.origin !== choice.origin) return;
            let arrival = await destination.teleportToken(workflow.token.document);
            if (arrival?.parent !== destination.parent || !destination.testPoint({...arrival.getCenterPoint(), elevation: arrival.elevation})) return;
            let tile = arrival.actor?.items.get(item.id);
            if (usable(tile)) await spendOne(tile);
            return;
        }
        let origin = await fromUuid(choice.origin);
        if (!origin || !workflow.token || !nearCircle(origin, workflow.token) || !await fromUuid(choice.destination)) return;
        let remaining = choice.count;
        let changes = [];
        let remainder;
        for (let tile of stacks(workflow)) {
            let quantity = Math.min(remaining, tile.system.quantity);
            if (tile.system.quantity > quantity) {
                remainder = tile.toObject();
                delete remainder._id;
                remainder.system.quantity -= quantity;
            }
            changes.push({_id: tile.id, "system.quantity": quantity, ["flags." + moduleId + ".circle"]: {origin: choice.origin, destination: choice.destination}});
            remaining -= quantity;
            if (!remaining) break;
        }
        if (remaining || choice.count > workflow.actor.system.attributes.prof) return;
        let extras = remainder ? await workflow.actor.createEmbeddedDocuments("Item", [remainder]) : [];
        try {
            await workflow.actor.updateEmbeddedDocuments("Item", changes);
        } catch (error) {
            if (extras.length) await workflow.actor.deleteEmbeddedDocuments("Item", extras.map(tile => tile.id));
            throw error;
        }
    } finally {
        travelling.delete(workflow.actor);
    }
}

registerItemMacros({
    identifier: "mmmCommonGlyphOfWaywardTravels",
    name: "Glyph of Wayward Travels",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareGlyph},
        {pass: "rollFinished", priority: 50, macro: finishGlyph}
    ]}
});

registerMedkitRule("glyphOfWaywardTravels", ["circle"]);
