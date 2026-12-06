function sharedWrapper(target, type, order) {
    let handlers = new Map();
    let dispatch;
    return (feature, handler) => {
        if (!order.includes(feature)) throw new Error("Unknown MMM wrapper feature: " + feature);
        if (!dispatch) {
            libWrapper.register("motos-meticulous-machinations", target, function (wrapped, ...args) {
                return dispatch.call(this, wrapped, ...args);
            }, type);
        }
        handlers.set(feature, handler);
        dispatch = order.filter(key => handlers.has(key)).map(key => handlers.get(key)).reduceRight((next, current) =>
            function (wrapped, ...args) {
                return current.call(this, next.bind(this, wrapped), ...args);
            });
    };
}

export let registerD20Wrapper = sharedWrapper("CONFIG.Dice.D20Roll.buildEvaluate", "WRAPPER",
    ["selectedAmmo", "luck", "chameleon", "luckyFoot", "jinxedRum"]);
export let registerPostAttackWrapper = sharedWrapper("MidiQOL.Workflow.prototype.postAttackRollState", "MIXED",
    ["healingAmmunition", "fanfare"]);
