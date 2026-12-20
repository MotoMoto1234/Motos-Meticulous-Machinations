import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";
import {requireRecipient} from "../../lib/utilities/recipient.mjs?mmm=c2c558221e75cd487e16";

let mod = "motos-meticulous-machinations";
let damaged = new WeakSet();
let turnKey = () => game.combat?.started && [game.combat.id, game.combat.round, game.combat.turn].join("/");
let incapacitated = actor => ["incapacitated", "unconscious", "paralyzed", "petrified", "stunned", "dead"].some(status => actor.statuses.has(status));

async function enter({trigger}) {
    let effect = trigger.entity, actor = effect.parent;
    if (actor.documentName !== "Actor") return;
    if (incapacitated(actor)) { await chrisPremades.utils.genericUtils.remove(effect); return; }
    if (actor.concentration.effects.size) await actor.endConcentration();
    let data = foundry.utils.deepClone(effect.flags[mod].extendRage);
    data.flags[mod] = {extendsRage: effect.uuid};
    await chrisPremades.utils.itemUtils.createItems(actor, [data], {parentEntity: effect});
}
async function stopIfIncapacitated({trigger}) {
    let effect = trigger.entity;
    if (incapacitated(effect.parent)) await chrisPremades.utils.genericUtils.remove(effect);
}
function restrict({workflow}) {
    if (workflow.item.type !== "spell") return;
    ui.notifications.warn("You cannot cast a spell during this rage."); return true;
}
async function strike({workflow}) {
    if (workflow.aborted || !workflow.activity.hasAttack || workflow.activity.ability !== "str" ||
        workflow.activity.attack.type.classification === "spell" || !workflow.damageRolls?.length || damaged.has(workflow)) return;
    damaged.add(workflow);
    await chrisPremades.utils.workflowUtils.bonusDamage(workflow, "2", {ignoreCrit: true, damageType: workflow.damageRolls[0].options.type});
}
async function maintain({workflow, trigger}) {
    if (workflow.aborted || game.combat?.combatant?.actor?.uuid !== workflow.actor.uuid) return;
    let extended = workflow.item.flags[mod]?.extendsRage === trigger.entity.uuid;
    let hostile = [...workflow.targets].some(target => target.document.disposition !== workflow.token.document.disposition);
    if (!extended && !(hostile && (workflow.attackRoll || workflow.activity.hasSave))) return;
    await chrisPremades.utils.genericUtils.update(trigger.entity, {["flags." + mod + ".rageTurn"]: turnKey()});
}
async function backlash({trigger}) {
    let effect = trigger.entity, key = [game.combat.id, game.combat.previous.round, game.combat.previous.turn].join("/");
    if (effect.flags[mod].rageTurn === key || effect.flags[mod].backlashTurn === key) return;
    await chrisPremades.utils.genericUtils.update(effect, {["flags." + mod + ".backlashTurn"]: key});
    let roll = await new Roll("1d4").evaluate();
    await roll.toMessage({speaker: ChatMessage.getSpeaker({actor: effect.parent}), flavor: "Essence of Rage · psychic damage"});
    await chrisPremades.utils.workflowUtils.applyDamage([trigger.token], roll.total, "psychic");
}

registerItemMacros({identifier: "mmmRareEssenceRage", name: "Essence of Rage", midi: {item: [{pass: "preItemRoll", priority: 30, macro: requireRecipient}]}});
registerItemMacros({identifier: "mmmEssenceRageEffect", name: "Essence of Rage",
    effect: [{pass: "created", priority: 50, macro: enter}, {pass: "actorCreated", priority: 50, macro: stopIfIncapacitated}],
    midi: {actor: [{pass: "preItemRoll", priority: 10, macro: restrict}, {pass: "damageRollComplete", priority: 20, macro: strike}, {pass: "rollFinished", priority: 50, macro: maintain}]},
    combat: [{pass: "turnEnd", priority: 50, macro: backlash}]});
