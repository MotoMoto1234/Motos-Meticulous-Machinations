import {ask, promptSession} from "./prompts.mjs";
import {chaoticForms, surgeMonsters, surgeSpells, wildModule} from "./wild-magic-data.mjs";
import {animate, announce, change, choice, chooseTargets, combatOf, configuration, cpr, die, effect, effectOf,
    escape, findDocument, flag, mods, nearby, panel, tokenOf, turnOf} from "./wild-magic-utils.mjs";
import {sorceryPool} from "./wild-magic-luck.mjs";

const sizes = ["tiny","sm","med","lg","huge","grg"];
const mode = {add:2, upgrade:4, override:5};
const returningGoats = new Set();
const oneRound = () => CONFIG.time.roundTime || 6;
const trait = (name,type) => change(`system.traits.${name}.value`,type,mode.add);
const modifier = (polarity,group) => change(`flags.midi-qol.${polarity}.${group}`,"1");
const atl = (key,value) => change(`ATL.${key}`,value,mode.override);
const allDamage = key => Object.keys(CONFIG.DND5E.damageTypes).map(type => trait(key,type));

function artwork(context, key) {
    const path = String(configuration(context.item)[key] ?? "").trim();
    return path && (game.modules.get("ATL")?.active || game.modules.get("active-token-effects")?.active) ? [atl("texture.src",path)] : [];
}

function secondsAtTurnBoundary(context) {
    return combatOf(context.token) ? null : oneRound();
}

async function text(context, title, detail, {gm = false} = {}) {
    await announce(context.actor,panel(title,detail),{gm});
}

async function doDamage(context, tokens, formula, type, flavor) {
    const live = tokens.filter(token => token?.actor);
    if (!live.length) return 0;
    const roll = await new CONFIG.Dice.DamageRoll(formula, {}, {type}).evaluate();
    await announce(context.actor,escape(flavor),{roll});
    const detail = [{type,value:roll.total,properties:new Set(["mgc"])}];
    const preview = type === "healing" ? 0 : live.reduce((sum, token) => {
        const adjusted = token.actor.calculateDamage(detail.map(entry => ({...entry})), {invertHealing:true});
        return sum+Math.max(0,adjusted.reduce((total,entry) => total+entry.value,0));
    },0);
    await MidiQOL.applyTokenDamage(detail,roll.total,new Set(live),context.item,new Set(),
        {workflow:context.workflow,updateOptions:{awaitDamageApplication:true}});
    return preview;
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
    if (canvas.scene === scene) return canvas.grid.measurePath([start,end]).distance;
    return Math.hypot(end.x-start.x,end.y-start.y)*scene.grid.distance/scene.grid.size;
}

export async function chooseTeleport(context, distance) {
    const token = context.token;
    const scene = token?.document?.parent;
    if (!scene) return;
    const position = await ask(promptSession(context.actor),{
        title:"Wild Magic Teleport",
        content:panel("Fold the Space",`Choose an unoccupied destination you can see within ${distance} feet. Your elevation stays the same.`),
        point:{sceneId:scene.id,size:scene.grid.distance,label:`Teleport up to ${distance} ft.`}
    });
    if (!position || canvas.scene !== scene) return;
    const point = canvas.grid.getSnappedPoint({x:position.x-token.w/2,y:position.y-token.h/2},
        {mode:CONST.GRID_SNAPPING_MODES.TOP_LEFT_CORNER});
    const center = {x:point.x+token.w/2,y:point.y+token.h/2};
    if (measurePoints(scene,token.center,center)>distance ||
        !vacant(scene,point.x,point.y,token.w,token.h,token.document) ||
        token.checkCollision(center,{origin:token.center,type:"sight",mode:"any"})) {
        ui.notifications.warn(`Choose a visible and unoccupied space within ${distance} feet.`);
        return;
    }
    return point;
}

export async function applyTeleport(context, point) {
    if (!point || !context.token) return;
    await mods().genericUtils.update(context.token.document,point,{teleport:true});
    void animate(context.item,context.token);
}

async function visitor(context) {
    const index=(await die(context.actor,"1d4","Wild Magic Visitor")).total-1;
    const name=surgeMonsters[index];
    const caster=context.token;
    const scene=caster?.document.parent;
    const pack=configuration(context.item).creaturePack?.trim();
    const source=game.actors.getName(name) ?? await findDocument({name,type:"Actor",pack});
    if (!scene || !source) {
        await text(context,"Unplanned Visitor",`Place a friendly <strong>${escape(name)}</strong> in a random open space within 60 feet. It remains for one minute.`,{gm:true});
        return;
    }
    const actor=await mods().actorUtils.getSidebarActor(source,{autoImport:true});
    if (!actor) return;
    const size=scene.grid.size;
    const radius=60*size/scene.grid.distance;
    const w=actor.prototypeToken.width*size, h=actor.prototypeToken.height*size;
    let point;
    for (let i=0;i<80;i++) {
        const bearing=Math.random()*Math.PI*2, offset=Math.sqrt(Math.random())*radius;
        const x=caster.center.x+Math.cos(bearing)*offset-w/2;
        const y=caster.center.y+Math.sin(bearing)*offset-h/2;
        const position=canvas.scene === scene ? canvas.grid.getSnappedPoint({x,y},{mode:CONST.GRID_SNAPPING_MODES.TOP_LEFT_CORNER}) : {x,y};
        const center={x:position.x+w/2,y:position.y+h/2};
        if (measurePoints(scene,caster.center,center)<=60 && vacant(scene,position.x,position.y,w,h)) {
            point=position;
            break;
        }
    }
    if (!point) {
        await text(context,"Unplanned Visitor",`Choose an unoccupied space within 60 feet for <strong>${escape(name)}</strong>.`,{gm:true});
        return;
    }
    const document=await actor.getTokenDocument({...point, actorLink:false,
        elevation:caster.document.elevation, disposition:CONST.TOKEN_DISPOSITIONS.FRIENDLY});
    document.delta.updateSource({ownership:{default:CONST.DOCUMENT_OWNERSHIP_LEVELS.NONE}});
    const [placed]=await mods().genericUtils.createEmbeddedDocuments(scene,"Token",[document.toObject()]);
    if (!placed) return;
    const anchor=await effect(context,"visitor","Wild Magic Visitor",{replace:false});
    if (anchor) await mods().effectUtils.addDependent(anchor,[placed]);
    else await mods().genericUtils.remove(placed);
    void animate(context.item,placed.object);
}

async function chaos(context, result) {
    const label=chaoticForms[result-1];
    if (!label) return;
    switch (result) {
        case 2: {
            const category=context.actor.system.traits?.size;
            const index=sizes.indexOf(category);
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
            const detail={
                1:"Only you and creatures within 5 feet can hear the faint music.",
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
    const document=context.token?.document;
    if (!document) return text(context,"Astral Exile","You are on the Astral Plane until the end of your next turn.");
    if (effectOf(context.actor,"astral")) return;
    const anchor=await effect(context,"astral","Astral Exile",{
        seconds:secondsAtTurnBoundary(context),special:["turnEnd"],changes:[change("flags.midi-qol.neverTarget",true,mode.override)],
        data:{tokenUuid:document.uuid,hidden:document.hidden,x:document.x,y:document.y}
    });
    if (anchor && !document.hidden) await mods().genericUtils.update(document,{hidden:true},{},true);
}

export async function returnAstral(effect) {
    const data=effect.flags?.[wildModule]?.surge;
    if (data?.key!=="astral" || data.hidden || !game.users.activeGM?.isSelf) return;
    const token=await fromUuid(data.tokenUuid);
    if (!token?.hidden || effectOf(token.actor,"astral")) return;
    const scene=token.parent;
    const size=scene.grid.size;
    let point;
    for (let ring=0;ring<=3 && !point;ring++) {
        for (let dx=-ring;dx<=ring && !point;dx++) for (let dy=-ring;dy<=ring && !point;dy++) {
            if (Math.max(Math.abs(dx),Math.abs(dy))!==ring) continue;
            const x=data.x+dx*size,y=data.y+dy*size;
            if (vacant(scene,x,y,token.width*size,token.height*size,token)) point={x,y};
        }
    }
    await token.update({...point,hidden:false},{teleport:true});
}

async function vanishParty(context) {
    const others=await chooseTargets(context.actor,"Vanishing Party","Choose up to three other creatures within 30 feet. You gain Invisibility as well.",
        nearby(context.token,30,{visible:true}),3);
    const actors=new Map([[context.actor.uuid,context.actor],...others.map(token=>[token.actor.uuid,token.actor])]);
    for (const actor of actors.values()) await effect(context,"vanished","Wild Magic Invisibility",{
        actor,statuses:["invisible"],special:["1Attack","1Spell"]
    });
}

async function extraAction(context) {
    const actor=context.actor;
    if (actor.getFlag("midi-qol","actions")?.action) {
        await MidiQOL.removeActionUsed?.(actor);
    } else {
        await effect(context,"extraAction","Wild Magic Extra Action",{seconds:secondsAtTurnBoundary(context),special:["turnEnd"],
            data:{turn:turnOf(context.token)}});
    }
    await text(context,"Extra Action","You can take one additional action this turn.");
}

async function freeSpell(context) {
    const index=(await die(context.actor,"1d10","Wild Magic Spell")).total-1;
    const name=surgeSpells[index];
    if (name==="Polymorph") return goatPolymorph(context);
    const pack=String(configuration(context.item).spellPack ?? "").trim();
    const item=context.actor.items.find(spell=>spell.type==="spell" && spell.name.toLowerCase()===name.toLowerCase()) ??
        await findDocument({name,type:"Item",pack});
    let targets=[];
    let instruction="Cast without a spell slot or Concentration.";
    if (name==="Fly") {
        const candidates=nearby(context.token,60,{self:true});
        const target=candidates[Math.floor(Math.random()*candidates.length)];
        if (target) targets=[target];
        instruction="Cast on a random creature within 60 feet without a spell slot or Concentration.";
    } else if (["Levitate","Mirror Image","Polymorph","See Invisibility"].includes(name)) {
        targets=context.token ? [context.token] : [];
    }
    if (!item || (!item.isEmbedded && !item.pack) || (name==="Fly" && !targets.length)) return text(context,name,instruction,{gm:true});
    const copy=item.toObject();
    copy._id=foundry.utils.randomID();
    copy.system.properties=(copy.system.properties ?? []).filter(property=>property!=="concentration");
    copy.system.sourceClass="sorcerer";
    copy.system.method="innate";
    if (name==="Magic Missile") copy.system.level=5;
    for(const activity of Object.values(copy.system.activities ?? {})) {
        if(activity.duration?.concentration) activity.duration.concentration=false;
    }
    foundry.utils.setProperty(copy,flag("surgeSpell"),true);
    const spells=new CONFIG.Item.documentClass(copy,{parent:context.actor});
    const activity=spells.system.activities.find(entry=>!entry.midiProperties?.automationOnly);
    if (!activity) return text(context,name,instruction,{gm:true});
    const result=await MidiQOL.completeActivityUse(activity,{
        consume:false,scaling:false,
        concentration:{begin:false},
        midiOptions:{configureDialog:false,targetUuids:targets.map(token=>token.document.uuid),
            ignoreUserTargets:targets.length>0,
            workflowOptions:{mmmWildMagicInternal:true,noMetamagic:true,autoRollDamage:"always",autoFastDamage:true}}
    },{configure:false});
    if (!result || result.aborted) await text(context,name,`The automatic cast did not complete. ${instruction}`,{gm:true});
}

async function goatPolymorph(context) {
    const actor=context.actor;
    const pack=String(configuration(context.item).creaturePack ?? "").trim();
    const goat=game.actors.getName("Goat") ?? await findDocument({name:"Goat",type:"Actor",pack});
    const ability=actor.classes?.sorcerer?.system?.spellcasting?.ability || "cha";
    const dc=actor.system.abilities?.[ability]?.dc ?? actor.system.attributes.spell?.dc;
    if (!Number.isFinite(dc)) {
        return text(context,"Wild Magic Polymorph","Roll a Wisdom save against your spell DC. A failed save turns you into a Goat for an hour.",{gm:true});
    }
    const owner=mods().socketUtils.firstOwner(actor,true);
    const rolls=owner && await MidiQOL.socket().executeAsUser("rollAbility",owner,{
        saveDetails:{actorUuid:actor.uuid,rollType:"save",rollAbilities:["wis"],rollDC:dc,
            isMagicSave:true,isFriendly:false,saveItemUuid:context.item.uuid},
        displayOptions:{chatMessage:true,fastForward:false,rollMode:"publicroll"}
    });
    const total=rolls?.[0]?.total;
    if (!Number.isFinite(total)) {
        return text(context,"Wild Magic Polymorph",`Resolve a Wisdom save against DC ${dc} and apply Goat form on a failure.`,{gm:true});
    }
    if (rolls[0].isSuccess ?? total>=dc) return;
    if (!goat || !context.token || actor.isPolymorphed) {
        return text(context,"Wild Magic Polymorph","The save failed. Apply Goat form for an hour without Concentration.",{gm:true});
    }
    const preset=CONFIG.DND5E.transformation.presets.polymorph.settings;
    const options=Object.fromEntries(Object.entries(preset).map(([key,value])=>[key,value instanceof Set ? [...value] : value]));
    const tokenUuid=context.token.document.uuid;
    try {
        await mods().actorUtils.polymorph(actor,goat,{...options,transformTokens:true},false);
    } catch (error) {
        console.warn("Machinations could not confirm the Goat transformation",error);
    }
    const transformed=(await fromUuid(tokenUuid))?.actor;
    if (!transformed?.isPolymorphed) return text(context,"Wild Magic Polymorph","The save failed. Apply Goat form for an hour without Concentration.",{gm:true});
    const anchor=await effect(context,"goat","Wild Magic Goat",{actor:transformed,seconds:3600});
    if (!anchor) await transformed.revertOriginalForm({renderSheet:false});
}

export async function returnGoat(document) {
    const actor=document.parent;
    if (document.flags?.[wildModule]?.surge?.key!=="goat" || !actor?.isPolymorphed ||
        !(game.users.activeGM?.isSelf ?? actor.isOwner) || returningGoats.has(actor.uuid)) return;
    returningGoats.add(actor.uuid);
    try {await actor.revertOriginalForm({renderSheet:false});}
    finally {returningGoats.delete(actor.uuid);}
}

async function frighten(context) {
    const candidates=[...context.token?.document.parent.tokens ?? []].filter(doc=>doc.actor && doc.actor.uuid!==context.actor.uuid);
    const selected=await choice(context.actor,"Sudden Terror","Choose the source of the sorcerer's fear.",[
        ...candidates.map(doc=>[escape(doc.name),doc.uuid]),["Choose source manually","manual"]
    ],{gm:true});
    const source=candidates.find(doc=>doc.uuid===selected);
    await effect(context,"terror","Wild Magic Frightened",{statuses:["frightened"],seconds:secondsAtTurnBoundary(context),
        special:["turnEnd"],origin:source?.actor.uuid});
}

async function restoreSlot(context, actor) {
    const list=Object.entries(actor.system.spells ?? {}).filter(([key,slot])=>
        /^(spell[1-9]|pact)$/.test(key) && (slot.max ?? 0)>slot.value)
        .sort(([,a],[,b])=>a.level-b.level);
    const [key,slot]=list[0] ?? [];
    if (!key) return text(context,"Restorative Surge",`${escape(actor.name)} has no expended spell slots.`);
    await mods().genericUtils.update(actor,{[`system.spells.${key}.value`]:slot.value+1});
    return text(context,"Restorative Surge",`${escape(actor.name)} regains one level ${slot.level} spell slot.`);
}

async function restorative(context) {
    const value=(await die(context.actor,"1d6","Restorative Surge")).total;
    const allyNeeded=[2,4].includes(value);
    const [recipient]=allyNeeded
        ? await chooseTargets(context.actor,"Restorative Surge","Choose one ally within 300 feet.",nearby(context.token,300,{visible:true,allied:true}),1)
        : [context.token];
    if (allyNeeded && !recipient) return;
    if (value===1 || value===2) return doDamage(context,[recipient],"2d10","healing","Restorative Surge");
    if (value===3 || value===4) return restoreSlot(context,recipient?.actor ?? context.actor);
    if (value===5) {
        const pool=sorceryPool(context.actor);
        if (pool) await mods().genericUtils.update(pool,{"system.uses.spent":0});
        else await text(context,"Restorative Surge","Recover all expended Sorcery Points manually.");
        return;
    }
    for(let result=1;result<=8;result++) await chaos(context,result);
}

async function tabaxi(context) {
    const actor=context.actor;
    const changes=[
        change("system.skills.prc.value",1,mode.upgrade),change("system.skills.ste.value",1,mode.upgrade),
        change("system.attributes.senses.darkvision",60,mode.upgrade),
        ...artwork(context,"tabaxiArt")
    ];
    if (!["sm","med"].includes(actor.system.traits.size)) changes.push(change("system.traits.size","sm",mode.override));
    const anchor=await effect(context,"tabaxi","Wild Magic Tabaxi",{seconds:3600,changes,data:{agile:true}});
    if (!anchor) return;
    const weapons=actor.items.filter(item=>item.type==="weapon" && item.system.damage?.base &&
        (item.system.identifier==="unarmed-strike" ||
            mods().constants.unarmedAttacks.includes(mods().genericUtils.getIdentifier(item))));
    for (const weapon of weapons) {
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
    const [enchantment]=await mods().genericUtils.createEmbeddedDocuments(item,"ActiveEffect",[{
        name,type:"enchantment",img:anchor.img,origin:anchor.uuid,description:"",transfer:false,
        duration:anchor.toObject().duration,changes
    }]);
    if (enchantment) await mods().effectUtils.addDependent(anchor,[enchantment]);
}

async function rapidSpellcasting(context) {
    const anchor=await effect(context,"rapid","Wild Magic Rapid Spellcasting");
    if (!anchor) return;
    const spells=context.actor.items.filter(item=>item.type==="spell");
    for(const spell of spells) {
        const changes=[];
        if (spell.system.activation?.type==="action") changes.push(change("system.activation.type","bonus",mode.override));
        for(const activity of spell.system.activities) if (activity.activation?.override && activity.activation.type==="action") {
            changes.push(change(`system.activities.${activity.id}.activation.type`,"bonus",mode.override));
        }
        if(changes.length) await enchant(anchor,spell,"Rapid Spellcasting",changes);
    }
}

export async function felineAgility(context) {
    const form=effectOf(context.actor,"tabaxi");
    if (!form) return;
    const data=form.flags[wildModule].surge;
    const turn=turnOf(context.token);
    const combat=combatOf(context.token);
    if (combat && combat.combatant?.actor?.uuid!==context.actor.uuid) return;
    if (!data.agile && (turn || Date.now()-(data.lastMove ?? data.spentAt ?? 0)<6000)) {
        ui.notifications.warn("Feline Agility recharges after you stay still for a turn.");
        return;
    }
    await mods().genericUtils.update(form,{[flag("surge.agile")]:false,
        [flag("surge.spentTurn")]:turn,[flag("surge.spentAt")]:Date.now()});
    const movement=context.actor.system.attributes?.movement ?? {};
    await effect(context,"agility","Feline Agility",{seconds:secondsAtTurnBoundary(context),special:["turnEnd"],
        changes:["walk","fly","swim","climb","burrow"].filter(key=>movement[key]>0).map(key=>change(`system.attributes.movement.${key}`,2,1))});
}

export async function igniteTouched(context) {
    if (!effectOf(context.actor,"fireTouch")) return;
    const candidates=nearby(context.token,5,{visible:true});
    const picked=await choice(context.actor,"Fiery Touch",
        "Confirm the touched object is flammable, nonmagical, and free of another creature's custody.",[
            ...candidates.map(token=>[escape(token.name),token.document.uuid]),["Resolve an unrepresented object","manual"],["Cancel","cancel"]
        ],{gm:true});
    const target=candidates.find(token=>token.document.uuid===picked);
    if (target) {
        await doDamage(context,[target],"1d4","fire","Fiery Touch");
        await effect(context,"ignited","Burning Object",{actor:target.actor,seconds:null});
    } else if (picked==="manual") {
        await die(context.actor,"1d4","Fiery Touch damage");
        await text(context,"Fiery Touch","Apply the Fire damage to the object and mark it burning.",{gm:true});
    }
}

export async function resolveWildEffect(context,row) {
    const {actor,token,item}=context;
    void animate(item,token);
    switch(row.start) {
        case 1: return effect(context,"cascade","Wild Magic Surge Cascade",{data:{sourceUuid:item.uuid}});
        case 5: return visitor(context);
        case 9: return effect(context,"renew","Wild Magic Renewing",{changes:[
            change("flags.midi-qol.OverTime","turn=start,allowIncapacitated=true,damageRoll=1d8,damageType=healing,name=Wild Magic Renewing")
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
            changes:[change("flags.midi-qol.max.damage.all",'item.type === "spell" && activity.actionType !== "heal"')]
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
            const targets=nearby(token,60,{self:true});
            const target=targets[Math.floor(Math.random()*targets.length)];
            if (!target) return;
            const length=(await die(actor,"1d4","Poisoned Hours")).total;
            return effect(context,"poisoned","Wild Magic Poisoned",{actor:target.actor,statuses:["poisoned"],seconds:length*3600});
        }
        case 81:
            return effect(context,"radiance","Wild Magic Blinding Radiance",{changes:[atl("light.bright",30)]});
        case 85:
        case 89: {
            const drain=row.start===85;
            const targets=await chooseTargets(actor,row.name,"Choose up to three creatures you can see within 30 feet.",
                nearby(token,30,{visible:true}),3);
            const amount=await doDamage(context,targets,drain?"1d10":"4d10",drain?"necrotic":"lightning",row.name);
            if (drain && amount>0) await doDamage(context,[token],String(amount),"healing","Life Drain Recovery");
            for(const target of targets) void animate(item,target);
            return;
        }
        case 93: {
            const targets=new Map([[actor.uuid,actor],...nearby(token,30).map(entry=>[entry.actor.uuid,entry.actor])]);
            for(const creature of targets.values()) await effect(context,"piercing","Wild Magic Piercing Vulnerability",
                {actor:creature,changes:[trait("dv","piercing")]});
            return;
        }
        case 97: return restorative(context);
        case 101: return tabaxi(context);
        case 105:
            await effect(context,"bunny","Wild Magic Bunny Embarrassment",{seconds:secondsAtTurnBoundary(context),special:["turnEnd"],changes:[
                ...["attack.all","ability.check.all","ability.save.all","skill.all","tool.all"].map(key=>modifier("disadvantage",key)),
                change("system.attributes.init.roll.mode",-1,mode.add),change("system.attributes.death.roll.mode",-1,mode.add)
            ]});
            return text(context,"Bunny Embarrassment","You have Disadvantage on attacks, checks, and saves until the end of your next turn. The GM can award a Hero Point for playing it up.");
        case 109: return effect(context,"vanishingEars","Wild Magic Vanishing Ears",{statuses:["deafened"]});
    }
}
