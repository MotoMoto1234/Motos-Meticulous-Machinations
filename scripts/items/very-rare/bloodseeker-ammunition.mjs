export function prepareBloodseeker(roll, workflow, ammo) {
    if (workflow.activity?.actionType !== "rwak" || !workflow.targets?.size || ammo.system.type.value !== "ammo" ||
        !(ammo.system.quantity > 0) || ammo.id !== roll.options.ammunition) return;
    let condition = ammo.flags["midi-qol"]?.advantage?.attack?.rwak;
    let tracker = workflow.attackRollModifierTracker;
    if (!condition || !tracker || tracker.advantage.isSuppressed || tracker.disadvantage.hasOverride) return;
    for (let target of workflow.targets) {
        let actor = target.actor;
        if (!actor?.system.attributes?.hp || actor.type === "vehicle" || chrisPremades.utils.actorUtils.typeOrRace(actor) === "object") return;
        let context = MidiQOL.createConditionData({target});
        if (!MidiQOL.evalCondition(condition, context)) return;
    }
    tracker.advantage.add("machinations.bloodseeker", ammo.name);
    let modes = CONFIG.Dice.D20Roll.ADV_MODE;
    let opposed = roll.options.advantageMode === modes.DISADVANTAGE ||
        (roll.options.advantageMode === modes.NORMAL && (tracker.hasDisadvantage || roll.options.disadvantage));
    roll.options.advantage = true;
    roll.options.advantageMode = opposed ? modes.NORMAL : modes.ADVANTAGE;
    roll.configureModifiers();
}
