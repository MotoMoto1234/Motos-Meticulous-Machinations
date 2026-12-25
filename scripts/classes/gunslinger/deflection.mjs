import {registerItemMacros} from "../../items/shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {buttons, promptSession} from "../../lib/utilities/prompts.mjs?mmm=4f20b322f76d35425579";
import {spendReaction} from "../../game-mechanics/reaction-casts.mjs?mmm=4f20b322f76d35425579";
import {claim} from "../../lib/utilities/effect.mjs?mmm=4f20b322f76d35425579";
import {withinFeet} from "../../lib/utilities/distance.mjs?mmm=4f20b322f76d35425579";
import {animate, config, faces, feature, held, moduleId, privateRoll, reserve, risk} from "./risk.mjs?mmm=4f20b322f76d35425579";

let deft = "deftDeflectionManeuver";
let skin = "riskGunslinger";
let setting = "deftDeflectionRequests";

Hooks.once("init", () => {
    game.settings.register(moduleId, setting, {
        name: "Deft Deflection Reaction Requests",
        hint: "Ask the ally who was hit to choose a Gunslinger before offering the Reaction. When disabled, ask eligible Gunslingers directly.",
        scope: "world", config: true, restricted: true, type: Boolean, default: false
    });
});

function hit(workflow, target) {
    if (workflow.aborted || !workflow.token || !workflow.attackRoll || workflow.isCritical || workflow.isFumble ||
        workflow.diceRoll === 20 || !workflow.hitTargets.has(target)) return;
    let row = workflow.hitDisplayData?.[target.document.uuid];
    if (Number.isFinite(row?.ac) && Number.isFinite(workflow.attackTotal)) return row;
}

export function passesFilters(item, target, required, die, available) {
    let hp = target.actor.system.attributes.hp;
    let threshold = config(item, "allyHealth");
    if (threshold === "half" && !(hp.value < hp.max / 2)) return false;
    if (threshold === "quarter" && !(hp.value < hp.max / 4)) return false;
    if (config(item, "charactersOnly") && target.actor.type !== "character") return false;
    if (available <= reserve(item)) return false;
    let minimum = config(item, "minimumChance");
    let successes = Math.max(0, die - Math.max(1, required) + 1);
    if (minimum === "any") return true;
    if (!successes) return false;
    return minimum === "half" ? successes * 2 >= die : minimum === "quarter" ? successes * 4 >= die : true;
}

function eligible(workflow, target, source, item, self) {
    let row = hit(workflow, target);
    let actor = source.actor;
    let scene = target.document.parent;
    if (!row || !actor || scene.tokens.get(target.id)?.object !== target || scene.tokens.get(source.id)?.object !== source ||
        feature(actor, self ? skin : deft) !== item) return false;
    let {actorUtils, tokenUtils} = chrisPremades.utils;
    let available = risk(actor)?.system.uses.value;
    let die = faces(actor);
    if (!(available > 0) || die < 2 || actorUtils.hasUsedReaction(actor) || MidiQOL.checkIncapacitated(actor, false, false)) return false;
    if (self) return actor.classes.gunslinger?.system.levels >= 2 && tokenUtils.canSee(target, workflow.token);
    let side = target.document.disposition;
    if (target.actor.uuid === actor.uuid || source.document.disposition !== side || ![1, -1].includes(side) ||
        !held(actor) || !passesFilters(item, target, Math.floor(workflow.attackTotal - row.ac) + 1, die, available)) return false;
    let distance = MidiQOL.getDistance(source, target, {wallsBlock: false, includeCover: false});
    return withinFeet(distance, 30, scene) && tokenUtils.canSee(target, workflow.token);
}

async function protect(workflow, target, source, item, self) {
    let id = self ? skin : deft;
    let actor = source.actor;
    let phase = workflow.currentAction;
    let row = hit(workflow, target);
    let die = faces(actor);
    let valid = () => workflow.currentAction === phase && hit(workflow, target) === row &&
        source.actor === actor && faces(actor) === die && eligible(workflow, target, source, item, self);
    if (!valid()) return;
    let session = promptSession(actor, valid);
    let concealed = privateRoll(workflow) || target.document.hidden || source.document.hidden || workflow.token.document.hidden;
    if (concealed) session.rollMode = "blindroll";
    let name = self ? "Skin of Your Teeth" : "Deft Deflection";
    let subject = self ? "your AC" : concealed ? "an ally’s AC" : foundry.utils.escapeHTML(target.name) + "’s AC";
    let authorization = {actorUuid: actor.uuid, action: id};
    let reply = await buttons(session, name,
        "<p>Add <strong>1d" + die + "</strong> to " + subject + " against this attack only?</p>" +
        "<p>Spend one Reaction and one Risk Die even if the attack still hits. You have " + risk(actor).system.uses.value + " dice left.</p>",
        [["Use Reaction", "use"], ["Decline", "decline"]],
        {spend: authorization, reaction: {feature: id, stage: "owner", img: item.img}});
    if (reply !== "use" || !valid()) return;
    let roll = await new Roll("1d" + die).evaluate({allowInteractive: !concealed});
    if (!valid() || !await spendReaction(actor, id, authorization.proof)) return;
    let uuid = target.actor.uuid;
    workflow.targetACModifiers.set(uuid, (workflow.targetACModifiers.get(uuid) ?? 0) + roll.total);
    row.ac += roll.total;
    row.acDisplay = String(row.ac);
    row.acTooltip = (row.acTooltip ?? String(row.ac - roll.total)) + " +" + roll.total + " (" + name + ")";
    row.hitResultNumeric = workflow.attackTotal + "/" + Math.abs(workflow.attackTotal - row.ac);
    if (workflow.attackTotal < row.ac) {
        workflow.hitTargets.delete(target);
        workflow.hitTargetsEC?.delete(target);
        Object.assign(row, {isHit: false, hitClass: "failure", hitSymbol: "fa-xmark"});
    }
    await workflow.displayHits(workflow.whisperAttackCard, true);
    if (!self && !concealed) void animate(item, source, target, workflow);
    await roll.toMessage({speaker: ChatMessage.implementation.getSpeaker({token: source.document}), flavor: name + " · AC bonus"},
        {rollMode: concealed ? "blindroll" : "publicroll"});
}

async function defend({workflow, trigger}) {
    if (hit(workflow, trigger.token) && claim(workflow, "skin:" + trigger.token.id))
        await protect(workflow, trigger.token, trigger.token, trigger.entity, true);
}

async function deflect({workflow}) {
    if (!workflow.hitTargets.size || !claim(workflow, deft)) return;
    for (let target of [...workflow.hitTargets]) {
        if (!hit(workflow, target)) continue;
        let request = game.settings.get(moduleId, setting);
        let session = promptSession(target.actor, () => !!hit(workflow, target));
        let gm = game.users.get(session.userId)?.isGM;
        let choices = new Map();
        for (let token of target.document.parent.tokens) {
            let source = token.object;
            if (!source?.actor || choices.has(source.actor.uuid) || (request && token.hidden && !gm)) continue;
            let item = feature(source.actor, deft);
            if (item && eligible(workflow, target, source, item, false)) choices.set(source.actor.uuid, {source, item});
        }
        if (!choices.size) continue;
        if (request) {
            if (target.document.hidden || privateRoll(workflow)) session.rollMode = "blindroll";
            let options = [...choices].map(([id, {source}]) => ["Ask " + source.name, id, {image: source.document.texture.src}]);
            let choice = await buttons(session, "Deft Deflection", "<p>Ask an ally to raise your AC against this hit?</p>",
                [...options, ["Take the Hit", "decline"]], {reaction: {feature: deft, stage: "request", img: choices.values().next().value.item.img}});
            let selected = choices.get(choice);
            if (selected) await protect(workflow, target, selected.source, selected.item, false);
        } else {
            for (let {source, item} of choices.values()) {
                let original = hit(workflow, target)?.ac;
                await protect(workflow, target, source, item, false);
                if (hit(workflow, target)?.ac !== original) break;
            }
        }
    }
}

registerItemMacros({identifier: skin, name: "Risk", version: "1.2",
    midi: {actor: [{pass: "targetAttackRollComplete", priority: 90, macro: defend}]}});
registerItemMacros({identifier: deft, name: "Deft Deflection [Maneuver]", version: "1.0",
    midi: {actor: [{pass: "sceneAttackRollComplete", priority: 95, macro: deflect}]}});
