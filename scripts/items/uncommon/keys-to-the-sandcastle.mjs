import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {buttons,promptSession} from "../../prompts.mjs";

let mod="motos-meticulous-machinations";
let plans=new WeakMap();
let state=doc=>doc?.flags?.[mod]??{};
let helpers=()=>chrisPremades.utils;
let warn=message=>{ui.notifications.warn(message);return true;};
let gm=()=>game.users.activeGM?.isSelf;
let section=t=>state(t).sandWall;

function sceneFeet(scene,feet){
    let units=String(scene.grid.units||"ft").trim().toLowerCase().replace(/\.$/,"");
    units=({feet:"ft",foot:"ft",meters:"m",metres:"m"})[units]??units;
    return dnd5e.utils.convertLength(feet,"ft",units);
}
function footprint(scene,point){
    let scale=sceneFeet(scene,1)/scene.grid.distance;
    let width=5*scale,height=scale;
    return {width,height,rotation:point.direction??0,x:Math.round(point.x-width*scene.grid.sizeX/2),y:Math.round(point.y-height*scene.grid.sizeY/2)};
}
function rectangle(box,grid,rotation){
    let w=box.width*grid.sizeX/2,h=box.height*grid.sizeY/2,r=rotation*Math.PI/180;
    return {x:box.x+w,y:box.y+h,w,h,axes:[[Math.cos(r),Math.sin(r)],[-Math.sin(r),Math.cos(r)]]};
}
function overlaps(a,b){
    let radius=(rect,x,y)=>rect.w*Math.abs(rect.axes[0][0]*x+rect.axes[0][1]*y)+rect.h*Math.abs(rect.axes[1][0]*x+rect.axes[1][1]*y);
    return [...a.axes,...b.axes].every(([x,y])=>Math.abs((a.x-b.x)*x+(a.y-b.y)*y)<radius(a,x,y)+radius(b,x,y)-0.001);
}
function placeable(token,point,box){
    let scene=token.document.parent;
    if(canvas.scene!==scene||!Number.isFinite(box.width)||box.width<=0)return false;
    let proposed=rectangle(box,scene.grid,box.rotation);
    let z=token.document.elevation;
    let occupied=scene.tokens.some(t=>t.elevation===z&&overlaps(proposed,rectangle(t,scene.grid,section(t)?t.rotation:0)));
    return !occupied&&scene.grid.measurePath([token.center,point]).distance<=sceneFeet(scene,30)
        &&!token.checkCollision(point,{type:"sight"})&&(!scene.tokenVision||canvas.visibility.testVisibility(point,{tolerance:0}));
}
async function prepare(w){
    let action=state(w.activity).sandAction;
    if(!action||w.aborted)return;
    if(action==="dismiss"){
        let walls=game.scenes.contents.flatMap(s=>s.tokens.contents).filter(t=>section(t)?.caster===w.actor.uuid);
        let selected=[...w.targets].map(t=>t.document).filter(t=>walls.includes(t));
        let wall=selected.length===1?selected[0]:walls.length===1?walls[0]:null;
        if(!walls.length)return warn("You have no sand structures to dismiss.");
        if(!wall){
            let uuid=await buttons(promptSession(w.actor),"Dismiss Sand Structure","Choose one of your walls.",
                walls.map(t=>[t.parent.name+" · "+t.name+" ("+t.x+", "+t.y+")",t.uuid]));
            wall=walls.find(t=>t.uuid===uuid);
        }
        if(!wall)return true;
        plans.set(w,{wall});return;
    }
    if(action==="ritual"&&w.item.flags.dnd5e?.cachedFor)return warn("The toy casts Sand Structure as an action.");
    if(!w.token||w.token.document.parent!==canvas.scene)return warn("Place the caster on the scene first.");
    let source=await fromUuid(state(w.item).structureActor);
    if(!source)return warn("Sand Structure is missing from MMM Companions.");
    let scene=canvas.scene;
    let point=await helpers().crosshairUtils.aimCrosshair({token:w.token,centerpoint:w.token.center,
        crosshairsConfig:{label:"Sand Structure · scroll to turn the wall",icon:source.img,size:1}});
    if(!point||point.cancelled)return true;
    let box=footprint(scene,point);
    if(!placeable(w.token,point,box))return warn("Choose a visible, unoccupied space within 30 feet.");
    let actor=await helpers().actorUtils.getSidebarActor(source,{autoImport:true});
    if(!actor)return warn("Foundry could not load the Sand Structure actor.");
    plans.set(w,{scene,point,box,actor,ritual:action==="ritual"});
}
function barrierData(t){
    let scene=t.parent,w=t.width*scene.grid.sizeX,h=t.height*scene.grid.sizeY,x=t.x+w/2,y=t.y+h/2;
    let r=t.rotation*Math.PI/180,dx=w*Math.cos(r)/2,dy=w*Math.sin(r)/2;
    let c=[x-dx,y-dy,x+dx,y+dy];
    return {c:c.map(Math.round),flags:{[mod]:{sandToken:t.id},"wall-height":{bottom:t.elevation,top:t.elevation+sceneFeet(scene,5)}}};
}
async function resolve(w){
    let p=plans.get(w);plans.delete(w);
    if(!p||w.aborted)return;
    if(p.wall){
        if(section(p.wall)?.caster===w.actor.uuid&&p.wall.parent.tokens.has(p.wall.id))await helpers().genericUtils.remove(p.wall);
        return;
    }
    if(!w.token||w.token.document.parent!==p.scene||!placeable(w.token,p.point,p.box))return warn("The placement is no longer available.");
    let doc=await p.actor.getTokenDocument({...p.box,actorLink:false,elevation:w.token.document.elevation,
        flags:{[mod]:{sandWall:{caster:w.actor.uuid,expires:p.ritual?null:game.time.worldTime+60}}}});
    doc.delta.updateSource({"system.attributes.hp.value":10,"system.attributes.hp.max":10,"system.attributes.hp.temp":0});
    let [t]=await helpers().genericUtils.createEmbeddedDocuments(p.scene,"Token",[doc.toObject()],{dnd5e:{autoRollNPCHP:"no"}});
    if(t&&game.modules.get("wall-height")?.active){
        try{await helpers().genericUtils.createEmbeddedDocuments(p.scene,"Wall",[barrierData(t)]);}
        catch(error){console.warn("Sand Structure could not place the collision wall.",error);ui.notifications.warn("The sand actor was placed. Resolve its cover manually.");}
    }
}
Hooks.on("preCreateItem",item=>{
    if(!state(item).structureActor||!item.flags.dnd5e?.cachedFor)return;
    let extra=Object.entries(item._source.system.activities).filter(([,a])=>state(a).sandAction!=="raise");
    if(extra.length)item.updateSource(Object.fromEntries(extra.map(([id])=>["system.activities.-="+id,null])));
});
Hooks.on("dnd5e.preUseLinkedSpell",a=>{
    if(state(a.item).sandcastleKeys&&a.item.system.uses.spent>=50){
        ui.notifications.warn("The toy has spent all 50 charges.");return false;
    }
});
Hooks.on("preUpdateItem",(item,changes)=>{
    if(state(item).sandcastleKeys&&changes.system?.uses?.spent>=50)
        foundry.utils.setProperty(changes,"system.properties",[...item.system.properties].filter(p=>p!=="mgc"));
});
Hooks.on("updateActor",(actor,changes)=>{
    if(gm()&&actor.isToken&&section(actor.token)&&changes.system?.attributes?.hp?.value===0)return helpers().genericUtils.remove(actor.token);
});
Hooks.on("updateWorldTime",async time=>{
    if(!gm())return;
    for(let scene of game.scenes)for(let t of scene.tokens.contents){
        let end=section(t)?.expires;
        if(end!=null&&end<=time)await helpers().genericUtils.remove(t);
    }
});
Hooks.on("deleteToken",async t=>{
    if(!gm()||!section(t))return;
    for(let wall of t.parent.walls.filter(w=>state(w).sandToken===t.id))await helpers().genericUtils.remove(wall);
});
Hooks.on("updateToken",async(t,changes)=>{
    if(!gm()||!section(t)||!["x","y","width","height","rotation","elevation"].some(k=>k in changes))return;
    for(let wall of t.parent.walls.filter(w=>state(w).sandToken===t.id))await wall.update(barrierData(t));
});
Hooks.once("ready",()=>{
    let module=game.modules.get(mod);
    module.api={...module.api,sandStructure:{prepare,resolve}};
});

async function onSandStructurePrepare({workflow}) {
    return await prepare(workflow);
}

async function onSandStructureResolve({workflow}) {
    return await resolve(workflow);
}

registerItemMacros({
    identifier: "mmmUncommonKeysToTheSandcastle",
    name: "Keys to the Sandcastle",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: onSandStructurePrepare},
            {pass: "rollFinished", priority: 50, macro: onSandStructureResolve}
        ]
    }
});
