import {buttons, promptSession} from "../../../lib/utilities/prompts.mjs?mmm=24370fded662eafe645f";
import {canSeePoint} from "../../../lib/utilities/token.mjs?mmm=24370fded662eafe645f";

let mod = "motos-meticulous-machinations";
let placements = new WeakMap();
let spending = new Set();

export async function chooseDragonShot(roll, workflow, ammo) {
    let choice = await buttons(promptSession(workflow.actor), ammo.name, "How are you firing this round?",
        [["Fire at a point", "burst"], ["Ordinary weapon attack", "attack"], ["Cancel", "cancel"]]);
    if (choice === "attack") return true;
    let launcher = workflow.activity.uuid;
    await workflow.performState(workflow.WorkflowState_Abort);
    if (choice === "burst") {
        let save = ammo.system.activities.get(ammo.flags[mod].dragonbreath);
        await save.use({mmmLauncher: launcher, midiOptions: {ignoreUserTargets: true,
            workflowOptions: {targetConfirmation: "none"}}}, {configure: false});
    }
    return false;
}

async function launcherFor(item, uuid) {
    let matches = item.actor.itemTypes.weapon.filter(w => w.system.equipped && w.system.properties.has("amm") &&
        (!w.system.ammunition?.type || w.system.ammunition.type === item.system.type.subtype))
        .flatMap(w => w.system.activities.filter(a => a.type === "attack" && a.validAttackTypes.has("ranged")));
    if (uuid) return matches.find(a => a.uuid === uuid);
    if (matches.length <= 1) return matches[0];
    let selected = await buttons(promptSession(item.actor), item.name, "Choose the weapon firing this round.",
        matches.map(a => [a.item.name + " · " + a.name, a.uuid]));
    return matches.find(a => a.uuid === selected);
}

async function placeAndConsume(wrapped, config, message) {
    if (!this.id || this.item.flags?.[mod]?.dragonbreath !== this.id) return wrapped(config, message);
    let item = this.actor?.items.get(this.item.id), workflow = config.workflow;
    let token = workflow?.token, scene = canvas.scene;
    if (!item || !token || token.document.parent !== scene || !item.system.quantity) return false;
    let launcher = await launcherFor(item, config.mmmLauncher);
    if (!launcher) { ui.notifications.warn("Equip a compatible ranged weapon to fire " + item.name + "."); return false; }
    let range = launcher.range.override ? launcher.range : launcher.item.system.range;
    let units = String(scene.grid.units || "ft").toLowerCase().replace(/\.$/, "");
    units = ({feet:"ft", foot:"ft", meters:"m", metres:"m"})[units] ?? units;
    let maximum = dnd5e.utils.convertLength(range.long || range.value, range.units, units);
    let point = await chrisPremades.utils.crosshairUtils.aimCrosshair({token, centerpoint:token.center,
        trackDistance:false, crosshairsConfig:{size:1,label:"Choose where the breath begins"}});
    if (!point || point.cancelled || workflow.aborted || canvas.scene !== scene) return false;
    let dx = point.x - token.center.x, dy = point.y - token.center.y;
    if ((!dx && !dy) || !(maximum > 0) || canvas.grid.measurePath([token.center,point]).distance > maximum || !canSeePoint(token,point)) {
        ui.notifications.warn("Choose a visible point within the firing weapon's range, away from the shooter."); return false;
    }
    if (spending.has(item.uuid) || this.actor.items.get(item.id) !== item || !item.system.quantity ||
        item.system.quantity !== this.item.system.quantity || !launcher.item.system.equipped) return false;
    spending.add(item.uuid);
    let template;
    try {
        let [preview] = game.system.canvas.AbilityTemplate.fromActivity(this, {x:point.x,y:point.y,
            direction:(Math.atan2(dy,dx)*180/Math.PI+360)%360});
        let data = preview.document.toObject();
        data.distance = dnd5e.utils.convertLength(this.target.template.size, "ft", units);
        if (data.t === "ray") data.width = dnd5e.utils.convertLength(5,"ft",units);
        [template] = await chrisPremades.utils.genericUtils.createEmbeddedDocuments(scene,"MeasuredTemplate",[data]);
        if (!template || !item.system.quantity || workflow.aborted) return false;
        if (!template.object?.shape) await template.object?.draw();
        if (!template.object?.shape) return false;
        let targets = [...chrisPremades.utils.templateUtils.getTokensInTemplate(template)].filter(t => t?.actor &&
            t.actor.type !== "vehicle" && chrisPremades.utils.actorUtils.typeOrRace(t.actor) !== "object");
        await chrisPremades.utils.workflowUtils.updateTargets(workflow, targets);
        config.create = {...config.create, measuredTemplate:false};
        config.consume = {...config.consume, resources:true};
        let result = await wrapped(config,message);
        if (!result) return false;
        placements.set(config,template);
        template = undefined;
        return result;
    } finally {
        spending.delete(item.uuid);
        if (template) await chrisPremades.utils.genericUtils.remove(template);
    }
}

Hooks.once("ready", () => libWrapper.register(mod, "CONFIG.DND5E.activityTypes.save.documentClass.prototype.consume", placeAndConsume, "MIXED"));
Hooks.on("dnd5e.postUseActivity", (activity,config,results) => {
    let template = placements.get(config);
    if (template) { results.templates = [template]; placements.delete(config); }
});
