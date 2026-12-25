import {registerItemMacros} from "../items/shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {registerMedkitRule} from "../lib/utilities/medkit.mjs?mmm=4f20b322f76d35425579";
import {animationSource} from "../lib/utilities/local-media.mjs?mmm=4f20b322f76d35425579";
import {claim} from "../lib/utilities/effect.mjs?mmm=4f20b322f76d35425579";

registerMedkitRule("massiveGargantuanMimicAnchorSmash", [], (item, changes) => {
    let old = item.flags["chris-premades"].config ?? {};
    let next = changes.flags["chris-premades"];
    for (let {value} of next.customConfig) next.config[value] = old[value] ?? next.config[value];
});

function drawAnchor(effect, distance, size) {
    let edge = 0x101d2d;
    let steel = 0x67829b;
    let light = 0xc9e4ec;
    let eye = distance - size * 0.76;
    let links = Math.clamp(Math.ceil(eye / (size * 0.13)), 1, 32);
    let step = eye / links;
    for (let i = 0; i < links; i++) {
        let link = {offset: {x: (i + 0.5) * step, y: 0}, width: step * 0.66, height: step * (i % 2 ? 0.14 : 0.32)};
        effect.shape("ellipse", {...link, lineColor: edge, lineSize: step * 0.31, fillColor: edge})
            .shape("ellipse", {...link, lineColor: light, lineSize: step * 0.13, fillColor: edge});
    }
    function plate(points, fillColor, lineSize = 0.018) {
        effect.shape("polygon", {
            points: points.map(([x, y]) => [distance + x * size, y * size]),
            fillColor, fillAlpha: 1, lineColor: edge, lineSize: size * lineSize
        });
    }
    for (let sign of [-1, 1]) {
        let arm = [[0, 0], [-0.06, 0.2], [-0.18, 0.33], [-0.24, 0.25], [-0.33, 0.47],
            [-0.06, 0.46], [-0.11, 0.4], [0.06, 0.24], [0.16, 0]];
        plate(arm.map(([x, y]) => [x, y * sign]), sign < 0 ? steel : 0x42566c);
        plate([[-0.3, 0.45 * sign], [-0.24, 0.29 * sign], [-0.19, 0.36 * sign]], light, 0);
    }
    plate([[-0.71, -0.05], [0.05, -0.075], [0.17, 0], [0.05, 0.075], [-0.71, 0.05]], steel);
    plate([[-0.69, -0.035], [0.04, -0.055], [0.12, 0], [-0.69, -0.01]], light, 0);
    plate([[-0.6, -0.27], [-0.52, -0.27], [-0.52, 0.27], [-0.6, 0.27]], 0xc98c48);
    effect.shape("circle", {offset: {x: eye, y: 0}, radius: size * 0.079,
        lineColor: edge, lineSize: size * 0.019, fillColor: steel, fillAlpha: 1})
        .shape("circle", {offset: {x: eye, y: 0}, radius: size * 0.037, fillColor: edge, fillAlpha: 1});
}

async function swing({workflow}) {
    let {token, targets, item, chatCard} = workflow;
    if (workflow.aborted || !workflow.attackRoll || targets.size !== 1 || !globalThis.Sequence ||
        item.flags.autoanimations?.isEnabled || chatCard?.blind || chatCard?.whisper?.length) return;
    let [target] = targets;
    if (!token || token === target || token.document.hidden || target.document.hidden ||
        token.destroyed || target.destroyed || !claim(workflow, "mmmAnchorSmash")) return;
    try {
        let setting = key => chrisPremades.utils.itemUtils.getConfig(item, key);
        let opacity = Math.clamp(Number(setting("opacity")) / 100, 0, 1);
        if (!opacity || !setting("playAnimation")) return;
        let time = Math.clamp(Number(setting("swingTime")) || 500, 200, 1500);
        let size = canvas.grid.size * Math.clamp(Number(setting("anchorSize")) || 1.5, 0.5, 3);
        let known = !workflow.whisperAttackCard && MidiQOL.configSettings().autoCheckHit !== "none";
        let hit = known && (workflow.hitTargets.has(target) || workflow.hitTargetsEC?.has(target));
        let miss = known && !hit;
        let start = token.center;
        let end = target.center;
        let distance = Math.hypot(end.x - start.x, end.y - start.y);
        if (miss) distance -= Math.max(target.w, target.h) / 2 + size * 0.25;
        if (distance <= 0) return;
        let sequence = new Sequence({softFail: true});
        let effect = sequence.effect().atLocation({x: start.x, y: start.y}).rotateTowards({x: end.x, y: end.y})
            .anchor({x: 0.5, y: 0.5}).duration(time + 320).opacity(opacity).fadeIn(80).fadeOut(180)
            .rotateIn(-85, time, {ease: "easeInQuad"}).rotateOut(miss ? 65 : 12, 320, {ease: "easeOutQuad"});
        drawAnchor(effect, distance, Math.min(size, distance));
        let impact = hit && animationSource(setting("impactAnimation"));
        if (impact) sequence.wait(time).effect().file(impact).atLocation(target).size(size * 1.6).opacity(opacity);
        await sequence.play();
    } catch (error) {
        console.warn("Anchor Smash animation unavailable", error);
    }
}

registerItemMacros({
    identifier: "mmmAnchorSmash", name: "Anchor Smash", version: "1.0",
    midi: {item: [{pass: "attackRollComplete", activities: ["attack"], priority: 50,
        macro: args => { void swing(args); }}]}
});
