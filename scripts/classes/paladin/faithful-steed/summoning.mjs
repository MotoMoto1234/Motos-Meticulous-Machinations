import {itemBy, linkedTokens, reviewEffects, withLock} from "../../shared/permanent-companions.mjs?mmm=c2c558221e75cd487e16";
import {registerItemMacros} from "../../../items/shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";
import {bondPath, forms, findSteedActivity, bondIdentifier, string, riderIds, rideable, panel, pendingNotice, pair, chooseForm, syncProfile, setInitiative, pickPosition, destination, animate} from "./faithful-steed.mjs?mmm=c2c558221e75cd487e16";

async function reviewWounds(steed) {
    let effects = steed.effects.filter(effect => !effect.disabled && !effect.flags.world?.faithfulSteedProficiency);
    let rows = await reviewEffects(steed, effects, {
        title: "Renew the Steed - GM Review",
        content: panel("Shed the Wounds of Battle", "<p>Choose which effects to clear on summoning. Familiar harmful effects are selected. Cancel stops this cast before spending its resource.</p>"),
        conditions: effect => chrisPremades.utils.effectUtils.getConditions(effect)
    });
    return rows?.map(row => row.id);
}

function availableSpace(token, tokens, {position, footprint, sceneId}) {
    if (tokens.length > 1 || !canvas.ready || token.document.parent !== canvas.scene || canvas.scene.id !== sceneId) return false;
    let center = {
        x: position.x + footprint.width * canvas.grid.size / 2,
        y: position.y + footprint.height * canvas.grid.size / 2
    };
    return destination(center, footprint, new Set(tokens.map(doc => doc.id)), 30, token.center);
}

async function planSummon(workflow) {
    if (workflow.activity.id !== findSteedActivity) return;
    delete workflow.faithfulSteedSummon;
    let paladin = workflow.actor;
    let {steed} = await pair(paladin);
    if (!steed || !workflow.token?.document) {
        ui.notifications.warn("Use Bind Permanent Steed and enter the scene with a linked Paladin token.");
        return true;
    }
    let free = workflow.workflowOptions?.faithfulSteedFree === true;
    let feature = itemBy(paladin, bondIdentifier);
    if (free && !(feature?.system.uses.value > 0)) {
        ui.notifications.warn("The Faithful Steed free cast has already been spent.");
        return true;
    }
    let scene = workflow.token.document.parent;
    let tokens = linkedTokens(steed, scene);
    if (tokens.length > 1) {
        ui.notifications.warn("Keep one linked steed token per scene before summoning.");
        return true;
    }
    let form = await chooseForm(paladin, steed, "Call Your Steed");
    if (!Object.hasOwn(forms, form)) return true;
    let footprint = {width: 2, height: 2, elevation: workflow.token.document.elevation};
    let ignored = new Set(tokens.map(doc => doc.id));
    let position = await pickPosition(workflow.token, footprint, ignored, 30, steed.img, "Where should the steed appear?");
    if (!position) return true;
    let removals = await reviewWounds(steed);
    if (!removals) return true;
    let plan = {steedUuid: steed.uuid, form, position, sceneId: scene.id, removals, free, footprint};
    if (!availableSpace(workflow.token, linkedTokens(steed, scene), plan) ||
        (await pair(paladin)).steed !== steed || (free && !(feature.system.uses.value > 0))) {
        ui.notifications.warn("The bond, free cast or destination changed during placement. Please try again.");
        return true;
    }
    workflow.faithfulSteedSummon = plan;
}

async function finishSummon(workflow) {
    if (workflow.aborted || !workflow.faithfulSteedSummon || workflow.faithfulSteedSummoned) return;
    workflow.faithfulSteedSummoned = true;
    let {steed} = await pair(workflow.actor);
    let plan = workflow.faithfulSteedSummon;
    let scene = workflow.token.document.parent;
    if (steed?.uuid !== plan.steedUuid || scene.id !== plan.sceneId) return;
    await withLock(steed.uuid, async () => {
        let feature = itemBy(workflow.actor, bondIdentifier);
        if (plan.free && !(feature?.system.uses.value > 0)) return;
        let tokens = linkedTokens(steed, scene);
        if (!availableSpace(workflow.token, tokens, plan)) {
            return ui.notifications.warn("The steed’s destination is no longer available.");
        }
        let [existing] = tokens;
        if (existing && riderIds(existing).length && rideable()) game.Rideable.UnMountallRiders(existing);
        if (plan.removals.includes("exhaustion")) await chrisPremades.utils.genericUtils.update(steed, {"system.attributes.exhaustion": 0});
        let clear = plan.removals.filter(id => steed.effects.has(id));
        if (clear.length) await chrisPremades.utils.genericUtils.deleteEmbeddedDocuments(steed, "ActiveEffect", clear);
        let level = plan.free ? 2 : chrisPremades.utils.workflowUtils.getCastLevel(workflow);
        await syncProfile(workflow.actor, steed, {form: plan.form, level, summoned: true});
        let data = {...plan.position, ...plan.footprint, actorLink: true, hidden: false, disposition: workflow.token.document.disposition,
            [bondPath + ".hiddenByBond"]: false};
        if (existing) {
            await chrisPremades.utils.genericUtils.updateEmbeddedDocuments(scene, "Token", [{_id: existing.id, ...data}]);
        } else {
            let created = (await steed.getTokenDocument(data)).toObject();
            delete created._id;
            [existing] = await chrisPremades.utils.genericUtils.createEmbeddedDocuments(scene, "Token", [created]);
        }
        if (plan.free) await chrisPremades.utils.genericUtils.update(feature, {"system.uses.spent": (feature.system.uses.spent ?? 0) + 1});
        await setInitiative(workflow.actor, steed, scene, {add: true});
        void animate(workflow.item, existing, "summonAnimation");
        await pendingNotice("The Bond Rekindles", workflow.actor, workflow.token,
            `<p><strong>${string(steed.name)}</strong> arrives at full HP in ${forms[plan.form].label} form. It uses a level ${Math.max(2, Number(level) || 2)} stat block.</p>`);
    });
}

registerItemMacros({
    identifier: "mmmFaithfulSteedSpell", name: "Find Steed",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: ({workflow}) => planSummon(workflow)},
        {pass: "rollFinished", priority: 50, macro: ({workflow}) => finishSummon(workflow)}
    ]}
});
