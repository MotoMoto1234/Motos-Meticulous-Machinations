import {ask,promptSession} from "./prompts.mjs";
import {surgeRows,wildActivities,wildModule} from "./wild-magic-data.mjs";
import {applyTeleport,chooseTeleport,felineAgility,igniteTouched,resolveWildEffect,returnAstral,returnGoat} from "./wild-magic-effects.mjs";
import {clearTides,manualBend,sorceryPool} from "./wild-magic-luck.mjs";
import {announce,change,choice,configuration,die,effect,effectOf,escape,feature,featureKey,flag,mods,nearby,panel,tokenOf,turnOf} from "./wild-magic-utils.mjs";

const surgeTurn = new Map();
const recentCasts = new Map();
const handledSpells = new WeakSet();
const handledFeatures = new WeakSet();
const teleportPlans = new WeakMap();
const approvals = new Set();
const activeSurges = new Set();
const motion = new Map();
const processedTurns = new Map();
const conditional = {teleport:"blink",ignite:"fireTouch",agility:"tabaxi",sneeze:"featherBeard"};
const reincarnationSpecies = ["Aasimar","Dragonborn","Dwarf","Elf","Gnome","Goliath","Halfling","Human","Orc","Tiefling"];

function contextFor(actor,token=tokenOf(actor),workflow) {
    const item=feature(actor,"surge");
    return item ? {actor,token,item,workflow} : undefined;
}

export function availableRows(extended,{tamed=false,repeat=false}={}) {
    return surgeRows.filter(row=>(extended || row.start<=100) &&
        (!repeat || row.start!==1) && (!tamed || row.start!==97));
}

async function tableRoll(context,{repeat=false}={}) {
    const extended=configuration(context.item).extended===true;
    const rows=availableRows(extended,{repeat});
    const rollOnce=async()=>{
        // A cascading surge omits 1–4 without wasting real turns on redraws.
        const min=repeat?5:1, max=extended?112:100;
        const formula=`1d${max-min+1}${min!==1?` + ${min-1}`:""}`;
        const roll=await die(context.actor,formula,"Wild Magic Surge");
        return {roll,row:rows.find(row=>row.start<=roll.total&&row.end>=roll.total)};
    };
    const first=await rollOnce();
    let selected=first;
    if (feature(context.actor,"controlled")) {
        const second=await rollOnce();
        if (first.row!==second.row) {
            const which=await choice(context.actor,"Controlled Chaos","Choose which surge takes hold.",[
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

async function checkSurge(context) {
    const key=turnOf(context.token);
    if (key && surgeTurn.get(context.actor.uuid)===key) return;
    if (key) surgeTurn.set(context.actor.uuid,key);
    const roll=await die(context.actor,"1d20","Wild Magic Surge Check");
    if (roll.total===20) await tableRoll(context);
}

async function chooseRow(context,{tamed=false,whenChosen}={}) {
    const extended=configuration(context.item).extended===true;
    const rows=availableRows(extended,{tamed});
    const session=promptSession(context.actor);
    const title=tamed?"Tamed Surge":"Resolve a Surge Result";
    const result=await ask(session,{title,content:panel(title,
        tamed?"Choose the effect you want. Any dice required by that effect still roll.":"Choose the row that matches the result you're resolving."),
    inputs:[["selectOption",[{name:"surge",label:"Surge result",options:{
        currentValue:String(rows[0].start),
        options:rows.map(row=>({value:String(row.start),label:`${row.start}–${row.end} · ${row.name}`}))
    }}]]],buttons:"okCancel"});
    if (!result?.buttons || result.buttons==="cancel") return false;
    const row=rows.find(entry=>entry.start===Number(result.surge));
    if (!row || (whenChosen && !await whenChosen(row))) return false;
    await resolve(context,row);
    return true;
}

async function payTamed(context,cast) {
    const item=feature(context.actor,"tamed");
    if (!item?.system.uses.value || cast.tamed || (cast.turn && cast.turn!==turnOf(context.token))) return false;
    await mods().genericUtils.update(item,{"system.uses.spent":item.system.uses.spent+1});
    cast.tamed=true;
    return true;
}

export function qualifiesCast(workflow) {
    const item=workflow.item;
    if (workflow.aborted || !item || item.type!=="spell" || !item.system.level || item.flags?.[wildModule]?.surgeSpell ||
        workflow.workflowOptions?.mmmWildMagicInternal || workflow.workflowOptions?.isOverTime) return false;
    const source=String(item.system.sourceClass ?? "").toLowerCase();
    const actor=workflow.actor;
    if (source && source!=="sorcerer" && source!==actor?.classes?.sorcerer?.id?.toLowerCase()) return false;
    if (!source && Object.values(actor?.classes ?? {}).some(entry=>entry.system.identifier!=="sorcerer" &&
        entry.system.spellcasting?.progression && entry.system.spellcasting.progression!=="none") && !actor?.classes?.sorcerer) return false;
    if (!source && Object.values(actor?.classes ?? {}).filter(entry=>
        entry.system.spellcasting?.progression && entry.system.spellcasting.progression!=="none").length>1) return false;
    const delta=workflow.chatCard?.getFlag("dnd5e","use.consumed") ?? workflow.chatCard?.flags?.dnd5e?.use?.consumed;
    return (delta?.actor ?? []).some(entry=>/^system\.spells\.(spell[1-9]|pact)\.value$/.test(entry.keyPath) && entry.delta<0);
}

async function afterCast(workflow) {
    const context=contextFor(workflow.actor,workflow.token,workflow);
    if (!context || handledSpells.has(workflow) || !qualifiesCast(workflow)) return;
    handledSpells.add(workflow);
    if (activeSurges.has(context.actor.uuid)) return;
    activeSurges.add(context.actor.uuid);
    const cast={turn:turnOf(context.token),at:Date.now(),tamed:false,handled:false};
    recentCasts.set(context.actor.uuid,cast);
    try {
        const tides=feature(context.actor,"tides");
        const forced=tides?.system.uses.spent>0;
        if (forced) {
            await mods().genericUtils.update(tides,{"system.uses.spent":0});
            await clearTides(context.actor);
        }
        const tamed=feature(context.actor,"tamed");
        const canChoose=tamed?.system.uses.value>0;
        const sameTurn=cast.turn&&surgeTurn.get(context.actor.uuid)===cast.turn;
        const optional=configuration(context.item).automaticCheck!==false&&!sameTurn;
        if (!forced && !optional && !canChoose) return;

        let answer=forced?"roll":undefined;
        if (!forced||canChoose) {
            const buttons=[];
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
        if (answer==="tamed" && await chooseRow(context,{tamed:true,whenChosen:()=>payTamed(context,cast)})) {
            cast.handled=true;
            if (cast.turn) surgeTurn.set(context.actor.uuid,cast.turn);
            return;
        }
        if (forced) {
            cast.handled=true;
            if (cast.turn) surgeTurn.set(context.actor.uuid,cast.turn);
            await tableRoll(context);
        } else if (answer==="check") {
            cast.handled=true;
            await checkSurge(context);
        }
    } finally {
        activeSurges.delete(context.actor.uuid);
    }
}

async function readyTides(context) {
    if (!context) return;
    await effect(context,"tides","Tides of Chaos Advantage",{seconds:null,special:["longRest"],changes:[
        ...["attack.all","ability.check.all","ability.save.all","skill.all","tool.all"].map(group=>change(`flags.midi-qol.advantage.${group}`,"1")),
        change("system.attributes.init.roll.mode",1,2),change("system.attributes.death.roll.mode",1,2)
    ]});
    await announce(context.actor,panel("Tides of Chaos","Advantage is ready for your next d20 test."));
}

async function guardActivity({activity,config,token}) {
    const key=featureKey(activity.item);
    if (!key) return;
    const entry=Object.keys(wildActivities).find(name=>wildActivities[name]===activity.id);
    const actor=activity.actor;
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
        const context=contextFor(actor,token);
        if (MidiQOL.hasUsedBonusAction(actor)) return false;
        const point=context && await chooseTeleport(context,20);
        if (!point || !effectOf(actor,"blink")) return false;
        if (config.workflow) teleportPlans.set(config.workflow,point);
        else return false;
    }
}

async function useFeature(workflow,key) {
    const {actor,token}=workflow;
    const context=contextFor(actor,token,workflow);
    const activity=workflow.activity?.id;
    if (key==="bend") return manualBend(actor,token);
    if (key==="tides") return readyTides(context ?? {actor,token,item:workflow.item,workflow});
    if (!context) return;
    if (activity===wildActivities.check) {
        const cast=recentCasts.get(actor.uuid);
        if (!cast || cast.handled || Date.now()-cast.at>120000 || cast.turn!==turnOf(token)) {
            ui.notifications.warn("A surge check needs a recent eligible spell-slot cast.");
            return;
        }
        cast.handled=true;
        return checkSurge(context);
    }
    if (activity===wildActivities.tamed) {
        const cast=recentCasts.get(actor.uuid);
        if (!cast || cast.handled || Date.now()-cast.at>120000 || cast.turn!==turnOf(token) || activeSurges.has(actor.uuid)) {
            ui.notifications.warn("Tamed Surge needs a recent unclaimed spell-slot cast.");
            return;
        }
        return chooseRow(context,{tamed:true,whenChosen:async()=>{
            if (!await payTamed(context,cast)) return false;
            cast.handled=true;
            return true;
        }});
    }
    if (activity===wildActivities.roll) return tableRoll(context);
    if (activity===wildActivities.resolve) return chooseRow(context);
    if (activity===wildActivities.teleport) {
        const point=teleportPlans.get(workflow);
        return applyTeleport(context,point);
    }
    if (activity===wildActivities.ignite) return igniteTouched(context);
    if (activity===wildActivities.agility) return felineAgility(context);
    if (activity===wildActivities.sneeze) {
        const beard=effectOf(actor,"featherBeard");
        if (beard) return mods().genericUtils.remove(beard);
    }
}

async function finish(workflow) {
    if (workflow.aborted || !workflow.actor) return;
    const actor=workflow.actor;
    const key=featureKey(workflow.item);
    if (key) {
        if (handledFeatures.has(workflow)) return;
        handledFeatures.add(workflow);
        await useFeature(workflow,key);
    }
    else {
        const extra=effectOf(actor,"extraAction");
        const turn=extra?.flags?.[wildModule]?.surge?.turn;
        if (extra && (!turn || turn===turnOf(workflow.token))) {
            if (workflow.activity?.activation.type==="action") {
                await mods().genericUtils.remove(extra);
                await MidiQOL.removeActionUsed?.(actor);
            }
        }
        if (workflow.item?.type==="spell") await afterCast(workflow);
    }
}

async function onCombatTurn(combat,previous,current) {
    if (!game.users.activeGM?.isSelf || !combat.started || current.turn===null ||
        current.round<previous.round || (current.round===previous.round && current.turn<=previous.turn) ||
        processedTurns.get(combat.id)===`${current.round}:${current.turn}`) return;
    processedTurns.set(combat.id,`${current.round}:${current.turn}`);
    const ended=combat.turns[previous.turn];
    const next=combat.combatant;
    const leaving=ended?.token?.object;
    if (leaving && previous.turn!==null) {
        const actor=leaving.actor;
        const tabaxi=effectOf(actor,"tabaxi");
        const ago=`${combat.id}:${previous.round}:${previous.turn}`;
        if (tabaxi && !tabaxi.flags[wildModule].surge.agile &&
            tabaxi.flags[wildModule].surge.spentTurn!==ago && motion.get(leaving.document.uuid)!==ago) {
            await tabaxi.update({[flag("surge.agile")]:true});
        }
        const bonus=effectOf(actor,"agility");
        if (bonus) await bonus.delete();
        const spare=effectOf(actor,"extraAction");
        if (spare) await spare.delete();
        for (const source of nearby(leaving,5,{self:true})) {
            if (!effectOf(source.actor,"radiance")) continue;
            const context=contextFor(source.actor,source);
            if (!context) continue;
            await effect(context,"radianceBlind","Wild Magic Blinded",{actor,statuses:["blinded"],seconds:null,special:["turnEnd"]});
            break;
        }
    }
    const token=next?.token?.object;
    const actor=next?.actor;
    if (actor && effectOf(actor,"cascade")) {
        const context=contextFor(actor,token);
        if (context) await tableRoll(context,{repeat:true});
    }
}

async function onDamage(workflow) {
    const actor=workflow.actor;
    const spell=workflow.item?.type==="spell";
    const damaging=workflow.damageRolls?.some(roll=>roll.options.type!=="healing"&&roll.options.type!=="temphp");
    if (spell&&damaging) {
        const maximize=effectOf(actor,"maximize");
        if (maximize) await mods().genericUtils.remove(maximize);
    }
    if (damaging&&(workflow.hitTargets?.size||workflow.hitTargetsEC?.size)) {
        const vanished=effectOf(actor,"vanished");
        if (vanished) await mods().genericUtils.remove(vanished);
    }
}

function blockMissiles(token,{workflow,damageItem}={}) {
    const item=workflow?.item;
    if (!item || !damageItem?.damageDetail || !damageItem.rawDamageDetail || !effectOf(token?.actor,"spectralShield") ||
        !["magicMissile","magic-missile"].includes(mods().genericUtils.getIdentifier(item)) &&
        item.system.identifier!=="magic-missile") return;
    const incoming=damageItem.healingAdjustedTotalDamage;
    if (!(incoming>0)) return;
    const absorbed={type:"none",value:-incoming,damage:-incoming,active:{multiplier:1}};
    damageItem.damageDetail.push(absorbed);
    damageItem.rawDamageDetail.push({...absorbed});
    damageItem.totalDamage-=incoming;
    damageItem.healingAdjustedTotalDamage=0;
    damageItem.hpDamage=0;
    damageItem.tempDamage=0;
    damageItem.newHP=damageItem.oldHP;
    damageItem.newTempHP=damageItem.oldTempHP;
}

async function onConfirmedDeath(actor) {
    const anchor=effectOf(actor,"reincarnate");
    if (!anchor || !game.users.activeGM?.isSelf || approvals.has(actor.uuid)) return;
    approvals.add(actor.uuid);
    try {
        const hp=actor.system.attributes?.hp;
        const maximum=hp?.effectiveMax ?? hp?.max;
        const session=promptSession(actor,()=>effectOf(actor,"reincarnate")?.uuid===anchor.uuid);
        session.userId=game.users.activeGM.id;
        const fields=[["text",[{name:"species",label:"New species (blank rolls 1d10)"}]]];
        if (maximum>0) fields.push(["number",[{name:"hp",label:`Returning HP (1–${maximum})`,options:{currentValue:1}}]]);
        const selected=await ask(session,{title:"Wild Magic Reincarnation",content:panel("A New Body",
            `<strong>${escape(actor.name)}</strong> has died. Confirm their return, select or roll the new species, and enter the HP you want them to return with. Apply species traits and choices on the sheet.`),
        inputs:fields,buttons:"okCancel"});
        if (!selected?.buttons || selected.buttons==="cancel" || !session.valid()) return;
        const returning=Number(selected.hp);
        if (maximum>0 && (!Number.isInteger(returning) || returning<1 || returning>maximum)) {
            ui.notifications.warn("Enter a valid returning HP amount for Reincarnation.");
            return;
        }
        const species=String(selected.species ?? "").trim() ||
            reincarnationSpecies[(await die(actor,"1d10","Reincarnation Species","gmroll")).total-1];
        if (!session.valid()) return;
        if (maximum>0) {
            const update={"system.attributes.hp.value":returning,"system.attributes.hp.temp":0};
            if (actor.system.attributes.death) {
                update["system.attributes.death.success"]=0;
                update["system.attributes.death.failure"]=0;
            }
            await actor.update(update);
            const dying=["dead","stable","bleeding-out"];
            const remove=actor.effects.filter(entry=>[...entry.statuses].some(status=>dying.includes(status)));
            if (remove.length) await actor.deleteEmbeddedDocuments("ActiveEffect",remove.map(entry=>entry.id));
            for (const combatant of game.combat?.combatants ?? []) {
                if (combatant.actor?.uuid===actor.uuid && combatant.defeated) await combatant.update({defeated:false});
            }
            await anchor.delete();
            await announce(actor,panel("Reincarnation",`${escape(actor.name)} returns as <strong>${escape(species)}</strong> with ${returning} HP. Apply their new species traits and make any associated choices.`));
        } else {
            await announce(actor,panel("Reincarnation",`New species: <strong>${escape(species)}</strong>. Resolve the return manually for this actor.`),{gm:true});
        }
    } finally {
        approvals.delete(actor.uuid);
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
            const entry=Object.keys(wildActivities).find(name=>wildActivities[name]===activities[i].id);
            if (conditional[entry]&&!effectOf(item.actor,conditional[entry])) activities.splice(i,1);
        }
    });
    Hooks.on("combatTurnChange",guarded(onCombatTurn));
    Hooks.on("deleteCombat",combat=>processedTurns.delete(combat.id));
    Hooks.on("updateToken",guarded(async(token,changes)=>{
        if (!game.users.activeGM?.isSelf || !("x" in changes||"y" in changes||"elevation" in changes)) return;
        const form=effectOf(token.actor,"tabaxi");
        if (!form) return;
        const turn=turnOf(token.object);
        if (turn) motion.set(token.uuid,turn);
        else await form.update({[flag("surge.lastMove")]:Date.now()});
    }));
    Hooks.on("updateActor",guarded(async(actor,changes)=>{
        if (!game.users.activeGM?.isSelf) return;
        const hp=changes["system.attributes.hp.value"] ?? foundry.utils.getProperty(changes,"system.attributes.hp.value");
        const temp=changes["system.attributes.hp.temp"] ?? foundry.utils.getProperty(changes,"system.attributes.hp.temp");
        if (hp===0) {
            const potted=effectOf(actor,"plant");
            if (potted) await potted.delete();
        }
        if (temp===0) {
            const goat=effectOf(actor,"goat");
            if (goat) await goat.delete();
        }
    }));
    Hooks.on("createActiveEffect",guarded(async document=>{
        if (document.statuses.has("dead")&&document.parent?.documentName==="Actor") await onConfirmedDeath(document.parent);
    }));
    Hooks.on("updateCombatant",guarded(async(combatant,changes)=>{
        if (changes.defeated===true&&combatant.actor) await onConfirmedDeath(combatant.actor);
    }));
    Hooks.on("deleteActiveEffect",guarded(returnAstral));
    Hooks.on("deleteActiveEffect",guarded(returnGoat));
});
