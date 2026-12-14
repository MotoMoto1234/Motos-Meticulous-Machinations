import {sceneFeet} from "../../../lib/utilities/distance.mjs?mmm=2fbf96c57a942fd1079a";
import {moduleId} from "../../../lib/utilities/item.mjs?mmm=2fbf96c57a942fd1079a";
import {mark, remove, update} from "../../../lib/utilities/effect.mjs?mmm=2fbf96c57a942fd1079a";

export async function placeZone(workflow, parent, kind) {
    let token = workflow.activity.target.affects.type === "creature" ? workflow.targets.first() : workflow.token;
    let point = workflow.commonBubblePoint ?? token?.center;
    if (!point || !canvas.scene) return;
    let bubbles = kind === "bubbles";
    let data = {
        t: bubbles ? "rect" : "circle",
        x: point.x,
        y: point.y,
        distance: sceneFeet(canvas.scene, bubbles ? 20 * Math.SQRT2 : 20),
        direction: bubbles ? 45 : 0,
        fillColor: bubbles ? "#dfa2d3" : "#bfc6ce",
        user: game.user.id,
        flags: {[moduleId]: {commonZone: parent.uuid}}
    };
    let [template] = await chrisPremades.utils.genericUtils.createEmbeddedDocuments(canvas.scene, "MeasuredTemplate", [data]) ?? [];
    if (!template) return;
    if (!parent.parent.effects.has(parent.id)) return remove(template);
    await update(parent, {["flags." + moduleId + ".commonEffect.template"]: template.uuid});
}

export async function removeZone({trigger}) {
    let uuid = mark(trigger.entity).template;
    if (!uuid) return;
    let template = await fromUuid(uuid);
    if (template?.flags[moduleId]?.commonZone === trigger.entity.uuid) await remove(template);
}
