import {prepareConsumableTrigger, resolveConsumableTrigger} from "../shared/consumable-activity.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

export function registerEagleVision(mod, marker) {
    libWrapper.register(
        mod,
        "MidiQOL.Workflow.prototype.checkAttackAdvantage",
        async function (wrapped, ...args) {
            let range = this.longRangeAttack;
            if (range && marker(this.actor, "eagle") && this.activity.actionType === "rwak")
                this.longRangeAttack = false;
            try {
                return await wrapped(...args);
            } finally {
                this.longRangeAttack = range;
            }
        },
        "WRAPPER"
    );
}

registerItemMacros({
    identifier: "mmmCommonEaglesVision",
    name: "Eagle's Vision",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareConsumableTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveConsumableTrigger}
        ]
    }
});
