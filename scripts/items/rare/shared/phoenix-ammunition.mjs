import {registerItemMacros} from "../../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";

let mod = "motos-meticulous-machinations";
let state = item => item?.flags?.[mod]?.phoenix;
let debits = new WeakMap(), returning = new WeakSet();
let flag = "flags." + mod + ".phoenix.";

function turnStamp(token) {
    let combat = token?.combatant?.combat;
    return combat?.started ? {combat:combat.id, round:combat.round, turn:combat.combatant?.id} : {time:game.time.worldTime};
}

function isLit(item, token) {
    let lit = state(item)?.lit, now = turnStamp(token);
    return lit && (lit.combat ? lit.combat === now.combat && lit.round === now.round && lit.turn === now.turn :
        !now.combat && now.time >= lit.time && now.time < lit.time + 6);
}

async function bind(item) {
    let data = state(item), owner = item.actor;
    if (item.system.quantity !== 1) { ui.notifications.warn("Separate one Phoenix round before binding or firing it."); return false; }
    let id = data.container || item.system.container;
    let container = id && owner.items.get(id);
    if (id && container?.type !== "container") { ui.notifications.warn("The bound container is missing."); return false; }
    if (container && owner.items.some(other => other.id !== item.id && state(other)?.container === container.id)) {
        ui.notifications.warn("Another Phoenix round is already bound to this container."); return false;
    }
    if (!container) {
        [container] = await owner.createEmbeddedDocuments("Item", [{name:item.name + (item.system.type.subtype === "arrow" ? " Quiver" : " Case"),
            type:"container", img:item.img, system:{capacity:{count:11}}}]);
    }
    if (!container) return false;
    if (data.container !== container.id || item.system.container !== container.id)
        await item.update({[flag+"container"]:container.id, "system.container":container.id});
    return true;
}

export async function preparePhoenix(roll, workflow, ammo) {
    if (!await bind(ammo)) return false;
    roll.options.mmmPhoenixLit = !!isLit(ammo,workflow.token);
    let combatant = workflow.token?.combatant;
    if (combatant?.combat?.started) roll.options.mmmPhoenixTurn = {
        combat:combatant.combat.id,round:combatant.combat.round,turn:combatant.combat.turn,shooter:combatant.id
    };
}

async function ignite({workflow}) {
    let item = workflow.actor.items.get(workflow.item.id);
    if (!item || workflow.aborted || workflow.activity.id !== "ignitePhoenix001" || item.system.quantity !== 1) return;
    await item.update({[flag+"lit"]:turnStamp(workflow.token)});
}

async function prepareIgnition({workflow}) {
    if (workflow.activity.id !== "ignitePhoenix001") return;
    if (workflow.item.system.quantity !== 1 || (workflow.token?.combatant?.combat?.started &&
        workflow.token.combatant.combat.combatant?.id !== workflow.token.combatant.id)) {
        ui.notifications.warn("Ignite one available Phoenix round on your turn."); return true;
    }
    let item = workflow.actor.items.get(workflow.item.id);
    if (!item || !await bind(item)) return true;
}

registerItemMacros({identifier:"mmmPhoenixIgnition",name:"Ignite Phoenix Ammunition",midi:{item:[
    {pass:"preItemRoll",priority:50,macro:prepareIgnition},{pass:"rollFinished",priority:50,macro:ignite}
]}});

Hooks.on("dnd5e.rollAttack", (rolls,{subject,ammoUpdate}) => {
    if (!ammoUpdate || !subject.item.isOwner || subject.item.inCompendium) return;
    let item = subject.actor?.items.get(ammoUpdate.id);
    if (!state(item) || rolls[0]?.options.ammunition !== item.id || item.system.quantity !== 1) return;
    ammoUpdate.destroy = false;
    let pending = rolls[0].options.mmmPhoenixTurn ?? {time:game.time.worldTime+6};
    debits.set(item,{lit:rolls[0].options.mmmPhoenixLit, pending,roll:rolls[0]});
});

Hooks.on("preUpdateItem", (item,changes,options) => {
    let current = state(item);
    if (!current) return;
    if (options?.diff === false && options.recursive === false && state(changes)) {
        for (let key of ["container","lit","pending"]) if (current[key] !== undefined) state(changes)[key] = current[key];
        if (current.container) changes.system.container = current.container;
        return;
    }
    let shot = debits.get(item);
    if (!shot || changes.system?.quantity !== 0) return;
    debits.delete(item);
    let next = ((changes.flags ??= {})[mod] ??= {}).phoenix ??= {};
    next["-=lit"] = null;
    if (shot.lit) {
        changes.system.quantity = 1;
        if (current.container) changes.system.container = current.container;
    } else next.pending = shot.pending;
});
Hooks.on("dnd5e.postRollAttack", (rolls,{subject}) => {
    let item = subject.actor?.items.get(rolls[0]?.options.ammunition);
    if (item && debits.get(item)?.roll === rolls[0]) debits.delete(item);
});

function resolveReturn(item) {
    let pending = state(item)?.pending;
    if (!pending || returning.has(item) || !item.isOwner || (game.users.activeGM ? !game.users.activeGM.isSelf :
        chrisPremades.utils.socketUtils.firstOwner(item.actor,true) !== game.user.id)) return;
    let combat = pending.combat && game.combats.get(pending.combat);
    if (combat?.started) {
        let index = combat.turns.findIndex(c => c.id === pending.shooter);
        if (index >= 0) {
            let dueRound = pending.round + Number(index <= pending.turn);
            if (combat.round < dueRound || (combat.round === dueRound && combat.turn < index)) return;
        }
    } else if (!pending.combat && game.time.worldTime < pending.time) return;
    let update = {[flag+"-=pending"]:null, "system.quantity":Math.max(1,item.system.quantity)};
    let container = state(item).container;
    if (container && item.actor.items.has(container)) update["system.container"] = container;
    returning.add(item);
    return item.update(update).finally(() => returning.delete(item));
}

function recover() {
    if (game.users.activeGM && !game.users.activeGM.isSelf) return;
    let actors = new Set(game.actors?.contents ?? []);
    for (let scene of game.scenes?.contents ?? []) for (let token of scene.tokens)
        if (!token.actorLink && token.actor) actors.add(token.actor);
    for (let actor of actors) for (let item of actor.items) if (state(item)?.pending) resolveReturn(item);
}
for (let event of ["updateCombat","deleteCombat","updateWorldTime","ready"]) Hooks.on(event,recover);

export function checkPhoenixRange({workflow, macroItem: item}) {
    if (!workflow.activity?.attack || workflow.aborted || workflow.ammunition?.uuid !== item.uuid || !workflow.attackRoll?.options.mmmPhoenixLit) return;
    let units = String(canvas.scene.grid.units || "ft").toLowerCase();
    let limit = dnd5e.utils.convertLength(30,"ft",({feet:"ft",foot:"ft",meters:"m",metres:"m"})[units] ?? units);
    let allowed = [...workflow.targets].filter(t => {
        let distance = chrisPremades.utils.tokenUtils.getDistance(workflow.token,t,{wallsBlock:false});
        return distance >= 0 && distance <= limit;
    });
    if (allowed.length === workflow.targets.size) return;
    workflow.targets = new Set(allowed);
    if (!allowed.length) { workflow.aborted = true; ui.notifications.info("The ignited Phoenix round turned to ash before reaching its target."); }
}

Hooks.on("dnd5e.preRollDamage", config => {
    let workflow = config.workflow, ammo = workflow?.ammunition;
    if (!state(ammo) || !workflow.activity?.attack || config.subject?.uuid !== workflow.activity.uuid) return;
    let base = config.rolls.find(roll => roll.base);
    if (!base) return;
    let replaced = ammo.system.type.subtype === "slingBullet" ? "bludgeoning" : "piercing";
    if (base.options.type === replaced) base.options.type = "fire";
    base.options.types = (base.options.types ?? []).map(type => type === replaced ? "fire" : type);
    if (!workflow.attackRoll?.options.mmmPhoenixLit || !(workflow.hitTargets?.size || workflow.hitTargetsEC?.size)) return;
    let activity = ammo.system.activities.get(state(ammo).damage);
    if (activity && !config.rolls.some(r => r.options.mmmPhoenixBonus)) {
        let [bonus] = activity.getDamageConfig({isCritical:config.isCritical}).rolls;
        bonus.options.mmmPhoenixBonus = true;
        config.rolls.push(bonus);
    }
});
