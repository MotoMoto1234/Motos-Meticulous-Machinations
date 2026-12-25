import {registerItemMacros} from "../items/shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {registerMedkitRule} from "../lib/utilities/medkit.mjs?mmm=4f20b322f76d35425579";
import {ask, promptSession} from "../lib/utilities/prompts.mjs?mmm=4f20b322f76d35425579";

export let mod = "motos-meticulous-machinations";
export let cpr = "chris-premades";
export let escape = value => foundry.utils.escapeHTML(String(value));
export let utils = () => chrisPremades.utils;
export let setting = (item, key) => utils().itemUtils.getConfig(item, key);
export let single = workflow => workflow.targets.size === 1 ? [...workflow.targets][0] : undefined;
export let banner = (item, stage) => ({feature: item.flags[mod].spell, stage, img: item.img});
export let caster = (workflow, valid) => ({...promptSession(workflow.actor, valid), userId: game.user.id});
export let gmSession = valid => ({userId: game.users.activeGM?.id, actorName: "GM", valid});

export function registerSpell(identifier, name, version, icon, passes, options = []) {
    let config = [...options,
        {category: "animation", type: "checkbox", value: "playAnimation", label: "Play " + name + " animation", default: true},
        {category: "animation", type: "text", value: "spellFile", label: "Animation key, path or URL", default: "icons/svg/" + icon + ".svg"},
        {category: "animation", type: "number", value: "spellOpacity", label: "Opacity (%)", default: 85}
    ];
    registerMedkitRule(identifier, [], (item, changes) => {
        let old = item.flags[cpr].config ?? {};
        let next = changes.flags[cpr].config ??= {};
        for (let field of config) next[field.value] = old[field.value] ?? next[field.value] ?? field.default;
    });
    registerItemMacros({identifier, name, version, config, midi: {item: Object.entries(passes).map(([pass, macro]) =>
        ({pass, priority: 50, macro}))}});
}

export async function words(session, item, stage, content, label) {
    let answer = await ask(session, {title: item.name, content, reaction: banner(item, stage),
        inputs: [["text", [{name: "words", label}]]], buttons: "okCancel"},
        {notice: true, rollMode: "selfroll", timeoutMultiplier: 3});
    return answer?.buttons && typeof answer.words === "string" ? answer.words.trim().slice(0, 500) : "";
}

export function animate(workflow, target, tint, viewers, item = workflow.item) {
    play(workflow, target, tint, viewers, item).catch(error => console.warn(item.name + " animation unavailable", error));
}

async function play(workflow, target, tint, viewers, item) {
    if (!globalThis.Sequence || !target || !setting(item, "playAnimation") || item.flags.autoanimations?.isEnabled) return;
    let file = setting(item, "spellFile")?.trim();
    let opacity = Math.clamp(Number(setting(item, "spellOpacity")) / 100, 0, 1);
    if (!file || !opacity || (file.startsWith("jb2a.") && !Sequencer.Database.entryExists(file))) return;
    let card = workflow.chatCard;
    if (target.document.hidden || workflow.token?.document.hidden || card?.blind) {
        viewers = (viewers ?? game.users.map(user => user.id)).filter(id => game.users.get(id)?.isGM);
    } else if (card?.whisper?.length) {
        let allowed = [...new Set([...card.whisper, game.user.id])];
        viewers = viewers ? viewers.filter(id => allowed.includes(id)) : allowed;
    }
    if (viewers && !viewers.length) return;
    let sequence = new Sequence();
    let effect = sequence.effect().file(file).atLocation(target).opacity(opacity).duration(1450)
        .scaleToObject(file.startsWith("icons/svg/") ? 1.1 : 1.75).fadeIn(130).fadeOut(490);
    if (viewers) effect.forUsers(viewers);
    if (file.startsWith("icons/svg/")) {
        effect.tint(tint).scaleIn(0.15, 360, {ease: "easeOutCubic"}).scaleOut(1.5, 470);
        if (file.endsWith("/daze.svg") || file.endsWith("/light.svg")) effect.rotateIn(-140, 480);
    }
    await sequence.play();
}
