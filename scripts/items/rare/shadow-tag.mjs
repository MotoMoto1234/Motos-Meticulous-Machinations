import {aimInScene, withinFeet, sceneFeet} from "../../lib/utilities/distance.mjs?mmm=24370fded662eafe645f";
import {registerMedkitRule} from "../../lib/utilities/medkit.mjs?mmm=24370fded662eafe645f";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";

let mod = "motos-meticulous-machinations";
let plans = new WeakMap();
function occupied(token, point) {
    let x = point.x - token.w / 2, y = point.y - token.h / 2;
    return canvas.tokens.placeables.some(other => other !== token && x < other.x + other.w && x + token.w > other.x && y < other.y + other.h && y + token.h > other.y);
}

async function prepare({workflow}) {
    let item = workflow.actor.items.get(workflow.item.id), source = workflow.token;
    if (!source || !item || item.system.quantity !== 1) { ui.notifications.warn("Use a single coin from its holder’s scene token."); return true; }
    let linked = item.flags[mod]?.taggedShadow;
    let target = linked ? (await fromUuid(linked))?.object : workflow.targets.first();
    if (!target?.actor || target === source || target.document.parent !== source.document.parent || target.actor.statuses.has("invisible")) {
        ui.notifications.warn("The tagged shadow must be present on the same scene and visible as a shadow."); return true;
    }
    let tagging = workflow.activity.id === "BindShadowTag001";
    let distance = chrisPremades.utils.tokenUtils.getDistance(source, target, {wallsBlock: false});
    if (!withinFeet(distance, tagging ? 10 : 1000) || (tagging && (linked || workflow.targets.size !== 1 || !chrisPremades.utils.tokenUtils.canSee(source, target))) || (!tagging && !linked)) return true;
    if (tagging) { plans.set(workflow, {target, tagging}); return; }
    let pull = workflow.activity.type === "save";
    if (pull && (workflow.targets.size !== 1 || workflow.targets.first() !== target)) { ui.notifications.warn("Target the tagged creature for its Charisma save."); return true; }
    let moving = pull ? target : source, center = pull ? source : target;
    let point = await aimInScene({token: center, maxRange: sceneFeet(center.document.parent, pull ? 15 : 5),
        crosshairsConfig: {label: pull ? "Choose visible, unoccupied solid ground" : "Choose a space beside the tagged creature", size: moving.document.width}});
    if (!point?.valid || point.cancelled || occupied(moving, point) || (pull && source.checkCollision(point, {type: "sight"}))) return true;
    plans.set(workflow, {pull, moving, point, target});
}
async function finish({workflow}) {
    let plan = plans.get(workflow); plans.delete(workflow);
    let item = workflow.actor.items.get(workflow.item.id);
    if (!item || !plan || workflow.aborted) return;
    let {effectUtils, genericUtils} = chrisPremades.utils;
    if (plan.tagging) {
        if (item.flags[mod]?.taggedShadow) return;
        let effect = await effectUtils.createEffect(workflow.actor, {name: "Shadow Tag · Dark Coin", origin: item.uuid, img: item.img, duration: {seconds: 86400},
            flags: {"chris-premades": {macros: {effect: ["mmmDarkCoinExpiry"]}}}});
        if (effect) await item.update({["flags." + mod + ".taggedShadow"]: plan.target.document.uuid, ["flags." + mod + ".shadowTimer"]: effect.uuid});
        return;
    }
    if (item.flags[mod]?.taggedShadow !== plan.target.document.uuid) return;
    if ((!plan.pull || workflow.failedSaves?.has(plan.target)) && !occupied(plan.moving, plan.point)) {
        await genericUtils.update(plan.moving.document, {x: plan.point.x - plan.moving.w / 2, y: plan.point.y - plan.moving.h / 2}, {teleport: true});
    }
    let timer = await fromUuid(item.flags[mod].shadowTimer);
    await genericUtils.remove(item);
    if (timer) await genericUtils.remove(timer);
}
async function expire({trigger}) {
    if (trigger.options?.["expiry-reason"] !== "times-up:expired") return;
    let item = await fromUuid(trigger.entity.origin);
    if (item?.flags[mod]?.shadowTimer !== trigger.entity.uuid) return;
    let roll = await new Roll("1d100").evaluate();
    await roll.toMessage({speaker: ChatMessage.getSpeaker({actor: item.actor}), flavor: "Shadow Tag · coin returns on 1–50"});
    if (roll.total <= 50) await chrisPremades.utils.genericUtils.update(item, {["flags." + mod + ".-=taggedShadow"]: null, ["flags." + mod + ".-=shadowTimer"]: null});
    else await chrisPremades.utils.genericUtils.remove(item);
}

registerItemMacros({identifier: "mmmRareShadowTag", name: "Shadow Tag", midi: {item: [
    {pass: "preItemRoll", priority: 30, macro: prepare}, {pass: "rollFinished", priority: 50, macro: finish}
]}});
registerItemMacros({identifier: "mmmDarkCoinExpiry", name: "Shadow Tag", effect: [{pass: "deleted", priority: 50, macro: expire}]});

registerMedkitRule("shadowTag", ["taggedShadow", "shadowTimer"]);
