import {registerItemMacros} from "../items/shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";

async function deadlyReach({trigger}) {
    let {actorUtils, dialogUtils, socketUtils, tokenUtils} = chrisPremades.utils;
    let {target} = trigger;
    let combat = game.combat;
    if (!combat?.started || !target?.actor || !target.document.inCombat || !MidiQOL.isTargetable(target)) return;
    let turn = combat.turn;
    let round = combat.round;
    let units = (canvas.scene.grid.units ?? "ft").toLowerCase().replace(/\.$/, "");
    let reach = ["m", "meter", "meters", "metre", "metres"].includes(units) ? dnd5e.utils.convertLength(15, "ft", "m") : 15;
    let pending = Symbol.for("mmm.deadlyReach.pending");

    async function offer(token, feature) {
        let actor = token.actor;
        if (actor[pending] || target === token) return;

        function available() {
            if (game.combat !== combat || !combat.started || combat.turn !== turn || combat.round !== round) return false;
            if (!token.document.inCombat || !target.document.inCombat || token.destroyed || target.destroyed) return false;
            let disposition = token.document.disposition;
            if (![CONST.TOKEN_DISPOSITIONS.FRIENDLY, CONST.TOKEN_DISPOSITIONS.HOSTILE].includes(disposition)
                || target.document.disposition !== -disposition) return false;
            if (token.document.parent !== canvas.scene || target.document.parent !== canvas.scene) return false;
            if (token.actor !== actor || actor.items.get(feature.id) !== feature || !MidiQOL.isTargetable(target)) return false;
            if (actorUtils.hasUsedReaction(actor) || tokenUtils.checkIncapacitated(token)) return false;
            if (["dead", "bleeding-out", "incapacitated", "stable"].some(status => actor.statuses.has(status))) return false;
            let distance = tokenUtils.getDistance(token, target, {wallsBlock: true});
            return distance >= 0 && distance <= reach;
        }

        async function attacks() {
            let sheet = actor.sheet;
            if (!game.modules.get("tidy5e-sheet")?.api?.isTidy5eSheet(sheet)) {
                ui.notifications.warn("Deadly Reach requires a Tidy5e sheet for " + actor.name + ".");
                return [];
            }
            let context = await sheet._prepareContext({});
            let items = new Set();
            for (let section of [context.actions, context.sheetTabSections, context.features].flat()) {
                if (!section || section.show === false) continue;
                let matches = [section.key, section.label].some(value => /^actions?$/i.test(value?.trim()));
                if (!matches) continue;
                for (let entry of section.actions ?? section.items ?? []) {
                    let item = actor.items.get((entry.item ?? entry).id);
                    if (item && item !== feature && item.system.activities?.size) items.add(item);
                }
            }
            let choices = [];
            for (let item of items) {
                for (let choice of await MidiQOL.apps.MidiActivityChoiceDialog.getActivities(item)) {
                    let activity = item.system.activities.get(choice.id);
                    if (!["attack", "midiAttack"].includes(activity?.type)) continue;
                    if (activity.activation.type !== "action" || activity.target.template.type || activity.target.affects.type === "self") continue;
                    if (MidiQOL.checkActivityRange(activity, token, new Set([target]), false).result === "fail") continue;
                    let config = activity._prepareUsageConfig({create: false});
                    if (Array.isArray(await activity._prepareUsageUpdates(config, {returnErrors: true}))) continue;
                    let name = choice.name && choice.name !== item.name ? item.name + " · " + choice.name : item.name;
                    let img = (choice.img || item.img || feature.img).replace(/\s/g, encodeURIComponent);
                    choices.push({id: item.id + "-" + activity.id, name, img, activity});
                }
            }
            return choices;
        }

        function content() {
            let escape = foundry.utils.escapeHTML;
            let id = "reach-" + foundry.utils.randomID();
            let dialog = ".application:has(#" + id + ")";
            return `<style>
                ${dialog} {width: 440px !important; max-width: calc(100vw - 32px); --reach: #76ddcc;}
                ${dialog} .window-content {background: radial-gradient(ellipse at top left, #203c40, #111923 70%); color: #eff6f5; padding: 16px;}
                ${dialog} .content {margin: 0;}
                #${id} {display: block; padding: 4px 0 14px; overflow-wrap: anywhere;}
                #${id} .identity {display: flex; align-items: center; gap: 14px; margin-bottom: 14px;}
                #${id} img {width: 58px; height: 58px; flex: none; object-fit: cover; border-radius: 13px; border: 1px solid var(--reach);}
                #${id} small {display: block; color: var(--reach); font-size: 10px; letter-spacing: .17em; text-transform: uppercase;}
                #${id} strong {display: block; font-size: 23px; line-height: 1.15; margin-top: 4px;}
                #${id} .target {display: block; padding: 11px 13px; border-left: 2px solid var(--reach); background: #ffffff08; line-height: 1.5;}
                ${dialog} .form-group > .flex-col {gap: 9px; width: 100%;}
                ${dialog} button.form-button {min-height: 56px; height: auto; margin: 0; padding: 8px 12px; border: 1px solid #486068; border-radius: 10px; background: linear-gradient(115deg, #24383f, #19252e); color: #eff6f5;}
                ${dialog} button.form-button:is(:hover,:focus-visible) {background: #30474d; outline: 2px solid var(--reach); outline-offset: 2px;}
                ${dialog} .button-image {width: 38px; height: 38px; object-fit: cover; border-radius: 8px;}
                ${dialog} .button-text {flex: 1; white-space: normal; overflow-wrap: anywhere; text-align: left; font-weight: 600; line-height: 1.3;}
                ${dialog} button[name="decline"] {background: #1b2c32; color: #bccdd0;}
            </style>
            <span id="${id}">
                <span class="identity"><img src="${escape(actor.img || feature.img)}" alt=""><span><small>Deadly Reach · Reaction</small><strong>${escape(token.name)}</strong></span></span>
                <span class="target">Spend your reaction to make one attack against <b>${escape(target.name)}</b>.</span>
            </span>`;
        }

        if (!available()) return;
        actor[pending] = true;
        try {
            let userId = socketUtils.firstOwner(actor, true);
            let choices = await attacks();
            if (!choices.length || !available()) return;
            choices.push({id: "decline", name: "Keep reaction", img: "icons/svg/cancel.svg"});
            let choice = await dialogUtils.selectDocumentDialog(feature.name, content(), choices, {userId});
            if (!choice?.activity || !available()) return;
            let strike = (await attacks()).find(entry => entry.id === choice.id);
            if (!strike || !available() || socketUtils.firstOwner(actor, true) !== userId) return;
            let attack = strike.activity;
            let onTurn = combat.combatant?.tokenId === token.id;
            if (onTurn) {
                let copy = attack.item.clone({
                    [`system.activities.${attack.id}.activation.type`]: "reaction",
                    [`system.activities.${attack.id}.activation.override`]: true
                }, {keepId: true});
                attack = copy.system.activities.get(attack.id);
            }
            await MidiQOL.completeActivityUse(attack, {midiOptions: {
                asUser: onTurn ? game.user.id : userId,
                targetUuids: [target.document.uuid],
                workflowOptions: {targetConfirmation: "never", castUsesReaction: true, autoRollAttack: true}
            }});
        } finally {
            delete actor[pending];
        }
    }

    await offer(trigger.token, trigger.entity);
    for (let combatant of combat.combatants) {
        let token = combatant.token?.object;
        if (!token?.actor || token === trigger.token || token === target) continue;
        let feature = token.actor.items.find(item => item.name === trigger.entity.name &&
            item.flags["chris-premades"]?.info?.identifier === "deadlyReach");
        if (feature) await offer(token, feature);
    }
}

registerItemMacros({
    identifier: "mmmDeadlyReach", name: "Deadly Reach", version: "1.0",
    movement: [{pass: "movedNear", distance: 15, disposition: "enemy", priority: 50, macro: deadlyReach}]
});
