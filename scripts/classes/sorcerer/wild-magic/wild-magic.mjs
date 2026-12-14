import {ask,promptSession} from "../../../lib/utilities/prompts.mjs?mmm=24370fded662eafe645f";
import {surgeRows, wildActivities, wildModule} from "./wild-magic-data.mjs?mmm=24370fded662eafe645f";
import {applyTeleport,chooseTeleport,felineAgility,igniteTouched,resolveWildEffect,returnAstral,returnGoat} from "./wild-magic-effects.mjs?mmm=24370fded662eafe645f";
import {clearTides,manualBend,sorceryPool} from "./wild-magic-luck.mjs?mmm=24370fded662eafe645f";
import {change} from "../../../lib/utilities/effect.mjs?mmm=24370fded662eafe645f";
import {announce,choice,configuration,die,effect,effectOf,escape,feature,featureKey,flag,mods,nearby,panel,tokenOf,turnOf} from "./wild-magic-utils.mjs?mmm=24370fded662eafe645f";

let surgeTurn = new WeakMap();
let recentCasts = new WeakMap();
let handledWorkflows = new WeakSet();
let teleportPlans = new WeakMap();
let approvals = new WeakSet();
let motion = new WeakMap();
let processedTurns = new WeakMap();
let activityNames = new Map(Object.entries(wildActivities).map(([name,id])=>[id,name]));
let conditional = {teleport:"blink",ignite:"fireTouch",agility:"tabaxi",sneeze:"featherBeard"};
let reincarnationSpecies = ["Aasimar","Dragonborn","Dwarf","Elf","Gnome","Goliath","Halfling","Human","Orc","Tiefling"];

function contextFor(actor,token=tokenOf(actor),workflow) {
    let item=feature(actor,"surge");
    return item ? {actor,token,item,workflow} : undefined;
}

export function availableRows(extended,{tamed=false,repeat=false}={}) {
    return surgeRows.filter(row=>(extended || row.start<=100) &&
        (!repeat || row.start!==1) && (!tamed || row.start!==97));
}

async function tableRoll(context,{repeat=false}={}) {
    let rows = availableRows(configuration(context.item).extended === true, {repeat});
    let offset = rows[0].start - 1;
    let formula = `1d${rows.at(-1).end - offset}${offset ? ` + ${offset}` : ""}`;
    let rollOnce = async () => {
        let roll = await die(context.actor, formula, "Wild Magic Surge");
        return {roll, row: rows.find(row => row.start <= roll.total && row.end >= roll.total)};
    };
    let first=await rollOnce();
    let selected=first;
    if (feature(context.actor,"controlled")) {
        let second=await rollOnce();
        if (first.row!==second.row) {
            let which=await choice(context.actor,"Controlled Chaos","Choose which surge takes hold.",[
                [`${first.roll.total} · ${first.row.name}`,"first"],[`${second.roll.total} · ${second.row.name}`,"second"]
            ]);
            if (which==="second") selected=second;
        }
    }
    if (selected.row) await resolve(context,selected.row,selected.roll.total);
}

async function resolve(context,row,number) {
    await announce(context.actor,panel("Wild Magic Surge",`<strong>${number ?? `${row.start}–${row.end}`}</strong> · ${escape(row.name)}`));
    await resolveWildEffect(context,row);
}

function currentCast(context, cast) {
    if (!cast || recentCasts.get(context.actor) !== cast) return false;
    if (Date.now() <= cast.expires && cast.turn === turnOf(context.token)) return true;
    recentCasts.delete(context.actor);
    return false;
}

function claimCast(context, cast) {
    if (recentCasts.get(context.actor) === cast) recentCasts.delete(context.actor);
    if (cast.turn && cast.turn === turnOf(context.token)) surgeTurn.set(context.actor, cast.turn);
}

async function checkSurge(context, cast) {
    if (!currentCast(context,cast) || (cast.turn && surgeTurn.get(context.actor) === cast.turn)) return;
    claimCast(context,cast);
    let roll=await die(context.actor,"1d20","Wild Magic Surge Check");
    if (roll.total===20) await tableRoll(context);
}

async function chooseRow(context,cast) {
    let tamed = !!cast;
    let extended=configuration(context.item).extended===true;
    let rows=availableRows(extended,{tamed});
    let session=promptSession(context.actor,()=>!tamed || currentCast(context,cast));
    let title=tamed?"Tamed Surge":"Resolve a Surge Result";
    let result=await ask(session,{title,content:panel(title,
        tamed?"Choose the effect you want. Any dice required by that effect still roll.":"Choose the row that matches the result you're resolving."),
    inputs:[["selectOption",[{name:"surge",label:"Surge result",options:{
        currentValue:String(rows[0].start),
        options:rows.map(row=>({value:String(row.start),label:`${row.start}–${row.end} · ${row.name}`}))
    }}]]],buttons:"okCancel"});
    if (!result?.buttons || result.buttons==="cancel") return false;
    let row=rows.find(entry=>entry.start===Number(result.surge));
    if (!row || (tamed && !await payTamed(context,cast))) return false;
    await resolve(context,row);
    return true;
}

async function payTamed(context,cast) {
    let item=feature(context.actor,"tamed");
    if (!item?.system.uses.value || !currentCast(context,cast)) return false;
    await mods().genericUtils.update(item,{"system.uses.spent":item.system.uses.spent+1});
    claimCast(context,cast);
    return true;
}

export function qualifiesCast(workflow) {
    let item=workflow.item;
    if (workflow.aborted || !item || item.type!=="spell" || !item.system.level || item.flags?.[wildModule]?.surgeSpell ||
        workflow.workflowOptions?.mmmWildMagicInternal || workflow.workflowOptions?.isOverTime) return false;
    let source=String(item.system.sourceClass ?? "").toLowerCase();
    let classes=workflow.actor?.classes ?? {};
    if (source) {
        if (source!=="sorcerer" && source!==classes.sorcerer?.id?.toLowerCase()) return false;
    } else {
        let casters=Object.values(classes).filter(entry=>entry.system.spellcasting?.progression &&
            entry.system.spellcasting.progression!=="none");
        if (casters.length>1 || (casters.length && !classes.sorcerer && casters[0].system.identifier!=="sorcerer")) return false;
    }
    let delta=workflow.chatCard?.getFlag("dnd5e","use.consumed");
    return (delta?.actor ?? []).some(entry=>/^system\.spells\.(spell[1-9]|pact)\.value$/.test(entry.keyPath) && entry.delta<0);
}

async function afterCast(workflow) {
    let context=contextFor(workflow.actor,workflow.token,workflow);
    if (!context || !qualifiesCast(workflow)) return;
    let cast={turn:turnOf(context.token),expires:Date.now()+120000,pending:true};
    recentCasts.set(context.actor,cast);
    try {
        let tides=feature(context.actor,"tides");
        let forced=tides?.system.uses.spent>0;
        if (forced) {
            await mods().genericUtils.update(tides,{"system.uses.spent":0});
            await clearTides(context.actor);
        }
        let tamed=feature(context.actor,"tamed");
        let canChoose=tamed?.system.uses.value>0;
        let sameTurn=cast.turn && surgeTurn.get(context.actor)===cast.turn;
        let optional=configuration(context.item).automaticCheck!==false&&!sameTurn;
        if (!forced && !optional && !canChoose) return;

        let answer=forced?"roll":undefined;
        if (!forced||canChoose) {
            let buttons=[];
            if (canChoose) buttons.push(["Choose a Tamed Surge","tamed"]);
            if (forced) buttons.push(["Roll the Surge Table","roll"]);
            else {
                if (optional) buttons.push(["Roll a Surge Check","check"]);
                buttons.push(["Skip","decline"]);
            }
            answer=await choice(context.actor,"Wild Magic Surge",forced
                ? "Tides of Chaos has recharged. Resolve a surge from this spell."
                : "The spell was cast with a slot. You can check for a surge or use Tamed Surge if it is available.",buttons);
        }
        if (answer==="tamed" && canChoose && await chooseRow(context,cast)) return;
        if (forced) {
            claimCast(context,cast);
            await tableRoll(context);
        } else if (answer==="check" && optional) await checkSurge(context,cast);
    } finally {
        cast.pending=false;
    }
}

async function readyTides(context) {
    if (!context) return;
    await effect(context,"tides","Tides of Chaos Advantage",{seconds:null,special:["longRest"],changes:[
        ...["attack.all","check.all","save.all","skill.all","tool.all","deathSave"].map(group=>change(`flags.midi-qol.advantage.${group}`,"1",0))
    ]});
    await announce(context.actor,panel("Tides of Chaos","Advantage is ready for your next d20 test."));
}

async function guardActivity({activity,config,token}) {
    let key=featureKey(activity.item);
    if (!key) return;
    let entry=activityNames.get(activity.id);
    let actor=activity.actor;
    if (entry==="bend" && (!sorceryPool(actor)?.system.uses.value || MidiQOL.hasUsedReaction(actor))) {
        ui.notifications.warn("Bend Luck needs a Reaction and one Sorcery Point.");
        return false;
    }
    if (entry==="tides" && (effectOf(actor,"tides") || !activity.item.system.uses.value)) return false;
    if (!conditional[entry]) return;
    if (!effectOf(actor,conditional[entry])) {
        ui.notifications.warn("The corresponding Wild Magic effect is no longer active.");
        return false;
    }
    if (entry==="teleport") {
        let context=contextFor(actor,token);
        if (MidiQOL.hasUsedBonusAction(actor)) return false;
        let point=context && await chooseTeleport(context,20);
        if (!point || !effectOf(actor,"blink")) return false;
        if (config.workflow) teleportPlans.set(config.workflow,point);
        else return false;
    }
}

async function useFeature(workflow,key) {
    let {actor,token}=workflow;
    if (key==="bend") return manualBend(actor,token);
    let context=contextFor(actor,token,workflow);
    let activity=activityNames.get(workflow.activity?.id);
    if (key==="tides") return readyTides(context ?? {actor,token,item:workflow.item,workflow});
    if (!context) return;
    if (activity==="check" || activity==="tamed") {
        let cast=recentCasts.get(actor);
        if (!currentCast(context,cast) || cast.pending) {
            ui.notifications.warn("A surge needs a recent, unclaimed spell-slot cast.");
            return;
        }
        if (activity==="check") return checkSurge(context,cast);
        if (!feature(actor,"tamed")?.system.uses.value) return;
        cast.pending=true;
        try {return await chooseRow(context,cast);}
        finally {cast.pending=false;}
    }
    if (activity==="roll") return tableRoll(context);
    if (activity==="resolve") return chooseRow(context);
    if (activity==="teleport") return applyTeleport(context,teleportPlans.get(workflow));
    if (activity==="ignite") return igniteTouched(context);
    if (activity==="agility") return felineAgility(context);
    if (activity==="sneeze") {
        let beard=effectOf(actor,"featherBeard");
        if (beard) return mods().genericUtils.remove(beard);
    }
}

async function finish(workflow) {
    let {actor,item}=workflow;
    if (workflow.aborted || !actor || handledWorkflows.has(workflow)) return;
    let key=featureKey(item);
    let action=workflow.activity?.activation?.type==="action";
    if (!key && !action && item?.type!=="spell") return;
    handledWorkflows.add(workflow);
    if (key) return useFeature(workflow,key);
    if (action) {
        let extra=effectOf(actor,"extraAction");
        let turn=extra?.flags?.[wildModule]?.surge?.turn;
        if (extra && (!turn || turn===turnOf(workflow.token))) {
            await mods().genericUtils.remove(extra);
            await MidiQOL.removeActionUsed(actor);
        }
    }
    if (item?.type==="spell") await afterCast(workflow);
}

async function onCombatTurn(combat,previous,current) {
    if (!game.users.activeGM?.isSelf || !combat.started || current.turn===null ||
        current.round<previous.round || (current.round===previous.round && previous.turn!==null && current.turn<=previous.turn)) return;
    let turn=`${current.round}:${current.turn}:${current.combatantId}`;
    if (processedTurns.get(combat)===turn) return;
    processedTurns.set(combat,turn);
    let ended=previous.combatantId && combat.combatants.get(previous.combatantId);
    let next=combat.combatant;
    let leaving=ended?.token?.object;
    if (leaving && previous.turn!==null) {
        let actor=leaving.actor;
        let tabaxi=effectOf(actor,"tabaxi");
        let ago=`${combat.id}:${previous.round}:${previous.turn}`;
        let moved=motion.get(leaving.document)===ago;
        motion.delete(leaving.document);
        if (tabaxi && !tabaxi.flags[wildModule].surge.agile &&
            tabaxi.flags[wildModule].surge.spentTurn!==ago && !moved) {
            await tabaxi.update({[flag("surge.agile")]:true});
        }
        let bonus=effectOf(actor,"agility");
        if (bonus) await bonus.delete();
        let spare=effectOf(actor,"extraAction");
        if (spare) await spare.delete();
        for (let source of nearby(leaving,5,{self:true})) {
            if (!effectOf(source.actor,"radiance")) continue;
            let context=contextFor(source.actor,source);
            if (!context) continue;
            await effect(context,"radianceBlind","Wild Magic Blinded",{actor,statuses:["blinded"],seconds:null,special:["turnEnd"]});
            break;
        }
    }
    let token=next?.token?.object;
    let actor=next?.actor;
    if (actor && effectOf(actor,"cascade")) {
        let context=contextFor(actor,token);
        if (context) await tableRoll(context,{repeat:true});
    }
}

async function onDamage(workflow) {
    let actor=workflow.actor;
    let spell=workflow.item?.type==="spell";
    let damaging=workflow.damageRolls?.some(roll=>roll.options.type!=="healing"&&roll.options.type!=="temphp");
    if (spell&&damaging) {
        let maximize=effectOf(actor,"maximize");
        if (maximize) await mods().genericUtils.remove(maximize);
    }
    if (damaging&&(workflow.hitTargets?.size||workflow.hitTargetsEC?.size)) {
        let vanished=effectOf(actor,"vanished");
        if (vanished) await mods().genericUtils.remove(vanished);
    }
}

function blockMissiles(token,{workflow,damageItem}={}) {
    let item=workflow?.item;
    if (!item || !damageItem?.damageDetail || !damageItem.rawDamageDetail) return;
    if (item.system.identifier!=="magic-missile" &&
        !["magicMissile","magic-missile"].includes(mods().genericUtils.getIdentifier(item))) return;
    let incoming=damageItem.healingAdjustedTotalDamage;
    if (!(incoming>0) || !effectOf(token?.actor,"spectralShield")) return;
    let absorbed={type:"none",value:-incoming,damage:-incoming,active:{multiplier:1}};
    damageItem.damageDetail.push(absorbed);
    damageItem.rawDamageDetail.push({...absorbed});
    damageItem.totalDamage-=incoming;
    damageItem.healingAdjustedTotalDamage=0;
    damageItem.hpDamage=0;
    damageItem.tempDamage=0;
    damageItem.newHP=damageItem.oldHP;
    damageItem.newTempHP=damageItem.oldTempHP;
}

async function onConfirmedDeath(actor, combat=game.combat) {
    if (!game.users.activeGM?.isSelf || approvals.has(actor)) return;
    let anchor=effectOf(actor,"reincarnate");
    if (!anchor) return;
    approvals.add(actor);
    try {
        let hp=actor.system.attributes?.hp;
        let maximum=hp?.effectiveMax ?? hp?.max;
        let defeated=()=>[...combat?.combatants ?? []].filter(entry=>entry.actor?.uuid===actor.uuid && entry.defeated);
        let session=promptSession(actor,()=>{
            let current=actor.system.attributes?.hp;
            return game.users.activeGM?.isSelf && effectOf(actor,"reincarnate")===anchor &&
                !(current?.value>0) && (current?.effectiveMax ?? current?.max)===maximum &&
                (actor.statuses.has("dead") || defeated().length>0);
        });
        session.userId=game.users.activeGM.id;
        let fields=[["text",[{name:"species",label:"New species (blank rolls 1d10)"}]]];
        if (maximum>0) fields.push(["number",[{name:"hp",label:`Returning HP (1–${maximum})`,options:{currentValue:1}}]]);
        let selected=await ask(session,{title:"Wild Magic Reincarnation",content:panel("A New Body",
            `<strong>${escape(actor.name)}</strong> has died. Confirm their return, select or roll the new species, and enter the HP you want them to return with. Apply species traits and choices on the sheet.`),
        inputs:fields,buttons:"okCancel"});
        if (!selected?.buttons || selected.buttons==="cancel" || !session.valid()) return;
        let returning=Number(selected.hp);
        if (maximum>0 && (!Number.isInteger(returning) || returning<1 || returning>maximum)) {
            ui.notifications.warn("Enter a valid returning HP amount for Reincarnation.");
            return;
        }
        let species=String(selected.species ?? "").trim() ||
            reincarnationSpecies[(await die(actor,"1d10","Reincarnation Species","gmroll")).total-1];
        if (!session.valid()) return;
        if (maximum>0) {
            let update={"system.attributes.hp.value":returning,"system.attributes.hp.temp":0};
            if (actor.system.attributes.death) {
                update["system.attributes.death.success"]=0;
                update["system.attributes.death.failure"]=0;
            }
            await actor.update(update);
            let dying=["dead","stable","bleeding-out"];
            let remove=actor.effects.filter(entry=>[...entry.statuses].some(status=>dying.includes(status)));
            if (remove.length) await actor.deleteEmbeddedDocuments("ActiveEffect",remove.map(entry=>entry.id));
            for (let combatant of defeated()) await combatant.update({defeated:false});
            await anchor.delete();
            await announce(actor,panel("Reincarnation",`${escape(actor.name)} returns as <strong>${escape(species)}</strong> with ${returning} HP. Apply their new species traits and make any associated choices.`));
        } else {
            await announce(actor,panel("Reincarnation",`New species: <strong>${escape(species)}</strong>. Resolve the return manually for this actor.`),{gm:true});
        }
    } finally {
        approvals.delete(actor);
    }
}

function guarded(callback) {
    return (...args)=>Promise.resolve(callback(...args)).catch(error=>console.error("Machinations Wild Magic",error));
}

Hooks.once("ready",()=>{
    Hooks.on("midi-qol.preTargeting",guardActivity);
    Hooks.on("midi-qol.RollComplete",guarded(finish));
    Hooks.on("midi-qol.DamageRollComplete",guarded(onDamage));
    Hooks.on("midi-qol.preTargetDamageApplication",blockMissiles);
    Hooks.on("midi-qol.itemUseActivitySelect",({item,activities})=>{
        if (featureKey(item)!=="surge") return;
        for(let i=activities.length-1;i>=0;i--) {
            let entry=activityNames.get(activities[i].id);
            if (conditional[entry]&&!effectOf(item.actor,conditional[entry])) activities.splice(i,1);
        }
    });
    Hooks.on("combatTurnChange",guarded(onCombatTurn));
    Hooks.on("updateToken",guarded(async(token,changes)=>{
        if (!game.users.activeGM?.isSelf || !("x" in changes||"y" in changes||"elevation" in changes)) return;
        let form=effectOf(token.actor,"tabaxi");
        if (!form) return;
        let turn=turnOf(token.object);
        if (turn) motion.set(token,turn);
        else await form.update({[flag("surge.lastMove")]:Date.now()});
    }));
    Hooks.on("updateActor",guarded(async(actor,changes)=>{
        if (!game.users.activeGM?.isSelf) return;
        let hp=changes["system.attributes.hp.value"] ?? foundry.utils.getProperty(changes,"system.attributes.hp.value");
        let temp=changes["system.attributes.hp.temp"] ?? foundry.utils.getProperty(changes,"system.attributes.hp.temp");
        if (hp===0) {
            let potted=effectOf(actor,"plant");
            if (potted) await potted.delete();
        }
        if (temp===0) {
            let goat=effectOf(actor,"goat");
            if (goat) await goat.delete();
        }
    }));
    Hooks.on("createActiveEffect",guarded(async document=>{
        if (document.statuses.has("dead")&&document.parent?.documentName==="Actor") await onConfirmedDeath(document.parent);
    }));
    Hooks.on("updateCombatant",guarded(async(combatant,changes)=>{
        if (changes.defeated===true&&combatant.actor) await onConfirmedDeath(combatant.actor,combatant.parent);
    }));
    Hooks.on("deleteActiveEffect",guarded(document=>{
        let key=document.flags?.[wildModule]?.surge?.key;
        if (key==="astral") return returnAstral(document);
        if (key==="goat") return returnGoat(document);
    }));
});
