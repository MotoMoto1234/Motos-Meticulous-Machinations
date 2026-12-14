import {sceneFeet, feetLabel} from "../../lib/utilities/distance.mjs?mmm=2fbf96c57a942fd1079a";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";

async function onChooseWytchwoodSapCoating({workflow}) {
    let {dialogUtils, socketUtils} = chrisPremades.utils;
    let owner = socketUtils.firstOwner(workflow.actor);

    if (!owner?.active) { workflow.aborted = true; return; }

    let panel = text => `<style>.application:has(.wytchwood-sap-dialog){width:min(560px,calc(100vw - 40px)) !important;min-width:0 !important;max-height:90vh !important}.application:has(.wytchwood-sap-dialog) .window-content{overflow-y:auto;min-width:0}.application:has(.wytchwood-sap-dialog) .form-button{height:auto !important;min-height:44px;white-space:normal}.application:has(.wytchwood-sap-dialog) .button-text{white-space:normal;overflow-wrap:anywhere;min-width:0}</style><section class="wytchwood-sap-dialog" style="padding:18px;border:1px solid #bb8b3f;border-radius:13px;background:linear-gradient(140deg,#30231b,#43351c,#1d3025);color:#f7e6bd;line-height:1.6;overflow-wrap:anywhere;"><h2 style="color:#efc36b;border:0;">Wytchwood Sap</h2>${text}</section>`;

    let mode = await dialogUtils.buttonDialog("Wytchwood Sap — Awaken the Amber", panel("<p>Coat one weapon, or up to three pieces from one ammunition stack. Each coated piece receives its own burst. Heightened Potency is always enabled.</p>"), [["Coat a weapon", "weapon"], ["Coat ammunition", "ammo"], ["Cancel", "cancel"]], {userId: owner.id});

    if (!["weapon", "ammo"].includes(mode)) { workflow.aborted = true; return; }

    let candidates = workflow.actor.items.filter(item => !item.flags["chris-premades"]?.wytchwoodSap

        && (mode === "weapon" ? item.type === "weapon" : item.type === "consumable" && item.system.type.value === "ammo" && item.system.quantity > 0));

    if (!candidates.length) {

        ui.notifications.warn("No eligible uncoated " + (mode === "weapon" ? "weapons" : "ammunition") + " found on this actor.");

        workflow.aborted = true;

        return;

    }

    let selected = await dialogUtils.selectDocumentDialog("Wytchwood Sap — Choose Equipment", panel("<p>Choose the weapon or ammunition to coat.</p>"), candidates, {userId: owner.id});

    if (!selected) { workflow.aborted = true; return; }

    let count = 1;

    if (mode === "ammo") {

        let maximum = Math.min(3, Math.floor(selected.system.quantity));

        let choice = await dialogUtils.selectDialog("Wytchwood Sap — Coated Pieces", panel("<p>The coated pieces will be placed in a separate stack. Select that stack when your weapon asks which ammunition to use.</p>"),

            {label: "Pieces to coat", name: "count", options: {options: Array.from({length: maximum}, (_, i) => ({value: String(i + 1), label: String(i + 1)}))}}, {userId: owner.id});

        count = Number(choice);

        if (!Number.isInteger(count) || count < 1 || count > maximum) { workflow.aborted = true; return; }

    }

    let damageType = await dialogUtils.selectDialog("Wytchwood Sap — Choose an Element", panel(`<p>For one minute, the coating releases <strong>3d8</strong> damage when the coated equipment damages a creature. Matching d8s awaken a <strong>2d8</strong> surge into another creature within ${feetLabel(30)}.</p>`),

        {label: "Damage type", name: "element", options: {options: ["acid", "cold", "fire", "lightning", "poison", "thunder"].map(value => ({value, label: value[0].toUpperCase() + value.slice(1)}))}}, {userId: owner.id});

    if (!["acid", "cold", "fire", "lightning", "poison", "thunder"].includes(damageType)) { workflow.aborted = true; return; }

    workflow.wytchwoodSapSelection = {itemUuid: selected.uuid, mode, count, damageType};


}

async function onApplyWytchwoodSap({workflow}) {
    let {effectUtils, genericUtils, itemUtils} = chrisPremades.utils;
    if (workflow.aborted || !workflow.wytchwoodSapSelection) return;
    let selection = workflow.wytchwoodSapSelection;
    let equipment = await fromUuid(selection.itemUuid);
    if (!equipment || equipment.flags["chris-premades"]?.wytchwoodSap) return ui.notifications.warn("The selected equipment is no longer available for coating. Resolve or refund this sap dose manually.");
    let originalName = equipment.name;
    if (selection.mode === "ammo") {
        if (equipment.system.quantity < selection.count) return ui.notifications.warn("Not enough ammunition remains. Resolve or refund this sap dose manually.");
        if (equipment.system.quantity > selection.count) {
            let data = equipment.toObject();
            delete data._id;
            data.system.quantity = selection.count;
            let [split] = await itemUtils.createItems(workflow.actor, [data]);
            try { await genericUtils.update(equipment, {"system.quantity": equipment.system.quantity - selection.count}); }
            catch (error) { await genericUtils.remove(split); throw error; }
            equipment = split;
        }
    }
    let effectData = workflow.item.effects.get("wytchSapEffect01").toObject();
    delete effectData._id;
    effectData.name = `Wytchwood Sap — ${equipment.name} (${equipment.id})`;
    effectData.duration.startTime = game.time.worldTime;
    effectData.flags["chris-premades"].wytchwoodSap = {...selection, itemUuid: equipment.uuid, remaining: selection.count, originalName,
        coatedName: originalName + " [Wytchwood Sap]", expiresAt: game.time.worldTime + 60};
    let effect = await effectUtils.createEffect(workflow.actor, effectData, {identifier: "wytchwoodSapCoating"});
    let updates = {"flags.chris-premades.wytchwoodSap": {effectUuid: effect.uuid}};
    if (selection.mode === "ammo") updates.name = originalName + " [Wytchwood Sap]";
    await genericUtils.update(equipment, updates);
    ui.notifications.info("Wytchwood Sap: " + equipment.name + " coated for one minute (" + selection.damageType + "). Heightened Potency enabled.");

}

async function onWytchwoodSapBurst({workflow, trigger}) {
    let {dialogUtils, genericUtils, socketUtils, tokenUtils, workflowUtils} = chrisPremades.utils;
    if (workflow.aborted || !workflowUtils.isAttackType(workflow, "attack")) return;

    let coating = trigger.entity;

    let state = coating.flags["chris-premades"]?.wytchwoodSap;

    if (!coating.active || !state || state.remaining <= 0 || game.time.worldTime >= state.expiresAt) return;

    let usedUuid = state.mode === "ammo" ? workflow.ammunition?.uuid : workflow.item.uuid;

    if (usedUuid !== state.itemUuid) return;

    workflow.wytchwoodSapResolved ??= new Set();

    if (workflow.wytchwoodSapResolved.has(coating.uuid)) return;

    workflow.wytchwoodSapResolved.add(coating.uuid);

    let target = Array.from(workflow.hitTargets).find(token => workflow.damageList?.some(damage => damage.actorUuid === token.actor.uuid && (damage.hpDamage > 0 || damage.tempDamage > 0)));

    if (state.mode === "weapon" && !target) return;

    let remaining = state.mode === "ammo" ? state.remaining - 1 : 0;

    if (remaining > 0) await genericUtils.update(coating, {"flags.chris-premades.wytchwoodSap.remaining": remaining});

    else await genericUtils.remove(coating);

    if (!target) return;

    let burstData = number => ({name: number === 3 ? "Wytchwood Sap — Amber Burst" : "Wytchwood Sap — Heightened Potency", type: "feat", img: coating.img,

        system: {activities: {wytchSapDamage01: {_id: "wytchSapDamage01", name: "Sap Damage", type: "damage",

            activation: {type: "special", value: 0, override: true}, consumption: {targets: [], spellSlot: false},

            target: {affects: {type: "creature", count: "1"}, template: {}, override: true, prompt: false}, range: {units: "spec", override: true},

            damage: {critical: {allow: false}, parts: [{number, denomination: 8, bonus: "", types: [state.damageType], custom: {enabled: false}, scaling: {mode: ""}}]},

            midiProperties: {confirmTargets: "never", magicDamage: true}}}}, flags: {"chris-premades": {info: {identifier: "wytchwoodSapBurst", version: "1.0"}}}});

    let burst = await workflowUtils.syntheticItemDataRoll(burstData(3), workflow.actor, [target], {options: {workflowOptions: {noProvokeReaction: true}}});

    if (!burst || burst.aborted) return ui.notifications.warn("The sap coating was expended, but its burst was cancelled. Resolve 3d8 " + state.damageType + " damage manually.");

    let dice = (burst.damageRolls ?? []).flatMap(roll => (roll.terms ?? []).filter(term => term.faces === 8).flatMap(term => (term.results ?? []).filter(result => result.active !== false && !result.discarded).map(result => result.result)));

    if (dice.length < 3 || new Set(dice).size === dice.length) return;

    let owner = socketUtils.firstOwner(workflow.actor);

    if (!owner?.active) return;

    let targets = tokenUtils.findNearby(target, sceneFeet(canvas.scene, 30), "all", {includeIncapacitated: true}).filter(token => token.actor.uuid !== target.actor.uuid);

    let content = `<style>.application:has(.wytchwood-sap-dialog){width:min(560px,calc(100vw - 40px)) !important;min-width:0 !important;max-height:90vh !important}.application:has(.wytchwood-sap-dialog) .window-content{overflow-y:auto;min-width:0}.application:has(.wytchwood-sap-dialog) .form-button{height:auto !important;min-height:44px;white-space:normal}.application:has(.wytchwood-sap-dialog) .button-text{white-space:normal;overflow-wrap:anywhere;min-width:0}</style><section class="wytchwood-sap-dialog" style="padding:18px;border:1px solid #c49b48;border-radius:13px;background:linear-gradient(140deg,#34251b,#4a381b,#203526);color:#f7e6bd;line-height:1.6;overflow-wrap:anywhere;"><div style="font-size:10px;letter-spacing:3px;color:#efd08a;">WYTCHWOOD SAP · HEIGHTENED POTENCY</div><h2 style="border:0;color:#efc36b;">The Amber Echoes</h2><p>Your d8s rolled <strong>${dice.join(", ")}</strong>. Matching dice awaken a second surge!</p><p>Choose another creature within ${feetLabel(30)} of the original target to take <strong>2d8 ${state.damageType}</strong> damage. Allies, including yourself, are eligible. This secondary surge cannot chain again.</p></section>`;

    if (!targets.length) {

        await dialogUtils.buttonDialog("Wytchwood Sap — No Secondary Target", content + `<p>No other visible creature is within ${feetLabel(30)}.</p>`, [["Understood", "ok"]], {userId: owner.id});

        return;

    }

    let selected = await dialogUtils.selectDocumentDialog("Wytchwood Sap — Heightened Potency", content, targets.map(token => ({id: token.id, name: token.name, img: token.document.texture.src})), {userId: owner.id});

    let secondary = targets.find(token => token.id === selected?.id);

    if (!secondary) return;

    if (!tokenUtils.findNearby(target, sceneFeet(canvas.scene, 30), "all", {includeIncapacitated: true}).some(token => token.document.uuid === secondary.document.uuid)) return ui.notifications.warn(`The chosen creature is no longer within ${feetLabel(30)}.`);

    await workflowUtils.syntheticItemDataRoll(burstData(2), workflow.actor, [secondary], {options: {workflowOptions: {noProvokeReaction: true}}});


}

async function onWytchwoodSapCleanup({trigger}) {
    let {genericUtils} = chrisPremades.utils;
    let state = trigger.entity.flags["chris-premades"]?.wytchwoodSap;
    if (!state) return;
    let equipment = await fromUuid(state.itemUuid);
    if (!equipment || equipment.flags["chris-premades"]?.wytchwoodSap?.effectUuid !== trigger.entity.uuid) return;
    let updates = {"flags.chris-premades.-=wytchwoodSap": null};
    if (state.mode === "ammo" && equipment.name === state.coatedName) updates.name = state.originalName;
    await genericUtils.update(equipment, updates);
}

registerItemMacros({
    identifier: "mmmRareWytchwoodSap",
    name: "Wytchwood Sap",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: onChooseWytchwoodSapCoating},
            {pass: "rollFinished", priority: 50, macro: onApplyWytchwoodSap}
        ]
    }
});

registerItemMacros({
    identifier: "mmmRareWytchwoodSapWytchwoodSapCoatingEffect",
    name: "Wytchwood Sap",
    midi: {
        actor: [
            {pass: "rollFinished", priority: 100, macro: onWytchwoodSapBurst}
        ]
    },
    effect: [
        {pass: "deleted", priority: 1, macro: onWytchwoodSapCleanup}
    ]
});
