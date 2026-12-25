import {checkIntake} from "../../lib/utilities/recipient.mjs?mmm=4f20b322f76d35425579";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";

import {buttons, promptSession} from "../../lib/utilities/prompts.mjs?mmm=4f20b322f76d35425579";

let mod = "motos-meticulous-machinations";
let offered = new WeakSet();
let openOffers = new WeakSet();
let spending = new Set();
let socket;

function available(effect) {
    return effect?.flags[mod]?.potionOfAdvantage && effect.active &&
        effect.parent?.effects.get(effect.id) === effect &&
        (effect.duration.remaining == null || effect.duration.remaining > 0);
}

async function consume(userId, uuid) {
    let gm = game.users.activeGM;
    if ((gm && gm.id !== game.user.id) || spending.has(uuid)) return false;
    spending.add(uuid);
    try {
        let effect = await fromUuid(uuid);
        let user = game.users.get(userId);
        if (!user || !available(effect) || !effect.parent.testUserPermission(user,"OWNER")) return false;
        if (!gm && chrisPremades.utils.socketUtils.firstOwner(effect.parent,true) !== game.user.id) return false;
        let actor = effect.parent;
        await effect.delete();
        return !actor.effects.has(effect.id);
    } finally {
        spending.delete(uuid);
    }
}

async function offer(effect, roll, label, validRoll, rollMode) {
    let valid = () => available(effect) && validRoll();
    if (!valid() || offered.has(roll) || openOffers.has(effect)) return false;
    offered.add(roll);
    let actor = effect.parent;
    let escape = foundry.utils.escapeHTML;
    let session = promptSession(actor, valid);
    session.rollMode = rollMode;
    if (rollMode === "blindroll") session.userId = game.users.activeGM?.id ?? game.user.id;
    if (rollMode === "selfroll") session.userId = game.user.id;
    let content = `<section style="padding:14px 16px;border:1px solid #b99b59;border-radius:10px;background:#292419;color:#fff4d7">
        <p style="margin:0 0 8px;color:#e3c77e"><strong>${escape(actor.name)}</strong> &middot; ${escape(label)}</p>
        <p style="margin:0">The golden mist stirs. Spend the potion’s remaining magic to gain <strong>advantage on this roll</strong>, or keep it for a later roll.</p></section>`;
    openOffers.add(effect);
    try {
        let choice = await buttons(session, effect.name, content, [["Spend for advantage","spend"],["Keep for later","keep"]], {presentation:"optional"});
        if (choice !== "spend" || !valid()) return false;
        let host = game.users.activeGM?.id ?? chrisPremades.utils.socketUtils.firstOwner(actor,true);
        if (!host) return false;
        if (host === game.user.id) return await consume(game.user.id,effect.uuid);
        return await socket?.executeAsUser("mmmSpendPotionOfAdvantage",host,effect.uuid);
    } finally {
        openOffers.delete(effect);
    }
}

async function attack(effect, workflow) {
    let eligible = () => workflow.actor === effect.parent && !workflow.aborted && !workflow.advantage;
    let label = (workflow.item?.name ?? "Weapon") + " attack";
    if (await offer(effect,workflow,label,eligible,workflow.rollOptions?.rollMode ?? game.settings.get("core","rollMode"))) {
        workflow.tracker.advantage.add(effect.name,effect.name);
    }
}

async function check(trigger, type) {
    let {entity:effect, actor, config, options} = trigger;
    let ability = CONFIG.DND5E.abilities[trigger.saveId ?? trigger.checkId]?.label;
    let skill = CONFIG.DND5E.skills[trigger.skillId]?.label;
    let label = {check:ability ? ability + " check" : "Ability check", skill:skill ? skill + " check" : "Skill check",
        toolCheck:"Tool check", save:ability ? ability + " saving throw" : "Saving throw"}[type];
    let eligible = () => actor === effect.parent && !options.advantage && !config.advantage &&
        !config.rolls?.[0]?.options?.advantage && !config.simulate && config.evaluate !== false;
    if (await offer(effect,options,label,eligible,trigger.message?.rollMode ?? game.settings.get("core","rollMode"))) options.advantage = true;
}

Hooks.once("socketlib.ready", () => {
    socket = socketlib.registerModule(mod);
    socket.register("mmmSpendPotionOfAdvantage",function(uuid) { return consume(this.socketdata?.userId,uuid); });
});
Hooks.once("ready", () => {
    let module = game.modules.get(mod);
    module.api = {...module.api,potionOfAdvantage:{attack,check}};
});

async function onPotionOfAdvantage({trigger}) {
    await check(trigger, "check");
}

async function onPotionOfAdvantageEvent({trigger}) {
    await check(trigger, "skill");
}

async function onPotionOfAdvantageEventEvent({trigger}) {
    await check(trigger, "toolCheck");
}

async function onPotionOfAdvantageEventEventEvent({trigger}) {
    await check(trigger, "save");
}

async function onPotionOfAdvantageEventEventEventEvent({workflow, trigger}) {
    await attack(trigger.entity, workflow);
}

registerItemMacros({
    identifier: "mmmUncommonPotionOfAdvantage",
    name: "Potion of Advantage",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: checkIntake}
    ]}
});

registerItemMacros({
    identifier: "mmmUncommonPotionOfAdvantagePotionOfAdvantageEffect",
    name: "Potion of Advantage",
    check: [
        {pass: "situational", priority: 50, macro: onPotionOfAdvantage}
    ],
    skill: [
        {pass: "situational", priority: 50, macro: onPotionOfAdvantageEvent}
    ],
    toolCheck: [
        {pass: "situational", priority: 50, macro: onPotionOfAdvantageEventEvent}
    ],
    save: [
        {pass: "situational", priority: 50, macro: onPotionOfAdvantageEventEventEvent}
    ],
    midi: {
        actor: [
            {pass: "preAttackRollConfig", priority: 60, macro: onPotionOfAdvantageEventEventEventEvent}
        ]
    }
});
