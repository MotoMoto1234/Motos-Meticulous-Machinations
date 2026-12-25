import {ask} from "../lib/utilities/prompts.mjs?mmm=4f20b322f76d35425579";
import {animate, banner, cpr, escape, gmSession, mod, registerSpell, single, utils} from "./spell-prompts.mjs?mmm=4f20b322f76d35425579";

let resolved = new WeakSet();

function origin(effect) {
    let data = utils().effectUtils.getCastData(effect);
    let uuid = effect.origin || data?.itemUuid || effect.flags.dae?.itemUuid;
    let item = (uuid && MidiQOL.getItemFromEffectOrigin(uuid)) ||
        (data?.itemUuid && fromUuidSync(data.itemUuid, {strict: false}));
    let spellLevel = effect.flags.dnd5e?.spellLevel;
    if (item ? item.type !== "spell" : !Number.isInteger(spellLevel)) return;
    let level = utils().effectUtils.getCastLevel(effect) ?? spellLevel;
    return {name: item?.name ?? effect.name, level, key: data?.workflowId ?? data?.itemCardUuid ?? item?.uuid ?? uuid ?? effect.uuid,
        base: item?.system.level};
}

Hooks.on("midi-qol.preItemRollV2", ({workflow}) => {
    if (workflow.item?.flags?.[mod]?.spell === "dispelMagic" && workflow.targets.size > 1) {
        ui.notifications.warn("Dispel Magic requires a single target.");
        return false;
    }
});

function ongoing(actor) {
    let groups = new Map();
    for (let effect of actor.effects) {
        if (!effect.active || effect.statuses.has("concentrating") || effect.type === "enchantment") continue;
        let source = origin(effect);
        if (!source) continue;
        let key = source.key + ":" + (source.level ?? "?");
        let entry = groups.get(key) ?? {...source, effects: []};
        entry.effects.push(effect);
        groups.set(key, entry);
    }
    return [...groups.values()];
}

async function review(workflow, name, level, valid) {
    if (!game.users.activeGM?.active) {
        ui.notifications.warn("Dispel Magic needs GM review for " + name + ".");
        return;
    }
    let result = await ask(gmSession(valid), {title: "Dispel Magic", reaction: banner(workflow.item, "review"),
        content: "<p><strong>" + escape(name) + "</strong></p><p>Enter the level at which the spell was cast. Cancel to leave it in place.</p>",
        inputs: [["text", [{name: "level", label: "Spell level (0–9)", options: {currentValue: String(level ?? "")}}]]],
        buttons: "okCancel"}, {rollMode: "gmroll"});
    if (result?.buttons && /^[0-9]$/.test(String(result.level).trim())) return Number(result.level);
}

async function succeeds(workflow, level) {
    if (level <= utils().workflowUtils.getCastLevel(workflow)) return true;
    let ability = workflow.activity.spellcastingAbility;
    if (!ability) {
        ui.notifications.warn("Dispel Magic requires a spellcasting ability for this check.");
        return;
    }
    let target = 10 + level;
    let [roll] = await workflow.actor.rollAbilityCheck({ability, target},
        {options: {window: {title: "Dispel Magic · DC " + target}}}) ?? [];
    return roll ? roll.total >= target : undefined;
}

async function resolve({workflow}) {
    if (workflow.aborted || resolved.has(workflow) ||
        workflow.activity.id !== workflow.item.flags[cpr].activityIdentifiers.cast) return;
    resolved.add(workflow);
    let token = single(workflow);
    let actor = token?.actor;
    if (workflow.targets.size > 1) return ui.notifications.warn("Dispel Magic requires a single target.");
    let valid = () => !workflow.aborted && single(workflow) === token && token?.actor === actor;
    let groups = actor ? ongoing(actor) : [];
    if (!groups.length) {
        let level = await review(workflow, token?.name ?? "Object or magical effect", undefined, valid);
        if (level === undefined || !valid()) return;
        let success = await succeeds(workflow, level);
        if (success === undefined || !valid()) return;
        if (success) animate(workflow, token ?? workflow.token, "#acdaff");
        await ChatMessage.implementation.create({whisper: [...new Set([game.user.id, game.users.activeGM.id])],
            content: "<p><strong>Dispel Magic</strong> · " + (success ? "Success. The GM can end the selected magic." : "The magic remains.") + "</p>"});
        return;
    }
    let removed = 0;
    for (let group of groups) {
        let live = effect => valid() && actor.effects.get(effect.id) === effect && effect.active && origin(effect)?.key === group.key;
        if (!group.effects.some(live)) continue;
        let level = group.level;
        if (!Number.isInteger(level) || level < 0 || level > 9) {
            level = await review(workflow, group.name, group.base, () => group.effects.some(live));
        }
        if (level === undefined || !group.effects.some(live) || !await succeeds(workflow, level)) continue;
        for (let effect of group.effects) {
            if (!live(effect)) continue;
            await utils().genericUtils.remove(effect);
            removed++;
        }
    }
    if (removed) animate(workflow, token, "#acdaff");
    ui.notifications.info("Dispel Magic ended " + removed + (removed === 1 ? " effect." : " effects."));
}

registerSpell("dispelMagic", "Dispel Magic", "1.1", "light", {rollFinished: resolve});
