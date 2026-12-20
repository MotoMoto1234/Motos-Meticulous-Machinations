import {hasAttackDamagePart, workflowDamageReaction} from "../../../lib/utilities/damage.mjs?mmm=c2c558221e75cd487e16";

let mod = "motos-meticulous-machinations";
let rolling = new Set();

export function markRunicHit({workflow, macroItem: ammo}) {
    let row = workflow.damageItem;
    if (workflow.aborted || workflow.workflowOptions?.noConcentrationCheck || !workflow.activity?.attack ||
        workflow.ammunition?.uuid !== ammo.uuid || !row?.wasHit || row.damageSelector !== "combinedDamage" || !hasAttackDamagePart(row)) return;
    let target = [...workflow.hitTargets, ...(workflow.hitTargetsEC ?? [])].find(t => t.document.uuid === row.targetUuid);
    if (!target?.actor?.concentration.effects.size || MidiQOL.configSettings().doConcentrationCheck === "none" ||
        game.settings.get("dnd5e","disableConcentration")) return;
    let options = row.calcDamageOptions;
    if (options.noConcentrationCheck || options.dnd5e?.concentrationCheck === false) return;
    row.calcDamageOptions = {...options, midi:{...options.midi, mmmRunicTarget:target.actor.uuid},
        dnd5e:{...options.dnd5e, concentrationCheck:false}};
    checkAfterHit(workflow, row, target.actor);
}

Hooks.on("preCreateChatMessage", message => {
    if (message.type !== "midi-qol.damage") return;
    let rows = message.flags?.["midi-qol"]?.undoDamage;
    if (!Array.isArray(rows) || !rows.some(r => r.calcDamageOptions?.midi?.mmmRunicTarget)) return;
    message.updateSource({"flags.midi-qol.undoDamage":rows.map(r => {
        let uuid = r.calcDamageOptions?.midi?.mmmRunicTarget;
        return uuid && uuid === r.actorUuid ? {...r,updateOptions:{...r.updateOptions,noConcentrationCheck:true}} : r;
    })});
});

async function itemCheck(actor,dc) {
    let ability = actor.system.attributes.concentration.ability || "con";
    let check = new CONFIG.Item.documentClass({
        name:"Runic Ammunition · Concentration",type:"feat",img:"icons/svg/d20.svg",
        system:{activities:{runicConcentSave:{_id:"runicConcentSave",type:"save",activation:{type:"special",override:true},
            target:{affects:{type:"self"},override:true,prompt:false},consumption:{spellSlot:false,targets:[]},
            save:{ability:[ability],dc:{calculation:"",formula:String(dc)}}}}},
        flags:{[mod]:{runicCheck:true},"midi-qol":{isConcentrationCheck:true,syntheticItem:true,noProvokeReaction:true}}
    },{parent:actor});
    check.prepareData(); check.prepareFinalAttributes();
    let result = await MidiQOL.completeItemUse(check,{midiOptions:{checkGMStatus:true,isConcentrationCheck:true,
        createWorkflow:true,workflowOptions:{targetConfirmation:"none"}}},{configure:false},{systemCard:false});
    let workflow = result?.workflow ?? result;
    let settings = MidiQOL.configSettings();
    if (workflow && !workflow.aborted && settings.removeConcentration && settings.autoCheckSaves !== "none" &&
        (actor.system.attributes.hp.value === 0 || workflow.failedSaves?.size)) await actor.endConcentration();
}

Hooks.on("midi-qol.preTargetSave", (target,workflow,details) => {
    if (workflow.item.flags?.[mod]?.runicCheck && target.actor.uuid === workflow.actor.uuid) details.disadvantage = true;
});

let checkAfterHit = workflowDamageReaction("runicAmmunition", actor => actor.concentration?.effects.size, null, async (actor, hit) => {
    let settings = MidiQOL.configSettings();
    let damage = Math.trunc(hit.amount);
    if (settings.doConcentrationCheck === "none" || (!settings.tempHPDamageConcentrationCheck && damage <= hit.oldTempHP)) return;
    let dc = actor.getConcentrationDC(damage);
    if (settings.doConcentrationCheck === "item") return itemCheck(actor,dc);
    let check = {actor:actor.uuid, dc};
    let owners = game.users.filter(u => actor.testUserPermission(u,"OWNER")).map(u => u.id);
    await ChatMessage.create({speaker:ChatMessage.getSpeaker({actor}),whisper:owners,
        flags:{[mod]:{runicChallenge:check}},content:'<button type="button" data-mmm-runic-save>Runic concentration save · DC ' +
        check.dc + ' · Disadvantage</button>'});
});

Hooks.on("renderChatMessageHTML", (message,html) => {
    let check = message.flags?.[mod]?.runicChallenge;
    let button = check && html.querySelector("[data-mmm-runic-save]");
    if (!button) return;
    async function roll() {
        let actor = await fromUuid(check.actor);
        if (!actor?.isOwner || !actor.concentration.effects.size || message.flags[mod].runicRolled || rolling.has(message.id) ||
            chrisPremades.utils.socketUtils.firstOwner(actor,true) !== game.user.id) return;
        rolling.add(message.id);
        button.disabled = true;
        try {
            let rolls = await actor.rollConcentration({target:check.dc,disadvantage:true,rolls:[{options:{disadvantage:true}}]});
            if (rolls?.length) await chrisPremades.utils.genericUtils.update(message,{["flags."+mod+".runicRolled"]:true});
        } finally { rolling.delete(message.id); button.disabled = !!message.flags[mod].runicRolled; }
    }
    let actor = fromUuidSync(check.actor);
    button.disabled = !actor?.isOwner || chrisPremades.utils.socketUtils.firstOwner(actor,true) !== game.user.id || !!message.flags[mod].runicRolled;
    button.addEventListener("click",roll);
    if (!button.disabled && MidiQOL.configSettings().doConcentrationCheck === "chat" && !message.flags[mod].runicOffered) {
        chrisPremades.utils.genericUtils.update(message,{["flags."+mod+".runicOffered"]:true}).then(roll);
    }
});
