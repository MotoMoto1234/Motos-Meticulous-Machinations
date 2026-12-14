import {feetLabel} from "../../../lib/utilities/distance.mjs?mmm=24370fded662eafe645f";
import {ask, promptSession} from "../../../lib/utilities/prompts.mjs?mmm=24370fded662eafe645f";
import {canSeePoint, distanceInFeet} from "../../../lib/utilities/token.mjs?mmm=24370fded662eafe645f";
import {chaoticForms, surgeMonsters, surgeSpells, wildModule} from "./wild-magic-data.mjs?mmm=24370fded662eafe645f";
import {change} from "../../../lib/utilities/effect.mjs?mmm=24370fded662eafe645f";
import {animate, announce, choice, chooseTargets, combatOf, configuration, cpr, die, effect, effectOf,
    escape, findDocument, flag, mods, nearby, panel, turnOf} from "./wild-magic-utils.mjs?mmm=24370fded662eafe645f";
import {sorceryPool} from "./wild-magic-luck.mjs?mmm=24370fded662eafe645f";

let sizes = ["tiny","sm","med","lg","huge","grg"];
let mode = {add:2, upgrade:4, override:5};
let returningGoats = new Set();
let trait = (name,type) => change(`system.traits.${name}.value`,type,mode.add);
let modifier = (polarity,group) => change(`flags.midi-qol.${polarity}.${group}`,"1",0);
let atl = (key,value) => change(`ATL.${key}`,value,mode.override);
let allDamage = key => Object.keys(CONFIG.DND5E.damageTypes).map(type => trait(key,type));

function artwork(context, key) {
    let path = String(configuration(context.item)[key] ?? "").trim();
    return path && (game.modules.get("ATL")?.active || game.modules.get("active-token-effects")?.active) ? [atl("texture.src",path)] : [];
}

function secondsAtTurnBoundary(context) {
    return combatOf(context.token) ? null : CONFIG.time.roundTime;
}

async function text(context, title, detail, {gm = false} = {}) {
    await announce(context.actor,panel(title,detail),{gm});
}

function drainableDamage(token, detail, item) {
    let actor = token.actor;
    let hp = actor.system.attributes.hp;
    if (!hp) return 0;
    let adjusted = actor.calculateDamage(detail, {
        invertHealing:true, multiplier:1,
        midi:{itemType:item.type, targetUuid:token.document.uuid, sourceActorUuid:actor.uuid,
            isHit:true, saved:false, save:false, saveMultiplier:1, isCritical:false, isFumble:false}
    });
    if (!adjusted) return 0;
    let damage = adjusted.reduce((sum, entry) =>
        ["temphp","midi-none","vitality"].includes(entry.type) ? sum : sum + entry.value, 0);
    return Math.max(0, Math.min(Math.floor(damage), hp.value + (hp.temp ?? 0)));
}

async function doDamage(context, tokens, formula, type, flavor, {drain = false} = {}) {
    let live = new Map();
    for (let token of tokens) {
        if (token?.actor && !live.has(token.actor.uuid)) live.set(token.actor.uuid, token);
    }
    if (!live.size) return 0;
    let roll = await new CONFIG.Dice.DamageRoll(formula, {}, {type}).evaluate();
    await announce(context.actor,escape(flavor),{roll});
    let detail = [{type,value:roll.total,properties:new Set(["mgc"])}];
    let recovery = 0;
    if (drain) {
        for (let token of live.values()) recovery += drainableDamage(token, detail, context.item);
    }
    await MidiQOL.applyTokenDamage(detail,roll.total,new Set(live.values()),context.item,new Set(),
        {workflow:context.workflow,updateOptions:{awaitDamageApplication:true}});
    return recovery;
}

function vacant(scene, x, y, width, height, except) {
    if (x < scene.dimensions.sceneX || y < scene.dimensions.sceneY ||
        x+width > scene.dimensions.sceneX+scene.dimensions.sceneWidth ||
        y+height > scene.dimensions.sceneY+scene.dimensions.sceneHeight) return false;
    return !scene.tokens.some(doc => doc !== except &&
        x < doc.x+doc.width*scene.grid.size && x+width > doc.x &&
        y < doc.y+doc.height*scene.grid.size && y+height > doc.y);
}

function measurePoints(scene,start,end) {
    let distance = canvas.scene === scene ? canvas.grid.measurePath([start,end]).distance :
        Math.hypot(end.x-start.x,end.y-start.y)*scene.grid.distance/scene.grid.size;
    return distanceInFeet(distance, scene);
}

function validTeleport(token, {point, distance, tokenUuid}) {
    let scene = token.document.parent;
    if (canvas.scene !== scene || token.document.uuid !== tokenUuid) return false;
    let center = {x:point.x+token.w/2,y:point.y+token.h/2};
    if (measurePoints(scene,token.center,center) <= distance &&
        vacant(scene,point.x,point.y,token.w,token.h,token.document) && canSeePoint(token,center)) return true;
    ui.notifications.warn(`Choose a visible and unoccupied space within ${feetLabel(distance, scene)}.`);
    return false;
}

export async function chooseTeleport(context, distance) {
    let token = context.token;
    let scene = token?.document?.parent;
    if (!scene) return;
    let position = await ask(promptSession(context.actor),{
        title:"Wild Magic Teleport",
        content:panel("Fold the Space",`Choose an unoccupied destination you can see within ${feetLabel(distance, scene)}. Your elevation stays the same.`),
        point:{sceneId:scene.id,size:scene.grid.distance,label:`Teleport up to ${feetLabel(distance, scene)}`}
    });
    if (!position || canvas.scene !== scene) return;
    let point = canvas.grid.getSnappedPoint({x:position.x-token.w/2,y:position.y-token.h/2},
        {mode:CONST.GRID_SNAPPING_MODES.TOP_LEFT_CORNER});
    let plan = {point:{x:point.x,y:point.y}, distance, tokenUuid:token.document.uuid};
    if (validTeleport(token,plan)) return plan;
}

export async function applyTeleport(context, plan) {
    if (!plan || !context.token || !validTeleport(context.token,plan)) return;
    await mods().genericUtils.update(context.token.document,plan.point,{teleport:true});
    void animate(context.item,context.token);
}

async function visitor(context) {
    let index=(await die(context.actor,"1d4","Wild Magic Visitor")).total-1;
    let name=surgeMonsters[index];
    let caster=context.token;
    let scene=caster?.document.parent;
    let pack=configuration(context.item).creaturePack?.trim();
    let source=game.actors.getName(name) ?? await findDocument({name,type:"Actor",pack});
    let actor = scene && source && await mods().actorUtils.getSidebarActor(source,{autoImport:true});
    let gridFeet = scene && distanceInFeet(scene.grid.distance,scene);
    if (!actor || !(gridFeet > 0)) {
        await text(context,"Unplanned Visitor",`Place a friendly <strong>${escape(name)}</strong> in a random open space within ${feetLabel(60)}. It remains for one minute.`,{gm:true});
        return;
    }
    let size=scene.grid.size;
    let radius=60*size/gridFeet;
    let w=actor.prototypeToken.width*size, h=actor.prototypeToken.height*size;
    let point;
    for (let i=0;i<80;i++) {
        let bearing=Math.random()*Math.PI*2, offset=Math.sqrt(Math.random())*radius;
        let x=caster.center.x+Math.cos(bearing)*offset-w/2;
        let y=caster.center.y+Math.sin(bearing)*offset-h/2;
        let position=canvas.scene === scene ? canvas.grid.getSnappedPoint({x,y},{mode:CONST.GRID_SNAPPING_MODES.TOP_LEFT_CORNER}) : {x,y};
        let center={x:position.x+w/2,y:position.y+h/2};
        if (measurePoints(scene,caster.center,center)<=60 && vacant(scene,position.x,position.y,w,h)) {
            point=position;
            break;
        }
    }
    if (!point) {
        await text(context,"Unplanned Visitor",`Choose an unoccupied space within ${feetLabel(60)} for <strong>${escape(name)}</strong>.`,{gm:true});
        return;
    }
    let document=await actor.getTokenDocument({...point, actorLink:false,
        elevation:caster.document.elevation, disposition:CONST.TOKEN_DISPOSITIONS.FRIENDLY});
    document.delta.updateSource({ownership:{default:CONST.DOCUMENT_OWNERSHIP_LEVELS.NONE}});
    let [placed]=await mods().genericUtils.createEmbeddedDocuments(scene,"Token",[document.toObject()]);
    if (!placed) return;
    let anchor=await effect(context,"visitor","Wild Magic Visitor",{replace:false});
    if (anchor) await mods().effectUtils.addDependent(anchor,[placed]);
    else await mods().genericUtils.remove(placed);
    void animate(context.item,placed.object);
}

async function chaos(context, result) {
    let label=chaoticForms[result-1];
    if (!label) return;
    switch (result) {
        case 2: {
            let category=context.actor.system.traits?.size;
            let index=sizes.indexOf(category);
            if (index<0 || index>=sizes.length-1) break;
            await effect(context,"growing",label,{changes:[change("system.traits.size",sizes[index+1],mode.override)]});
            break;
        }
        case 3:
            await effect(context,"featherBeard",label,{seconds:null});
            break;
        case 6:
            await effect(context,"thirdEye",label,{changes:[modifier("advantage","skill.prc")]});
            break;
        case 8:
            await effect(context,"blueSkin",label,{seconds:86400,changes:artwork(context,"blueSkinArt"),
                statuses:CONFIG.statusEffects.some(status=>status.id==="cursed") ? ["cursed"] : [],
                flags:{[cpr]:{conditions:["cursed"]}}});
            break;
        default: {
            let detail={
                1:`Only you and creatures within ${feetLabel(5)} can hear the faint music.`,
                4:"For the next minute, you can only speak by shouting.",
                5:"Illusory butterflies flutter near you for a minute.",
                7:"Pink bubbles drift out whenever you speak for the next minute."
            }[result];
            await effect(context,`cosmetic${result}`,label);
            await text(context,label,detail);
        }
    }
}

async function astralExile(context) {
    let document=context.token?.document;
    if (!document) return text(context,"Astral Exile","You are on the Astral Plane until the end of your next turn.");
    if (effectOf(context.actor,"astral")) return;
    let anchor=await effect(context,"astral","Astral Exile",{
        seconds:secondsAtTurnBoundary(context),special:["turnEnd"],changes:[change("flags.midi-qol.neverTarget",true,mode.override)],
        data:{tokenUuid:document.uuid,hidden:document.hidden,x:document.x,y:document.y}
    });
    if (anchor && !document.hidden) await mods().genericUtils.update(document,{hidden:true},{},true);
}

export async function returnAstral(effect) {
    let data=effect.flags?.[wildModule]?.surge;
    if (data?.key!=="astral" || data.hidden || !game.users.activeGM?.isSelf) return;
    let token=await fromUuid(data.tokenUuid);
    if (!token?.hidden || effectOf(token.actor,"astral")) return;
    let scene=token.parent;
    let size=scene.grid.size;
    let point;
    for (let ring=0;ring<=3 && !point;ring++) {
        for (let dx=-ring;dx<=ring && !point;dx++) for (let dy=-ring;dy<=ring && !point;dy++) {
            if (Math.max(Math.abs(dx),Math.abs(dy))!==ring) continue;
            let x=data.x+dx*size,y=data.y+dy*size;
            if (vacant(scene,x,y,token.width*size,token.height*size,token)) point={x,y};
        }
    }
    if (!point) return text({actor:token.actor},"Astral Exile",
        `No open return space nearby. Place and reveal <strong>${escape(token.name)}</strong> manually.`,{gm:true});
    await token.update({...point,hidden:false},{teleport:true});
}

async function vanishParty(context) {
    let others=await chooseTargets(context,"Vanishing Party",`Choose up to three other creatures within ${feetLabel(30)}. You gain Invisibility as well.`,
        {range:30,max:3});
    let actors=[context.actor,...others.map(token=>token.actor)];
    for (let actor of actors) await effect(context,"vanished","Wild Magic Invisibility",{
        actor,statuses:["invisible"],special:["1Attack","1Spell"]
    });
}

async function extraAction(context) {
    let actor=context.actor;
    if (actor.getFlag("midi-qol","actions")?.action) {
        await MidiQOL.removeActionUsed(actor);
    } else {
        await effect(context,"extraAction","Wild Magic Extra Action",{seconds:secondsAtTurnBoundary(context),special:["turnEnd"],
            data:{turn:turnOf(context.token)}});
    }
    await text(context,"Extra Action","You can take one additional action this turn.");
}

async function freeSpell(context) {
    let index=(await die(context.actor,"1d10","Wild Magic Spell")).total-1;
    let name=surgeSpells[index];
    if (name==="Polymorph") return goatPolymorph(context);
    let pack=String(configuration(context.item).spellPack ?? "").trim();
    let item=context.actor.items.find(spell=>spell.type==="spell" && spell.name.toLowerCase()===name.toLowerCase()) ??
        await findDocument({name,type:"Item",itemType:"spell",pack});
    let targets=[];
    let instruction="Cast without a spell slot or Concentration.";
    if (name==="Fly") {
        let candidates=nearby(context.token,60,{self:true});
        let target=candidates[Math.floor(Math.random()*candidates.length)];
        if (target) targets=[target];
        instruction=`Cast on a random creature within ${feetLabel(60)} without a spell slot or Concentration.`;
    } else if (["Levitate","Mirror Image","See Invisibility"].includes(name)) {
        targets=context.token ? [context.token] : [];
    }
    if (!item || (name==="Fly" && !targets.length)) return text(context,name,instruction,{gm:true});
    let copy=item.toObject();
    copy._id=foundry.utils.randomID();
    copy.system.properties=(copy.system.properties ?? []).filter(property=>property!=="concentration");
    copy.system.sourceClass="sorcerer";
    copy.system.method="innate";
    if (name==="Magic Missile") copy.system.level=5;
    for(let activity of Object.values(copy.system.activities ?? {})) {
        if(activity.duration?.concentration) activity.duration.concentration=false;
    }
    foundry.utils.setProperty(copy,flag("surgeSpell"),true);
    let spells=new CONFIG.Item.documentClass(copy,{parent:context.actor});
    let [selected]=await MidiQOL.apps.MidiActivityChoiceDialog.getActivities(spells);
    let activity=selected && spells.system.activities.get(selected.id);
    if (!activity) return text(context,name,instruction,{gm:true});
    let result=await MidiQOL.completeActivityUse(activity,{
        consume:false,scaling:false,
        concentration:{begin:false},
        midiOptions:{configureDialog:false,targetUuids:targets.map(token=>token.document.uuid),
            ignoreUserTargets:targets.length>0,
            workflowOptions:{mmmWildMagicInternal:true,noMetamagic:true,autoRollDamage:"always",autoFastDamage:true}}
    },{configure:false});
    if (!result || result.aborted) await text(context,name,`The automatic cast did not complete. ${instruction}`,{gm:true});
}

async function goatPolymorph(context) {
    let actor=context.actor;
    let pack=String(configuration(context.item).creaturePack ?? "").trim();
    let goat=game.actors.getName("Goat") ?? await findDocument({name:"Goat",type:"Actor",pack});
    let ability=actor.classes?.sorcerer?.system?.spellcasting?.ability || "cha";
    let dc=actor.system.abilities?.[ability]?.dc ?? actor.system.attributes.spell?.dc;
    if (!Number.isFinite(dc)) {
        return text(context,"Wild Magic Polymorph","Roll a Wisdom save against your spell DC. A failed save turns you into a Goat for an hour.",{gm:true});
    }
    let owner=mods().socketUtils.firstOwner(actor,true);
    let rolls=owner && await MidiQOL.socket().executeAsUser("rollAbility",owner,{
        saveDetails:{actorUuid:actor.uuid,rollType:"save",rollAbilities:["wis"],rollDC:dc,
            isMagicSave:true,isFriendly:false,saveItemUuid:context.item.uuid},
        displayOptions:{chatMessage:true,fastForward:false,rollMode:"publicroll"}
    });
    let total=rolls?.[0]?.total;
    if (!Number.isFinite(total)) {
        return text(context,"Wild Magic Polymorph",`Resolve a Wisdom save against DC ${dc} and apply Goat form on a failure.`,{gm:true});
    }
    if (rolls[0].isSuccess ?? total>=dc) return;
    if (!goat || !context.token || actor.isPolymorphed) {
        return text(context,"Wild Magic Polymorph","The save failed. Apply Goat form for an hour without Concentration.",{gm:true});
    }
    let preset=CONFIG.DND5E.transformation.presets.polymorph.settings;
    let options=Object.fromEntries(Object.entries(preset).map(([key,value])=>[key,value instanceof Set ? [...value] : value]));
    let tokenUuid=context.token.document.uuid;
    try {
        await mods().actorUtils.polymorph(actor,goat,{...options,transformTokens:true},false);
    } catch (error) {
        console.warn("Machinations could not confirm the Goat transformation",error);
    }
    let transformed=(await fromUuid(tokenUuid))?.actor;
    if (!transformed?.isPolymorphed) return text(context,"Wild Magic Polymorph","The save failed. Apply Goat form for an hour without Concentration.",{gm:true});
    let anchor=await effect(context,"goat","Wild Magic Goat",{actor:transformed,seconds:3600});
    if (!anchor) await transformed.revertOriginalForm({renderSheet:false});
}

export async function returnGoat(document) {
    let actor=document.parent;
    if (document.flags?.[wildModule]?.surge?.key!=="goat" || !actor?.isPolymorphed ||
        !(game.users.activeGM?.isSelf ?? actor.isOwner) || returningGoats.has(actor.uuid)) return;
    returningGoats.add(actor.uuid);
    try {await actor.revertOriginalForm({renderSheet:false});}
    finally {returningGoats.delete(actor.uuid);}
}

async function frighten(context) {
    let scene=context.token?.document.parent;
    let candidates=new Map();
    for (let doc of scene?.tokens ?? []) {
        if (doc.actor && doc.actor.uuid!==context.actor.uuid && !candidates.has(doc.actor.uuid)) candidates.set(doc.actor.uuid,doc);
    }
    let selected=await choice(context.actor,"Sudden Terror","Choose the source of the sorcerer's fear.",[
        ...[...candidates].map(([uuid,doc])=>[escape(doc.name),uuid]),["Choose source manually","manual"]
    ],{gm:true});
    let source=candidates.get(selected);
    let origin=source && scene.tokens.get(source.id)?.actor?.uuid===selected ? selected : undefined;
    await effect(context,"terror","Wild Magic Frightened",{statuses:["frightened"],seconds:secondsAtTurnBoundary(context),
        special:["turnEnd"],origin});
}

async function restoreSlot(context, actor) {
    let list=Object.entries(actor.system.spells ?? {}).filter(([key,slot])=>
        /^(spell[1-9]|pact)$/.test(key) && (slot.max ?? 0)>slot.value)
        .sort(([,a],[,b])=>a.level-b.level);
    let [key,slot]=list[0] ?? [];
    if (!key) return text(context,"Restorative Surge",`${escape(actor.name)} has no expended spell slots.`);
    await mods().genericUtils.update(actor,{[`system.spells.${key}.value`]:slot.value+1});
    return text(context,"Restorative Surge",`${escape(actor.name)} regains one level ${slot.level} spell slot.`);
}

async function restorative(context) {
    let value=(await die(context.actor,"1d6","Restorative Surge")).total;
    let allyNeeded=[2,4].includes(value);
    let [recipient]=allyNeeded
        ? await chooseTargets(context,"Restorative Surge",`Choose one ally within ${feetLabel(300)}.`,{range:300,max:1,allied:true})
        : [context.token];
    if (allyNeeded && !recipient) return;
    if (value===1 || value===2) return doDamage(context,[recipient],"2d10","healing","Restorative Surge");
    if (value===3 || value===4) return restoreSlot(context,recipient?.actor ?? context.actor);
    if (value===5) {
        let pool=sorceryPool(context.actor);
        if (pool) await mods().genericUtils.update(pool,{"system.uses.spent":0});
        else await text(context,"Restorative Surge","Recover all expended Sorcery Points manually.");
        return;
    }
    for(let result=1;result<=8;result++) await chaos(context,result);
}

async function tabaxi(context) {
    let actor=context.actor;
    let changes=[
        change("system.skills.prc.value",1,mode.upgrade),change("system.skills.ste.value",1,mode.upgrade),
        change("system.attributes.senses.darkvision",60,mode.upgrade),
        ...artwork(context,"tabaxiArt")
    ];
    if (!["sm","med"].includes(actor.system.traits.size)) changes.push(change("system.traits.size","sm",mode.override));
    let anchor=await effect(context,"tabaxi","Wild Magic Tabaxi",{seconds:3600,changes,data:{agile:true}});
    if (!anchor) return;
    let weapons=actor.items.filter(item=>item.type==="weapon" && item.system.damage?.base &&
        (item.system.identifier==="unarmed-strike" ||
            mods().constants.unarmedAttacks.includes(mods().genericUtils.getIdentifier(item))));
    for (let weapon of weapons) {
        await enchant(anchor,weapon,"Tabaxi Claws",[
            change("system.damage.base.number",1,mode.override),
            change("system.damage.base.denomination",6,mode.override),
            change("system.damage.base.custom.enabled",false,mode.override),
            ...[...weapon.system.damage.base.types].filter(type=>type!=="slashing").map(type=>change("system.damage.base.types",`-${type}`,mode.add)),
            change("system.damage.base.types","slashing",mode.add)
        ]);
    }
}

async function enchant(anchor,item,name,changes) {
    let [enchantment]=await mods().genericUtils.createEmbeddedDocuments(item,"ActiveEffect",[{
        name,type:"enchantment",img:anchor.img,origin:anchor.uuid,description:"",transfer:false,
        duration:anchor.toObject().duration,changes
    }]);
    if (enchantment) await mods().effectUtils.addDependent(anchor,[enchantment]);
}

async function rapidSpellcasting(context) {
    let anchor=await effect(context,"rapid","Wild Magic Rapid Spellcasting");
    if (!anchor) return;
    let spells=context.actor.items.filter(item=>item.type==="spell");
    for(let spell of spells) {
        let changes=[];
        if (spell.system.activation?.type==="action") changes.push(change("system.activation.type","bonus",mode.override));
        for(let activity of spell.system.activities) if (activity.activation?.override && activity.activation.type==="action") {
            changes.push(change(`system.activities.${activity.id}.activation.type`,"bonus",mode.override));
        }
        if(changes.length) await enchant(anchor,spell,"Rapid Spellcasting",changes);
    }
}

export async function felineAgility(context) {
    let form=effectOf(context.actor,"tabaxi");
    if (!form) return;
    let data=form.flags[wildModule].surge;
    let turn=turnOf(context.token);
    let combat=combatOf(context.token);
    if (combat && combat.combatant?.actor?.uuid!==context.actor.uuid) return;
    let now=Date.now();
    let last=Math.max(data.lastMove ?? 0,data.spentAt ?? 0);
    if (!data.agile && (turn || now-last<6000)) {
        ui.notifications.warn("Feline Agility recharges after you stay still for a turn.");
        return;
    }
    await mods().genericUtils.update(form,{[flag("surge.agile")]:false,
        [flag("surge.spentTurn")]:turn,[flag("surge.spentAt")]:now});
    let movement=context.actor.system.attributes?.movement ?? {};
    await effect(context,"agility","Feline Agility",{seconds:secondsAtTurnBoundary(context),special:["turnEnd"],
        changes:["walk","fly","swim","climb","burrow"].filter(key=>movement[key]>0).map(key=>change(`system.attributes.movement.${key}`,2,1))});
}

export async function igniteTouched(context) {
    if (!effectOf(context.actor,"fireTouch")) return;
    let candidates=new Map(nearby(context.token,5,{visible:true}).map(token=>[token.actor.uuid,token]));
    let picked=await choice(context.actor,"Fiery Touch",
        "Confirm the touched object is flammable, nonmagical, and free of another creature's custody.",[
            ...[...candidates].map(([uuid,token])=>[escape(token.name),uuid]),["Resolve an unrepresented object","manual"],["Cancel","cancel"]
        ],{gm:true});
    if (!effectOf(context.actor,"fireTouch")) return;
    let target=candidates.get(picked);
    if (target) {
        if (target.actor?.uuid!==picked || !nearby(context.token,5,{visible:true}).includes(target)) return;
        await doDamage(context,[target],"1d4","fire","Fiery Touch");
        await effect(context,"ignited","Burning Object",{actor:target.actor,seconds:null});
    } else if (picked==="manual") {
        await die(context.actor,"1d4","Fiery Touch damage");
        await text(context,"Fiery Touch","Apply the Fire damage to the object and mark it burning.",{gm:true});
    }
}

export async function resolveWildEffect(context,row) {
    let {actor,token,item}=context;
    void animate(item,token);
    switch(row.start) {
        case 1: return effect(context,"cascade","Wild Magic Surge Cascade",{data:{sourceUuid:item.uuid}});
        case 5: return visitor(context);
        case 9: return effect(context,"renew","Wild Magic Renewing",{changes:[
            change("flags.midi-qol.OverTime","turn=start,allowIncapacitated=true,damageRoll=1d8,damageType=healing,name=Wild Magic Renewing",0)
        ]});
        case 13: return effect(context,"spellBoost","Wild Magic Spellcasting Overload",{special:["1Spell"],changes:[
            change("system.bonuses.spell.dc",5,mode.add),
            change("system.bonuses.msak.attack","+5",mode.add),
            change("system.bonuses.rsak.attack","+5",mode.add)
        ]});
        case 17: return chaos(context,(await die(actor,"1d8","Chaotic Transformation")).total);
        case 21: return rapidSpellcasting(context);
        case 25: return astralExile(context);
        case 29: return effect(context,"maximize","Wild Magic Maximized Spell",{
            changes:[change("flags.midi-qol.max.damage.all","item.type === \"spell\" && activity.actionType !== \"heal\"",0)]
        });
        case 33: return effect(context,"resistance","Wild Magic Resistance",{changes:allDamage("dr")});
        case 37: return effect(context,"plant","Wild Magic Potted Plant",{statuses:["incapacitated"],
            seconds:secondsAtTurnBoundary(context),special:["turnStart"],changes:[...allDamage("dv"),...artwork(context,"plantArt")]});
        case 41: return effect(context,"blink","Wild Magic Blink Step");
        case 45: return vanishParty(context);
        case 49: return effect(context,"spectralShield","Wild Magic Spectral Shield",{
            changes:[change("system.attributes.ac.bonus",2,mode.add)],flags:{[cpr]:{info:{identifier:"shield"}}}
        });
        case 53: return extraAction(context);
        case 57: return freeSpell(context);
        case 61: return effect(context,"fireTouch","Wild Magic Fiery Touch");
        case 65: return effect(context,"reincarnate","Wild Magic Reincarnation",{seconds:3600});
        case 69: return frighten(context);
        case 73: return applyTeleport(context,await chooseTeleport(context,60));
        case 77: {
            let targets=nearby(token,60,{self:true});
            let target=targets[Math.floor(Math.random()*targets.length)];
            if (!target) return;
            let length=(await die(actor,"1d4","Poisoned Hours")).total;
            return effect(context,"poisoned","Wild Magic Poisoned",{actor:target.actor,statuses:["poisoned"],seconds:length*3600});
        }
        case 81:
            return effect(context,"radiance","Wild Magic Blinding Radiance",{changes:[atl("light.bright",30)]});
        case 85:
        case 89: {
            let drain=row.start===85;
            let targets=await chooseTargets(context,row.name,`Choose up to three creatures you can see within ${feetLabel(30)}.`,
                {range:30,max:3});
            let amount=await doDamage(context,targets,drain?"1d10":"4d10",drain?"necrotic":"lightning",row.name,{drain});
            if (drain && amount>0) await doDamage(context,[token],String(amount),"healing","Life Drain Recovery");
            for(let target of targets) void animate(item,target);
            return;
        }
        case 93: {
            let targets=[actor,...nearby(token,30).map(entry=>entry.actor)];
            for(let creature of targets) await effect(context,"piercing","Wild Magic Piercing Vulnerability",
                {actor:creature,changes:[trait("dv","piercing")]});
            return;
        }
        case 97: return restorative(context);
        case 101: return tabaxi(context);
        case 105:
            await effect(context,"bunny","Wild Magic Bunny Embarrassment",{seconds:secondsAtTurnBoundary(context),special:["turnEnd"],changes:[
                ...["attack.all","check.all","save.all","skill.all","tool.all","deathSave"].map(key=>modifier("disadvantage",key))
            ]});
            return text(context,"Bunny Embarrassment","You have Disadvantage on attacks, checks, and saves until the end of your next turn. The GM can award a Hero Point for playing it up.");
        case 109: return effect(context,"vanishingEars","Wild Magic Vanishing Ears",{statuses:["deafened"]});
    }
}
