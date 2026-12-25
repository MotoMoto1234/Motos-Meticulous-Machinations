import {registerItemMacros} from "../../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";

let fired = new WeakSet();

export async function applyAcidlight({workflow, macroItem: item}) {
    if (workflow.aborted || !workflow.activity?.attack || workflow.ammunition?.uuid !== item.uuid || fired.has(workflow)) return;
    fired.add(workflow);
    let effectUtils = chrisPremades.utils.effectUtils;
    let genericUtils = chrisPremades.utils.genericUtils;
    let itemUtils = chrisPremades.utils.itemUtils;
    for (let target of new Set([...workflow.hitTargets, ...(workflow.hitTargetsEC ?? [])])) {
        if (!target.actor) continue;
        let projectileId = foundry.utils.randomID();
        let copy = kind => {
            let data = item.effects.find(e => e.flags["motos-meticulous-machinations"]?.acidlightTemplate === kind).toObject();
            delete data._id;
            data.name = item.name + " - " + data.name + " (" + projectileId + ")";
            data.origin = item.uuid;
            return data;
        };
        let lodged = await effectUtils.createEffect(target.actor, copy("lodged"), {identifier: "acidlightLodged"});
        if (!lodged) continue;
        let lit = copy("burning");
        lit.duration.startTime = game.time.worldTime;
        lit.flags["chris-premades"].acidlight = {tokenUuid: target.document.uuid, expires: game.time.worldTime + lit.duration.seconds};
        let burning = await effectUtils.createEffect(target.actor, lit, {parentEntity: lodged, identifier: "acidlightBurning"});
        if (!burning) continue;
        let lighting = target.document.flags["chris-premades"]?.acidlightLighting;
        if (!lighting) {
            let original = {bright: target.document.light.bright, dim: target.document.light.dim, angle: target.document.light.angle};
            let applied = {bright: Math.max(original.bright, 0.01), dim: Math.max(original.dim, 5), angle: 360};
            lighting = {original, applied, effects: []};
        }
        lighting = foundry.utils.deepClone(lighting);
        lighting.effects.push(burning.uuid);
        await genericUtils.update(target.document, {"light.bright": lighting.applied.bright, "light.dim": lighting.applied.dim, "light.angle": lighting.applied.angle, "flags.chris-premades.acidlightLighting": lighting});

        if (!target.actor.items.some(feature => feature.flags["chris-premades"]?.info?.identifier === "removeAcidlight")) {
            await itemUtils.createItems(target.actor, [{
                name: "Remove Acidlight Ammunition", type: "feat", img: item.img,
                system: {
                    description: {value: "<p>As a Utilize action, remove and snuff out one Acidlight projectile from yourself or a creature within touch range. Target the creature receiving help.</p>"},
                    activities: {removeAcidlight1: {
                        _id: "removeAcidlight1", type: "utility", name: "Remove and Snuff Out",
                        activation: {type: "action", value: 1, override: true},
                        range: {units: "touch", override: true},
                        target: {affects: {type: "creature", count: "1"}, template: {type: ""}, prompt: true, override: true},
                        consumption: {targets: [], spellSlot: false}, duration: {units: "inst", override: true},
                        roll: {prompt: false, visible: false}
                    }}
                },
                flags: {"chris-premades": {info: {identifier: "removeAcidlight", version: "1.0"}, macros: {midi: {item: ["mmmRemoveAcidlight"]}}}}
            }], {identifier: "removeAcidlight"});
        }
    }
    let stack = item.actor?.items.get(item.id);
    if (stack && stack.system.quantity === 0) await genericUtils.remove(stack);
}

async function removeProjectile({workflow}) {
    let {actorUtils, dialogUtils, genericUtils} = chrisPremades.utils;
    let recipient = workflow.targets.first()?.actor;
    if (workflow.targets.size !== 1 || !recipient) return ui.notifications.warn("Target one creature, including yourself, to remove Acidlight ammunition.");
    let lodged = actorUtils.getEffects(recipient).filter(effect => effect.flags["chris-premades"]?.info?.identifier === "acidlightLodged");
    if (!lodged.length) return ui.notifications.info("The target has no lodged Acidlight ammunition.");
    let selected = lodged[0];
    if (lodged.length > 1) {
        let id = await dialogUtils.selectDialog("Remove Acidlight Ammunition", "One Utilize action removes one projectile.", {
            label: "Projectile", name: "effect", options: {options: lodged.map(effect => ({value: effect.id, label: effect.name + " (" + effect.id + ")"}))}
        });
        selected = lodged.find(effect => effect.id === id);
    }
    if (selected) await genericUtils.remove(selected);
}

async function restoreLight({trigger}) {
    let {genericUtils} = chrisPremades.utils;
    let tokenDocument = await fromUuid(trigger.entity.flags["chris-premades"].acidlight.tokenUuid);
    if (!tokenDocument) return;
    let state = tokenDocument.flags["chris-premades"]?.acidlightLighting;
    if (!state) return;
    let remaining = [];
    for (let uuid of state.effects) {
        if (uuid === trigger.entity.uuid) continue;
        if (await fromUuid(uuid)) remaining.push(uuid);
    }
    if (remaining.length) {
        await genericUtils.update(tokenDocument, {"flags.chris-premades.acidlightLighting.effects": remaining});
    } else {
        let updates = {"flags.chris-premades.-=acidlightLighting": null};
        for (let key of ["bright", "dim", "angle"]) {
            if (tokenDocument.light[key] === state.applied[key]) updates["light." + key] = state.original[key];
        }
        await genericUtils.update(tokenDocument, updates);
    }
}

async function removeAction({trigger}) {
    let {actorUtils, genericUtils} = chrisPremades.utils;
    let otherProjectiles = actorUtils.getEffects(trigger.entity.parent).filter(effect => effect.id !== trigger.entity.id && effect.flags["chris-premades"]?.info?.identifier === "acidlightLodged");
    if (otherProjectiles.length) return;
    let removalItems = trigger.entity.parent.items.filter(item => item.flags["chris-premades"]?.info?.identifier === "removeAcidlight");
    for (let removalItem of removalItems) await genericUtils.remove(removalItem);
}

async function expireLight({trigger}) {
    if (game.time.worldTime >= trigger.entity.flags["chris-premades"].acidlight.expires)
        await chrisPremades.utils.genericUtils.remove(trigger.entity);
}

registerItemMacros({identifier: "mmmAcidlightLodged", name: "Lodged Acidlight",
    effect: [{pass: "deleted", priority: 100, macro: removeAction}]});
registerItemMacros({identifier: "mmmAcidlightBurning", name: "Lit Acidlight",
    effect: [{pass: "deleted", priority: 100, macro: restoreLight}],
    combat: [{pass: "everyTurn", priority: 0, macro: expireLight}],
    time: [{pass: "timeUpdated", priority: 0, macro: expireLight}]});
registerItemMacros({identifier: "mmmRemoveAcidlight", name: "Remove Acidlight Ammunition",
    midi: {item: [{pass: "rollFinished", priority: 50, macro: removeProjectile}]}});
