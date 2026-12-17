import {registerMassHealing} from "./mass-healing-word.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {convertDistance, withinFeet} from "../lib/utilities/distance.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {canSeePoint} from "../lib/utilities/token.mjs?mmm=fcf2b8787cae4e4d8ac9";

async function placeSphere(activity, caster, scene, range) {
    let {size, units} = activity.target.template;
    let distance = convertDistance(Number(size), units, scene.grid.units);
    let AbilityTemplate = game.system.canvas.AbilityTemplate;
    let [preview] = AbilityTemplate.fromActivity(activity, {distance});
    let template;
    try {
        [template] = await preview.drawPreview();
    } catch (error) {
        if (error != null) throw error;
        return;
    }
    if (!template) return;
    let removed = false;
    let measured;
    return {
        valid() {
            if (template.parent !== scene || (!removed && scene.templates.get(template.id) !== template)) return false;
            let center = {x: template.x, y: template.y};
            return withinFeet(scene.grid.measurePath([caster.center, center]).distance, range, scene) && canSeePoint(caster, center);
        },
        members() {
            if (!removed) measured = {document: template, shape: template.object?.shape ?? AbilityTemplate.getCircleShape(template.distance)};
            let previous = game.modules.get("levelsvolumetrictemplates")?.active ? [...game.user.targets].map(target => target.id) : null;
            try {
                return new Set(MidiQOL.computeTargetsFromTemplates([measured], caster, false, "ally", "wallsBlock"));
            } finally {
                if (previous) canvas.tokens.setTargets(previous);
            }
        },
        async remove() {
            if (scene.templates.get(template.id) === template) await template.delete();
            removed = true;
        }
    };
}

registerMassHealing("mmmMassCureWounds", "Mass Cure Wounds", placeSphere);
