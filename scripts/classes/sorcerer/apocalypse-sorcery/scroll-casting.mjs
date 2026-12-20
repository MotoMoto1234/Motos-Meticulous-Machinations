import {getInscribedSpell} from "../../../lib/utilities/inscription.mjs?mmm=c2c558221e75cd487e16";
import {moduleId} from "../metamagic-preferences.mjs?mmm=c2c558221e75cd487e16";
import {bindInscription, inscribedPass} from "../metamagic-chooser.mjs?mmm=c2c558221e75cd487e16";
import {castingElements, elements} from "../transmuted-damage.mjs?mmm=c2c558221e75cd487e16";
import {animateScroll, eligible} from "./scribing.mjs?mmm=c2c558221e75cd487e16";
import {registerRequest, requestUser} from "../../../lib/utilities/user-requests.mjs?mmm=c2c558221e75cd487e16";
import {ownsActor} from "../../../lib/utilities/spend-permissions.mjs?mmm=c2c558221e75cd487e16";

let casting = new WeakMap();

let rests = new WeakMap();

export function expireScrolls({actor, trigger}) {
    let result = trigger?.data;
    if (result && rests.has(result)) return rests.get(result);
    let task = finishRest(actor);
    if (result) rests.set(result, task);
    return task;
}

async function finishRest(actor) {
    let rest = foundry.utils.randomID();
    await actor.setFlag(moduleId, "inscriptionRest", rest);
    if (actor.getFlag(moduleId, "inscriptionRest") !== rest) return;
    let gm = game.users.activeGM;
    if (gm && gm.id !== game.user.id) {
        try {
            if (await requestUser(gm.id, "expireScribedScrolls", {actorUuid: actor.uuid, rest})) return rest;
        } catch (error) {
            console.warn("Could not reach the GM for scroll cleanup.", error);
        }
        ui.notifications.warn("Could not reach the GM to remove transferred scrolls. Expired scrolls cannot be cast.");
    }
    await cleanup(actor);
    return rest;
}

registerRequest("expireScribedScrolls", async (sender, data) => {
    if (game.users.activeGM?.id !== game.user.id || typeof data?.actorUuid !== "string" || !data.rest) return false;
    let creator = fromUuidSync(data.actorUuid, {strict: false});
    if (creator?.documentName !== "Actor" || creator.pack || !ownsActor(sender, creator) ||
        creator.getFlag(moduleId, "inscriptionRest") !== data.rest) return false;
    await cleanup(creator);
    return true;
});

function expired(scroll) {
    let state = scroll.flags[moduleId];
    let uuid = state?.apocryphaCreator ?? state?.inscriptionCreator;
    if (!uuid) return false;
    let creator = fromUuidSync(uuid, {strict: false});
    return !creator || (creator.getFlag(moduleId, "inscriptionRest") ?? "") !== state.rest;
}

function revert(scroll) {
    let state = scroll.flags[moduleId];
    let patch = {_id: scroll.id};
    if (state.ordinaryName && scroll.name.startsWith(state.ordinaryName + " · Ensorcelled")) patch.name = state.ordinaryName;
    for (let key of ["inscriptionCreator", "metamagic", "ordinaryName", "rest"]) patch["flags." + moduleId + ".-=" + key] = null;
    return patch;
}

async function cleanup(creator) {
    let feature = creator.itemTypes.feat.find(item => item.flags?.["chris-premades"]?.info?.identifier === "arcaneApocrypha");
    let actors = new Set([creator, ...game.actors.contents]);
    for (let scene of game.scenes) for (let token of scene.tokens) {
        if (!token.actorLink && token.actor) actors.add(token.actor);
    }
    for (let holder of actors) {
        if (!holder.isOwner) continue;
        let remove = [], restore = [];
        for (let item of holder.itemTypes.consumable) {
            let state = item.flags[moduleId];
            if (!state?.scribedSpell || (state.apocryphaCreator ?? state.inscriptionCreator) !== creator.uuid || !expired(item)) continue;
            if (state.apocryphaCreator) {
                if (item.system.type.value === "scroll" && item.system.activities.get("ReadScribedSpell")?.spell.uuid === state.scribedSpell) remove.push(item.id);
            } else restore.push(revert(item));
        }
        if (restore.length) await holder.updateEmbeddedDocuments("Item", restore);
        if (remove.length) {
            let deleted = await holder.deleteEmbeddedDocuments("Item", remove);
            if (deleted.length && feature) void animateScroll(feature, holder, "disintegrationAnimation");
        }
    }
}

async function ordinary(spell, scroll) {
    let dc = 10 + spell.system.level;
    let escape = foundry.utils.escapeHTML;
    let abilities = Object.entries(CONFIG.DND5E.abilities).map(([key, value]) =>
        `<option value="${key}">${escape(value.label)}</option>`).join("");
    let choice = await foundry.applications.api.DialogV2.wait({
        window: {title: "Read Spell Scroll"}, classes: ["mmm-inscription"], modal: false, rejectClose: false,
        content: `<section class="mmm-scribe"><strong>${escape(spell.name)}</strong>
            <label>Is this spell on your spell list?<select name="access">
            <option value="">No</option><option value="read">Yes, within my casting level</option>
            ${spell.system.level ? '<option value="check">Yes, above my casting level</option>' : ""}</select></label>
            <label hidden>Spellcasting ability · DC ${dc}<select name="ability">${abilities}</select></label></section>`,
        render: (_event, app) => {
            let access = app.element.querySelector("[name=access]");
            access.addEventListener("change", () => {
                app.element.querySelector("[name=ability]").closest("label").hidden = access.value !== "check";
            });
        },
        buttons: [{action: "cancel", label: "Cancel", default: true, callback: () => null},
            {action: "read", label: "Read scroll", callback: (_e, button) => ({
                access: button.form.elements.access.value, ability: button.form.elements.ability.value
            })}]
    });
    if (choice?.access !== "check") return choice?.access === "read";
    let [roll] = await scroll.actor.rollAbilityCheck({ability: choice.ability, target: dc}) ?? [];
    if (!roll || scroll.actor.items.get(scroll.id) !== scroll) return false;
    if (roll.total >= dc) return true;
    if (scroll.system.quantity > 1) await scroll.update({"system.quantity": scroll.system.quantity - 1});
    else await scroll.delete();
    return false;
}

async function transmute(activity) {
    let label = type => foundry.utils.escapeHTML(CONFIG.DND5E.damageTypes[type].label);
    let rows = castingElements(activity).flatMap(from => elements.filter(to => to !== from).map(to =>
        `<option value="${from}/${to}">${label(from)} → ${label(to)}</option>`)).join("");
    return foundry.applications.api.DialogV2.wait({
        window: {title: "Ensorcelled Scroll · Transmuted Spell"}, classes: ["mmm-inscription"],
        modal: false, rejectClose: false,
        content: `<section class="mmm-scribe"><label>Change damage type<select name="change">${rows}</select></label></section>`,
        buttons: [{action: "cancel", label: "Cancel", callback: () => null},
            {action: "use", label: "Transmute", callback: (_event, button) => button.form.elements.change.value}]
    });
}

async function read(context, scroll) {
    let {activity, config: {workflow}} = context;
    let state = scroll.flags[moduleId];
    if (casting.has(workflow)) return;
    if (state.apocryphaCreator && expired(scroll)) {
        let creator = fromUuidSync(state.apocryphaCreator, {strict: false});
        if (!creator) {
            ui.notifications.warn("Could not verify the creator of this Arcane Apocrypha scroll. Ask the GM to check it.");
            return false;
        }
        ui.notifications.warn("This Arcane Apocrypha scroll expired at its creator’s Long Rest.");
        if (scroll.isOwner && scroll.system.type.value === "scroll" &&
            scroll.system.activities.get("ReadScribedSpell")?.spell.uuid === state.scribedSpell) await scroll.delete();
        return false;
    }
    let spell = await getInscribedSpell(state.scribedSpell, state.level);
    if (!spell || activity.item.system.linkedActivity?.spell.uuid !== spell.uuid) return false;
    if (state.apocryphaCreator && expired(scroll)) return false;
    if (!state.inscriptionCreator || expired(scroll)) {
        if (state.inscriptionCreator) await scroll.update(revert(scroll));
        if (!await ordinary(spell, scroll)) return false;
    } else {
        let languages = workflow.actor.system.traits?.languages;
        if (!languages?.value?.size && !languages?.custom?.trim()) {
            ui.notifications.warn("You must know at least one language to read this ensorcelled scroll.");
            return false;
        }
        let key = state.metamagic;
        if (key) {
            if (!await eligible(activity, key)) {
                ui.notifications.warn("Choose an activity that qualifies for " + key + " Spell.");
                return false;
            }
            let change = key === "Transmuted" ? await transmute(activity) : undefined;
            if (key === "Transmuted" && !change) return false;
            bindInscription(workflow, scroll, key, change);
            if (await inscribedPass(workflow, "preTargeting", context) === false) return false;
            if (["Distant", "Quickened", "Subtle", "Transmuted", "Twinned"].includes(key) &&
                !workflow.workflowOptions["mmm" + key + "Spell"]) {
                ui.notifications.warn(key + " Spell cannot apply to this cast. The scroll was preserved.");
                return false;
            }
        }
    }
    if (workflow.actor.items.get(scroll.id) !== scroll || workflow.aborted || expired(scroll)) return false;
    casting.set(workflow, {scroll, creator: scroll.flags[moduleId].inscriptionCreator, activityId: activity.id});
}

Hooks.on("midi-qol.preTargeting", async context => {
    let item = context.activity.item;
    if (!item.flags?.dnd5e?.cachedFor) return;
    let scroll = item.system.linkedActivity?.item;
    if (!scroll?.flags?.[moduleId]?.scribedSpell) return;
    try {
        return await read(context, scroll);
    } catch (error) {
        console.error("Unhinged Asservations", error);
        ui.notifications.warn("Could not prepare this scroll. Check its spell and Metamagic.");
        return false;
    }
});

Hooks.on("dnd5e.preActivityConsumption", (activity, config) => {
    let cast = casting.get(config.workflow);
    if (!cast || activity.id !== cast.activityId) return;
    let {scroll, creator} = cast;
    if (activity.actor.items.get(scroll.id) !== scroll || scroll.flags[moduleId]?.inscriptionCreator !== creator || expired(scroll)) {
        ui.notifications.warn("The scroll changed. Start the cast again.");
        return false;
    }
    config.cause = {activity: activity.item.system.linkedActivity.relativeUUID, resources: true};
    config.consume = {...config.consume, spellSlot: false};
    config.hasConsumption = true;
});

for (let [hook, pass] of [["targetingComplete", "preambleComplete"], ["DamageRollComplete", "damageRollComplete"], ["RollComplete", "rollFinished"]]) {
    Hooks.on("midi-qol." + hook, workflow => {
        if (casting.has(workflow)) return inscribedPass(workflow, pass);
    });
}
