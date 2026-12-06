import {buttons, promptSession} from "../../../prompts.mjs";

export async function prepareTorpedo(roll, w, ammo) {
    let answer = await buttons(promptSession(w.actor), ammo.name, "Where is this shot being fired?", [
        ["Underwater", "water"],
        ["In air", "air"]
    ]);
    if (!answer) return false;
    if (answer === "water") return;
    let range = w.activity.range;
    let distance = Math.max(
        0,
        ...[...w.targets].map((t) => chrisPremades.utils.tokenUtils.getDistance(w.token, t))
    );
    if (distance > (range.long || range.value) / 2) {
        ui.notifications.warn("Target exceeds the torpedo ammunition’s halved range.");
        return false;
    }
    if (distance > range.value / 2) {
        w.longRangeAttack = true;
        if (!w.actor.effects.some(e => !e.disabled && e.flags["motos-meticulous-machinations"]?.commonEffect?.kind === "eagle")) {
            let tracker = w.attackRollModifierTracker;
            tracker.disadvantage.add("range", "Torpedo ammunition at long range in air");
            let modes = CONFIG.Dice.D20Roll.ADV_MODE;
            roll.options.advantageMode = (tracker.hasAdvantage || roll.options.advantageMode === modes.ADVANTAGE) ? modes.NORMAL : modes.DISADVANTAGE;
            roll.configureModifiers();
        }
    }
}
