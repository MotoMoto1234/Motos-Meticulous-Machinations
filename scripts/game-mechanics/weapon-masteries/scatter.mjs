let mastery;
let nearby = new WeakMap();

function prepareAttack(workflow) {
    nearby.delete(workflow);
    let weapon = workflow.item;
    if (workflow.aborted || weapon?.type !== "weapon" || !workflow.actor ||
        (weapon.system.mastery !== "scatter" && !weapon.system.masteryOptions?.some(option => option.value === "scatter")) ||
        !chrisPremades.utils.workflowUtils.isAttackType(workflow, "weaponAttack")) return;

    let check = workflow.checkAttackAdvantage;
    let ownCheck = Object.hasOwn(workflow, "checkAttackAdvantage");
    workflow.checkAttackAdvantage = async function (...args) {
        if (ownCheck) this.checkAttackAdvantage = check;
        else delete this.checkAttackAdvantage;
        let {disadvantage} = this.attackRollModifierTracker;
        let add = disadvantage.add;
        let ownAdd = Object.hasOwn(disadvantage, "add");
        let penalty;
        disadvantage.add = function (source, ...details) {
            if (source === "nearbyFoe") penalty = [source, ...details];
            else return add.call(this, source, ...details);
        };
        try {
            let result = await check.apply(this, args);
            if (penalty && mastery && !this.aborted) nearby.set(this, penalty);
            return result;
        } finally {
            if (ownAdd) disadvantage.add = add;
            else delete disadvantage.add;
        }
    };
}

function finalizeAttack(rolls, config) {
    let workflow = config.workflow;
    let penalty = nearby.get(workflow);
    if (!penalty) return;
    nearby.delete(workflow);
    let roll = rolls[0];
    if (workflow.aborted || !roll) return;
    let tracker = workflow.attackRollModifierTracker;
    let {advantage, disadvantage} = tracker;
    let options = roll.options;
    let selected = options.mastery ?? workflow.item.system.mastery;
    let automatic = !disadvantage.isSuppressed && !disadvantage.isAdded &&
        !advantage.hasOverride && !config.disadvantage && !options.disadvantage;
    let modes = CONFIG.Dice.D20Roll.ADV_MODE;
    let hasAdvantage = advantage.isActive || config.advantage || options.advantage;
    let improved = automatic && options.advantageMode === (hasAdvantage ? modes.ADVANTAGE : modes.NORMAL);
    if (selected === "scatter") {
        if (improved) options.mmmScatterUsed = true;
        return;
    }
    disadvantage.add(...penalty);
    if (!improved) return;
    options.advantageMode = hasAdvantage ? modes.NORMAL : modes.DISADVANTAGE;
    roll.configureModifiers();
}

export function configureScatter(enabled) {
    if (Boolean(mastery) === enabled) return;
    let masteries = CONFIG.DND5E.weaponMasteries;
    if (enabled) {
        mastery = {label: game.i18n.localize("MMM.WeaponMastery.scatter")};
        masteries.scatter ??= mastery;
        Hooks.on("midi-qol.preAttackRoll", prepareAttack);
        Hooks.on("dnd5e.postAttackRollConfiguration", finalizeAttack);
    } else {
        Hooks.off("midi-qol.preAttackRoll", prepareAttack);
        Hooks.off("dnd5e.postAttackRollConfiguration", finalizeAttack);
        if (masteries.scatter === mastery) delete masteries.scatter;
        mastery = undefined;
        nearby = new WeakMap();
    }
}
