import {transformPotionToken, revertPotionForm} from "../../lib/utilities/polymorph.mjs?mmm=c2c558221e75cd487e16";
import {stageItemUse, takeItemUse} from "../../lib/utilities/recipient.mjs?mmm=c2c558221e75cd487e16";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";

import {buttons,promptSession} from "../../lib/utilities/prompts.mjs?mmm=c2c558221e75cd487e16";

let mod="motos-meticulous-machinations";

let formState=effect=>effect.flags?.[mod]?.mosspotForm;
let anchor=actor=>actor?.effects.find(e=>!e.disabled&&formState(e));
let authority=actor=>game.users.activeGM?.id===game.user.id||!game.users.activeGM&&actor.isOwner;
let canTransform=actor=>game.user.isGM||actor.isOwner&&(actor.isToken||game.user.can("ACTOR_CREATE"))&&game.settings.get("dnd5e","allowPolymorphing");
let notify=message=>{ui.notifications.warn(message);return null;};
let seen=new WeakSet();
let owns = (e, name) => e?.flags?.["chris-premades"]?.macros?.effect?.includes(name === "endForm" ? "mmmMosspotForm" : "mmmMosspotRequest")
    || e?.flags?.["chris-premades"]?.embeddedMacros?.some(m => m.name === name);

export async function prepareMosspot(token,actor,formUuid){
    if(!token||token.actor?.uuid!==actor.uuid)return notify("Use Mosspot on a placed creature.");
    if(actor.isPolymorphed)return notify("End the creature’s current transformation before using Mosspot.");
    if(!canTransform(actor)&&!(game.users.activeGM&&(actor.isToken||game.users.activeGM.viewedScene===token.parent.id)))
        return notify("A GM on the recipient’s scene can resolve this transformation.");
    let source=await fromUuid(formUuid);
    if(!source)return notify("The Mosslings actor is missing from MMM Companions.");
    let previousTemp=actor.system.attributes.hp.temp??0,keepTemp=false;
    if(previousTemp){
        let choice=await buttons(promptSession(actor),"Mosspot","Choose which temporary hit points to keep.",[
            ["Take the Mossling’s "+source.system.attributes.hp.max,"form"],["Keep the current "+previousTemp,"current"]
        ]);
        if(!choice)return null;
        keepTemp=choice==="current";
    }
    return {tokenUuid:token.uuid,actorUuid:actor.uuid,formUuid,keepTemp};
}

function transform(token, plan) {
    return transformPotionToken(token, plan, "mosspotForm", "mmmMosspotForm", "Mosspot · Mossling Form");
}

export async function useMosspot(plan,actor,item){
    let token=await fromUuid(plan.tokenUuid);
    if(token?.actor?.uuid!==actor.uuid||actor.isPolymorphed)return;
    if(canTransform(actor))return transform(token,plan);
    await chrisPremades.utils.effectUtils.createEffect(actor,{
        name:"Mosspot",img:item.img,transfer:false,duration:{seconds:6},flags:{[mod]:{mosspotRequest:plan},"chris-premades":{macros:{effect:["mmmMosspotRequest"]}}}
    },{animate:false});
}

async function receiveRequest(e){
    let plan=e.flags?.[mod]?.mosspotRequest;
    if(!plan||!game.users.activeGM?.isSelf||seen.has(e))return;
    seen.add(e);
    let token=await fromUuid(plan.tokenUuid);
    await e.delete();
    if(token?.actor?.uuid!==e.parent.uuid||plan.formUuid!=="Compendium."+mod+".machinations-companions.Actor.SpWtS6WpMQ6j1fuB")return;
    if(!token.actor.isToken&&token.parent!==canvas.scene)return notify("The GM must view the recipient’s scene to transform its linked token.");
    await transform(token,plan);
}
Hooks.on("createActiveEffect",e=>{if(!owns(e,"receiveRequest")&&e.flags?.[mod]?.mosspotRequest)return receiveRequest(e);});

function revert(actor, state) {
    return revertPotionForm(actor, state, "mosspotReplacedTemp");
}

Hooks.on("preUpdateActor",(actor,changes)=>{
    let temp=changes.system?.attributes?.hp?.temp;
    if(temp!==undefined&&actor.isPolymorphed&&temp>actor.system.attributes.hp.temp&&anchor(actor))
        foundry.utils.setProperty(changes,"flags."+mod+".mosspotReplacedTemp",true);
});
Hooks.on("updateActor",(actor,changes)=>{
    if(changes.system?.attributes?.hp?.temp!==0)return;
    let e=anchor(actor);
    if(e)return revert(actor,formState(e));
});
function endForm(e){
    if(!formState(e)||e.parent?.documentName!=="Actor"||!authority(e.parent)||seen.has(e))return;
    seen.add(e);return revert(e.parent,formState(e));
}
Hooks.on("deleteActiveEffect",e=>{
    if(!owns(e,"endForm")||!game.users.activeGM)return endForm(e);
});
function checkSpellcasting(activity){
    if((activity?.type==="cast"||activity?.item?.type==="spell"||activity?.item?.id==="Lb9o7y5JjjtHPmEo")&&anchor(activity.actor)){
        ui.notifications.warn("Mosspot’s Polymorph prevents spellcasting in this form.");
        return false;
    }
}
Hooks.on("dnd5e.preUseActivity",checkSpellcasting);
function blockCasting(activity,e){
    if(e===anchor(activity?.actor)&&checkSpellcasting(activity)===false)return true;
}
Hooks.once("ready",()=>{let m=game.modules.get(mod);m.api={...m.api,mosspot:{receiveRequest,endForm,blockCasting}};});

async function chooseForm(workflow, use) {
    let token = workflow.activity.target.affects.type === "self" ? workflow.token : workflow.targets.first();
    use.form = await prepareMosspot(token?.document, use.actor, "Compendium.motos-meticulous-machinations.machinations-companions.Actor.SpWtS6WpMQ6j1fuB");
    return !use.form;
}
async function prepareUse(context) {
    return stageItemUse(context, chooseForm);
}

async function finishUse({workflow}) {
    let use = takeItemUse(workflow);
    if (!use) return;
    let token = workflow.activity.target.affects.type === "self" ? workflow.token : workflow.targets.first();
    if (token?.document.uuid === use.form.tokenUuid) await useMosspot(use.form, use.actor, workflow.item);
}

registerItemMacros({
    identifier: "mmmUncommonMosspot",
    name: "Mosspot",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareUse},
        {pass: "rollFinished", priority: 50, macro: finishUse}
    ]}
});

registerItemMacros({
    identifier: "mmmMosspotForm",
    name: "Mosspot form",
    effect: [
        {pass: "deleted", priority: 50, macro: ({trigger}) => endForm(trigger.entity)}
    ],
    midi: {
        actor: [
            {pass: "preItemRoll", priority: 50, macro: ({workflow, trigger}) => blockCasting(workflow.activity, trigger.entity)}
        ]
    }
});

registerItemMacros({
    identifier: "mmmMosspotRequest",
    name: "Mosspot request",
    effect: [
        {pass: "created", priority: 50, macro: ({trigger}) => receiveRequest(trigger.entity)}
    ]
});
