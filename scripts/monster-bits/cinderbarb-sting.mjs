import {registerItemMacros} from "../items/shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {registerMedkitRule} from "../lib/utilities/medkit.mjs?mmm=4f20b322f76d35425579";
import {animationSource} from "../lib/utilities/local-media.mjs?mmm=4f20b322f76d35425579";

registerMedkitRule("cinderbarbSting", [], (item, changes) => {
    let old = item.flags["chris-premades"].config ?? {};
    let next = changes.flags["chris-premades"];
    for (let {value} of next.customConfig) next.config[value] = old[value] ?? next.config[value];
});

async function chooseSave({activity, token, config}) {
    let {dialogUtils, socketUtils, tokenUtils} = chrisPremades.utils;
    let targets = config.midiOptions.targetsToUse?.size ? config.midiOptions.targetsToUse : game.user.targets;
    let [target] = targets;
    let source = token?.actor?.items.get(activity.item.id);
    let valid = () => source && source !== activity.item && token.actor.items.get(source.id) === source &&
        source.system.uses.value > 0 && !token.destroyed && !target?.destroyed && target?.actor &&
        target !== token && targets.size === 1 && targets.has(target) && MidiQOL.isTargetable(target) &&
        token.document.parent === canvas.scene && target.document.parent === canvas.scene;
    function inReach() {
        let distance = tokenUtils.getDistance(token, target, {wallsBlock: true});
        let unit = (canvas.scene.grid.units ?? "ft").toLowerCase().replace(/\.$/, "");
        let reach = ["m", "meter", "meters", "metre", "metres"].includes(unit) ? dnd5e.utils.convertLength(15, "ft", "m") : 15;
        return distance >= 0 && distance <= reach;
    }
    if (!valid() || !inReach()) {
        ui.notifications.warn(source?.system.uses.value === 0 ? "Cinderbarb Sting must recharge." :
            "Cinderbarb Sting requires one other creature within 15 feet and a clear path.");
        return true;
    }
    let userId = socketUtils.firstOwner(target.actor, true);
    if (!userId) return true;
    let id = "cinder-" + foundry.utils.randomID();
    let app = ".application:has(#" + id + ")";
    let escape = foundry.utils.escapeHTML;
    let content = `<style>
        ${app} {width: 420px !important; max-width: calc(100vw - 32px);}
        ${app} .window-content {background: radial-gradient(ellipse at 7% 0%, #602e21, transparent 65%), #191619; color: #fff0da; padding: 18px;}
        ${app} .content {margin: 0;}
        #${id} {display: block; padding-bottom: 12px; overflow-wrap: anywhere;}
        #${id} .sting-head {display: flex; gap: 14px; align-items: center; margin-bottom: 15px;}
        #${id} img {width: 60px; height: 60px; object-fit: cover; border: 1px solid #ffab61; border-radius: 50%; box-shadow: 0 0 18px #ec5a2544;}
        #${id} small {display: block; color: #ffbd80; font-size: 11px; text-transform: uppercase; letter-spacing: .16em;}
        #${id} strong {display: block; font-size: 22px; line-height: 1.15; padding-top: 4px;}
        #${id} .sting-detail {display: block; border-left: 2px solid #ff914a; padding: 5px 12px; color: #f0d6c7; line-height: 1.5;}
        ${app} .form-group > .flex-col {width: 100%; gap: 9px;}
        ${app} button.form-button {height: auto; min-height: 52px; padding: 9px 14px; background: linear-gradient(110deg, #49261f, #2b2021); border: 1px solid #99543b; color: #ffe5c2; border-radius: 9px;}
        ${app} button[name="con"] {background: linear-gradient(110deg, #3c3435, #231f24); border-color: #786158;}
        ${app} button.form-button:is(:focus-visible,:hover) {outline: 2px solid #ffc081; outline-offset: 2px;}
        ${app} .button-text {flex: 1; margin: 0; white-space: normal; font-weight: 600; line-height: 1.4;}
    </style>
    <span id="${id}">
        <span class="sting-head"><img src="${escape(target.actor.img || source.img)}" alt=""><span><small>Cinderbarb Sting</small><strong>${escape(target.name)}</strong></span></span>
        <span class="sting-detail">Dodge the barb or withstand the heat. Choose one saving throw. A success prevents all damage and the wound.</span>
    </span>`;
    try {
        let choice = await dialogUtils.buttonDialog(source.name, content, [
            ["Dexterity save", "dex"], ["Constitution save", "con"]
        ], {userId});
        if (!["dex", "con"].includes(choice) || !valid() || !inReach() ||
            socketUtils.firstOwner(target.actor, true) !== userId) return true;
        config.midiOptions.targetsToUse = new Set([target]);
        config.workflow.cinderbarbSave = choice;
        activity.item.updateSource({[`system.activities.${activity.id}.save.ability`]: [choice]});
    } catch (error) {
        console.error("Cinderbarb Sting save selection failed", error);
        return true;
    }
}

async function animate(item, target, source) {
    let {itemUtils} = chrisPremades.utils;
    try {
        if (!item || !globalThis.Sequence || item.flags.autoanimations?.isEnabled || !itemUtils.getConfig(item, "playAnimation")) return;
        let file = animationSource(itemUtils.getConfig(item, source ? "stingFile" : "woundFile"));
        let opacity = Math.clamp(Number(itemUtils.getConfig(item, "opacity")) / 100, 0, 1);
        if (!file || !opacity) return;
        let sequence = new Sequence();
        let effect = sequence.effect().file(file).atLocation(source ?? target).opacity(opacity);
        if (source) effect.stretchTo(target);
        else effect.scaleToObject(1.45);
        await sequence.play();
    } catch (error) {
        console.warn("Cinderbarb Sting animation unavailable", error);
    }
}

async function sting({workflow}) {
    if (workflow.aborted || !workflow.cinderbarbSave || workflow.targets.size !== 1) return;
    workflow.activity.save.ability = new Set([workflow.cinderbarbSave]);
    let [target] = workflow.targets;
    void animate(workflow.item, target, workflow.token);
}

async function burn({trigger}) {
    let {actorUtils, effectUtils, rollUtils, workflowUtils} = chrisPremades.utils;
    let {entity: wound, token, currentRound, currentTurn} = trigger;
    let combat = game.combat;
    let turn = [combat?.id, currentRound, currentTurn].join("-");
    let pending = Symbol.for("mmm.cinderbarb.burning");
    let live = () => combat?.started && game.combat === combat && combat.combatant?.tokenId === token.id &&
        combat.round === currentRound && combat.turn === currentTurn &&
        token.actor.effects.get(wound.id) === wound && wound.active;
    let state = wound.flags["chris-premades"].cinderbarb;
    if (!live() || wound[pending] || state.lastTurn === turn || state.remaining < 1) return;
    wound[pending] = true;
    try {
        let item = wound.origin ? await effectUtils.getOriginItem(wound).catch(() => undefined) : undefined;
        let source = item?.actor && actorUtils.getFirstToken(item.actor);
        let roll = await rollUtils.damageRoll("3d10", token.actor, {type: "fire"});
        if (!live()) return;
        let remaining = state.remaining - 1;
        await wound.update({"flags.chris-premades.cinderbarb": {remaining, lastTurn: turn}});
        void animate(item, token);
        workflowUtils.applyWorkflowDamage(source ?? token, roll, "fire", [token], {
            flavor: `Cinderbarb Sting · Smoldering Wound (${3 - remaining}/3)`, sourceItem: item
        });
        if (!remaining && token.actor.effects.get(wound.id) === wound) await wound.delete();
    } finally {
        delete wound[pending];
    }
}

async function expire({trigger}) {
    if (trigger.token.actor.effects.get(trigger.entity.id) === trigger.entity) await trigger.entity.delete();
}

registerItemMacros({
    identifier: "mmmCinderbarbSting", name: "Cinderbarb Sting", version: "1.0",
    midi: {item: [
        {pass: "preTargeting", priority: 50, macro: chooseSave},
        {pass: "preambleComplete", priority: 50, macro: sting}
    ]},
    combat: [
        {pass: "turnStart", priority: 50, macro: burn},
        {pass: "combatEnd", priority: 50, macro: expire}
    ]
});
