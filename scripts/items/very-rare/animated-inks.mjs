import {prepareTattoo} from "../uncommon/animated-inks.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {withinFeet} from "../../lib/utilities/distance.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {owned, warn} from "../../lib/utilities/activity.mjs?mmm=fcf2b8787cae4e4d8ac9";

let pending = new WeakSet();
let isInk = item => item?.flags?.["chris-premades"]?.info?.identifier === "animatedInksVeryRare";
let crLabel = value => ({0.125: "1/8", 0.25: "1/4", 0.5: "1/2"}[value] ?? String(value));

function chooseCreature(entries) {
    let selected;
    return foundry.applications.api.DialogV2.wait({
        window: {title: "Animated Inks · Bind Tattoo", icon: "fa-solid fa-feather-pointed"},
        position: {width: 520}, classes: ["mmm-ink-picker"], modal: false,
        content: `<section class="mmm-ink-book">
            <header><strong>Choose your tattoo</strong><span>CR 7 or lower</span></header>
            <p>This creature is bound to the ink until your attunement ends.</p>
            <input type="search" aria-label="Search creatures" placeholder="Search by name or CR, e.g. CR 1/2">
            <small aria-live="polite"></small>
            <div class="mmm-ink-list" role="radiogroup" aria-label="Creatures"></div>
        </section>`,
        buttons: [
            {action: "bind", label: "Bind Tattoo", icon: "fa-solid fa-feather-pointed", disabled: true, callback: () => selected},
            {action: "cancel", label: "Cancel", default: true, callback: () => false}
        ],
        render: (event, dialog) => {
            let root = dialog.element;
            let search = root.querySelector("input[type=search]");
            let bind = root.querySelector("button[data-action=bind]");
            let list = root.querySelector(".mmm-ink-list");
            let status = root.querySelector(".mmm-ink-book small");
            let rows = entries.map(entry => {
                let cr = "CR " + crLabel(entry.system.details.cr);
                let label = document.createElement("label");
                label.innerHTML = '<input type="radio" name="tattoo"><img alt="" loading="lazy"><span></span><b></b>';
                label.querySelector("input").value = entry._id;
                let image = label.querySelector("img");
                image.addEventListener("error", () => image.removeAttribute("src"), {once: true});
                if (entry.img) image.src = entry.img;
                label.querySelector("span").textContent = entry.name;
                label.querySelector("b").textContent = cr;
                return {label, name: entry.name.toLowerCase(), cr: cr.toLowerCase()};
            });
            function filter() {
                let query = search.value.trim().toLowerCase();
                let matches = query.startsWith("cr ") ? rows.filter(row => row.cr === query)
                    : rows.filter(row => row.name.includes(query) || row.cr.includes(query));
                let checked = list.querySelector("input:checked");
                if (checked && !matches.some(row => row.label.contains(checked))) checked.checked = false;
                list.replaceChildren(...matches.map(row => row.label));
                list.scrollTop = 0;
                status.textContent = matches.length ? matches.length + " of " + rows.length + " creatures" : "No matches. Try another name or CR.";
                selected = list.querySelector("input:checked")?.value;
                bind.disabled = !selected;
            }
            search.addEventListener("input", filter);
            search.addEventListener("keydown", event => { if (event.key === "Enter") event.preventDefault(); });
            list.addEventListener("change", event => {
                selected = event.target.value;
                bind.disabled = false;
            });
            filter();
            search.focus();
        }
    });
}

async function prepare(context) {
    let {workflow} = context;
    let item = owned(workflow);
    if (!item || pending.has(item)) return true;
    if (workflow.activity.type === "summon" && !workflow.activity.getUsageToken())
        return warn("Place the tattoo wearer on the scene before animating the tattoo.");
    pending.add(item);
    try {
        return await prepareTattoo(context, 7, chooseCreature);
    } finally {
        pending.delete(item);
    }
}

registerItemMacros({
    identifier: "mmmVeryRareAnimatedInks",
    name: "Animated Inks (Very Rare)",
    midi: {item: [{pass: "preItemRoll", priority: 50, macro: prepare}]}
});

function occupied(holder, position) {
    let spaces = holder.getOccupiedGridSpaceOffsets(position);
    let size = holder.getSize(position);
    return holder.parent.tokens.some(token => {
        if (token.elevation !== position.elevation) return false;
        if (spaces.length) return token.getOccupiedGridSpaceOffsets().some(cell =>
            spaces.some(space => cell.i === space.i && cell.j === space.j));
        let other = token.getSize();
        return position.x < token.x + other.width && token.x < position.x + size.width &&
            position.y < token.y + other.height && token.y < position.y + size.height;
    });
}

Hooks.on("dnd5e.preSummonToken", (activity, profile, config) => {
    if (!isInk(activity.item)) return;
    let holder = activity.getUsageToken();
    if (!holder || holder.parent !== canvas.scene) return false;
    let {x, y, elevation, prototypeToken: {width, height, shape}} = config.placement;
    let position = {x, y, elevation, width, height, shape};
    let distance = canvas.grid.measurePath([holder.getCenterPoint(), holder.getCenterPoint(position)]).distance;
    if (!withinFeet(distance, 60, holder.parent) || occupied(holder, position)) {
        warn("Choose an unoccupied space within 60 feet of the wearer. You can retry from the summon card.");
        return false;
    }
});

let shown = new WeakSet();
Hooks.on("dnd5e.postSummon", async (activity, profile, tokens) => {
    if (!isInk(activity.item) || !tokens.length || shown.has(tokens[0])) return;
    shown.add(tokens[0]);
    try {
        let {itemUtils} = chrisPremades.utils;
        if (!globalThis.Sequence || !itemUtils.getConfig(activity.item, "playAnimation")) return;
        let key = itemUtils.getConfig(activity.item, "inkManifestation");
        if (!key || (key.startsWith("jb2a.") && !globalThis.Sequencer?.Database?.entryExists(key))) return;
        let target = tokens[0].object;
        if (target) await new Sequence().effect().file(key).atLocation(target).scaleToObject(2).play();
    } catch (error) {
        console.warn("MMM Animated Inks", error);
    }
});
