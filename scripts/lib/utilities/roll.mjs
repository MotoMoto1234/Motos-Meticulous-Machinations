import {moduleId} from "./item.mjs?mmm=24370fded662eafe645f";

let handlers = {
    selectedAmmo: null,
    harpyFeather: null,
    phoenixTalisman: null,
    luck: null,
    chameleon: null,
    luckyFoot: null,
    jinxedRum: null,
    starryVoid: null
};
let evaluate;

export function registerD20Wrapper(feature, handler) {
    if (!Object.hasOwn(handlers, feature)) throw new Error("Unknown MMM d20 feature: " + feature);
    if (!evaluate) {
        libWrapper.register(moduleId, "CONFIG.Dice.D20Roll.buildEvaluate", function (wrapped, ...args) {
            return evaluate.call(this, wrapped, ...args);
        }, "WRAPPER");
    }
    handlers[feature] = handler;
    evaluate = Object.values(handlers).filter(Boolean).reduceRight((next, current) =>
        function (wrapped, ...args) {
            return current.call(this, next.bind(this, wrapped), ...args);
        });
}

export function registerSkillAdvantage(skill, marker) {
    Hooks.on("dnd5e.postSkillRollConfiguration", (rolls, config) => {
        if (config.skill !== skill) return;
        let effect = config.subject.effects.find(entry => entry.active && entry.flags[moduleId]?.[marker]);
        let flag = effect?.changes.find(change => change.key === "flags.midi-qol.advantage.skill." + skill);
        if (!flag) return;
        for (let roll of rolls) {
            if (!roll.validD20Roll || roll.hasAdvantage) continue;
            let context = MidiQOL.createConditionData({actor: config.subject});
            context.mmmSkillAbility = roll.data.abilityId ?? config.ability;
            if (!MidiQOL.evalCondition(flag.value, context)) continue;
            let modes = CONFIG.Dice.D20Roll.ADV_MODE;
            let opposed = roll.hasDisadvantage || roll.options.disadvantage || config.disadvantage;
            roll.options.advantage = true;
            roll.options.advantageMode = opposed ? modes.NORMAL : modes.ADVANTAGE;
            roll.configureModifiers();
        }
    });
}
