import {registerItemMacros} from "../items/shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";

let macro = "mmmHypnoticPattern";
let skipped = new WeakMap();
let immune = actor => actor && chrisPremades.utils.actorUtils.checkTrait(actor, "ci", "charmed");

Hooks.on("midi-qol.preCheckSaves", workflow => {
    if (workflow.aborted || skipped.has(workflow) ||
        !workflow.item?.flags?.["chris-premades"]?.macros?.midi?.item?.includes(macro)) return;
    let targets = new Set([...workflow.targets].filter(token => immune(token.actor)));
    skipped.set(workflow, targets);
    if (!targets.size) return;
    for (let key of ["targets", "hitTargets", "hitTargetsEC", "failedSaves"]) {
        workflow[key] = new Set([...workflow[key]].filter(token => !targets.has(token)));
    }
});

function immunityRow(target) {
    let npc = !target.actor.hasPlayerOwner;
    return {
        target, id: target.id, img: target.actor.img,
        gmName: foundry.utils.escapeHTML(target.name), playerName: MidiQOL.getTokenPlayerName(target),
        targetClass: npc ? "midi-qol-npc-target" : "midi-qol-player-target",
        saveSymbol: (npc ? "midi-qol-npc-save-symbol " : "") + "midi-qol-save-symbol fa-shield",
        saveTotalClass: npc ? "midi-qol-npc-save-total" : "",
        rollTotal: "Immune", saveTooltip: "Immune to Charmed · Hypnotic Pattern has no effect"
    };
}

Hooks.on("midi-qol.postCheckSaves", workflow => {
    let targets = skipped.get(workflow);
    if (!targets || workflow.aborted) return;
    skipped.delete(workflow);
    for (let target of workflow.targets) {
        if (immune(target.actor)) targets.add(target);
    }
    if (!targets.size) return;
    workflow.failedSaves = new Set([...workflow.failedSaves].filter(token => !targets.has(token)));
    workflow.saveDisplayData = workflow.saveDisplayData.filter(row => !targets.has(row.target));
    if (!workflow.saveDisplayData.length) workflow.saveDisplayFlavor = "Hypnotic Pattern";
    for (let target of targets) if (target.actor) workflow.saveDisplayData.push(immunityRow(target));
});

Hooks.on("preCreateActiveEffect", (effect, data, options) => {
    if (!effect.flags?.["motos-meticulous-machinations"]?.hypnoticPattern || options.isUndo ||
        effect.parent?.documentName !== "Actor") return;
    if (immune(effect.parent) || !effect.flags["chris-premades"]?.conditions?.includes("charmed")) return false;
});

function finish({workflow}) {
    if (workflow.aborted) return;
    let blocked = [...workflow.failedSaves].filter(target => immune(target.actor));
    if (!blocked.length) return;
    workflow.failedSaves = new Set([...workflow.failedSaves].filter(target => !blocked.includes(target)));
    let names = blocked.map(target => game.user.isGM ? target.name : MidiQOL.getTokenPlayerName(target));
    ui.notifications.info("Hypnotic Pattern · Immune to Charmed — " + foundry.utils.escapeHTML(names.join(", ")));
}

function rosette(sequence, center, size, opacity) {
    let colors = [0x67fff3, 0xad80ff, 0xff75cd, 0xffda86];
    for (let [i, color] of colors.entries()) {
        let points = Array.from({length: 144}, (_, step) => {
            let angle = step * Math.PI / 72;
            let radius = size * (0.49 - i * 0.086) * (0.76 + 0.24 * Math.cos(8 * angle + i * Math.PI));
            return [Math.cos(angle) * radius, Math.sin(angle) * radius];
        });
        sequence.effect().file("icons/svg/circle.svg").size(size * (0.08 + i * 0.04)).tint(color)
            .atLocation(center).delay(i * 75).duration(1850).opacity(opacity)
            .shape("polygon", {points, lineColor: color, lineSize: Math.max(2, size / 160), fillColor: color, fillAlpha: 0.12})
            .rotateIn(i % 2 ? 100 : -100, 1850).fadeIn(250).fadeOut(550);
    }
}

async function animate(workflow) {
    let config = key => chrisPremades.utils.itemUtils.getConfig(workflow.item, key);
    let template = workflow.template;
    let shape = template?.object?.shape;
    if (!shape || template.hidden || !globalThis.Sequence || !config("playAnimation")) return;
    let opacity = Math.min(1, Number(config("patternOpacity") ?? 80) / 100);
    if (!(opacity > 0)) return;
    let bounds = template.t === "rect" ? shape : shape.getBounds();
    let center = {x: template.x + bounds.x + bounds.width / 2, y: template.y + bounds.y + bounds.height / 2};
    let size = template.t === "rect" ? Math.min(bounds.width, bounds.height) : template.width * canvas.dimensions.distancePixels;
    if (!(size > 0)) return;
    let sequence = new Sequence();
    let file = config("patternFile")?.trim();
    if (file && (!file.startsWith("jb2a.") || Sequencer.Database.entryExists(file))) {
        sequence.effect().file(file).atLocation(center).size(size).opacity(opacity).duration(2100).fadeIn(200).fadeOut(450);
    } else rosette(sequence, center, size, opacity);
    await sequence.play();
}

function cast({workflow}) {
    if (!workflow.aborted) void animate(workflow).catch(error => console.warn("Hypnotic Pattern animation unavailable", error));
}

registerItemMacros({
    identifier: macro, name: "Hypnotic Pattern",
    midi: {item: [
        {pass: "preambleComplete", priority: 50, macro: cast},
        {pass: "rollFinished", priority: 10, macro: finish}
    ]}
});
