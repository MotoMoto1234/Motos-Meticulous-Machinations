import {distanceInFeet, rangeInFeet} from "../../../lib/utilities/distance.mjs?mmm=4f20b322f76d35425579";
import {hasEagleVision} from "../eagles-vision.mjs?mmm=4f20b322f76d35425579";
import {buttons, promptSession} from "../../../lib/utilities/prompts.mjs?mmm=4f20b322f76d35425579";

export async function prepareTorpedo(roll, w, ammo) {
    let answer = await buttons(promptSession(w.actor), ammo.name, "Where is this shot being fired?", [
        ["Underwater", "water"],
        ["In air", "air"]
    ]);
    if (!answer) return false;
    if (answer === "water") return;
    let range = w.activity.range;
    let distances = [...w.targets].map(target => distanceInFeet(chrisPremades.utils.tokenUtils.getDistance(w.token, target), w.token.document.parent));
    if (distances.some(distance => !(distance >= 0))) return false;
    let distance = Math.max(0, ...distances);
    if (distance > rangeInFeet(range, 0, true) / 2) {
        ui.notifications.warn("Target exceeds the torpedo ammunition’s halved range.");
        return false;
    }
    if (distance > rangeInFeet(range, 0) / 2) {
        w.longRangeAttack = true;
        if (!hasEagleVision(w.actor)) {
            let tracker = w.attackRollModifierTracker;
            tracker.disadvantage.add("range", "Torpedo ammunition at long range in air");
            let modes = CONFIG.Dice.D20Roll.ADV_MODE;
            roll.options.advantageMode = (tracker.hasAdvantage || roll.options.advantageMode === modes.ADVANTAGE) ? modes.NORMAL : modes.DISADVANTAGE;
            roll.configureModifiers();
        }
    }
}
