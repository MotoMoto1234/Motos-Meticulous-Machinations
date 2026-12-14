import {moduleId as mod} from "./item.mjs?mmm=2fbf96c57a942fd1079a";

let changing = new Set();
let authority = actor => game.users.activeGM?.id === game.user.id || !game.users.activeGM && actor.isOwner;
let notify = message => ui.notifications.warn(message);

export async function transformPotionToken(token, plan, key, route, name) {
    let actor=token?.actor;
    if(!actor||actor.uuid!==plan.actorUuid||actor.isPolymorphed||changing.has(actor.uuid))return;
    changing.add(actor.uuid);
    try{
        let source=await fromUuid(plan.formUuid);
        if(!source||token.actor!==actor||actor.isPolymorphed)return;
        let keepTemp=plan.keepTemp&&actor.system.attributes.hp.temp>0;
        let preset=CONFIG.DND5E.transformation.presets.polymorph.settings;
        let settings=new dnd5e.dataModels.settings.TransformationSetting({...preset,keep:[...preset.keep,"tempHP"],
            effects:[...preset.effects],tempFormula:keepTemp?"":preset.tempFormula,transformTokens:true});
        let result=await actor.transformInto(source,settings,{renderSheet:false});
        let transformed=(Array.isArray(result)?result.find(t=>t.uuid===token.uuid):result)?.actor;
        if(!transformed?.isPolymorphed)return notify("Foundry could not apply the selected form to the recipient.");
        try{
            await chrisPremades.utils.effectUtils.createEffect(transformed,{
                name,img:source.img,type:"base",transfer:false,
                duration:{seconds:3600,startTime:game.time.worldTime},changes:[],flags:{[mod]:{[key]:{keepTemp}},
                    "chris-premades":{macros:{effect:[route],midi:{actor:[route]}}}}
            },{animate:false});
        }finally{
            if(!transformed.effects.some(e => !e.disabled && e.flags?.[mod]?.[key])){
                if(!keepTemp)await transformed.update({"system.attributes.hp.temp":0});
                await transformed.revertOriginalForm({renderSheet:false});
                notify("The form timer could not be attached. The creature returned to its original form.");
            }
        }
    }finally{changing.delete(actor.uuid);}
}

export async function revertPotionForm(actor, state, replacementFlag) {
    if(!actor.isPolymorphed||!authority(actor)||changing.has(actor.uuid))return;
    changing.add(actor.uuid);
    try{
        if(!state.keepTemp&&!actor.flags[mod]?.[replacementFlag]&&actor.system.attributes.hp.temp)
            await actor.update({"system.attributes.hp.temp":0});
        if(!actor.isToken){
            let original=game.actors.get(actor.getFlag("dnd5e","originalActor"));
            if(!original)return;
            for(let token of actor.getDependentTokens({linked:true})){
                if(token.parent===canvas.scene)continue;
                let restored=(await original.getTokenDocument()).toObject();
                let prior=token.getFlag("dnd5e","previousTokenData")??{};
                await token.update({actorId:original.id,name:prior.name??restored.name,width:prior.width??restored.width,
                    height:prior.height??restored.height,texture:{...restored.texture,...prior.texture},ring:prior.ring??restored.ring,
                    sight:restored.sight,detectionModes:restored.detectionModes,alpha:prior.alpha??restored.alpha,
                    lockRotation:prior.lockRotation??restored.lockRotation,"flags.dnd5e.-=previousTokenData":null,
                    "flags.dnd5e.-=originalActor":null,"flags.dnd5e.-=isPolymorphed":null});
            }
        }
        await actor.revertOriginalForm({renderSheet:false});
    }finally{changing.delete(actor.uuid);}
}
