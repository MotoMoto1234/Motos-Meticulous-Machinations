import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";
import {checkIntake} from "../../lib/utilities/recipient.mjs?mmm=c2c558221e75cd487e16";
import {moduleId as mod} from "../../lib/utilities/item.mjs?mmm=c2c558221e75cd487e16";

export function hasEagleVision(actor) {
    return actor?.effects.some(effect => effect.active && effect.flags[mod]?.eagleVision);
}

function registerEagleVision() {
    libWrapper.register(
        mod,
        "MidiQOL.Workflow.prototype.checkAttackAdvantage",
        async function (wrapped, ...args) {
            let range = this.longRangeAttack;
            if (range && hasEagleVision(this.actor) && this.activity.actionType === "rwak")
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

Hooks.once("ready", registerEagleVision);

registerItemMacros({
    identifier: "mmmCommonEaglesVision",
    name: "Eagle's Vision",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: checkIntake}
    ]}
});
