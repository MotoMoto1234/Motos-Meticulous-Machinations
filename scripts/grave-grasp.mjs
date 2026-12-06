import {buttons, promptSession} from "./prompts.mjs";

const moduleId = "motos-meticulous-machinations";
const helpId = "graveGraspHelp01";
const selfId = "graveGraspFree01";
const escape = text => foundry.utils.escapeHTML(String(text));
const panel = text => `<section style="padding:14px;border:1px solid #9ab28a;border-radius:10px;background:#243125;color:#edf2e5;overflow-wrap:anywhere">${text}</section>`;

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

export async function bindGraveGrasp(workflow, target) {
    const actor = target.actor;
    const {actorUtils, effectUtils, genericUtils} = chrisPremades.utils;
    if (!actor || actorUtils.checkTrait(actor, "ci", "restrained")) return;
    const concentration = effectUtils.getConcentrationEffect(workflow.actor, workflow.item);
    if (!concentration) return ui.notifications.warn("Grave Grasp could not find the caster's concentration.");
    const template = workflow.item.effects.find(effect => effect.name === "Grave Grasp: Restrained");
    if (!template) return;
    const data = template.toObject();
    delete data._id;
    data.origin = workflow.item.uuid;
    data.flags[moduleId] = {graveGrasp:{tokenUuid:target.document.uuid}};
    const effect = await effectUtils.createEffect(actor, data, {parentEntity:concentration});
    if (!effect) return;
    const [feature] = await genericUtils.createEmbeddedDocuments(actor, "Item", [{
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
                embeddedMacros:[{name:"Escape Grave Grasp",type:"midi-item",pass:"rollFinished",priority:50,
                    macro:`await game.modules.get("${moduleId}")?.api?.necromancy?.escapeGrave(workflow);`}]
            }
        }
    }]);
    if (feature) await effectUtils.addDependent(effect,[feature]);
}

function canHelp(helper, target) {
    if (!helper?.actor || helper === target || helper.document.parent !== target.document.parent ||
        MidiQOL.checkIncapacitated(helper.actor, false, false)) return false;
    const distance = MidiQOL.getDistance(helper, target, {wallsBlock:true,includeCover:false});
    return distance >= 0 && distance <= 5;
}

export async function escapeGrave(workflow) {
    if (workflow.aborted) return;
    const effectUuid = workflow.item.flags[moduleId]?.graveGraspEscape;
    const effect = effectUuid && await fromUuid(effectUuid);
    const bound = graveBinding(effect);
    if (!bound) return;
    const target = (await fromUuid(bound.tokenUuid))?.object;
    if (!target) return;
    if (workflow.activity.id === helpId) {
        let helper = game.combat?.started ? game.combat.combatant?.token?.object : undefined;
        if (!helper && !game.combat?.started) helper = canvas.tokens.controlled.find(token => token !== target);
        if (!canHelp(helper,target) || (!game.user.isGM && !helper.actor.isOwner)) {
            ui.notifications.warn("Grave Grasp: a creature within 5 feet must use its action to free the target. Use the helper activity for that creature on its turn.");
            return;
        }
        const confirm = await buttons(promptSession(helper.actor, () => canHelp(helper,target) && !!fromUuidSync(effect.uuid)),
            "Grave Grasp", panel(`Spend your action to free <strong>${escape(target.name)}</strong>?`),
            [["Free the Creature","free"],["Cancel","cancel"]]);
        if (confirm !== "free" || !canHelp(helper,target)) return;
    } else if (workflow.activity.id !== selfId || MidiQOL.checkIncapacitated(target.actor, false, false)) return;
    const current = fromUuidSync(effect.uuid);
    if (current) await chrisPremades.utils.genericUtils.remove(current);
}

export async function graveTurn({entity:effect, token}) {
    const bound = graveBinding(effect);
    if (!bound || token?.document?.uuid !== bound.tokenUuid || MidiQOL.checkIncapacitated(token.actor, false, false)) return;
    const feature = token.actor.items.find(item => item.flags[moduleId]?.graveGraspEscape === effect.uuid);
    const activity = feature?.system.activities.get(selfId);
    if (!activity) return;
    const combat = game.combat;
    const turn = combat?.turn, round = combat?.round;
    const valid = () => !!fromUuidSync(effect.uuid) && combat?.started &&
        combat.turn === turn && combat.round === round && combat.combatant?.tokenId === token.id;
    const choice = await buttons(promptSession(token.actor, valid), "Grave Grasp",
        panel("The grasping hands Restrain you and prevent healing. You can spend your action to pull free."),
        [["Use My Action to Break Free","free"],["Stay Restrained","later"]]);
    if (choice === "free" && valid()) await MidiQOL.completeActivityUse(activity.uuid, {
        consume:{spellSlot:false,resources:false},
        midiOptions:{ignoreUserTargets:true,targetUuids:[token.document.uuid],workflowOptions:{targetConfirmation:"never"}}
    },{configure:false});
}
