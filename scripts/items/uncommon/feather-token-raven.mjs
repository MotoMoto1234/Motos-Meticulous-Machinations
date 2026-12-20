import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";
import {distanceInFeet, prepareSingleSummon} from "../../lib/utilities/token.mjs?mmm=c2c558221e75cd487e16";
import {bindMonsterProfile} from "../../lib/utilities/compendium.mjs?mmm=c2c558221e75cd487e16";
import {state, remove} from "../../lib/utilities/effect.mjs?mmm=c2c558221e75cd487e16";
import {warn} from "../../lib/utilities/activity.mjs?mmm=c2c558221e75cd487e16";

async function release(context) {
    if (await prepareSingleSummon(context)) return true;
    let {workflow} = context;
    if (!workflow.activity.getUsageToken()) return warn("Place the holder's token before releasing the raven.");
    if (!await bindMonsterProfile(workflow.actor.items.get(workflow.item.id), workflow.activity, "Raven",
        "Compendium.dnd5e.actors24.Actor.mmRaven000000000")) return true;
}

export function prepareRaven(recipe, config, mod, activity) {
    if (!recipe.raven) return;
    let holder = activity.getUsageToken();
    if (!holder) return false;
    config.tokenUpdates.sight = {...config.tokenUpdates.sight, enabled: true};
    config.tokenUpdates["flags." + mod + ".ravenHolder"] = holder.uuid;
    for (let user of game.users) {
        if (!user.isGM && activity.actor.testUserPermission(user, "OWNER"))
            config.actorUpdates["ownership." + user.id] = CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER;
    }
}

let ravens = new Map();

export function trackRaven(raven, active) {
    let holder = state(raven).ravenHolder;
    if (!holder) return;
    if (active) {
        if (!ravens.has(holder)) ravens.set(holder, new Set());
        ravens.get(holder).add(raven);
    } else {
        let birds = ravens.get(holder);
        birds?.delete(raven);
        if (!birds?.size) ravens.delete(holder);
    }
}

async function checkRange(raven, holder) {
    if (!holder || holder.parent !== raven.parent) return;
    let scene = raven.parent;
    let distance = scene.grid.measurePath([holder.getCenterPoint(), raven.getCenterPoint()]).distance;
    if (distanceInFeet(distance, scene) > 5280) await remove(raven);
}

Hooks.on("updateToken", async (doc, changes) => {
    if (!ravens.size || game.user.id !== game.users.activeGM?.id ||
        (changes.x === undefined && changes.y === undefined && changes.elevation === undefined)) return;
    let holder = state(doc).ravenHolder;
    if (holder) await checkRange(doc, await fromUuid(holder));
    for (let bird of ravens.get(doc.uuid) ?? []) await checkRange(bird, doc);
});

registerItemMacros({
    identifier: "mmmUncommonFeatherTokenRaven",
    name: "Feather Token (Raven)",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: release}
    ]}
});
