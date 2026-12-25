import {ask} from "../lib/utilities/prompts.mjs?mmm=4f20b322f76d35425579";
import {feetLabel, rangeInFeet, withinFeet} from "../lib/utilities/distance.mjs?mmm=4f20b322f76d35425579";
import {canSeePoint} from "../lib/utilities/token.mjs?mmm=4f20b322f76d35425579";

let escape = value => foundry.utils.escapeHTML(String(value ?? ""));
let banner = item => ({feature: "reflectMagic", stage: "redirect", img: item.img});
let originalTokens = new WeakMap();

function restoreSource(workflow) {
    let source = originalTokens.get(workflow);
    if (!source) return;
    workflow.token = source;
    originalTokens.delete(workflow);
}

Hooks.on("midi-qol.AttackRollComplete", restoreSource);
Hooks.on("midi-qol.preRollFinished", restoreSource);
Hooks.on("midi-qol.preAbort", restoreSource);

function areaTargets(workflow, origin, trigger) {
    let {activity, templateUuids} = workflow;
    let affects = activity.target.affects;
    let type = activity.midiProperties?.autoTargetType;
    if (!type || type === "any") type = ["ally", "enemy"].includes(affects.type) ? affects.type : "any";
    let mode = activity.midiProperties?.autoTargetAction;
    if (!mode || mode === "default") mode = MidiQOL.configSettings().autoTarget;
    if (!mode || mode === "none") mode = "wallsBlock";
    let previous = game.modules.get("levelsvolumetrictemplates")?.active && Array.from(game.user.targets, t => t.id);
    try {
        return MidiQOL.computeTargetsFromTemplates(templateUuids, origin,
            !trigger && !!affects.special?.split(";").includes("-self"), trigger ? "any" : type, mode);
    } finally {
        if (previous) canvas.tokens.setTargets(previous);
    }
}

export function affected(workflow) {
    let targets = new Set(workflow.targets);
    if (workflow.templateUuids?.length) {
        for (let token of areaTargets(workflow, workflow.token, true)) targets.add(token);
    }
    return targets;
}

function rangeLimit(activity) {
    let range = activity.range;
    if (range.units === "touch") return 5;
    if (["any", "spec"].includes(range.units)) return range.units === "any" ? Infinity : NaN;
    return rangeInFeet(range, NaN, true);
}

function needsSight(item) {
    return /\byou can see\b/i.test(item.system.description?.value ?? "");
}

function legal(activity, reactor, token) {
    if (!token?.actor || token.destroyed || !MidiQOL.isTargetable(token) ||
        token.document.parent !== reactor.document.parent || !token.document.parent.tokens.has(token.id)) return false;
    let {type, special} = activity.target.affects;
    if (!token.actor.system.isCreature && !(["creatureOrObject", "any"].includes(type) && token.actor.type === "vehicle")) return false;
    if (special?.split(";").includes("-self") && reactor === token) return false;
    if (type === "ally" && token.document.disposition !== reactor.document.disposition) return false;
    if (type === "enemy" && token.document.disposition !== -reactor.document.disposition &&
        token.document.disposition !== CONST.TOKEN_DISPOSITIONS.SECRET) return false;
    if (token.actor.statuses.has("coverTotal") || (needsSight(activity.item) && !MidiQOL.canSee(reactor, token))) return false;
    let result = MidiQOL.checkActivityRange(activity, reactor, new Set([token]), false);
    if (result.result === "fail" || (result.attackingToken && result.attackingToken !== reactor)) return false;
    let distance = MidiQOL.getDistance(reactor, token, {wallsBlock: true, includeCover: true});
    return withinFeet(distance, rangeLimit(activity), reactor.document.parent);
}

async function pickCreatures(workflow, reactor, item, session) {
    let {activity, targets} = workflow;
    if (!targets.size || !["creature", "ally", "enemy", "creatureOrObject", "any"].includes(activity.target.affects.type)) return;
    let selected = [];
    let eligible = t => !selected.includes(t) && legal(activity, reactor, t) &&
        (selected.length + 1 < targets.size || selected.some(token => !targets.has(token)) || !targets.has(t));
    while (session.valid() && selected.length < targets.size) {
        let candidates = canvas.tokens.placeables.filter(eligible);
        if (candidates.length < targets.size - selected.length) return;
        let result = await ask(session, {
            title: "Reflect Magic · Choose a target",
            reaction: banner(item),
            content: `<p>Choose target <strong>${selected.length + 1} of ${targets.size}</strong> from your space. Check any special spell restrictions. Cancel for GM resolution.</p>`,
            inputs: [["radio", candidates.map(token => ({name: token.id, label: escape(token.name),
                options: {image: token.document.texture?.src}})), {radioName: "recipient", displayAsRows: true}]],
            requiredRadio: {name: "recipient", buttons: ["true"]}, buttons: "okCancel"
        });
        if (!result?.buttons) return;
        let choice = candidates.find(t => t.id === result.recipient);
        if (choice && eligible(choice)) selected.push(choice);
    }
    if (session.valid() && selected.every(t => legal(activity, reactor, t))) return {tokens: selected};
}

async function pickArea(workflow, reactor, item, session) {
    let {activity, templateUuids} = workflow;
    if (templateUuids.length !== 1 || Number(activity.target.affects.count) > 0 || activity.target.affects.choice) return;
    let doc = fromUuidSync(templateUuids[0]), scene = reactor.document.parent;
    if (!doc?.object || doc.parent !== scene || !["circle", "cone", "ray", "rect"].includes(doc.t)) return;
    let anchored = activity.range.units === "self", aim = ["cone", "ray"].includes(doc.t);
    if (anchored && doc.t === "rect") return;
    let limit = rangeLimit(activity);
    if (!anchored && !(limit > 0)) return;
    let label = limit === Infinity ? "unlimited" : anchored ? "your space" : feetLabel(limit, scene);
    let point = (title, content) => ask(session, {
        title: "Reflect Magic · " + title, content: "<p>" + content + " Cancel for GM resolution.</p>",
        reaction: banner(item), point: {sceneId: scene.id, size: 0.5, drawOutline: true, rememberControlled: true, label: title}
    });
    let previous = {x: doc.x, y: doc.y, elevation: doc.elevation, direction: doc.direction};
    let valid = () => session.valid() && doc.object && Object.keys(previous).every(key => previous[key] === doc[key]);
    let feedback = "";
    while (valid()) {
        let origin = anchored ? {x: reactor.center.x, y: reactor.center.y} :
            await point("New origin · " + label, feedback + "Place the origin within range of your space.");
        if (!origin || !valid()) return;
        let elevation = reactor.document.elevation;
        if (!anchored) {
            let height = await ask(session, {
                title: "Reflect Magic · Area elevation", reaction: banner(item),
                content: "<p>Set the elevation of the new origin. Range includes height.</p>",
                inputs: [["text", [{name: "elevation", label: "Elevation (" + escape(scene.grid.units) + ")",
                    options: {currentValue: elevation}}]]], buttons: "okCancel"
            });
            if (!height?.buttons) return;
            elevation = Number(String(height.elevation).replace(",", "."));
            let distance = Math.hypot(canvas.grid.measurePath([reactor.center, origin]).distance, elevation - reactor.document.elevation);
            if (!Number.isFinite(elevation) || !scene.dimensions.sceneRect.contains(origin.x, origin.y) ||
                !withinFeet(distance, limit, scene) || reactor.checkCollision(origin, {type: "move", mode: "any"}) ||
                (needsSight(activity.item) && !canSeePoint(reactor, origin))) {
                feedback = "That point is out of range or blocked. ";
                continue;
            }
        }
        let update = {x: origin.x, y: origin.y, elevation};
        let destination = origin;
        if (aim) {
            destination = await point("Aim the area", feedback + "Pick a direction from the new origin.");
            if (!destination || !valid()) return;
            if (destination.x === origin.x && destination.y === origin.y) continue;
            update.direction = (Math.atan2(destination.y - origin.y, destination.x - origin.x) * 180 / Math.PI + 360) % 360;
        }
        if (!valid()) return;
        if (Object.keys(update).every(key => previous[key] === update[key])) {
            if (anchored && !aim) return;
            feedback = "Choose a different area. ";
            continue;
        }
        update.x = Math.round(update.x);
        update.y = Math.round(update.y);
        await chrisPremades.utils.genericUtils.update(doc, update);
        if (!session.valid() || !doc.object || doc.x !== update.x || doc.y !== update.y || doc.elevation !== update.elevation) return;
        return {tokens: areaTargets(workflow, reactor, false), destination};
    }
}

export async function redirect(workflow, reactor, item, session) {
    let {activity, item: incoming} = workflow;
    if (incoming.flags?.["chris-premades"]?.macros?.midi?.item?.length ||
        incoming.flags?.["midi-qol"]?.onUseMacroName || activity.macroData?.command ||
        !["attack", "save", "damage", "heal", "utility"].includes(activity.type)) return;
    let result = workflow.templateUuids?.length ? await pickArea(workflow, reactor, item, session) :
        activity.target.template?.type ? undefined : await pickCreatures(workflow, reactor, item, session);
    if (!result || !session.valid()) return;
    let {tokens, destination} = result;
    workflow.setTargets(new Set(tokens));
    workflow.preSelectedTargets = new Set(tokens.filter(token => workflow.preSelectedTargets?.has(token)));
    workflow.workflowOptions.ignoreUserTargets = true;
    workflow.workflowOptions.mmmReflected = true;
    workflow.weavebendReviewed = true;
    await chrisPremades.utils.genericUtils.updateTargets(tokens);
    workflow.targetDescriptors = dnd5e.utils.getTargetDescriptors();
    if (activity.attack) {
        workflow.longRangeAttack = MidiQOL.checkActivityRange(activity, reactor, workflow.targets, false).result === "dis";
    }
    originalTokens.set(workflow, workflow.token);
    workflow.token = reactor;
    try {
        for (let key of ["targetsCanSee", "tokenCanSee", "targetsCanSense", "tokenCanSense"]) workflow[key]?.clear();
        await activity.setupCanSeeSense({workflow});
    } catch (error) {
        restoreSource(workflow);
        throw error;
    }
    if (!activity.attack) restoreSource(workflow);
    return destination ? [destination] : tokens;
}
