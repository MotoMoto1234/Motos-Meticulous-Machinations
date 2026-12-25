import {registerItemMacros} from "../items/shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {registerMedkitRule} from "../lib/utilities/medkit.mjs?mmm=4f20b322f76d35425579";
import {animationSource} from "../lib/utilities/local-media.mjs?mmm=4f20b322f76d35425579";
import {claim} from "../lib/utilities/effect.mjs?mmm=4f20b322f76d35425579";

registerMedkitRule("massiveGargantuanMimicBroadside", [], (item, changes) => {
    let old = item.flags["chris-premades"].config ?? {};
    let next = changes.flags["chris-premades"];
    for (let {value} of next.customConfig) next.config[value] = old[value] ?? next.config[value];
});

async function volley({workflow}) {
    let {item, token, chatCard, targets} = workflow;
    if (workflow.aborted || !workflow.attackRoll || targets.size !== 1 || !globalThis.Sequence ||
        item.flags.autoanimations?.isEnabled || chatCard?.blind || chatCard?.whisper?.length) return;
    let [target] = targets;
    if (!token || token === target || token.document.hidden || target.document.hidden ||
        token.destroyed || target.destroyed || !claim(workflow, "mmmBroadside")) return;
    try {
        let setting = key => chrisPremades.utils.itemUtils.getConfig(item, key);
        if (!setting("playAnimation")) return;
        let file = animationSource(setting("projectileAnimation"));
        let opacity = Math.clamp(Number(setting("opacity")) / 100, 0, 1);
        if (!file || !opacity) return;
        let count = Math.clamp(Math.round(Number(setting("shots"))) || 1, 1, 10);
        let interval = Math.clamp(Number(setting("interval")) || 0, 0, 500);
        let {x, y} = token.center;
        let dx = target.center.x - x;
        let dy = target.center.y - y;
        if (!dx && !dy) return;
        let vertical = Math.abs(dx) * token.h > Math.abs(dy) * token.w;
        let missed = MidiQOL.configSettings().autoCheckHit !== "none" && !workflow.whisperAttackCard &&
            !workflow.hitTargets.has(target) && !workflow.hitTargetsEC?.has(target);
        let sequence = new Sequence({softFail: true});
        for (let i = 0; i < count; i++) {
            let offset = ((i + 0.5) / count - 0.5) * 0.9;
            let origin = {
                x: x + token.w * (vertical ? Math.sign(dx) * 0.45 : offset),
                y: y + token.h * (vertical ? offset : Math.sign(dy) * 0.45)
            };
            if (i && interval) sequence.wait(interval);
            sequence.effect().file(file).atLocation(origin).stretchTo(target).missed(missed).opacity(opacity);
        }
        await sequence.play();
    } catch (error) {
        console.warn("Broadside animation unavailable", error);
    }
}

registerItemMacros({
    identifier: "mmmBroadside", name: "Broadside", version: "1.0",
    midi: {item: [{pass: "attackRollComplete", activities: ["attack"], priority: 50,
        macro: args => { void volley(args); }}]}
});
