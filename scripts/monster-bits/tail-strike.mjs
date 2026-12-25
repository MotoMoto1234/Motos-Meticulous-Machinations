import {registerItemMacros} from "../items/shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {registerMedkitRule} from "../lib/utilities/medkit.mjs?mmm=4f20b322f76d35425579";
import {animationSource} from "../lib/utilities/local-media.mjs?mmm=4f20b322f76d35425579";
import {claim} from "../lib/utilities/effect.mjs?mmm=4f20b322f76d35425579";

registerMedkitRule("tailStrike", [], (item, changes) => {
    let previous = item.flags["chris-premades"].config ?? {};
    let next = changes.flags["chris-premades"];
    for (let {value} of next.customConfig) next.config[value] = previous[value] ?? next.config[value];
});

function drawTail(effect, length, width) {
    let edge = 0x231929;
    let bone = 0xe6d1a1;
    let curve = t => Math.sin(t * Math.PI) * width * 0.36;
    function plate(points, fillColor, lineSize = 0.018) {
        effect.shape("polygon", {points, fillColor, fillAlpha: 1, lineColor: edge, lineSize: width * lineSize});
    }
    let shaft = length - width * 0.38;
    let segments = Math.clamp(Math.ceil(shaft / (width * 0.32)), 4, 24);
    for (let i = 0; i < segments; i++) {
        let t = i / segments;
        let x = shaft * t;
        let end = x + shaft / segments;
        let y = curve(t);
        let next = curve((i + 1) / segments);
        let radius = width * (0.34 - t * 0.21);
        let point = end + 0.09 * width;
        plate([[x, y - radius], [end, next - radius], [point, next],
            [end, next + radius], [x, y + radius]], i % 2 ? 0x554153 : 0x685067);
        plate([[x, y - radius * 0.6], [point, next], [x, y + radius * 0.25]],
            i % 3 ? 0x987d71 : bone, 0.01);
    }
    let tip = (points, color) => plate(points.map(([x, y]) => [length + x * width, y * width]), color);
    for (let side of [-1, 1]) {
        tip([[-0.35, 0], [-0.21, side * 0.52], [-0.08, 0]], bone);
        tip([[-0.04, 0], [0.21, side * 0.42], [0.15, 0]], bone);
    }
    tip([[-0.45, 0], [-0.22, -0.24], [0.08, -0.21], [0.32, 0], [0.08, 0.21], [-0.22, 0.24]], 0x754856);
    tip([[-0.36, 0], [-0.16, -0.16], [0.06, -0.13], [0.25, 0], [-0.12, 0.06]], bone);
}

async function slam({workflow}) {
    let {token, targets, item, chatCard} = workflow;
    if (workflow.aborted || !workflow.attackRoll || targets.size !== 1 || !globalThis.Sequence ||
        item.flags.autoanimations?.isEnabled || chatCard?.blind || chatCard?.whisper?.length) return;
    let [target] = targets;
    if (!token || token === target || token.document.hidden || target.document.hidden ||
        token.destroyed || target.destroyed || !claim(workflow, "mmmTailStrike")) return;
    try {
        let setting = key => chrisPremades.utils.itemUtils.getConfig(item, key);
        let opacity = Math.clamp(Number(setting("opacity")) / 100, 0, 1);
        if (!opacity || !setting("playAnimation")) return;
        let time = Math.clamp(Number(setting("slamTime")) || 380, 150, 1500);
        let size = canvas.grid.size * Math.clamp(Number(setting("tailWidth")) || 1, 0.5, 3);
        let from = token.center;
        let to = target.center;
        let length = Math.hypot(to.x - from.x, to.y - from.y);
        let known = !workflow.whisperAttackCard && MidiQOL.configSettings().autoCheckHit !== "none";
        let hit = known && (workflow.hitTargets.has(target) || workflow.hitTargetsEC?.has(target));
        if (known && !hit) length -= Math.max(target.w, target.h) / 2 + size * 0.35;
        if (length <= 0) return;
        let sequence = new Sequence({softFail: true});
        let tail = sequence.effect().atLocation({x: from.x, y: from.y}).rotateTowards({x: to.x, y: to.y})
            .anchor({x: 0.5, y: 0.5}).opacity(opacity).duration(time + 300).fadeIn(75).fadeOut(220)
            .rotateIn(-72, time, {ease: "easeInQuad"}).rotateOut(16, 230, {ease: "easeOutQuad"});
        drawTail(tail, length, Math.min(size, length * 0.66));
        if (hit && setting("playImpact")) {
            let file = animationSource(setting("impactAnimation"));
            let impact = sequence.wait(time).effect().atLocation(target).opacity(opacity);
            if (file) impact.file(file).size(size * 2);
            else impact.duration(440).fadeOut(340)
                .shape("circle", {radius: size, fillAlpha: 0, lineColor: 0xcda884, lineSize: size * 0.045})
                .scaleIn(0.1, 400, {ease: "easeOutQuad"});
        }
        await sequence.play();
    } catch (error) {
        console.warn("Tail Strike animation unavailable", error);
    }
}

registerItemMacros({
    identifier: "mmmTailStrike", name: "Tail Strike", version: "1.0",
    midi: {item: [{pass: "attackRollComplete", activities: ["attack"], priority: 50,
        macro: args => { void slam(args); }}]}
});
