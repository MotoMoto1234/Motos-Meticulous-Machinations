import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {ask, buttons, promptSession} from "../../prompts.mjs";

let mod = "motos-meticulous-machinations";
let prefix = "flags." + mod + ".usefulRobe.";
let standard = {
    lantern:["Bullseye lantern (filled and lit)"], dagger:["Dagger"], mirror:["Mirror"],
    pole:["Pole"], rope:["Coiled rope"], sack:["Sack"]
};
let extra = {
    gold:["Bag of 100 gp", 1], coffer:["Silver coffer (500 gp)", 9], door:["Iron door", 16],
    gems:["Ten gems (100 gp each)", 23], ladder:["24-foot ladder", 31], horse:["Saddled riding horse", 45],
    pit:["10-foot pit", 52], potions:["Four Potions of Healing", 60], boat:["12-foot rowboat", 69],
    scroll:["Spell Scroll (level 1–3)", 76], mastiffs:["Two mastiffs", 84], window:["Window", 91], ram:["Portable ram", 97]
};
let labels = {...standard,...extra};
let figures = {horse:"Riding Horse", mastiffs:"Mastiff", boat:"Rowboat"};
let terrain = {door:[10,1,"Iron door · fit to opening"], window:[2,2,"Window · 2 × 4 ft"], pit:[10,10,"Open pit · 10 ft deep"]};
let itemNames = {
    lantern:["Bullseye Lantern","Lantern, Bullseye"], dagger:["Dagger"], mirror:["Mirror","Mirror, Steel"],
    pole:["Pole","Pole (10-foot)"], rope:["Rope","Rope, Hempen (50 feet)"], sack:["Sack"], gold:["Sack"],
    coffer:["Silver Coffer","Chest"], ladder:["Wooden Ladder (24 feet)","Ladder"], ram:["Portable Ram","Ram, Portable"],
    potions:["Potion of Healing"], saddle:["Riding Saddle","Saddle, Riding"]
};
let packSettings = {item:["Item Compendium","Item"],monster:["Monster Compendium","Actor"],spell:["Spell Compendium","Item"]};
let busy = new Set(), opened = new WeakSet(), plans = new WeakMap(), socket;
let state = item => item?.flags?.[mod]?.usefulRobe;
let held = item => state(item) && item.system.source?.rules === "2024" && item.actor?.items.get(item.id) === item && item.system.quantity > 0;
let panel = text => '<section style="padding:12px 16px;border-left:4px solid #c59650;background:#32273d;color:#ffedcf"><p>'+text+'</p></section>';
let stop = msg => {ui.notifications.warn(msg);return true;};

async function prepareStock(item) {
    let config = state(item);
    if (!game.user.isGM || config.stock) return false;
    if (!config.count) {
        let count = (await new Roll("4d4").evaluate()).total;
        let reserve;
        try {
            if (item.system.quantity > 1) {
                let data = item.toObject();
                delete data._id;
                data.system.quantity--;data.system.equipped=false;
                [reserve] = await item.actor.createEmbeddedDocuments("Item",[data]);
                if (!reserve) throw new Error("The spare robes could not be separated.");
            }
            if (!await item.update({"system.quantity":1,[prefix+"count"]:count})) throw new Error("The robe could not be prepared.");
        } catch (error) {
            if (reserve) await reserve.delete();
            throw error;
        }
    }
    let count = state(item).count;
    let session = {userId:game.user.id,valid:()=>held(item) && !state(item).stock && state(item).count===count};
    let title = "Prepare the Robe of Useful Items";
    let mode = await buttons(session,title,panel("Twelve familiar shapes are already stitched into the lining. Choose the "+count+" extra patches, or roll on the 2024 table."),
        [["Choose patches","choose"],["Roll patches","roll"],["Close","cancel"]]);
    let counts = Object.fromEntries(Object.keys(standard).map(key=>[key,2]));
    if (mode === "choose") {
        let fields = Object.entries(extra).map(([name,[label]])=>({name,label}));
        let answer = await ask(session,{title,content:panel("Assign all "+count+" extra patches. Repeated patches are allowed."),inputs:[["number",fields]],buttons:"okCancel"});
        if (!answer?.buttons || answer.buttons==="cancel") return false;
        let total=0;
        for (let key of Object.keys(extra)) {
            let n=Number(answer[key] || 0);
            if (!Number.isInteger(n) || n<0) throw new Error("Patch counts must be whole numbers of zero or more.");
            counts[key]=n;total+=n;
        }
        if (total!==count) throw new Error("Assign exactly "+count+" extra patches. The robe keeps its rolled count.");
    } else if (mode === "roll") {
        let table=await fromUuid("Compendium.dnd5e.tables24.RollTable.dmgRobeOfUsefulI");
        if (!table) throw new Error("The 2024 Robe of Useful Items roll table is unavailable.");
        for (let i=0; i<count; i++) {
            let {results} = await table.roll({recursive:false});
            let key = Object.keys(extra).find(k=>extra[k][1]===results[0]?.range[0]);
            if (!key) throw new Error("The 2024 table returned an unrecognized patch.");
            counts[key]=(counts[key]??0)+1;
        }
    } else return false;
    if (!session.valid()) return false;
    return !!await item.update({[prefix+"stock"]:counts,[prefix+"revision"]:0});
}

function configuredPack(kind) {
    let [label,type]=packSettings[kind];
    let id=chrisPremades.utils.genericUtils.getCPRSetting(kind+"Compendium");
    let pack=game.packs.get(id);
    if (pack?.documentName!==type) throw new Error("Ask the GM to set "+label+" in Chris’s Premades to an available "+type+" compendium.");
    return pack;
}

async function namedReward(kind,names) {
    let pack=configuredPack(kind);
    for (let rules of ["modern",undefined]) {
        for (let name of names) {
            let doc=await chrisPremades.utils.compendiumUtils.getItemFromCompendium(pack.collection,name,{rules,ignoreNotFound:true});
            if (doc) return doc;
        }
    }
    throw new Error(names[0]+" is missing from "+pack.title+". Ask the GM to check CPR’s "+packSettings[kind][0]+".");
}

function toSceneUnits(scene,feet) {
    let unit=String(scene.grid.units || "ft").toLowerCase().replace(/\.$/,"");
    return dnd5e.utils.convertLength(feet,"ft",({feet:"ft",foot:"ft",meters:"m",metres:"m"})[unit]??unit);
}

async function choose(w) {
    if (opened.has(w) || w.aborted) return true;
    opened.add(w);
    let item=w.actor.items.get(w.item.id);
    if (!held(item) || w.activity.id!==state(item).detach) return true;
    if (!state(item).stock) return stop("Use Prepare Patches first so the GM can stock this robe.");
    if (!item.system.equipped) return stop("Wear the robe before detaching a patch.");
    let revision=state(item).revision;
    let session=promptSession(w.actor,()=>!w.aborted && held(item) && item.system.equipped && state(item).revision===revision);
    let choices=Object.entries(state(item).stock).filter(([key,n])=>labels[key] && n>0).map(([key,n])=>[labels[key][0]+" × "+n,key]);
    if (!choices.length) return stop("The last patch is gone. This is an ordinary robe.");
    let answer=await ask(session,{title:"Detach a Patch",content:panel("Trace a patch in the lining. Detaching it uses your Magic action."),
        inputs:[["selectOption",[{name:"patch",label:"Remaining patches",options:{currentValue:choices[0][1],options:choices.map(([label,value])=>({value,label}))}}]]],buttons:"okCancel"});
    let key=answer?.patch;
    if (!answer?.buttons || answer.buttons==="cancel" || !session.valid() || !choices.some(([,k])=>k===key)) return true;
    let plan={key,revision,points:[]};
    let pack;
    try {
        if (!terrain[key]) pack=configuredPack(figures[key]?"monster":key==="scroll"?"spell":"item");
        if (key==="horse") configuredPack("item");
    } catch (error) {return stop(error.message);}
    if (key==="scroll") {
        let index;
        try {index=await pack.getIndex({fields:["type","system.level"]});}
        catch {return stop("Ask the GM to allow access to "+pack.title+" in CPR’s Spell Compendium setting.");}
        let options=index.filter(i=>i.type==="spell" && i.system.level>=1 && i.system.level<=3)
            .sort((a,b)=>a.system.level-b.system.level || a.name.localeCompare(b.name)).map(i=>({value:i._id,label:i.system.level+" · "+i.name}));
        if (!options.length) return stop("No level 1–3 spells are visible in "+pack.title+". Ask the GM to check CPR’s Spell Compendium and its permissions.");
        let answer=await ask(session,{title:"Unfold the Spell Scroll",content:panel("Choose the spell written on the parchment."),
            inputs:[["selectOption",[{name:"spell",label:"Spell",options:{options,currentValue:options[0].value}}]]],buttons:"okCancel"});
        if (!answer?.buttons || answer.buttons==="cancel" || !options.some(o=>o.value===answer.spell)) return true;
        plan.spell=answer.spell;
        plan.spellPack=pack.collection;
    }
    if (figures[key] || terrain[key]) {
        if (!w.token || w.token.document.parent!==canvas.scene) return stop("Place the wearer on the active scene first.");
        let scene=w.token.document.parent;
        plan.token=w.token.document.uuid;
        for (let i=0; i<(key==="mastiffs"?2:1); i++) {
            let point=await chrisPremades.utils.crosshairUtils.aimCrosshair({token:w.token,maxRange:toSceneUnits(scene,key==="pit"?10:5),
                crosshairsConfig:{label:key==="mastiffs"?"Place mastiff "+(i+1):labels[key][0],size:1,icon:item.img}});
            if (!point || point.cancelled || point.valid===false || !session.valid()) return true;
            plan.points.push({x:point.x,y:point.y,direction:point.direction??0});
        }
    }
    if (!session.valid()) return true;
    plans.set(w,plan);
}

async function inventory({key,spell:spellId,spellPack}) {
    if (key==="scroll") {
        let pack=configuredPack("spell");
        if (pack.collection!==spellPack) throw new Error("CPR’s Spell Compendium changed. Choose the spell again.");
        let spell=await pack.getDocument(spellId);
        if (spell?.type!=="spell" || !(spell.system.level>=1 && spell.system.level<=3)) throw new Error("The chosen spell is unavailable in CPR’s Spell Compendium.");
        let scroll=await CONFIG.Item.documentClass.createScrollFromSpell(spell,{},{dialog:false});
        if (!scroll) throw new Error("The scroll could not be created.");
        return scroll.toObject();
    }
    let source;
    if (key==="gems") {
        let pack=configuredPack("item");
        let index=await pack.getIndex({fields:["type","system.type.value","system.price","system.source.rules"]});
        let gems=index.filter(i=>i.type==="loot" && i.system?.type?.value==="gem" && i.system.price?.denomination==="gp" && Number(i.system.price.value)===100);
        let gem=gems.find(i=>i.system.source?.rules==="2024") ?? gems[0];
        source=gem && await pack.getDocument(gem._id);
        if (!source) throw new Error("No 100 gp gemstone was found in "+pack.title+". Ask the GM to check CPR’s Item Compendium.");
    } else source=await namedReward("item",itemNames[key]);
    let data=game.items.fromCompendium(source,{clearFolder:true});
    data.system.quantity=key==="potions"?4:key==="gems"?10:1;
    if (key==="gold") data.system.currency={...data.system.currency,gp:100};
    if (key==="coffer") {
        data.name="Silver Coffer";data.system.price={value:500,denomination:"gp"};
        if (source.name!=="Silver Coffer") data.system.description.value+="<p>This silver coffer is 1 foot long and 6 inches wide and deep.</p>";
        data.system.capacity={volume:{value:0.25,units:"cubicFoot"}};
    }
    if (key==="ladder") {data.name="Wooden Ladder (24 feet)";data.system.description.value=data.system.description.value.replace(/\b10(?=[ -](?:feet|foot)\b)/gi,"24");}
    if (key==="lantern") {
        data.system.equipped=true;
        data.effects??=[];
        data.effects.push({_id:foundry.utils.randomID(),name:"Lit Bullseye Lantern",img:data.img,transfer:true,disabled:false,duration:{seconds:21600,startTime:game.time.worldTime},
            changes:game.modules.get("ATL")?.active ? [["bright",60],["dim",120],["angle",53.13]].map(([field,value])=>({key:"ATL.light."+field,mode:5,value:String(value),priority:20})) : []});
    }
    return data;
}

async function place(item,plan,created) {
    let {key,points}=plan;
    let token=await fromUuid(plan.token),scene=token?.parent;
    let count=key==="mastiffs"?2:1;
    if (token?.actor!==item.actor || scene?.documentName!=="Scene" || points?.length!==count) throw new Error("The wearer or patch placement changed.");
    let grid=scene.grid, pixels=grid.size/grid.distance;
    let reach=toSceneUnits(scene,key==="pit"?10:5);
    let center={x:token.x+token.width*grid.sizeX/2,y:token.y+token.height*grid.sizeY/2};
    let validPoint=p=>Number.isFinite(p?.x) && Number.isFinite(p.y) && Number.isFinite(p.direction) &&
        scene.dimensions.sceneRect.contains(p.x,p.y) && grid.measurePath([center,p]).distance<=reach + Math.max(0,(Math.max(token.width,token.height)-1)*grid.distance/2);
    if (!points.every(validPoint)) throw new Error("Choose a position within reach of the wearer.");
    if (count===2 && Math.abs(points[0].x-points[1].x)<grid.sizeX && Math.abs(points[0].y-points[1].y)<grid.sizeY)
        throw new Error("Choose separate spaces for the two mastiffs.");
    if (terrain[key]) {
        let [w,h,text]=terrain[key],width=Math.max(1,Math.round(toSceneUnits(scene,w)*pixels)),height=Math.max(1,Math.round(toSceneUnits(scene,h)*pixels));
        let [p]=points;
        created.push(...await scene.createEmbeddedDocuments("Drawing",[{author:game.user.id,x:p.x-width/2,y:p.y-height/2,elevation:token.elevation,
            shape:{type:"r",width,height},rotation:p.direction,text,fontSize:16,textColor:"#ffffff",strokeColor:"#b48350",strokeWidth:3,fillType:1,fillColor:"#392e21",fillAlpha:0.3}]));
    } else {
        let source=await namedReward("monster",[figures[key]]);
        let saddleData=key==="horse" && await inventory({key:"saddle"});
        let actor=await chrisPremades.utils.actorUtils.getSidebarActor(source,{autoImport:true});
        if (!actor) throw new Error("The patch actor could not be imported.");
        let tokens=[];
        for (let p of points) {
            let doc=await actor.getTokenDocument({actorLink:false,elevation:token.elevation,
                disposition:key==="boat"?CONST.TOKEN_DISPOSITIONS.NEUTRAL:CONST.TOKEN_DISPOSITIONS.FRIENDLY});
            doc.updateSource({x:Math.round(p.x-doc.width*grid.sizeX/2),y:Math.round(p.y-doc.height*grid.sizeY/2)});
            tokens.push(doc.toObject());
        }
        created.push(...await scene.createEmbeddedDocuments("Token",tokens));
        if (saddleData && created[0]) {
            saddleData.system.equipped=true;
            let saddle=await created[0].actor.createEmbeddedDocuments("Item",[saddleData]);
            if (!saddle.length) throw new Error("The riding saddle could not be attached.");
        }
    }
    if (created.length!==count) throw new Error("The patch could not be placed.");
}

function ordinary(item) {
    return {name:"Ordinary Robe","system.rarity":"","system.properties":[...item.system.properties].filter(p=>p!=="mgc"),
        "system.activities":Object.fromEntries([...item.system.activities].map(a=>["-="+a.id,null]))};
}

async function transact(sender,uuid,plan) {
    let user=game.users.get(sender);
    if (busy.has(uuid)) return {error:"Another patch on this robe is being resolved."};
    busy.add(uuid);
    let created=[];
    try {
        let item=await fromUuid(uuid);
        if (!held(item) || !user || !item.actor.testUserPermission(user,"OWNER") || !item.isOwner) return {error:"This robe is unavailable."};
        let host=game.users.activeGM?.id ?? chrisPremades.utils.socketUtils.firstOwner(item.actor,true);
        if (host!==game.user.id) return {error:"The robe’s resolving user changed. Try again."};
        if (plan==="setup") return {ok:await prepareStock(item)};
        let valid=()=>held(item) && item.system.equipped && state(item).revision===plan.revision &&
            Object.hasOwn(labels,plan.key) && state(item).stock?.[plan.key]>0;
        if (!valid()) return {error:"The robe or its remaining patches changed."};
        if (figures[plan.key] || terrain[plan.key]) await place(item,plan,created);
        else {
            let data=await inventory(plan);
            created.push(...await item.actor.createEmbeddedDocuments("Item",[data]));
            if (created.length!==1) throw new Error("The patch item could not be delivered.");
        }
        if (!valid()) throw new Error("The robe changed before the patch could be detached.");
        let stock={...state(item).stock};
        stock[plan.key]--;
        let depleted=Object.values(stock).every(n=>n===0);
        let saved=await item.update({[prefix+"stock"]:stock,[prefix+"revision"]:plan.revision+1,...(depleted?ordinary(item):{})});
        if (!saved) throw new Error("The patch count could not be saved.");
        return {ok:true,depleted};
    } catch (error) {
        await Promise.allSettled(created.map(doc=>doc.delete()));
        return {error:error.message};
    } finally {busy.delete(uuid);}
}

async function request(item,plan) {
    let host=game.users.activeGM?.id ?? chrisPremades.utils.socketUtils.firstOwner(item.actor,true);
    let result=host===game.user.id?await transact(game.user.id,item.uuid,plan):await socket.executeAsUser("mmmRobePatch",host,item.uuid,plan);
    if (result?.error) ui.notifications.warn(result.error);
    return result;
}

async function setup(w) {
    if (opened.has(w) || w.aborted) return true;
    opened.add(w);
    let item=w.actor.items.get(w.item.id);
    if (!held(item) || w.activity.id!==state(item).setup) return true;
    if (state(item).stock) {ui.notifications.info("This robe’s patches have already been prepared.");return true;}
    if (!game.users.activeGM) return stop("An active GM chooses or rolls the robe’s patches.");
    if ((await request(item,"setup"))?.ok) ui.notifications.info("The patches are ready to detach.");
    return true;
}

async function finish(w) {
    let plan=plans.get(w);plans.delete(w);
    if (!plan || w.aborted) return;
    let item=w.actor.items.get(w.item.id);
    if (!held(item)) return;
    let result=await request(item,plan);
    if (result?.ok) ui.notifications.info(labels[plan.key][0]+" detached."+(result.depleted?" The robe is now an ordinary garment.":""));
}

Hooks.on("preUpdateItem",(item,changes,options)=>{
    if (options.diff!==false || options.recursive!==false || !changes.flags?.[mod]?.usefulRobe || !held(item)) return;
    let old=state(item),next=changes.flags[mod].usefulRobe;
    for (let key of ["count","stock","revision"]) if (old[key]!==undefined) next[key]=foundry.utils.deepClone(old[key]);
    if (old.stock && Object.values(old.stock).every(n=>n===0)) {
        changes.name=item.name;changes.system.rarity="";changes.system.properties=[...item.system.properties].filter(p=>p!=="mgc");changes.system.activities={};
    }
});
Hooks.once("socketlib.ready",()=>{
    socket=socketlib.registerModule(mod);
    socket.register("mmmRobePatch",function(uuid,plan){return transact(this.socketdata.userId,uuid,plan);});
});
Hooks.once("ready",()=>{
    let module=game.modules.get(mod);
    module.api={...module.api,usefulRobe:{setup,choose,finish}};
});

async function onPreparePatches({workflow}) {
    return await setup(workflow);
}

async function onDetachAPatch({workflow}) {
    return await choose(workflow);
}

async function onDetachAPatchEvent({workflow}) {
    return await finish(workflow);
}

registerItemMacros({
    identifier: "mmmUncommonRobeOfUsefulItems",
    name: "Robe of Useful Items",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: onPreparePatches, activities: ["mmmPreparePatches"]},
            {pass: "preItemRoll", priority: 50, macro: onDetachAPatch, activities: ["mmmDetachAPatch"]},
            {pass: "rollFinished", priority: 50, macro: onDetachAPatchEvent, activities: ["mmmDetachAPatch"]}
        ]
    }
});
