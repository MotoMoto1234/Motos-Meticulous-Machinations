import {withinFeet, feetLabel} from "../lib/utilities/distance.mjs?mmm=4f20b322f76d35425579";
import {registerItemMacros} from "../items/shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {animate} from "./necromancy-animation.mjs?mmm=4f20b322f76d35425579";
import {buttons, promptSession} from "../lib/utilities/prompts.mjs?mmm=4f20b322f76d35425579";

let moduleId = "motos-meticulous-machinations";
let helpId = "graveGraspHelp01";
let selfId = "graveGraspFree01";
let escape = text => foundry.utils.escapeHTML(String(text));
let panel = text => `<section style="padding:14px;border:1px solid #9ab28a;border-radius:10px;background:#243125;color:#edf2e5;overflow-wrap:anywhere">${text}</section>`;

export function graveBinding(effect) {
    return effect?.flags[moduleId]?.graveGrasp;
}

function releaseActivity(id, name, activation) {
    return {
        _id:id, type:"utility", name, activation:{type:activation, value:1, override:true},
        target:{affects:{type:"self"}, override:true, prompt:false}, range:{units:"self"},
        consumption:{spellSlot:false, targets:[]}, roll:{prompt:false, visible:false},
        midiProperties:{confirmTargets:"never"}
    };
}

async function bindGraveGrasp(workflow, target) {
    let actor = target.actor;
    let {actorUtils, effectUtils, genericUtils} = chrisPremades.utils;
    if (!actor || actorUtils.checkTrait(actor, "ci", "restrained")) return;
    let concentration = effectUtils.getConcentrationEffect(workflow.actor, workflow.item);
    if (!concentration) return ui.notifications.warn("Grave Grasp could not find the caster's concentration.");
    let template = workflow.item.effects.find(effect => effect.name === "Grave Grasp: Restrained");
    if (!template) return;
    let data = template.toObject();
    delete data._id;
    data.origin = workflow.item.uuid;
    data.flags[moduleId] = {graveGrasp:{tokenUuid:target.document.uuid}};
    let effect = await effectUtils.createEffect(actor, data, {parentEntity:concentration});
    if (!effect) return;
    let [feature] = await genericUtils.createEmbeddedDocuments(actor, "Item", [{
        name:"Escape Grave Grasp", type:"feat", img:workflow.item.img,
        system:{identifier:"escape-grave-grasp",description:{value:"",chat:""},
            activities:{
                [selfId]:releaseActivity(selfId,"Free Myself","action"),
                [helpId]:releaseActivity(helpId,"Free This Creature (Helper)","special")
            }},
        flags:{
            [moduleId]:{graveGraspEscape:effect.uuid},
            "chris-premades":{
                info:{identifier:"graveGraspEscape",rules:"modern"},
                macros: {midi: {item: ["mmmGraveGraspEscape"]}}
            }
        }
    }]);
    if (feature) await effectUtils.addDependent(effect,[feature]);
}

function canHelp(helper, target) {
    if (!helper?.actor || helper === target || helper.document.parent !== target.document.parent ||
        MidiQOL.checkIncapacitated(helper.actor, false, false)) return false;
    let distance = MidiQOL.getDistance(helper, target, {wallsBlock:true,includeCover:false});
    return withinFeet(distance, 5);
}

export async function escapeGrave(workflow) {
    if (workflow.aborted) return;
    let effectUuid = workflow.item.flags[moduleId]?.graveGraspEscape;
    let effect = effectUuid && await fromUuid(effectUuid);
    let bound = graveBinding(effect);
    if (!bound) return;
    let target = (await fromUuid(bound.tokenUuid))?.object;
    if (!target) return;
    if (workflow.activity.id === helpId) {
        let helper = game.combat?.started ? game.combat.combatant?.token?.object : undefined;
        if (!helper && !game.combat?.started) helper = canvas.tokens.controlled.find(token => token !== target);
        if (!canHelp(helper,target) || (!game.user.isGM && !helper.actor.isOwner)) {
            ui.notifications.warn(`Grave Grasp: a creature within ${feetLabel(5)} must use its action to free the target. Use the helper activity for that creature on its turn.`);
            return;
        }
        let combat = game.combat;
        let round = combat?.round;
        let valid = () => canHelp(helper,target) && !!fromUuidSync(effect.uuid) && (!game.combat?.started ||
            (game.combat === combat && combat.round === round && combat.combatant?.token?.object === helper));
        let confirm = await buttons(promptSession(helper.actor, valid),
            "Grave Grasp", panel(`Spend your action to free <strong>${escape(target.name)}</strong>?`),
            [["Free the Creature","free"],["Cancel","cancel"]]);
        if (confirm !== "free" || !valid()) return;
    } else if (workflow.activity.id !== selfId || MidiQOL.checkIncapacitated(target.actor, false, false)) return;
    let current = fromUuidSync(effect.uuid);
    if (current) await chrisPremades.utils.genericUtils.remove(current);
}

export async function graveTurn({entity:effect, token}) {
    let bound = graveBinding(effect);
    if (!bound || token?.document?.uuid !== bound.tokenUuid || MidiQOL.checkIncapacitated(token.actor, false, false)) return;
    let feature = token.actor.items.find(item => item.flags[moduleId]?.graveGraspEscape === effect.uuid);
    let activity = feature?.system.activities.get(selfId);
    if (!activity) return;
    let combat = game.combat;
    let turn = combat?.turn, round = combat?.round;
    let valid = () => !!fromUuidSync(effect.uuid) && combat?.started &&
        combat.turn === turn && combat.round === round && combat.combatant?.tokenId === token.id;
    let choice = await buttons(promptSession(token.actor, valid), "Grave Grasp",
        panel("The grasping hands Restrain you and prevent healing. You can spend your action to pull free."),
        [["Use My Action to Break Free","free"],["Stay Restrained","later"]]);
    if (choice === "free" && valid()) await MidiQOL.completeActivityUse(activity.uuid, {
        consume:{spellSlot:false,resources:false},
        midiOptions:{ignoreUserTargets:true,targetUuids:[token.document.uuid],workflowOptions:{targetConfirmation:"never"}}
    },{configure:false});
}

let resolved = new WeakSet();
export async function resolveGrave(workflow) {
    if (workflow.aborted || resolved.has(workflow)) return;
    resolved.add(workflow);
    if (workflow.activity.id === "castGraveGrasp01") {
        let attack = workflow.item.system.activities.get("attackGraveGrasp");
        if (!attack) return;
        for (let target of workflow.targets ?? []) {
            await MidiQOL.completeActivityUse(attack.uuid, {
                consume:{action:false,spellSlot:false,resources:false},
                midiOptions:{ignoreUserTargets:true,targetUuids:[target.document.uuid],
                    workflowOptions:{notReaction:true,notBonusAction:true,targetConfirmation:"never"}}
            },{configure:false});
        }
        return;
    }
    if (workflow.activity.id !== "attackGraveGrasp") return;
    let hit = new Set([...(workflow.hitTargets ?? []), ...(workflow.hitTargetsEC ?? [])]);
    for (let target of hit) {
        void animate(workflow.item,workflow.token,target,"impact",workflow.chatCard?.whisper);
        await bindGraveGrasp(workflow,target);
    }
}

registerItemMacros({
    identifier: "mmmGraveGrasp", name: "Grave Grasp",
    midi: {item: [{pass: "rollFinished", priority: 50, macro: ({workflow}) => resolveGrave(workflow)}]}
});
registerItemMacros({
    identifier: "mmmGraveGraspBound", name: "Grave Grasp: Restrained",
    combat: [{pass: "turnStart", priority: 50, macro: ({trigger}) => graveTurn(trigger)}]
});
registerItemMacros({
    identifier: "mmmGraveGraspEscape", name: "Escape Grave Grasp",
    midi: {item: [{pass: "rollFinished", priority: 50, macro: ({workflow}) => escapeGrave(workflow)}]}
});

function preventsHealing(actor) {
    return actor.statuses.has("restrained") && Array.from(actor.appliedEffects).some(graveBinding);
}

Hooks.on("dnd5e.preCalculateDamage", (actor, damages) => {
    if (!preventsHealing(actor)) return;
    for (let damage of damages) if (damage.type === "healing") damage.value = 0;
});

Hooks.on("dnd5e.preApplyDamage", (actor, _amount, updates) => {
    let key = "system.attributes.hp.value";
    let current = actor.system.attributes.hp.value;
    if ((updates[key] ?? foundry.utils.getProperty(updates, key)) > current && preventsHealing(actor)) {
        if (Object.hasOwn(updates, key)) updates[key] = current;
        else foundry.utils.setProperty(updates, key, current);
    }
});
