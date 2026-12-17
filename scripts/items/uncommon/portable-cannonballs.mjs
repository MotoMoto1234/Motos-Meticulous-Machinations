import {buttons, promptSession} from "../../lib/utilities/prompts.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {failed} from "../../lib/utilities/activity.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";

let rollingTargets = new WeakMap();

function prepareRolling({workflow}) {
    if (workflow.aborted || !workflow.actor.items.has(workflow.item.id)) return true;
    let target = workflow.targets.size === 1 ? workflow.targets.first()?.actor : undefined;
    let affects = workflow.activity.target.affects;
    if (!target && affects?.count === "1" && affects.type === "creature") {
        ui.notifications.warn("Target one creature before using this item.");
        return true;
    }
    rollingTargets.set(workflow, target);
}

async function finishRolling({workflow}) {
    if (!rollingTargets.has(workflow)) return;
    let target = rollingTargets.get(workflow);
    rollingTargets.delete(workflow);
    if (workflow.aborted || (target && target !== workflow.actor && ![...workflow.targets].some(t => t.actor?.uuid === target.uuid))) return;
    for (let token of failed(workflow)) {
        if (!["huge", "grg"].includes(token.actor.system.traits.size)) await token.actor.toggleStatusEffect("prone", {active: true});
    }
}

registerItemMacros({
    identifier: "mmmPortableCannonballs", name: "Portable Cannonballs",
    midi: {item: [
        {pass: "preItemRoll", activities: ["rollingCannonball"], priority: 50, macro: prepareRolling},
        {pass: "rollFinished", activities: ["rollingCannonball"], priority: 50, macro: finishRolling}
    ]}
});

let readyToDebit = new WeakMap();
let isBag = item => item?.flags?.["motos-meticulous-machinations"]?.uncommon?.special === "cannon";

Hooks.once("ready", function registerCannonballPicker() {
    libWrapper.register("motos-meticulous-machinations", "CONFIG.Item.dataModels.weapon.prototype.ammunitionOptions", function (wrapped) {
        let options = wrapped();
        if (!this.parent.actor || !this.properties.has("amm")) return options;
        let type = this.ammunition?.type;
        let choices = options.filter(o => !isBag(o.item));
        if (type && !["slingBullet", "firearmBullet"].includes(type)) return choices;
        for (let item of this.parent.actor.itemTypes.consumable.filter(isBag)) {
            let count = item.system.quantity * Number(item.system.uses.max) - item.system.uses.spent;
            choices.push({item, value: item.id, label: item.name + " (" + count + ")", disabled: count <= 0});
        }
        return choices;
    }, "WRAPPER");
});

export async function prepareCannonball(roll, workflow, ammo) {
    let available = () => ammo.system.quantity > 0 && ammo.system.uses.spent < Number(ammo.system.uses.max);
    if (!available()) return false;
    let combat = workflow.token?.combatant?.combat;
    let canExpand = () => !combat?.started || (combat.combatant?.tokenId === workflow.token.id &&
        !chrisPremades.utils.actorUtils.hasUsedBonusAction(workflow.actor));
    if (!canExpand()) return;
    let choice = await buttons(promptSession(workflow.actor, available), ammo.name,
        "Use your bonus action to expand this ball in flight?", [["Ordinary shot", "ordinary"], ["Expand", "expand"], ["Cancel shot", "cancel"]]);
    if (!available() || !["ordinary", "expand"].includes(choice)) return false;
    if (choice === "expand" && !canExpand()) return false;
    roll.options.mmmExpandCannonball = choice === "expand";
}

Hooks.on("dnd5e.rollAttack", (rolls, {subject, ammoUpdate}) => {
    if (!ammoUpdate || !subject.item.isOwner || subject.item.inCompendium) return;
    let bag = subject.actor.items.get(ammoUpdate.id);
    if (!isBag(bag) || rolls[0]?.options.ammunition !== bag.id) return;
    ammoUpdate.destroy = false;
    readyToDebit.set(bag, rolls[0]);
});

Hooks.on("preUpdateItem", (bag, changes) => {
    if (!readyToDebit.has(bag) || changes.system?.quantity !== bag.system.quantity - 1) return;
    readyToDebit.delete(bag);
    let spent = bag.system.uses.spent + 1;
    if (spent < Number(bag.system.uses.max)) changes.system.quantity = bag.system.quantity;
    changes.system.uses ??= {};
    changes.system.uses.spent = spent < Number(bag.system.uses.max) ? spent : 0;
});

Hooks.on("dnd5e.postRollAttack", (rolls, {subject}) => {
    let bag = subject.actor?.items.get(rolls[0]?.options.ammunition);
    if (bag && readyToDebit.get(bag) === rolls[0]) readyToDebit.delete(bag);
});

Hooks.on("dnd5e.preRollDamage", config => {
    let workflow = config.workflow;
    if (!workflow?.attackRoll?.options.mmmExpandCannonball || config.subject?.uuid !== workflow.activity?.uuid || !isBag(workflow.ammunition) ||
        !(workflow.hitTargets?.size || workflow.hitTargetsEC?.size)) return;
    let id = workflow.ammunition.flags["chris-premades"].activityIdentifiers.expandCannonball;
    let activity = workflow.ammunition.system.activities.get(id);
    if (activity) config.rolls = activity.getDamageConfig({isCritical: config.isCritical}).rolls;
});

let expandedShots = new WeakSet();
export async function commitExpansion({workflow, macroItem: ammo}) {
    if (workflow.aborted || workflow.ammunition?.uuid !== ammo.uuid || !workflow.attackRoll?.options.mmmExpandCannonball ||
        expandedShots.has(workflow)) return;
    expandedShots.add(workflow);
    if (workflow.token?.combatant?.combat?.started) await chrisPremades.utils.actorUtils.setBonusActionUsed(workflow.actor);
}
