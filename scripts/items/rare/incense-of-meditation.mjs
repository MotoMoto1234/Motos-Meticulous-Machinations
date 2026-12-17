import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";

let name = "Incense of Meditation";
let lit = new WeakSet();

function qualifies(workflow) {
    if (workflow?.aborted || workflow?.item?.type !== "spell" || workflow.spellLevel !== 1) return false;
    let source = workflow.item.system.sourceClass;
    return !!source && ["cleric", "paladin"].some(key => {
        let cls = workflow.actor.classes[key];
        return cls && (source === key || source === cls.id);
    });
}

function eligibleRoll(roll) {
    return !!roll?.dice?.length && !["temphp", "midi-none", "none"].includes(roll.options?.type);
}

Hooks.once("ready", function registerIncense() {
    CONFIG.MachinationsIncense = {applies: (workflow, roll) => qualifies(workflow) && eligibleRoll(roll)};
});

Hooks.on("preCreateActiveEffect", function preserveIncenseStartTime(effect) {
    if (game.time.worldTime !== 0 || effect.parent?.documentName !== "Actor" || effect.duration.startTime) return;
    if (!effect.flags["chris-premades"]?.macros?.midi?.actor?.includes("mmmRareMeditationDice")) return;
    // Foundry V13 treats zero as an unset start time on every duration check.
    effect.updateSource({"duration.startTime": Number.EPSILON});
});

async function additionalDice({workflow}) {
    let primary = workflow.damageRolls ?? [];
    let other = workflow.otherDamageRolls ?? [];
    if ((primary.length < 2 && !other.length) || !qualifies(workflow)) return;
    let maximize = roll => eligibleRoll(roll) ? roll.reroll({maximize: true}) : roll;
    if (primary.slice(1).some(eligibleRoll)) {
        await workflow.setDamageRolls([primary[0], ...await Promise.all(primary.slice(1).map(maximize))]);
    }
    if (workflow.otherActivity?.item?.id === workflow.item.id && other.some(eligibleRoll)) {
        await workflow.setOtherDamageRolls(await Promise.all(other.map(maximize)));
    }
}

async function light({workflow}) {
    let {token, item} = workflow;
    if (workflow.aborted || lit.has(workflow) || !token || !globalThis.Sequence ||
        !chrisPremades.utils.itemUtils.getConfig(item, "playAnimation")) return;
    lit.add(workflow);
    let size = Math.min(token.w, token.h);
    let sequence = new Sequence();
    for (let i = 0; i < 7; i++) {
        let drift = Math.sin(i * 1.4);
        let duration = 1150 + i * 45;
        sequence.effect().atLocation({x: token.center.x + drift * size * 0.09, y: token.center.y + size * 0.25})
            .shape("circle", {radius: size * (0.11 + i * 0.009), fillColor: ["#fdf4dc", "#e1f7ff", "#f4edff"][i % 3], fillAlpha: 0.6, lineSize: 0})
            .filter("Blur", {strength: size * 0.065}).delay(i * 115).duration(duration).fadeIn(240).fadeOut(750)
            .animateProperty("spriteContainer", "position.y", {from: 0, to: -size * 1.15, duration})
            .animateProperty("spriteContainer", "position.x", {from: 0, to: drift * size * 0.3, duration})
            .animateProperty("spriteContainer", "scale.x", {from: 0.5, to: 2.2, duration})
            .animateProperty("spriteContainer", "scale.y", {from: 0.5, to: 1.6, duration});
    }
    await sequence.wait(1).play();
}

registerItemMacros({identifier: "mmmRareIncenseOfMeditation", name,
    midi: {item: [{pass: "rollFinished", priority: 50, macro: light}]}});
registerItemMacros({identifier: "mmmRareMeditationDice", name,
    midi: {actor: [{pass: "damageRollComplete", priority: 50, macro: additionalDice}]}});
