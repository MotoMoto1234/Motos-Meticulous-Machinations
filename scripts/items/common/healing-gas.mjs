import {canSeePoint} from "../../lib/utilities/token.mjs?mmm=4f20b322f76d35425579";

let mod = "motos-meticulous-machinations";
let placements = new WeakMap();
let pending = new WeakMap();
let spending = new Set();

function consumeAfterPlacement(wrapped, config, message) {
    if (!this.id || this.item.flags?.[mod]?.healingGasToss !== this.id) return wrapped(config,message);
    if (!pending.has(config)) pending.set(config,placeAndSpend.call(this,wrapped,config,message));
    return pending.get(config);
}

async function placeAndSpend(wrapped, config, message) {
    let actor = this.actor, token = config.workflow?.token, scene = canvas.scene;
    let item = actor?.items.get(this.item.id);
    if (!item || !scene || token?.document.parent !== scene || token.actor !== actor) {
        ui.notifications.warn("Place the thrower on the viewed scene to toss Healing Gas.");
        return false;
    }
    let [preview] = game.system.canvas.AbilityTemplate.fromActivity(this);
    let templates = [];
    let locked = false;
    try {
        let result = await preview.drawPreview();
        if (!result) return false;
        templates = Array.isArray(result) ? result : [result];
        let point = templates[0];
        if (!point || point.parent !== scene || canvas.scene !== scene || scene.tokens.get(token.id) !== token.document ||
            actor.items.get(item.id) !== item || item.system.quantity <= 0 || config.workflow.aborted) return false;
        if (spending.has(item.uuid) || item.system.quantity !== this.item.system.quantity ||
            item.system.uses.spent !== this.item.system.uses.spent) {
            ui.notifications.warn("The Healing Gas stack changed during placement. Toss again from the sheet.");
            return false;
        }
        let units = String(scene.grid.units || "ft").trim().toLowerCase().replace(/\.$/,"");
        units = ({feet:"ft",foot:"ft",meters:"m",metres:"m"})[units] ?? units;
        let range = dnd5e.utils.convertLength(this.range.value,this.range.units,units);
        if (scene.grid.measurePath([token.center,{x:point.x,y:point.y}]).distance > range || !canSeePoint(token,point)) {
            ui.notifications.warn("Choose a visible point within 60 feet. The vial is still in your inventory.");
            return false;
        }
        if (config.create !== false) config.create = {...config.create,measuredTemplate:false};
        if (config.consume !== true) config.consume = {...config.consume,resources:true};
        spending.add(item.uuid);
        locked = true;
        let updates = await wrapped(config,message);
        if (!updates) return false;
        placements.set(config,templates);
        templates = [];
        return updates;
    } catch (error) {
        if (error != null) throw error;
        return false;
    } finally {
        if (locked) spending.delete(item.uuid);
        for (let template of templates) await template.delete();
    }
}

Hooks.once("ready", () => {
    libWrapper.register(mod,"CONFIG.DND5E.activityTypes.heal.documentClass.prototype.consume",consumeAfterPlacement,"MIXED");
});

Hooks.on("dnd5e.postUseActivity", (activity, config, results) => {
    let templates = placements.get(config);
    if (!templates) return;
    results.templates = templates;
    placements.delete(config);
});
