import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";
import {registerMedkitRule} from "../../lib/utilities/medkit.mjs?mmm=c2c558221e75cd487e16";
import {buttons, promptSession} from "../../lib/utilities/prompts.mjs?mmm=c2c558221e75cd487e16";
import {consumedSlots} from "../../spells/counterspell-casting.mjs?mmm=c2c558221e75cd487e16";
import {spellDamageGroup} from "../../classes/sorcerer/empowered-spell.mjs?mmm=c2c558221e75cd487e16";

let mod = "motos-meticulous-machinations", cpr = "chris-premades", identifier = "strigFeatherRobe";
let choices = new Map([["int", "Intelligence"], ["cha", "Charisma"]]);
let choosing = new WeakSet(), resolved = new WeakSet(), queues = new WeakMap();
let config = (item, key) => chrisPremades.utils.itemUtils.getConfig(item, key);
let benefit = effect => effect.flags?.[mod]?.benefit;

function owned(item) {
    return item.flags?.[mod]?.strigFeatherRobe && item.flags[cpr]?.info?.identifier === identifier &&
        item.actor?.items.get(item.id) === item;
}

function active(item) {
    return owned(item) && item.system.equipped && item.system.attuned && item.system.quantity > 0 &&
        item.effects.some(effect => benefit(effect) === "save" && effect.active);
}

async function synchronize(item, userId, prompt) {
    if (userId !== game.user.id || !owned(item) || !item.isOwner) return;
    let ability = config(item, "ability");
    let changes = [];
    for (let effect of item.effects) {
        let key = benefit(effect);
        if (choices.has(key) && effect.disabled !== (key !== ability)) changes.push({_id: effect.id, disabled: key !== ability});
    }
    if (changes.length) await item.updateEmbeddedDocuments("ActiveEffect", changes);
    let valid = () => owned(item) && item.isOwner && item.system.attuned && !choices.has(config(item, "ability"));
    if (!prompt || choosing.has(item) || !valid()) return;
    choosing.add(item);
    try {
        let selected = await buttons(promptSession(item.actor, valid), item.name,
            `<p>Which ability should the feather awaken in <strong>${foundry.utils.escapeHTML(item.actor.name)}</strong>?</p>
            <p>While worn and attuned, the robe sets that score to 22, even if it was higher. You can change your choice in the Medkit.</p>`,
            [...choices].map(([key, label]) => [label + " · 22", key]), {reaction: {feature: identifier, stage: "attune", img: item.img}});
        if (valid() && choices.has(selected)) await chrisPremades.utils.itemUtils.setConfig(item, "ability", selected);
    } finally {
        choosing.delete(item);
    }
}

Hooks.on("createItem", (item, options, userId) => synchronize(item, userId, true));
Hooks.on("updateItem", (item, changes, options, userId) => {
    let flags = changes.flags?.[cpr] ?? changes.flags?.["==" + cpr];
    if (!flags && !changes.effects && !changes.system?.attuned && !changes.system?.equipped) return;
    return synchronize(item, userId, changes.system?.attuned || changes.system?.equipped || flags?.config?.ability === "choose" ||
        (options.diff === false && options.recursive === false));
});

registerMedkitRule(identifier, [], (item, changes) => {
    let previous = item.flags[cpr].config ?? {};
    let next = changes.flags[cpr];
    next.config ??= {};
    for (let field of next.customConfig ?? []) next.config[field.value] = previous[field.value] ?? next.config[field.value] ?? field.default;
    for (let effect of changes.effects ?? []) {
        let key = benefit(effect);
        if (choices.has(key)) effect.disabled = key !== next.config.ability;
    }
});

async function feathers(item, token, users) {
    try {
        if (!globalThis.Sequence || !token || users?.length === 0 || !config(item, "playAnimation")) return;
        let file = config(item, "feathers")?.trim(), sound = config(item, "sound")?.trim();
        let opacity = Math.clamp(Number(config(item, "opacity")) / 100, 0, 1);
        let volume = Math.clamp(Number(config(item, "volume")) / 100, 0, 1);
        let sequence = new Sequence(), play = false;
        if (file && opacity && (!file.startsWith("jb2a.") || Sequencer.Database.entryExists(file))) {
            let effect = sequence.effect().file(file).atLocation(token).scaleToObject(2).opacity(opacity);
            if (users) effect.forUsers(users);
            play = true;
        }
        if (sound && volume) {
            let audio = sequence.sound().file(sound).volume(volume);
            if (users) audio.forUsers(users);
            play = true;
        }
        if (play) await sequence.play();
    } catch (error) {
        console.warn("Strig Feather Robe media unavailable", error);
    }
}

function bind({config: {workflow}, trigger: {entity: item}}) {
    if (workflow.item?.type === "spell" && active(item)) spellDamageGroup(workflow);
}

async function protect({workflow, trigger: {entity: item}}) {
    let {actor, token, workflowOptions: options} = workflow;
    if (workflow.item.type !== "spell" || !(workflow.item.system.level > 0) || actor !== item.actor || !active(item) ||
        workflow.aborted || !workflow.itemUseComplete || options.isOverTime || options.isTriggered || options.triggeringWorkflowId ||
        Number.isInteger(options[cpr]?.multiWorkflowAttack) || chrisPremades.utils.workflowUtils.isSustainedRoll(workflow)) return;
    let [spent] = consumedSlots(workflow);
    if (!spent) return;
    let slot = spent.keyPath.split(".")[2];
    let level = Number(slot === "pact" ? actor.system.spells.pact?.level ?? workflow.castData?.castLevel : slot.slice(5));
    if (!Number.isInteger(level) || level < 1 || level > 9) return;
    let group = spellDamageGroup(workflow);
    if (!group || resolved.has(group)) return;
    resolved.add(group);
    if (!queues.has(actor)) queues.set(actor, new foundry.utils.Semaphore(1));
    await queues.get(actor).add(async () => {
        if (!active(item) || workflow.aborted) return;
        let roll = await chrisPremades.utils.rollUtils.rollDice("2d10 + " + level);
        if (!active(item) || workflow.aborted) return;
        let current = actor.system.attributes.hp.temp ?? 0;
        await actor.applyTempHP(roll.total);
        let gained = actor.system.attributes.hp.temp > current;
        let card = workflow.chatCard;
        let blind = token?.document.hidden || card?.blind;
        let whisper = blind ? game.users.filter(user => user.isGM).map(user => user.id) : card?.whisper;
        let users = blind ? whisper : whisper?.length ? [...new Set([...whisper, game.user.id])] : undefined;
        if (gained) void feathers(item, token, users);
        let outcome = gained ? "Temporary HP now " + roll.total : "Existing temporary HP retained";
        await roll.toMessage({speaker: ChatMessage.implementation.getSpeaker({actor, token: token?.document}),
            flavor: "Strig Feather Robe · Feathered Protection · " + outcome, whisper: whisper ?? []},
            {rollMode: blind ? "blindroll" : whisper?.length ? "gmroll" : "publicroll"});
    });
}

registerItemMacros({
    identifier: "mmmStrigFeatherRobe", name: "Strig Feather Robe",
    midi: {actor: [
        {pass: "preTargeting", priority: 7, macro: bind},
        {pass: "preambleComplete", priority: 101, macro: protect}
    ]}
});
