import {buttons, promptSession} from "../../prompts.mjs";
import {failed} from "../../uncommon-consumables.mjs";

async function extendedBenefitsCannon(w, p) {
    let {name} = p;
    if (name === "Rolling Cannonball") {
        for (let t of failed(w))
            if (!["huge", "grg"].includes(t.actor.system.traits.size))
                await t.actor.toggleStatusEffect("prone", {active: true});
    }
}

export {extendedBenefitsCannon};

export let cannonActivities = {rollFinished: extendedBenefitsCannon};

let readyToDebit = new WeakMap();
let isBag = item => item?.flags?.["motos-meticulous-machinations"]?.uncommon?.special === "cannon";

export function registerCannonballPicker() {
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
}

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
export async function commitExpansion(workflow, ammo) {
    if (workflow.aborted || workflow.ammunition?.uuid !== ammo.uuid || !workflow.attackRoll?.options.mmmExpandCannonball ||
        expandedShots.has(workflow)) return;
    expandedShots.add(workflow);
    if (workflow.token?.combatant?.combat?.started) await chrisPremades.utils.actorUtils.setBonusActionUsed(workflow.actor);
}
