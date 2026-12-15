import {sceneFeet} from "../../lib/utilities/distance.mjs?mmm=809d70322e7e450942f5";
export {sceneFeet};

export function feetInPixels(scene, feet = 1) {
    return sceneFeet(scene, feet) * scene.grid.size / scene.grid.distance;
}

export function distanceFromTokenInPixels(token, point) {
    let offsets = token.getOccupiedGridSpaceOffsets();
    let distance = center => Math.hypot(center.x - point.x, center.y - point.y);
    if (!offsets.length) return distance(token.getCenterPoint());

    let nearest = Infinity;
    for (let offset of offsets) {
        let center = token.parent.grid.getCenterPoint(offset);
        nearest = Math.min(nearest, distance(center));
    }
    return nearest;
}

export function canSpendPlacedItem(item, quantity) {
    return Number.isInteger(quantity) && quantity > 0 && item?.system.quantity === quantity
        && item.actor?.items.get(item.id) === item && item.system.uses.value > 0;
}

export function requirePlacementActivity(item, activityId) {
    let activity = item.system.activities?.get(activityId);
    let targets = activity?.consumption?.targets;
    let cost = targets?.[0];
    if (typeof activity?.consume !== "function" || targets?.length !== 1 || cost?.type !== "itemUses"
        || (cost.target && cost.target !== item.id) || Number(cost.value) !== 1) {
        throw new Error(`Check the hidden activity on ${item.name}. It must spend one use of this item.`);
    }
    return activity;
}

export async function spendPlacedItem(item, activityId, quantity) {
    let activity = requirePlacementActivity(item, activityId);
    let {actor, id} = item;
    let failure;
    try {
        await activity.consume({consume: {resources: true}}, {});
    } catch (error) {
        failure = error;
    }

    // A post-consumption hook can fail after the system has spent the item.
    let remaining = actor.items.get(id)?.system.quantity ?? 0;
    if (remaining !== quantity - 1) throw failure ?? new Error("The item could not be spent.");
}
