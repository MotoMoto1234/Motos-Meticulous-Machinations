import {feetLabel} from "../../lib/utilities/distance.mjs?mmm=809d70322e7e450942f5";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";

import {buttons,promptSession} from "../../lib/utilities/prompts.mjs?mmm=809d70322e7e450942f5";
import {
    canSpendPlacedItem, distanceFromTokenInPixels, feetInPixels, requirePlacementActivity, spendPlacedItem
} from "../shared/placement-resources.mjs?mmm=809d70322e7e450942f5";

let mod="motos-meticulous-machinations",socket;
let plans=new WeakMap(),busy=new Set(),expiring=new WeakSet();
let controls=item=>item?.flags?.[mod]?.bridgeSeed;
let stop=message=>{ui.notifications.warn(message);return true;};

function placement(token,first,last){
    let scene=token.parent,grid=scene.grid,scale=feetInPixels(scene);
    for(let point of [first,last]){
        if(!Number.isFinite(point?.x)||!Number.isFinite(point?.y)||!scene.dimensions.sceneRect.contains(point.x,point.y))
            throw new Error("Choose both ends of the bridge inside the scene.");
    }
    if (distanceFromTokenInPixels(token, first) < 5 * scale - 1e-6)
        throw new Error(`Throw the seed at least ${feetLabel(5, scene)} to the first bank.`);
    let dx=last.x-first.x,dy=last.y-first.y,length=Math.hypot(dx,dy);
    if(length<1||length>40*scale+1e-6)throw new Error(`Choose two distinct banks no more than ${feetLabel(40, scene)} apart.`);
    length=Math.round(length);
    let width=grid.size;
    return {x:(first.x+last.x-length)/2,y:(first.y+last.y-width)/2,elevation:token.elevation,
        rotation:(Math.atan2(dy,dx)*180/Math.PI+360)%360,shape:{type:"r",width:length,height:width},
        fillType:1,fillColor:"#98663f",fillAlpha:0.9,strokeColor:"#432d20",strokeWidth:3,interface:false};
}

async function choose(w){
    let item=w.actor.items.get(w.item.id),token=w.token?.document;
    if(w.aborted||!item||controls(item)?.place!==w.activity.id)return true;
    if(!token||token.parent!==canvas.scene)return stop("Place the thrower on the viewed scene first.");
    if(!game.users.activeGM)return stop("An active GM is needed to place the bridge drawing.");
    if(plans.has(w))return true;
    let plan={tokenUuid:token.uuid,itemUuid:item.uuid,quantity:item.system.quantity};
    plans.set(w,plan);
    let valid = () => !w.aborted && token.parent === canvas.scene && token.parent.tokens.get(token.id) === token
        && canSpendPlacedItem(item, plan.quantity);
    try{
        if(!valid())return stop("There is no unused Bridge Seed in this stack.");
        for(let [key,label] of [["first","Bridge Seed · throw to the first bank (at least " + feetLabel(5, token.parent) + ")"],["last","Bridge Seed · choose the far bank (up to " + feetLabel(40, token.parent) + ")"]]){
            let point=await chrisPremades.utils.crosshairUtils.aimCrosshair({token:w.token,trackDistance:false,
                crosshairsConfig:{label,size:0.5,icon:item.img}});
            if(!point||point.cancelled||!valid())return true;
            plan[key]={x:point.x,y:point.y};
        }
        placement(token,plan.first,plan.last);
        let plane=await buttons(promptSession(w.actor,valid),"Throw Bridge Seed",
            "The seed takes root between the two banks. Where will the bridge grow?",
            [["Outside the Shadow Realm · 2d12 hours","temporary"],["Shadow Realm · persistent","shadow"],["Cancel · keep seed","cancel"]]);
        if(!valid()||!["temporary","shadow"].includes(plane))return true;
        plan.plane=plane;
    }catch(error){return stop(error.message);}
}

async function place(userId,plan){
    if(!game.users.activeGM?.isSelf)return {error:"The active GM changed. Try the throw again."};
    let key=plan.itemUuid;
    if(busy.has(key))return {error:"Another throw is already using this stack."};
    busy.add(key);
    let drawing;
    try{
        let item=await fromUuid(key,{strict:false}),token=await fromUuid(plan.tokenUuid,{strict:false}),user=game.users.get(userId);
        if(!controls(item)||!user||!item.actor?.testUserPermission(user,"OWNER")||!token?.actor||token.actor.uuid!==item.actor.uuid ||
            token.documentName!=="Token"||!["temporary","shadow"].includes(plan.plane))throw new Error("This throw is no longer available.");
        let scene=token.parent;
        let valid = () => game.users.activeGM?.isSelf && scene.tokens.get(token.id) === token
            && canSpendPlacedItem(item, plan.quantity);
        if(!valid())throw new Error("The token or seed stack has changed. Try the throw again.");
        let spendId = controls(item).spend;
        requirePlacementActivity(item, spendId);
        let roll=plan.plane==="temporary"?await new Roll("2d12").evaluate():null;
        let data=placement(token,plan.first,plan.last);
        data.author=game.user.id;
        data.flags={[mod]:{bridgeSeedDrawing:{expires:roll?game.time.worldTime+roll.total*3600:null}}};
        [drawing]=await scene.createEmbeddedDocuments("Drawing",[data]);
        if(!drawing||!valid())throw new Error("The bridge could not be placed with this seed.");
        await spendPlacedItem(item, spendId, plan.quantity);
        return {hours:roll?.total??null};
    }catch(error){
        if(drawing)await drawing.delete();
        return {error:error.message};
    }finally{busy.delete(key);}
}

async function finish(w){
    let plan=plans.get(w);plans.delete(w);
    if(!plan?.plane||w.aborted)return;
    try{
        let gm=game.users.activeGM;
        if(!gm)return stop("The GM disconnected before placement. The seed is still available.");
        let result=gm.isSelf?await place(game.user.id,plan):await socket.executeAsUser("mmmPlaceBridgeSeed",gm.id,plan);
        if(result.error)return stop(result.error);
        ui.notifications.info(result.hours===null?"The bridge takes root in the Shadow Realm.":"The bridge will crumble in "+result.hours+" hours.");
    }catch(error){stop(error.message);}
}

async function expire(){
    if(!game.users.activeGM?.isSelf)return;
    for(let scene of game.scenes)for(let drawing of scene.drawings.contents){
        let end=drawing.flags?.[mod]?.bridgeSeedDrawing?.expires;
        if(!Number.isFinite(end)||end>game.time.worldTime||expiring.has(drawing))continue;
        expiring.add(drawing);
        try{await drawing.delete();}
        catch(error){console.warn("Bridge Seed expiry",error);}
        finally{expiring.delete(drawing);}
    }
}

Hooks.once("socketlib.ready",()=>{
    socket=socketlib.registerModule(mod);
    socket.register("mmmPlaceBridgeSeed",function(plan){return place(this.socketdata.userId,plan);});
});
Hooks.once("ready",()=>{
    let module=game.modules.get(mod);
    module.api={...module.api,bridgeSeed:{choose,finish}};
    return expire();
});
Hooks.on("updateWorldTime",expire);
Hooks.on("userConnected",expire);

async function onThrowBridgeSeed({workflow}) {
    return await choose(workflow);
}

async function onThrowBridgeSeedEvent({workflow}) {
    return await finish(workflow);
}

registerItemMacros({
    identifier: "mmmUncommonBridgeSeed",
    name: "Bridge Seed",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: onThrowBridgeSeed, activities: ["mmmThrowBridgeSeed"]},
            {pass: "rollFinished", priority: 50, macro: onThrowBridgeSeedEvent, activities: ["mmmThrowBridgeSeed"]}
        ]
    }
});
