import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=e2c636f045d744196ea5";
import {requireRecipient} from "../../lib/utilities/recipient.mjs?mmm=e2c636f045d744196ea5";
import {buttons} from "../../lib/utilities/prompts.mjs?mmm=e2c636f045d744196ea5";
import {registerRequest, requestUser} from "../../lib/utilities/user-requests.mjs?mmm=e2c636f045d744196ea5";

let mod = "motos-meticulous-machinations";
let tickets = new Map(), plans = new WeakMap();
let isClone = actor => !!actor?.flags?.[mod]?.simulacrumSource;

async function reserve(userId, itemUuid, recipientUuid) {
    let item = await fromUuid(itemUuid), recipient = await fromUuid(recipientUuid), user = game.users.get(userId);
    if (!game.user.isGM || !user || !item?.actor?.testUserPermission(user, "OWNER") ||
        item.flags["chris-premades"]?.info?.identifier !== "simulacrumElixir" ||
        recipient?.documentName !== "Actor" || !["character","npc"].includes(recipient.type) || isClone(recipient)) return;
    if (!recipient.testUserPermission(user, "OWNER")) {
        let approved = await buttons({userId:game.user.id, valid:()=>true}, item.name,
            "Create a sidebar simulacrum of " + foundry.utils.escapeHTML(recipient.name) + "?", [["Create clone","yes"],["Cancel","no"]]);
        if (approved !== "yes") return;
    }
    let id = foundry.utils.randomID();
    tickets.set(id,{userId,recipientUuid});
    setTimeout(() => tickets.delete(id), 600000);
    return id;
}

export function cloneData(actor) {
    let data = actor.toObject();
    delete data._id;
    delete data._stats;
    let world = actor.isToken ? actor.token.baseActor : actor;
    data.folder = world.folder?.id ?? null;
    data.ownership = foundry.utils.deepClone(world.ownership);
    data.prototypeToken = world.prototypeToken.toObject();
    delete data.prototypeToken._id;
    data.name = actor.name + " (Simulacrum)";
    let abilityLimits = Object.fromEntries(Object.entries(data.system.abilities ?? {})
        .map(([key, ability]) => [key, ability.value]));
    data.flags = {dnd5e:data.flags?.dnd5e ?? {}, [mod]:{simulacrumSource:world.uuid, abilityLimits}};
    let max = Math.max(1, Math.floor(actor.system.attributes.hp.max / 2));
    Object.assign(data.system.attributes.hp,{value:max,max,temp:0,tempmax:0});
    data.system.details.type = {value:"construct"};
    data.system.currency = Object.fromEntries(Object.keys(data.system.currency ?? {}).map(key=>[key,0]));
    data.items = data.items.filter(item => (["class","subclass","race","background","feat","spell"].includes(item.type) ||
        (item.type === "weapon" && item.system.type?.value === "natural")) &&
        !item.flags?.dnd5e?.cachedFor && !item.flags?.dae?.DAECreated && !item.flags?.["chris-premades"]?.parentEntityUuid);
    for (let item of data.items) {
        if (item.type === "race") item.system.type = {value:"construct"};
        for (let effect of item.effects ?? []) {
            effect.origin = null;
            if (effect.flags?.dnd5e) delete effect.flags.dnd5e.dependents;
        }
    }
    data.items.push({name:"Mundane Clothes",type:"equipment",system:{type:{value:"clothing"},equipped:true}});
    data.items.push({name:"Dismiss Simulacrum",type:"feat",system:{activities:{dismissClone0001:{
        _id:"dismissClone0001",type:"utility",name:"Dismiss Simulacrum",activation:{type:"special",override:true},
        target:{affects:{type:"self"},override:true},consumption:{spellSlot:false,targets:[]}
    }}},flags:{"chris-premades":{macros:{midi:{item:["mmmRareDismissSimulacrum"]}}}}});
    data.effects = [{name:"Simulacrum",img:"icons/svg/mystery-man.svg",transfer:false,flags:{[mod]:{simulacrum:true}},
        changes:[{key:"system.attributes.hp.max",mode:5,value:String(max),priority:99},
            {key:"system.details.type.value",mode:5,value:"construct",priority:99}]}];
    return data;
}

async function create(userId, id) {
    let ticket = tickets.get(id);
    if (!game.user.isGM || ticket?.userId !== userId || !ticket) return;
    tickets.delete(id);
    let actor = await fromUuid(ticket.recipientUuid);
    if (!actor) return;
    let clone = await Actor.create(cloneData(actor), {keepEmbeddedIds:true, renderSheet:false});
    return clone?.uuid;
}

registerRequest("reserveSimulacrum", (sender, data) => reserve(sender.id, data.itemUuid, data.recipientUuid));
registerRequest("createSimulacrum", (sender, id) => create(sender.id, id));

async function prepare(context) {
    if (requireRecipient(context)) return true;
    let {workflow} = context, gm = game.users.activeGM, actor = workflow.targets.first().actor;
    if (!gm) { ui.notifications.warn("An active GM is required to create the simulacrum."); return true; }
    let id = await requestUser(gm.id, "reserveSimulacrum", {itemUuid:workflow.item.uuid, recipientUuid:actor.uuid});
    if (!id) { ui.notifications.warn("The clone was not approved or its recipient is ineligible. The dose is still available."); return true; }
    plans.set(workflow,{id,gm,actor});
}

async function finish({workflow}) {
    let plan = plans.get(workflow);
    plans.delete(workflow);
    if (!plan || workflow.aborted || workflow.targets.first()?.actor !== plan.actor) return;
    let uuid = await requestUser(plan.gm.id, "createSimulacrum", plan.id);
    if (uuid) ui.notifications.info("Created " + plan.actor.name + "'s simulacrum in the Actors sidebar.");
    else ui.notifications.warn("The simulacrum could not be created. Check the spent dose with the GM.");
}

async function dismiss(actor) {
    if (actor?.isToken) actor = actor.token.baseActor;
    if (!isClone(actor) || actor.pack || !game.actors.has(actor.id)) return;
    for (let scene of game.scenes) {
        let ids = scene.tokens.filter(t=>t.actorId === actor.id).map(t=>t.id);
        if (ids.length) await chrisPremades.utils.genericUtils.deleteEmbeddedDocuments(scene,"Token",ids);
    }
    await chrisPremades.utils.genericUtils.remove(actor);
}

Hooks.on("updateActor",(actor, delta) => {
    if (delta.system?.attributes?.hp?.value === 0 && isClone(actor) && game.users.activeGM?.isSelf) return dismiss(actor);
});
Hooks.on("preUpdateActor",(actor, delta) => {
    if (!isClone(actor)) return;
    for (let [key,slot] of Object.entries(delta.system?.spells ?? {})) {
        let current = actor.system.spells[key]?.value;
        if (Number.isFinite(current) && slot?.value > current) slot.value = current;
    }
    if (delta.system?.details?.xp?.value > actor.system.details.xp?.value) delete delta.system.details.xp.value;
    for (let [key, ability] of Object.entries(delta.system?.abilities ?? {})) {
        let limit = actor.flags[mod].abilityLimits?.[key];
        if (Number.isFinite(limit) && ability?.value > limit) ability.value = limit;
    }
});
Hooks.on("preUpdateItem",(item,delta) => {
    if (isClone(item.actor) && item.type === "class" && delta.system?.levels > item.system.levels) return false;
});
Hooks.on("preCreateItem", item => {
    if (isClone(item.actor) && game.actors.has(item.actor.id) && ["class","subclass","spell","feat"].includes(item.type) &&
        !item.flags?.dae?.DAECreated && !item.flags?.dnd5e?.cachedFor && !item.flags?.["chris-premades"]?.parentEntityUuid) return false;
});
registerItemMacros({identifier:"mmmRareSimulacrumElixir",name:"Simulacrum Elixir",midi:{item:[
    {pass:"preItemRoll",priority:50,macro:prepare},{pass:"rollFinished",priority:50,macro:finish}
]}});
registerItemMacros({identifier:"mmmRareDismissSimulacrum",name:"Dismiss Simulacrum",midi:{item:[
    {pass:"rollFinished",priority:50,macro:({workflow})=>!workflow.aborted && dismiss(workflow.actor)}
]}});
