import {registerItemMacros} from "./register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {registerMedkitRule} from "../../lib/utilities/medkit.mjs?mmm=4f20b322f76d35425579";
import {buttons, promptSession} from "../../lib/utilities/prompts.mjs?mmm=4f20b322f76d35425579";
import {withinFeet} from "../../lib/utilities/distance.mjs?mmm=4f20b322f76d35425579";

export let mod = "motos-meticulous-machinations";
export let cpr = "chris-premades";
export let utils = () => chrisPremades.utils;
export let state = item => item.flags[mod] ?? {};
export let warn = message => { ui.notifications.warn(message); };
export let banner = item => ({feature: state(item).gear, stage: "use", img: item.img});
export let owned = item => item.actor?.items.get(item.id) === item;
export let field = name => "flags." + mod + "." + name;
export let update = (doc, changes) => utils().genericUtils.update(doc, changes);
export let remove = doc => utils().genericUtils.remove(doc);
let working = new Set();

export function inReach(w, distance) {
    let target = w.targets.size === 1 && [...w.targets][0];
    let scene = w.token?.document.parent;
    if (!scene || !target?.actor || target.document.parent !== scene || !scene.tokens.has(target.id)) return false;
    return withinFeet(utils().tokenUtils.getDistance(w.token, target, {wallsBlock: true}), distance, scene);
}

export async function exclusive(doc, action) {
    if (working.has(doc.uuid)) return;
    working.add(doc.uuid);
    try { return await action(); }
    finally { working.delete(doc.uuid); }
}

export function gear(name, icon, finish, before) {
    let identifier = name.toLowerCase();
    let config = [
        {category: "animation", type: "checkbox", value: "playAnimation", label: "Play " + name + " animation", default: true},
        {category: "animation", type: "text", value: "gearFile", label: "Animation key, path or URL", default: "icons/svg/" + icon + ".svg"},
        {category: "animation", type: "number", value: "gearOpacity", label: "Opacity (%)", default: 85}
    ];
    registerMedkitRule(identifier, ["gearLight", "binding"], (item, changes) => {
        let next = changes.flags[cpr].config ??= {};
        for (let field of config) next[field.value] = item.flags[cpr]?.config?.[field.value] ?? next[field.value] ?? field.default;
    });
    let seen = new WeakSet();
    let run = (fn, {workflow}) => {
        let item = workflow.actor.items.get(workflow.item.id);
        if (workflow.aborted || state(item ?? workflow.item).gear !== identifier || !item) return;
        let key = Object.keys(item.flags[cpr].activityIdentifiers).find(k => item.flags[cpr].activityIdentifiers[k] === workflow.activity.id);
        if (key) return fn({item, actor: workflow.actor, token: workflow.token, targets: workflow.targets,
            hitTargets: workflow.hitTargets, chatCard: workflow.chatCard, key});
    };
    let passes = [{pass: "rollFinished", priority: 50, macro: async context => {
        if (seen.has(context.workflow)) return;
        seen.add(context.workflow);
        await run(finish, context);
    }}];
    if (before) passes.push({pass: "preItemRoll", priority: 50, macro: context => run(before, context)});
    registerItemMacros({identifier, name, version: "1.0", config, midi: {item: passes}});
}

export async function choose(w, content, choices, actor = w.actor) {
    let session = promptSession(actor, () => owned(w.item));
    if (actor === w.actor) session.userId = game.user.id;
    return buttons(session, w.item.name, "<p>" + content + "</p>", [...choices, ["Cancel", "cancel"]], {reaction: banner(w.item)});
}

export function animate(w, target = w.token, item = w.item, anchor) {
    play(w, target, item, anchor).catch(error => console.warn(item.name + " animation unavailable", error));
}

async function play(w, target, item, anchor) {
    let config = key => utils().itemUtils.getConfig(item, key);
    if (!target || !globalThis.Sequence || item.flags.autoanimations?.isEnabled || !config("playAnimation")) return;
    let file = config("gearFile")?.trim();
    let opacity = Math.clamp(Number(config("gearOpacity")) / 100, 0, 1);
    if (!file || !opacity || (file.startsWith("jb2a.") && !Sequencer.Database.entryExists(file))) return;
    let sequence = new Sequence();
    let effect = sequence.effect().file(file).opacity(opacity).fadeIn(160).fadeOut(360);
    if (target.document?.hidden || w.token?.document.hidden || w.chatCard?.blind) {
        effect.forUsers(game.users.filter(user => user.isGM).map(user => user.id));
    } else if (w.chatCard?.whisper?.length) effect.forUsers([...w.chatCard.whisper, game.user.id]);
    if (anchor) effect.attachTo(target, {offset: {x: 0.34, y: -0.34}, gridUnits: true}).persist().tieToDocuments([anchor]);
    else effect.atLocation(target).duration(1250);
    effect.size(anchor ? 0.55 : 1.1, {gridUnits: true});
    if (file.startsWith("icons/svg/")) {
        effect.tint(anchor ? "#ff8c32" : "#ffcd83").scaleIn(0.15, 280);
        if (anchor) effect.loopProperty("sprite", "alpha", {from: 0.7, to: 1, duration: 220, pingPong: true});
    }
    await sequence.play();
}
