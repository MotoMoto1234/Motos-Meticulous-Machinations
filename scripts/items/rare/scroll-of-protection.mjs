import {sceneFeet, withinFeet, pushInScene, feetLabel} from "../../lib/utilities/distance.mjs?mmm=809d70322e7e450942f5";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";

let moduleId = "motos-meticulous-machinations";
let macro = "mmmRareScrollOfProtection";
let resolved = new WeakSet();

function wardState(effect) {
    return effect.flags[moduleId]?.protectionWard;
}

function affected(effect, token) {
    let state = wardState(effect);
    return token?.actor && state && !state.exempt?.[token.actor.id] && chrisPremades.utils.actorUtils.typeOrRace(token.actor) === state.creatureType;
}

async function read({workflow}) {
    if (resolved.has(workflow) || workflow.aborted) return;
    if (workflow.activity.id !== "ReadWardScroll01") return;
    resolved.add(workflow);
    let {effectUtils, itemUtils} = chrisPremades.utils;
    let template = workflow.item.effects.get("ScrollWardEffect");
    let data = template.toObject();
    delete data._id;
    data.origin = workflow.item.uuid;
    data.flags[moduleId].protectionWard.bearer = workflow.token.document.uuid;
    let ward = await effectUtils.createEffect(workflow.actor, data);
    if (!ward) return;
    let challenge = workflow.item.system.activities.find(activity => activity.type === "save").toObject();
    challenge.midiProperties = {...challenge.midiProperties, automationOnly: false};
    await itemUtils.createItems(workflow.actor, [{
        type: "feat", name: "Challenge " + workflow.item.name, img: workflow.item.img,
        system: {activities: {[challenge._id]: challenge}},
        flags: {[moduleId]: {protectionWardUuid: ward.uuid}, "chris-premades": {macros: {midi: {item: [macro]}}}}
    }], {parentEntity: ward});
}

async function check({workflow}) {
    if (workflow.activity.id === "ReadWardScroll01") {
        if (workflow.token) return;
        ui.notifications.warn("Place the reader's token on the scene first.");
        return true;
    }
    if (workflow.activity.type !== "save") return;
    let uuid = workflow.item.flags[moduleId]?.protectionWardUuid;
    let ward = uuid && await fromUuid(uuid);
    let target = workflow.targets.first();
    let bearer = ward && fromUuidSync(wardState(ward).bearer)?.object;
    let distance = bearer && target && chrisPremades.utils.tokenUtils.getDistance(bearer, target);
    if (ward?.active && target && workflow.targets.size === 1 && affected(ward, target) && withinFeet(distance, 10)) {
        workflow.mmmProtectionWard = ward;
        return;
    }
    ui.notifications.warn(`Target one affected challenger within ${feetLabel(5)} of the emanation.`);
    return true;
}

async function allowPassage({workflow}) {
    let ward = workflow.mmmProtectionWard;
    let target = workflow.targets.first();
    if (!ward?.active || workflow.aborted || !target || !workflow.saves.has(target)) return;
    await chrisPremades.utils.genericUtils.update(ward, {["flags." + moduleId + ".protectionWard.exempt." + target.actor.id]: true});
}

async function readerMoved({trigger}) {
    if (trigger.token.document.uuid !== wardState(trigger.entity)?.bearer) return;
    let nearby = chrisPremades.utils.tokenUtils.findNearby(trigger.token, sceneFeet(canvas.scene, 5), "all", {includeIncapacitated: true});
    if (nearby.some(token => affected(trigger.entity, token))) await chrisPremades.utils.genericUtils.remove(trigger.entity);
}

async function entered({trigger}) {
    if (trigger.token.document.uuid !== wardState(trigger.entity)?.bearer || !affected(trigger.entity, trigger.target) || !withinFeet(trigger.distance, 5)) return;
    await pushInScene(trigger.token, trigger.target, sceneFeet(trigger.token.document.parent, 10) - trigger.distance);
}

async function protectTargets({workflow}) {
    if (!workflow.token || !workflow.targets.size) return;
    let tokens = workflow.token.document.parent.tokens.contents;
    let wards = tokens.filter(doc => doc.object && doc.actor?.appliedEffects.some(effect => effect.active && wardState(effect)?.bearer === doc.uuid && affected(effect, workflow.token))).map(doc => doc.object);
    if (!wards.length) return;
    let targets = [...workflow.targets].filter(target => !wards.some(bearer => {
        let distance = chrisPremades.utils.tokenUtils.getDistance(bearer, target);
        return withinFeet(distance, 5);
    }));
    if (targets.length !== workflow.targets.size) await chrisPremades.utils.workflowUtils.updateTargets(workflow, targets);
}

registerItemMacros({
    identifier: macro, name: "Scroll of Protection",
    midi: {
        item: [{pass: "preItemRoll", priority: 50, macro: check}, {pass: "rollFinished", priority: 50, macro: read}, {pass: "rollFinished", priority: 51, macro: allowPassage}],
        actor: [{pass: "scenePreambleComplete", priority: 80, macro: protectTargets}]
    },
    movement: [
        {pass: "moved", priority: 50, macro: readerMoved},
        {pass: "movedNear", get distance() { return sceneFeet(canvas.scene, 5); }, priority: 50, macro: entered}
    ]
});
