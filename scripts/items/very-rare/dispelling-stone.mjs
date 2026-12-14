import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";

async function onDispellingStoneGmCheck({workflow}) {
    let {socketUtils} = chrisPremades.utils;
    let gm = game.users.get(socketUtils.gmID());
    if (!gm?.active || !gm.isGM) gm = game.users.find(user => user.active && user.isGM);
    if (!gm) {
        ui.notifications.warn("An active GM is required to review Dispelling Stone removals.");
        workflow.aborted = true;
        return;
    }
}

async function onDispellingStoneReview({workflow}) {
    let {actorUtils, dialogUtils, genericUtils, socketUtils, templateUtils} = chrisPremades.utils;
    if (workflow.aborted || workflow.dispellingStoneReviewed) return;
    workflow.dispellingStoneReviewed = true;
    let gm = game.users.get(socketUtils.gmID());
    if (!gm?.active || !gm.isGM) gm = game.users.find(user => user.active && user.isGM);
    if (!gm) return ui.notifications.warn("Dispelling Stone requires an active GM to review removals.");
    let burst = await fromUuid(workflow.templateUuid);
    if (!burst?.object?.shape) return ui.notifications.warn("Dispelling Stone: no placed burst template found. Resolve the dispel manually.");
    let scene = burst.parent;
    let radius = burst.distance * scene.grid.size / scene.grid.distance;
    let escape = value => String(value ?? "").replace(/[&<>"']/g, character => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;"})[character]);
    let overlaps = template => {
        let shape = template.object?.shape;
        if (!shape) return false;
        let x = burst.x - template.x, y = burst.y - template.y;
        if (shape.contains(x, y)) return true;
        if (Number.isFinite(shape.radius)) return Math.hypot(x - shape.x, y - shape.y) <= radius + shape.radius;
        let points = shape.points;
        if (!points && Number.isFinite(shape.width) && Number.isFinite(shape.height)) points = [shape.x, shape.y, shape.x + shape.width, shape.y, shape.x + shape.width, shape.y + shape.height, shape.x, shape.y + shape.height];
        if (!points?.length) return false;
        for (let i = 0; i < points.length; i += 2) {
            let ax = points[i], ay = points[i + 1], bx = points[(i + 2) % points.length], by = points[(i + 3) % points.length];
            let length = (bx - ax) ** 2 + (by - ay) ** 2;
            let t = length ? Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / length)) : 0;
            if (Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)) <= radius) return true;
        }
        return false;
    };
    let actors = new Map([...game.actors, ...scene.tokens.map(token => token.actor)].filter(Boolean).map(actor => [actor.uuid, actor]));
    let reverse = new Map();
    for (let actor of actors.values()) {
        for (let effect of actorUtils.getEffects(actor, {includeItemEffects: true})) {
            for (let dependent of effect.getDependents()) {
                if (!reverse.has(dependent.uuid)) reverse.set(dependent.uuid, []);
                reverse.get(dependent.uuid).push(effect);
            }
        }
    }
    let classify = async document => {
        let queue = [document], seen = new Set(), sources = new Set(), castLevels = new Set(), baseLevels = new Set();
        let nonSpellItem = false, unresolved = false;
        while (queue.length) {
            let current = queue.shift();
            if (!current || seen.has(current.uuid)) continue;
            seen.add(current.uuid);
            let spell = current.documentName === "Item" && current.type === "spell";
            if (current.documentName === "Item" && !spell) nonSpellItem = true;
            if (spell) {
                sources.add(current.name);
                if (Number.isFinite(current.system.level)) baseLevels.add(current.system.level);
            }
            if (current.documentName === "ActiveEffect" && (/concentrating/i.test(current.name) || current.statuses?.has("concentrating"))) sources.add(current.name);
            let level = current.flags?.["chris-premades"]?.castData?.castLevel ?? current.flags?.["midi-qol"]?.castData?.castLevel ?? current.flags?.dnd5e?.spellLevel;
            if (Number.isFinite(level) && level >= 0) castLevels.add(level);
            for (let parent of [current.item, current.parent?.documentName === "Item" ? current.parent : null, ...(reverse.get(current.uuid) ?? [])].filter(Boolean)) {
                queue.push(parent);
            }
            let refs = [current.origin, current.flags?.["chris-premades"]?.parentEntityUuid, current.flags?.dnd5e?.dependentOn,
                current.flags?.dnd5e?.origin, current.flags?.dnd5e?.item, current.flags?.["midi-qol"]?.itemUuid];
            for (let ref of new Set(refs.filter(ref => typeof ref === "string" && ref.length))) {
                let parent;
                try { parent = await fromUuid(ref); } catch (error) { unresolved = true; }
                if (parent) {
                    queue.push(parent);
                } else unresolved = true;
            }
        }
        let levelText = castLevels.size ? "Cast level: " + [...castLevels].join(", ") : baseLevels.size ? "Base level: " + [...baseLevels].join(", ") + "; cast level unknown" : "Spell level unknown";
        if ([...castLevels].some(level => level > 5)) levelText += " — above the stone's limit";
        return {group: sources.size ? "known" : !nonSpellItem || unresolved ? "unknown" : "excluded", source: [...sources].join(" / ") || "Missing or unresolved spell source", levelText};
    };
    let candidates = new Map();
    for (let token of templateUtils.getTokensInTemplate(burst)) {
        for (let effect of actorUtils.getEffects(token.actor, {includeItemEffects: true})) {
            if (!effect.active) continue;
            if (!candidates.has(effect.uuid)) candidates.set(effect.uuid, {document: effect, location: token.name, kind: "Effect"});
        }
    }
    for (let template of scene.templates) {
        if (template.uuid !== burst.uuid && overlaps(template)) candidates.set(template.uuid, {document: template, location: "overlapping template", kind: "Template"});
    }
    let groups = {known: [], unknown: []};
    let index = 0;
    for (let entry of candidates.values()) {
        let info = await classify(entry.document);
        if (info.group === "excluded") continue;
        let name = entry.kind === "Template" ? templateUtils.getName(entry.document) : entry.document.name;
        let dependents = entry.document.documentName === "ActiveEffect" ? entry.document.getDependents().length : 0;
        groups[info.group].push({id: "entry" + index++, uuid: entry.document.uuid, img: entry.document.img || "icons/svg/aura.svg",
            name: escape(`${entry.kind}: ${name} — ${entry.location} | ${info.source} | ${info.levelText}${dependents ? " | " + dependents + " linked dependents may also end" : ""}`)});
    }
    let removed = [], failed = [];
    let dialogStyle = `<span class="dispelling-stone-review" hidden></span><style>
    .application:has(.dispelling-stone-review) {width:min(760px,calc(100vw - 40px)) !important;min-width:0 !important;max-width:calc(100vw - 40px) !important;max-height:90vh !important;}
    .application:has(.dispelling-stone-review) .window-content {min-width:0;overflow-y:auto;}
    .application:has(.dispelling-stone-review) .cpr-dialog {min-width:0;overflow-x:hidden;}
    .application:has(.dispelling-stone-review) .form-group {min-width:0;}
    .application:has(.dispelling-stone-review) .row-display {display:grid !important;grid-template-columns:22px minmax(0,1fr) !important;gap:12px !important;width:100%;min-width:0;align-items:center;}
    .application:has(.dispelling-stone-review) .row-display label {display:flex !important;gap:12px;align-items:center;min-width:0;width:100%;text-align:left;}
    .application:has(.dispelling-stone-review) .row-display img.label-image {width:38px !important;height:38px !important;flex:0 0 38px;object-fit:contain;margin:0 !important;}
    .application:has(.dispelling-stone-review) .row-display p.label-text {flex:1;min-width:0;width:auto !important;white-space:pre-line !important;overflow-wrap:anywhere;text-align:left !important;line-height:1.45;margin:0;}
    .application:has(.dispelling-stone-review) section {box-sizing:border-box;min-width:0;overflow-wrap:anywhere;}
</style>`;
    let panel = (title, text) => `<section style="padding:20px;border-radius:14px;border:1px solid #bda7ed;background:linear-gradient(130deg,#292044,#163e48,#43253d);color:#f8f1ff;line-height:1.6"><div style="letter-spacing:3px;color:#e7d0ff;font-size:11px">DISPELLING STONE · PRISMATIC UNRAVELING</div><h2 style="color:#fff;border:0">${title}</h2>${text}<p><strong>Only active spells of 5th level or lower end.</strong> Base level does not establish an upcast spell's level. Verify uncertain levels, elevation, and the area before selecting.</p><p>All boxes start unchecked. Only selected entries are directly deleted. Foundry/module cleanup may also delete linked dependents—even outside the burst. Source spell items are never deleted by this script.</p></section>`;
    for (let group of ["known", "unknown"]) {
        let entries = [];
        for (let entry of groups[group]) if (await fromUuid(entry.uuid)) entries.push(entry);
        if (group === "unknown" && !entries.length) continue;
        let content = group === "known"
            ? panel("Choose Which Magic Ends", `<p>${entries.length} spell-linked effects and overlapping templates found.</p><p><strong>A second review follows</strong> for ${groups.unknown.length} entries with missing or unresolved sources, if any remain. Confirm this review to continue; Cancel ends the review process.</p>`)
            : panel("Inspect the Uncertain Threads", "<p>These entries lack a verified spell source. They may be mundane conditions or other non-spell effects. Select only those you judge the stone can end.</p>");
        let displayEntries = entries.map(entry => ({...entry, name: entry.name.replaceAll(" | ", "\n")}));
        let selection = await dialogUtils.selectDocumentsDialog("Dispelling Stone — " + (group === "known" ? "Spell Review" : "Uncertain Sources"), dialogStyle + content, displayEntries, {userId: gm.id, checkbox: true});
        if (selection === false) break;
        for (let selected of selection) {
            if (!selected.amount) continue;
            let entry = entries.find(entry => entry.id === selected.document?.id);
            if (!entry) continue;
            let document = await fromUuid(entry.uuid);
            if (!document) continue;
            try {
                await genericUtils.remove(document);
                removed.push(entry.name);
            } catch (error) {
                failed.push(entry.name);
                console.error("Dispelling Stone could not remove", entry.uuid, error);
            }
        }
    }
    await ChatMessage.implementation.create({whisper: [gm.id], content: panel("The Prism Falls Silent", `<p>${removed.length} selected entries removed.</p>${removed.length ? "<ul>" + removed.map(name => "<li>" + name + "</li>").join("") + "</ul>" : ""}${failed.length ? "<p>Could not remove:</p><ul>" + failed.map(name => "<li>" + name + "</li>").join("") + "</ul>" : ""}`)});

}

registerItemMacros({
    identifier: "mmmVeryRareDispellingStone",
    name: "Dispelling Stone",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: onDispellingStoneGmCheck},
            {pass: "preambleComplete", priority: 50, macro: onDispellingStoneReview}
        ]
    }
});
