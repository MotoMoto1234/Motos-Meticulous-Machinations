import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";

import {buttons,promptSession} from "../../lib/utilities/prompts.mjs?mmm=24370fded662eafe645f";

let mod="motos-meticulous-machinations",plans=new WeakMap(),busy=new Set(),socket;
let spentName="Spent Arcane Battery";

function held(item){
    return item?.actor&&item.actor.items.get(item.id)===item&&item.system.quantity>0;
}
function charged(item){
    return held(item)&&item.flags[mod]?.arcaneBattery&&item.system.properties.has("mgc")&&item.system.uses.spent===0;
}
function eligible(item){
    let uses=item?.system?.uses;
    return held(item)&&item.system.properties?.has("mgc")&&uses?.max>0&&uses.spent>0&&
        uses.recovery.some(r=>["day","dawn","dusk"].includes(r.period));
}
function inReach(holder,recipient,source,target){
    if(holder===recipient)return true;
    if(!source||!target||source.actor!==holder||target.actor!==recipient||source.document.parent!==target.document.parent)return false;
    let distance=chrisPremades.utils.tokenUtils.getDistance(source,target,{wallsBlock:true});
    return distance>=0&&distance<=source.document.parent.grid.distance;
}
async function choose(w){
    let battery=w.actor.items.get(w.item.id),target=w.targets.first(),recipient=target?.actor??w.actor;
    let valid=()=>!w.aborted&&charged(battery)&&w.targets.size<=1&&w.targets.first()===target&&
        (!target||target.actor===recipient)&&inReach(w.actor,recipient,w.token,target);
    if(!valid()){
        ui.notifications.warn(charged(battery)?"Choose yourself or one creature within touch range.":"This battery has no charge.");
        return true;
    }
    let items=recipient.items.filter(eligible).sort((a,b)=>a.name.localeCompare(b.name));
    if(!items.length){ui.notifications.info("There are no daily-recharging magic items missing charges on this sheet.");return true;}
    let escape=foundry.utils.escapeHTML;
    let choices=items.map(i=>[escape(i.name)+" ("+i.system.uses.value+"/"+i.system.uses.max+")",i.id]);
    choices.push(["Cancel","cancel"]);
    let id=await buttons(promptSession(w.actor,valid),battery.name,
        '<section style="border-left:3px solid #ab8552;padding:8px 12px"><p>Touch one of <strong>'+escape(recipient.name)+
        "’s</strong> items to restore <strong>1d4 + 1</strong> charges.</p></section>",choices);
    let item=items.find(i=>i.id===id);
    if(!valid()||!item||!eligible(item))return true;
    plans.set(w,{battery,item,target,quantity:battery.system.quantity,valid});
}
function spentProperties(item){
    return [...item.system.properties].filter(property=>property!=="mgc");
}
async function commit(sender,batteryId,itemId,quantity,roll,sourceId,targetId){
    let gm=game.users.activeGM,user=game.users.get(sender);
    if(!user||gm&&gm.id!==game.user.id||!Number.isSafeInteger(roll)||roll<2||roll>5)return;
    let [battery,item,source,target]=await Promise.all([fromUuid(batteryId),fromUuid(itemId),
        sourceId&&fromUuid(sourceId),targetId&&fromUuid(targetId)]);
    if(!charged(battery)||!item||!eligible(item)||battery===item||battery.system.quantity!==quantity||
        !battery.actor.testUserPermission(user,"OWNER")||!battery.isOwner||!item.isOwner)return;
    let recipient=item.actor;
    let validTarget=()=>held(item)&&item.actor===recipient&&eligible(item)&&inReach(battery.actor,recipient,source?.object,target?.object);
    if(!validTarget()||busy.has(batteryId)||busy.has(itemId))return;
    busy.add(batteryId);busy.add(itemId);
    let holder=battery.actor,originalName=battery.name,properties=[...battery.system.properties];
    let stone,reserved=false,complete=false;
    try{
        if(quantity>1){
            let data=battery.toObject();
            delete data._id;data.name=spentName;data.system.quantity=1;data.system.uses.spent=1;data.system.properties=spentProperties(battery);
            [stone]=await holder.createEmbeddedDocuments("Item",[data]);
            if(!stone)return;
        }
        if(!charged(battery)||battery.system.quantity!==quantity||!validTarget())return;
        let patch=stone?{"system.quantity":quantity-1}:{name:spentName,"system.uses.spent":1,"system.properties":spentProperties(battery)};
        reserved=!!await battery.update(patch);
        if(!reserved||!validTarget())return;
        let before=item.system.uses.value,spent=item.system.uses.spent;
        let updated=await item.update({"system.uses.spent":spent-roll});
        if(!updated||updated.system.uses.spent>=spent)return;
        complete=true;
        return {name:updated.name,gain:updated.system.uses.value-before,value:updated.system.uses.value,max:updated.system.uses.max};
    }finally{
        try{
            if(!complete){
                if(reserved)await battery.update(stone?{"system.quantity":quantity}:{name:originalName,"system.uses.spent":0,"system.properties":properties});
                if(stone)await stone.delete();
            }
        }finally{busy.delete(batteryId);busy.delete(itemId);}
    }
}
async function recharge(w){
    let plan=plans.get(w);plans.delete(w);
    if(!plan||!plan.valid()||!eligible(plan.item))return;
    let roll=w.utilityRoll?.total;
    if(!Number.isSafeInteger(roll)||roll<2||roll>5)return;
    let args=[plan.battery.uuid,plan.item.uuid,plan.quantity,roll,w.token?.document.uuid,plan.target?.document.uuid];
    let gm=game.users.activeGM;
    let result=gm&&gm.id!==game.user.id?await socket.executeAsUser("mmmRechargeBattery",gm.id,...args):await commit(game.user.id,...args);
    if(!result){ui.notifications.info("The recharge could not be completed. The battery was preserved.");return;}
    let message=result.name+" regained "+result.gain+" charge"+(result.gain===1?"":"s")+" ("+result.value+"/"+result.max+").";
    ui.notifications.info(message);
    let card=w.itemCardUuid&&await fromUuid(w.itemCardUuid);
    if(card)await ChatMessage.create({speaker:card.speaker,whisper:card.toObject().whisper,blind:card.blind,content:foundry.utils.escapeHTML(message)});
}
Hooks.once("socketlib.ready",()=>{
    socket=socketlib.registerModule(mod);
    socket.register("mmmRechargeBattery",function(...args){return commit(this.socketdata?.userId,...args);});
});
Hooks.once("ready",()=>{
    let module=game.modules.get(mod);
    module.api={...module.api,arcaneBattery:{choose,recharge}};
});
Hooks.on("preUpdateItem",(item,changes)=>{
    if(!item.actor||item.flags["chris-premades"]?.info?.identifier!=="arcaneBattery"||
        !changes.flags?.[mod]?.arcaneBattery||!changes.system?.uses)return;
    changes.system.quantity=item.system.quantity;changes.system.uses.spent=item.system.uses.spent;
    if(item.system.uses.spent>=1){
        changes.name=spentName;
        changes.system.properties=[...(changes.system.properties??item.system.properties)].filter(p=>p!=="mgc");
    }
});

async function onRechargeMagicItem({workflow}) {
    return await choose(workflow);
}

async function onRechargeMagicItemEvent({workflow}) {
    return await recharge(workflow);
}

registerItemMacros({
    identifier: "mmmUncommonArcaneBattery",
    name: "Arcane Battery",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: onRechargeMagicItem, activities: ["mmmRechargeMagicItem"]},
            {pass: "rollFinished", priority: 50, macro: onRechargeMagicItemEvent, activities: ["mmmRechargeMagicItem"]}
        ]
    }
});
