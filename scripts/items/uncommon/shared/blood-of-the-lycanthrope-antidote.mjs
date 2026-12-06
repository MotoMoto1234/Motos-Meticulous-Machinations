import {registerItemMacros} from "../../shared/register-item-macros.mjs";

import {buttons} from "../../../prompts.mjs";

let mod="motos-meticulous-machinations";
let plans=new WeakMap(), approvals=new Map(), curing=new WeakSet(), socket;
let controls=item=>item?.flags?.[mod]?.lycanthropyAntidote??item?.flags?.[mod]?.mummyRotAntidote;
let warn=message=>{ui.notifications.warn(message);return true;};

async function biteSource(effect){
    let uuid=effect.flags?.dae?.activity;
    let index=uuid?.lastIndexOf(".Activity.");
    if(!(index>0))return false;
    let source=await fromUuid(uuid.slice(0,index),{strict:false});
    if(source?.flags?.["chris-premades"]?.info?.identifier!=="harkonsBite")return false;
    let id=source.flags["chris-premades"].activityIdentifiers?.humanoid;
    let activity=source.system.activities.get(id);
    if(!activity||activity.uuid!==uuid||activity.effects.length!==1)return false;
    let linked=activity.effects[0].effect;
    return !!linked && linked.name==="Curse of Lycanthropy" && effect.name===linked.name &&
        [linked.uuid,source.uuid,activity.uuid].includes(effect.origin);
}

async function selectLycanthropy(item,actor,owned,session){
    let effects=owned.filter(e=>/lycanthrop|werewolf|werebear|wereboar|wererat|weretiger|curse/i.test(e.name) ||
        e.flags?.["chris-premades"]?.info?.identifier==="curseOfLycanthropy" ||
        e.flags?.["chris-premades"]?.conditions?.includes("cursed") || e.statuses?.has("cursed"));
    let [effect]=effects;
    if(effects.length!==1 || !await biteSource(effect)){
        let escape=foundry.utils.escapeHTML;
        let option=e=>[escape(e.name)+" · "+e.id.slice(-4),e.id];
        let choices=effects.map(option);
        if(owned.length>effects.length)choices.push(["Choose a differently named curse","other"]);
        choices.push(["Spend dose · handle manually or no qualifying curse","manual"],["Cancel · keep dose","cancel"]);
        let answer=await buttons(session,item.name,
            "The antidote can lift lycanthropy contracted from a bite or similar effect. Choose the curse to lift from <strong>"+
            escape(actor.name)+"</strong> only if its origin qualifies. Inherited lycanthropy remains.",choices);
        if(answer==="other"){
            effects=owned.filter(e=>!effects.includes(e));
            answer=await buttons(session,item.name,"Choose the effect you have verified represents bite-acquired lycanthropy on <strong>"+
                escape(actor.name)+"</strong>.",[...effects.map(option),["Cancel · keep dose","cancel"]]);
        }
        if(!answer||answer==="cancel")return;
        if(answer==="manual")return {manual:true};
        effect=effects.find(e=>e.id===answer);
    }
    return {effect};
}

let normalize=name=>String(name??"").trim().toLowerCase();

async function isMummyRot(effect,abilityName){
    let name=normalize(effect.name);
    if(name==="mummy rot" || (abilityName && name===abilityName))return true;
    if(!abilityName || !(name==="cursed" || effect.statuses?.has("cursed") ||
        effect.flags?.["chris-premades"]?.conditions?.includes("cursed")))return false;
    let reference=effect.flags?.dae?.activity || effect.origin;
    if(!reference)return false;
    let [itemUuid,activityId]=reference.split(".ActiveEffect.")[0].split(".Activity.");
    let source=await fromUuid(itemUuid,{strict:false});
    if(source?.documentName!=="Item")return false;
    let activity=activityId && source.system.activities?.get(activityId);
    return normalize(source.name)===abilityName || normalize(activity?.name)===abilityName;
}

async function selectMummyRot(item,actor,owned,session){
    let config=chrisPremades.utils.itemUtils;
    if(config.getConfig(item,"gmChooseEffect")){
        let escape=foundry.utils.escapeHTML;
        let choices=owned.map(effect=>[escape(effect.name)+" · "+effect.id.slice(-4),effect.id]);
        choices.push(["Cancel · keep dose","cancel"]);
        let answer=await buttons(session,item.name,"White dust swirls in the vial. Choose the effect that represents mummy rot on <strong>"+
            escape(actor.name)+"</strong>. Drinking the dose will lift that effect.",choices);
        return {effect:owned.find(effect=>effect.id===answer)};
    }
    let abilityName=normalize(config.getConfig(item,"mummyAbilityName"));
    let matches=[];
    for(let effect of owned)if(await isMummyRot(effect,abilityName))matches.push(effect);
    if(matches.length===1)return {effect:matches[0]};
    let reason=matches.length?"More than one effect matches mummy rot.":"No matching mummy rot effect was found.";
    return {warning:reason+" The dose is still available. Enable the GM effect picker in this antidote’s Medkit configuration to choose an effect."};
}

async function review(userId,itemUuid,activityId,actorUuid){
    let item=await fromUuid(itemUuid,{strict:false}),actor=await fromUuid(actorUuid,{strict:false});
    let ids=controls(item),user=game.users.get(userId),gm=game.users.activeGM;
    if(!gm?.isSelf||!user||!ids||actor?.documentName!=="Actor"||!item.actor?.testUserPermission(user,"OWNER"))return;
    if(activityId!==(actor.uuid===item.actor.uuid?ids.drink:ids.feed))return;
    let valid=()=>game.users.activeGM?.isSelf && item.actor?.items.get(item.id)===item;
    let owned=actor.effects.filter(e=>!e.transfer && !e.statuses?.has("concentrating"));
    let origins=new Map(owned.map(e=>[e,e.origin]));
    let select=item.flags[mod].mummyRotAntidote?selectMummyRot:selectLycanthropy;
    let selection=await select(item,actor,owned,{userId:gm.id,valid});
    if(!valid()||!selection)return;
    if(selection.manual||selection.warning)return selection;
    let {effect}=selection;
    if(!effect||actor.effects.get(effect.id)!==effect||effect.origin!==origins.get(effect))return;
    let key=foundry.utils.randomID();
    let timer=setTimeout(()=>approvals.delete(key),600000);
    approvals.set(key,{userId,actor,effect,origin:effect.origin,timer});
    return {key};
}

async function cure(userId,key){
    let plan=approvals.get(key);
    if(!game.users.activeGM?.isSelf||!plan||plan.userId!==userId)return false;
    approvals.delete(key);
    clearTimeout(plan.timer);
    let {actor,effect,origin}=plan;
    if(actor.effects.get(effect.id)!==effect||effect.origin!==origin||effect.transfer||effect.statuses?.has("concentrating")||curing.has(effect))return false;
    curing.add(effect);
    try{
        await chrisPremades.utils.genericUtils.remove(effect);
        return !actor.effects.has(effect.id);
    }finally{curing.delete(effect);}
}

function recipient(w){
    let ids=controls(w.item);
    if(!ids)return;
    if(w.activity.id===ids.drink)return w.actor;
    if(w.activity.id===ids.feed&&w.targets.size===1){
        let target=w.targets.first()?.actor;
        if(target?.uuid!==w.actor.uuid)return target;
    }
}

async function prepare(w){
    if(w.aborted)return true;
    if(plans.has(w))return plans.get(w).pending;
    let actor=recipient(w),gm=game.users.activeGM;
    if(!actor)return warn("Choose one other creature within touch range to receive the antidote.");
    if(!gm||(!gm.isSelf&&!socket))return warn("An active GM is needed to verify the curse. The dose is still available.");
    let plan={actor,gmId:gm.id};
    plans.set(w,plan);
    plan.pending=(async()=>{
        let args=[w.item.uuid,w.activity.id,actor.uuid];
        let approval=gm.isSelf?await review(game.user.id,...args):await socket.executeAsUser("mmmReviewLycanthropy",gm.id,...args);
        if(!approval||w.aborted||recipient(w)?.uuid!==actor.uuid)return true;
        if(approval.warning)return warn(approval.warning);
        plan.key=approval.key;
    })().catch(error=>{
        console.error("MMM antidote review failed",error);
        return warn("The curse could not be verified. The dose is still available.");
    });
    return plan.pending;
}

async function finish(w){
    let plan=plans.get(w);
    plans.delete(w);
    if(!plan?.key||w.aborted||recipient(w)?.uuid!==plan.actor.uuid)return;
    let gm=game.users.activeGM;
    try{
        let cured=gm?.id===plan.gmId && (gm.isSelf?await cure(game.user.id,plan.key):await socket.executeAsUser("mmmCureLycanthropy",gm.id,plan.key));
        if(cured)return;
    }catch(error){console.error("MMM antidote could not finish the cure",error);}
    ui.notifications.warn("Have the GM check the approved curse and resolve the spent antidote.");
}

Hooks.once("socketlib.ready",()=>{
    socket=socketlib.registerModule(mod);
    socket.register("mmmReviewLycanthropy",function(...args){return review(this.socketdata.userId,...args);});
    socket.register("mmmCureLycanthropy",function(key){return cure(this.socketdata.userId,key);});
});
Hooks.once("ready",()=>{
    let module=game.modules.get(mod);
    module.api={...module.api,lycanthropyAntidote:{prepare,finish},mummyRotAntidote:{prepare,finish}};
});

async function onDrinkYourself({workflow}) {
    return await prepare(workflow);
}

async function onDrinkYourselfEvent({workflow}) {
    return await finish(workflow);
}

registerItemMacros({
    identifier: "mmmUncommonBloodOfTheLycanthropeAntidote",
    name: "Blood of the Lycanthrope Antidote",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: onDrinkYourself, activities: ["mmmDrinkYourself", "mmmFeedToOther"]},
            {pass: "rollFinished", priority: 50, macro: onDrinkYourselfEvent, activities: ["mmmDrinkYourself", "mmmFeedToOther"]}
        ]
    }
});
