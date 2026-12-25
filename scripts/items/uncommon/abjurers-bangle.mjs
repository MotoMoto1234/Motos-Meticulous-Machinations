import {afterOtherWards} from "../../lib/utilities/damage.mjs?mmm=4f20b322f76d35425579";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";

import {buttons,promptSession} from "../../lib/utilities/prompts.mjs?mmm=4f20b322f76d35425579";

let mod="motos-meticulous-machinations",cpr="chris-premades";
let state=doc=>doc?.flags?.[mod]??{};
let available=item=>Math.max(0,Number(item.system.uses.max)-item.system.uses.spent);
let plans=new WeakMap(),offers=new WeakMap(),busy=new Set(),directUpdates=new WeakMap();
let socket,approvals=new Map();

function worn(item){
    let uuid=state(item).wearerEffect;
    let ward=uuid&&fromUuidSync(uuid);
    return ward?.origin===item.uuid&&state(ward).bangleWard&&ward.parent?.effects.has(ward.id)?ward:null;
}
function source(ward){
    let item=ward?.origin&&fromUuidSync(ward.origin);
    return item?.actor&&state(item).bangle&&worn(item)===ward?item:null;
}
function canReact(ward,item){
    let actor=ward?.parent;
    return item&&source(ward)===item&&ward.active&&!ward.disabled&&!ward.isSuppressed&&available(item)>0&&
        item.system.properties.has("mgc")&&!actor.statuses.has("silenced")&&!actor.statuses.has("dead")&&
        !MidiQOL.checkIncapacitated(actor,false,false)&&!MidiQOL.hasUsedReaction(actor);
}
function reachable(holder,target){
    if(!holder||!target||holder.document.parent!==target.document.parent)return false;
    if(holder===target)return true;
    let distance=chrisPremades.utils.tokenUtils.getDistance(holder,target,{wallsBlock:true});
    return distance>=0&&distance<=holder.document.parent.grid.distance;
}
async function authority(action,...args){
    let gm=game.users.activeGM;
    if(gm&&gm.id!==game.user.id)return socket?.executeAsUser("mmmBangleWard",gm.id,action,...args);
    return handle(game.user.id,action,...args);
}
async function handle(sender,action,...args){
    if(!sender||game.users.activeGM&&game.users.activeGM.id!==game.user.id)return;
    if(action==="commit"){
        let ticket=approvals.get(args[0]);
        if(!ticket||sender!==ticket.sender)return;
        approvals.delete(args[0]);
        return commit(...ticket.args);
    }
    if(action!=="request")return;
    let [operation,itemUuid,actorUuid,expected,first,second]=args;
    let item=await fromUuid(itemUuid),actor=await fromUuid(actorUuid),user=game.users.get(sender);
    if(!user||!item?.actor||!state(item).bangle||!actor?.isOwner||!item.isOwner)return;
    let ward=worn(item),valid=()=>worn(item)===ward;
    if((ward?.uuid??null)!==expected)return;
    if(operation==="remove"){
        if(ward?.parent!==actor||!actor.testUserPermission(user,"OWNER"))return;
    }else if(operation==="clasp"){
        if(!item.actor.testUserPermission(user,"OWNER")||ward&&ward.parent!==actor)return;
        if(actor!==item.actor){
            let holder=(await fromUuid(first))?.object,target=(await fromUuid(second))?.object;
            if(holder?.actor!==item.actor||target?.actor!==actor||!reachable(holder,target))return;
            let choice=await buttons(promptSession(actor,()=>valid()&&reachable(holder,target)),"Abjurer’s Bangle",
                "<p>Allow "+foundry.utils.escapeHTML(item.actor.name)+" to "+(ward?"remove":"clasp")+" the bracelet?</p>",[["Allow","allow"],["Decline","decline"]]);
            if(choice!=="allow")return;
        }
    }else if(operation==="absorb"){
        if(ward?.parent!==actor||!canReact(ward,item)||!Number.isSafeInteger(second)||second<=0||item.system.uses.spent!==first)return;
        let pool=available(item),amount=Math.min(pool,second);
        let body='<section style="padding:12px;border-left:3px solid #ad82dd"><p>Speak the command word and spend your reaction?</p>'+
            "<p>Incoming damage <strong>"+second+"</strong> · Ward HP <strong>"+pool+"/"+Number(item.system.uses.max)+"</strong></p><p>The ward takes <strong>"+amount+
            "</strong>. You take <strong>"+(second-amount)+"</strong>.</p>"+(amount===pool?"<p>The bracelet will become nonmagical.</p>":"")+"</section>";
        let ready=()=>valid()&&canReact(ward,item)&&item.system.uses.spent===first;
        let reply=await buttons(promptSession(actor,ready),"Abjurer’s Bangle",body,[["Speak the command word","absorb"],["Take the damage","decline"]]);
        if(reply!=="absorb"||!ready())return;
        args[5]=amount;
    }else return;
    if(!valid())return;
    let id=foundry.utils.randomID();
    approvals.set(id,{sender,args});
    setTimeout(()=>approvals.delete(id),120000);
    return id;
}
async function grantRemoval(actor,item,ward){
    let id=foundry.utils.randomID(),name="Remove Abjurer’s Bangle";
    await chrisPremades.utils.itemUtils.createItems(actor,[{type:"feat",name,img:item.img,
        system:{activities:{[id]:{_id:id,type:"utility",name,activation:{type:"action",value:1,override:true},
            target:{affects:{type:"self"},override:true},consumption:{spellSlot:false,targets:[]}}}},
        flags:{[mod]:{removeWard:ward.uuid},[cpr]:{macros: {midi: {item: ["mmmUncommonAbjurersBangleRollFinished"]}}}}}],{parentEntity:ward});
}
async function commit(operation,itemUuid,actorUuid,expected,...args){
    let item=await fromUuid(itemUuid),actor=await fromUuid(actorUuid);
    if(!item?.actor||!state(item).bangle||!actor||!item.isOwner||!actor.isOwner||busy.has(item.uuid)||busy.has(actor.uuid))return;
    busy.add(item.uuid);busy.add(actor.uuid);
    try{
        let ward=worn(item);
        if((ward?.uuid??null)!==expected)return;
        if(operation==="clasp"||operation==="remove"){
            let [holderId,targetId]=args;
            if(operation==="remove"&&ward?.parent!==actor)return;
            if(operation==="clasp"&&item.actor!==actor){
                let holder=holderId&&(await fromUuid(holderId))?.object,target=targetId&&(await fromUuid(targetId))?.object;
                if(holder?.actor!==item.actor||target?.actor!==actor||!reachable(holder,target))return;
            }
            if(ward&&ward.parent!==actor)return;
            if(ward){
                await item.update({["flags."+mod+".-=wearerEffect"]:null,"system.equipped":false});
                await ward.delete();
            }else{
                let template=item.effects.find(e=>state(e).bangleWard);
                if(!template||available(item)<=0)return;
                let data=template.toObject();delete data._id;
                data.origin=item.uuid;data.img=item.img;
                let created=await chrisPremades.utils.effectUtils.createEffect(actor,data,{parentEntity:item,animate:false});
                if(!created)return;
                try{
                    if(actor!==item.actor)await grantRemoval(actor,item,created);
                    await item.update({["flags."+mod+".wearerEffect"]:created.uuid,"system.equipped":actor===item.actor});
                }
                catch(error){await created.delete();throw error;}
            }
            return true;
        }
        if(operation!=="absorb"||ward?.parent!==actor||!canReact(ward,item))return;
        let [spent,amount]=args;
        if(spent!==item.system.uses.spent||!Number.isSafeInteger(amount)||amount<=0||amount>available(item))return;
        let properties=[...item.system.properties],patch={"system.uses.spent":spent+amount};
        if(amount===available(item))patch["system.properties"]=properties.filter(p=>p!=="mgc");
        await item.update(patch);
        let prior=actor.getFlag("midi-qol","actions")?.reactionsUsed??0;
        try{
            await MidiQOL.setReactionUsed(actor);
            if(["all","displayOnly",actor.type].includes(MidiQOL.configSettings().enforceReactions)&&
                (actor.getFlag("midi-qol","actions")?.reactionsUsed??0)<=prior){
                await item.update({"system.uses.spent":spent,"system.properties":properties});
                return;
            }
        }
        catch(error){await item.update({"system.uses.spent":spent,"system.properties":properties});throw error;}
        return amount;
    }finally{busy.delete(item.uuid);busy.delete(actor.uuid);}
}
function recipient(w){
    if(w.targets.size>1)return;
    return w.targets.first()??w.token;
}
async function prepare(w){
    if(plans.has(w))return;
    let item=w.actor.items.get(w.item.id),target=recipient(w);
    let actor=target?.actor??w.actor;
    let inReach=()=>actor===w.actor||reachable(w.token,target);
    if(!state(item).bangle||w.targets.size>1||target&&!target.actor||!inReach()||w.aborted){
        ui.notifications.warn("Choose yourself or one creature within reach.");return true;
    }
    let ward=worn(item);
    if(ward&&ward.parent!==actor){ui.notifications.warn("Remove the bracelet from its current wearer first.");return true;}
    if(!ward&&available(item)<=0){ui.notifications.info("The bracelet has become nonmagical.");return true;}
    let valid=()=>!w.aborted&&w.targets.size<=1&&recipient(w)===target&&inReach()&&worn(item)===ward;
    let ticket=await authority("request","clasp",item.uuid,actor.uuid,ward?.uuid??null,w.token?.document.uuid,target?.document.uuid);
    if(!ticket||!valid())return true;
    plans.set(w,{ticket,valid});
}
async function clasp(w){
    let plan=plans.get(w);plans.delete(w);
    if(!plan?.valid())return;
    await authority("commit",plan.ticket);
}
async function removeWorn(w){
    let id=state(w.item).removeWard,ward=id&&fromUuidSync(id),item=source(ward);
    if(!item||ward.parent!==w.actor||w.aborted)return;
    let ticket=await authority("request","remove",item.uuid,w.actor.uuid,ward.uuid);
    if(ticket&&!w.aborted)await authority("commit",ticket);
}
async function flash(item,token){
    try{
        let {itemUtils}=chrisPremades.utils;
        if(!token||!itemUtils.getConfig(item,"playAnimation")||!globalThis.Sequence)return;
        let key=itemUtils.getConfig(item,"wardFlash");
        if(key&&globalThis.Sequencer?.Database?.entryExists(key))await new Sequence().effect().file(key).atLocation(token).play();
    }catch(error){console.warn("MMM Abjurer's Bangle ward flash",error);}
}
async function chooseWard(ward,token,incoming,stillValid){
    let item=source(ward);
    if(!canReact(ward,item)||!Number.isSafeInteger(incoming)||incoming<=0)return 0;
    let spent=item.system.uses.spent;
    let valid=()=>stillValid()&&canReact(ward,item)&&item.system.uses.spent===spent;
    let ticket=await authority("request","absorb",item.uuid,ward.parent.uuid,ward.uuid,spent,incoming);
    if(!ticket||!valid())return 0;
    let absorbed=await authority("commit",ticket);
    if(absorbed)void flash(item,token);
    return absorbed??0;
}
async function offer(w,ward,token,row){
    if(!row||w.aborted||!token||ward.parent!==token.actor||row.targetUuid!==token.document.uuid||row.wasHit===false||!canReact(ward,source(ward)))return;
    let incoming=afterOtherWards(token.actor,row.healingAdjustedTotalDamage,row.calcDamageOptions);
    if(!(incoming>0))return;
    let seen=offers.get(w)??new Set(),key=token.actor.uuid+"/"+row.damageSelector;
    if(seen.has(key))return;
    seen.add(key);offers.set(w,seen);
    let valid=()=>!w.aborted&&afterOtherWards(token.actor,row.healingAdjustedTotalDamage,row.calcDamageOptions)===incoming;
    let amount=await chooseWard(ward,token,incoming,valid);
    row.calcDamageOptions={...row.calcDamageOptions,mmmBangleReviewed:true};
    row.rawDamageDetail=row.rawDamageDetail.map((p,i)=>i?p:{...p,mmmBangle:{actor:token.actor.uuid,amount}});
    if(row.damageDetails)row.damageDetails={...row.damageDetails,["raw"+row.damageSelector]:row.rawDamageDetail};
    if(!amount)return;
    row.damageDetail=[...row.damageDetail,{type:"none",value:-amount,active:{multiplier:1}}];
    if(row.damageDetails)row.damageDetails[row.damageSelector]=row.damageDetail;
    row.totalDamage-=amount;row.healingAdjustedTotalDamage-=amount;
    let left=row.healingAdjustedTotalDamage,temp=row.damageDetail.filter(p=>p.type==="temphp").reduce((n,p)=>n+p.value,0);
    row.newTempHP=Math.max(temp,row.oldTempHP-left,0);row.tempDamage=row.oldTempHP-row.newTempHP;
    row.hpDamage=Math.min(row.oldHP,Math.max(0,left-row.oldTempHP));row.newHP=row.oldHP-row.hpDamage;
    row.details?.push("Abjurer’s Bangle absorbed "+amount+" damage.");
}
Hooks.on("dnd5e.calculateDamage",(actor,parts,options)=>{
    let mark=parts.find(p=>p.mmmBangle?.actor===actor.uuid)?.mmmBangle;
    if(!mark)return;
    options.mmmBangleReviewed=true;
    let absorbed=Math.min(mark.amount,Math.max(0,parts.amount));
    if(absorbed){parts.push({type:"none",value:-absorbed,active:{multiplier:1}});parts.amount-=absorbed;}
});
Hooks.on("dnd5e.preApplyDamage",(actor,amount,updates,options)=>{
    if(!(amount>0)||options?.midi||options?.mmmBangleReviewed)return;
    let ward=actor.effects.find(e=>state(e).bangleWard&&canReact(e,source(e)));
    if(ward)directUpdates.set(updates,{ward,incoming:afterOtherWards(actor,amount,options),options});
});
Hooks.once("ready",()=>{
    libWrapper.register(mod,"CONFIG.Actor.documentClass.prototype.update",async function(wrapped,updates,...args){
        let direct=directUpdates.get(updates);
        if(direct&&direct.ward.parent===this){
            directUpdates.delete(updates);
            let {ward,incoming,options}=direct,hp=this.system.attributes.hp,old=hp.value,temp=hp.temp;
            let absorbed=await chooseWard(ward,this.getActiveTokens()[0],incoming,()=>hp.value===old&&hp.temp===temp);
            if(absorbed){
                let left=incoming-absorbed;
                updates["system.attributes.hp.value"]=Math.max(updates["system.attributes.hp.value"],old-Math.max(0,left-temp));
                updates["system.attributes.hp.temp"]=Math.max(updates["system.attributes.hp.temp"],temp-left);
                options.mmmBangleAbsorbed=absorbed;
            }
        }
        return wrapped(updates,...args);
    },"WRAPPER");
    let module=game.modules.get(mod);
    module.api={...module.api,bangle:{prepare,clasp,offer,removeWorn}};
});
Hooks.once("socketlib.ready",()=>{
    socket=socketlib.registerModule(mod);
    socket.register("mmmBangleWard",function(action,...args){return handle(this.socketdata?.userId,action,...args);});
});
Hooks.on("preUpdateItem",(item,changes)=>{
    let next=changes.flags?.[cpr]?.info,prior=item.flags?.[cpr]?.info;
    if(!item.actor||!state(changes).bangle||!changes.system?.uses||!["abjurersBangleUncommon","abjurersBangleRare","abjurersBangleVeryRare"].includes(prior?.identifier)||next?.identifier!==prior.identifier)return;
    let spent=item.system.uses.spent;
    changes.system.uses.spent=spent;changes.system.quantity=item.system.quantity;
    if(spent>=Number(changes.system.uses.max))changes.system.properties=[...(changes.system.properties??item.system.properties)].filter(p=>p!=="mgc");
    if(state(item).wearerEffect){
        changes.flags[mod].wearerEffect=state(item).wearerEffect;
        changes.system.equipped=item.system.equipped;
    }
});

async function onClaspOrRemove({workflow}) {
    return await prepare(workflow);
}

async function onClaspOrRemoveEvent({workflow}) {
    return await clasp(workflow);
}

async function onSpeakTheCommandWord({workflow, trigger, ditem}) {
    await offer(workflow, trigger.entity, trigger.token, ditem);
}

registerItemMacros({
    identifier: "mmmUncommonAbjurersBangle",
    name: "Abjurer's Bangle",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: onClaspOrRemove, activities: ["mmmClaspOrRemove"]},
            {pass: "rollFinished", priority: 50, macro: onClaspOrRemoveEvent, activities: ["mmmClaspOrRemove"]}
        ]
    }
});

registerItemMacros({
    identifier: "mmmUncommonAbjurersBangleAbjurersBangleWardEffect",
    name: "Abjurer's Bangle",
    midi: {
        actor: [
            {pass: "targetApplyDamage", priority: 240, macro: onSpeakTheCommandWord}
        ]
    }
});

async function onGrantedRollFinished({workflow}) {
    await game.modules.get("motos-meticulous-machinations").api.bangle.removeWorn(workflow);
}

registerItemMacros({
    identifier: "mmmUncommonAbjurersBangleRollFinished",
    name: "abjurers-bangle",
    midi: {
        item: [
            {
                pass: "rollFinished",
                priority: 50,
                macro: onGrantedRollFinished
            }
        ]
    }
});

export {onClaspOrRemove, onClaspOrRemoveEvent, onSpeakTheCommandWord};
