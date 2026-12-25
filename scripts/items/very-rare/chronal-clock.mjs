import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {identifier, moduleId} from "../../lib/utilities/item.mjs?mmm=4f20b322f76d35425579";
import {claim, state, update} from "../../lib/utilities/effect.mjs?mmm=4f20b322f76d35425579";
import {registerMedkitRule} from "../../lib/utilities/medkit.mjs?mmm=4f20b322f76d35425579";
import {warn} from "../../lib/utilities/activity.mjs?mmm=4f20b322f76d35425579";

let dialogs = new Map();
let dials = new Map();
let switching = new Set();
let numbers = ["XII", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI"];
let sphere = item => identifier(item) === "chronalSphere";
let lit = item => item.system.equipped && state(item).clockRunning;

function reading() {
    let {hour, minute, second} = game.time.components;
    let {minutesPerHour, secondsPerMinute} = game.time.calendar.days;
    let seconds = second / secondsPerMinute;
    let minutes = (minute + seconds) / minutesPerHour;
    let hours = (hour % 12 + minutes) / 12;
    let text = [hour, minute, Math.floor(second)].map(n => String(n).padStart(2, "0")).join(":");
    return {hours, minutes, seconds, text};
}

function display(dialog, item, time) {
    let root = dialog.element?.querySelector(".mmm-timepiece");
    if (!root) return;
    for (let hand of ["hours", "minutes", "seconds"]) root.style.setProperty("--" + hand, time[hand] + "turn");
    root.querySelector("output").textContent = time.text;
    for (let {activityId, name} of item.flags["chris-premades"].castActivities) {
        let field = root.querySelector(`[data-spell="${CSS.escape(activityId)}"]`);
        if (!field) continue;
        let spent = item.system.activities.get(activityId)?.uses.spent > 0;
        field.classList.toggle("spent", spent);
        field.textContent = name + (spent ? " · spent" : " · ready");
    }
}

async function openClock(item) {
    let dial = numbers.map((number, i) => `<span style="--step:${i * 30}deg">${number}</span>`).join("");
    let spells = item.flags["chris-premades"].castActivities.map(({activityId}) =>
        `<span data-spell="${foundry.utils.escapeHTML(activityId)}"></span>`).join("");
    let dialog = new foundry.applications.api.DialogV2({
        window: {title: "Chronal Sphere", icon: "fa-solid fa-clock"}, classes: ["mmm-chronal-sphere"],
        position: {width: 344}, modal: false,
        content: `<section class="mmm-timepiece">
            <div class="dial" aria-hidden="true">${dial}
                <i class="hours"></i><i class="minutes"></i><i class="seconds"></i>
            </div>
            <output aria-label="World time"></output>
            <div class="charges">${spells}</div>
        </section>`,
        buttons: [{action: "dismiss", label: "Dismiss", default: true}]
    });
    dialog.addEventListener("close", () => {
        if (dialogs.get(item.uuid)?.dialog === dialog) dialogs.delete(item.uuid);
    }, {once: true});
    dialogs.set(item.uuid, {dialog, item});
    await dialog.render({force: true});
    if (lit(item)) display(dialog, item, reading());
    else await dialog.close();
}

function clearDial(token) {
    let dial = dials.get(token);
    dials.delete(token);
    if (dial && !dial.destroyed) dial.destroy();
}

function paint(token, dial, time) {
    if (token.destroyed || dial.destroyed) return clearDial(token);
    let size = Math.min(token.w, token.h);
    dial.position.set(token.w - size * 0.19, token.h - size * 0.19);
    dial.scale.set(size / 108);
    dial.clear().lineStyle(1.6, 0xffd383, 0.96).beginFill(0x0b2330, 0.85).drawCircle(0, 0, 19).endFill();
    function line(angle, inner, outer, width, color) {
        let x = Math.sin(angle * 2 * Math.PI), y = -Math.cos(angle * 2 * Math.PI);
        dial.lineStyle(width, color).moveTo(inner * x, inner * y).lineTo(outer * x, outer * y);
    }
    for (let i = 0; i < 12; i++) line(i / 12, i % 3 ? 15.5 : 13.5, 17, 1.3, 0xffd383);
    line(time.hours, -2, 9, 3, 0xffdb91);
    line(time.minutes, -2, 13, 2, 0xa2f6ff);
    line(time.seconds, -3, 15, 0.85, 0xff995c);
}

function sync(token) {
    if (token.isPreview || !token.actor || token.destroyed) return clearDial(token);
    let item = token.actor.items.find(i => state(i).clockRunning && sphere(i) && lit(i));
    if (!item || !globalThis.chrisPremades?.utils?.itemUtils?.getConfig(item, "playAnimation")) return clearDial(token);
    let dial = dials.get(token);
    if (!dial || dial.destroyed) {
        dial = token.addChild(new PIXI.Graphics());
        dial.eventMode = "none";
        dial.zIndex = 20;
        dials.set(token, dial);
    }
    paint(token, dial, reading());
}

Hooks.on("drawToken", sync);
Hooks.on("refreshToken", (token, flags) => {
    if (flags.refreshSize && dials.has(token)) sync(token);
});
Hooks.on("destroyToken", clearDial);
Hooks.on("updateWorldTime", () => {
    if (!dialogs.size && !dials.size) return;
    let time = reading();
    for (let {dialog, item} of dialogs.values()) display(dialog, item, time);
    for (let [token, dial] of dials) paint(token, dial, time);
});

for (let hook of ["createItem", "updateItem", "deleteItem"]) Hooks.on(hook, item => {
    if (!sphere(item) || !item.actor) return;
    let open = dialogs.get(item.uuid);
    if (open) {
        if (hook === "deleteItem" || !lit(item)) void open.dialog.close();
        else display(open.dialog, item, reading());
    }
    for (let token of item.actor.getActiveTokens()) sync(token);
});

async function wind(item, token) {
    try {
        let {itemUtils} = chrisPremades.utils;
        if (!globalThis.Sequence || !itemUtils.getConfig(item, "playAnimation")) return;
        let file = itemUtils.getConfig(item, "clockFlare")?.trim();
        if (!file || (file.startsWith("jb2a.") && !globalThis.Sequencer?.Database?.entryExists(file))) return;
        await new Sequence().effect().file(file).atLocation(token).scaleToObject(1.55)
            .duration(2100).fadeIn(300).fadeOut(650).play();
    } catch (error) {
        console.warn("MMM Chronal Sphere", error);
    }
}

function check({workflow}) {
    if (!workflow.item.system.equipped) return warn("Equip the Chronal Sphere to speak its command word.");
}

async function toggle({workflow}) {
    let item = workflow.actor.items.get(workflow.item.id);
    if (!item?.system.equipped || workflow.aborted || switching.has(item.uuid) || !claim(workflow, "chronalClock")) return;
    switching.add(item.uuid);
    try {
        let running = !state(item).clockRunning;
        await update(item, {["flags." + moduleId + ".clockRunning"]: running});
        if (!running) return;
        void wind(item, workflow.token);
        await openClock(item);
    } finally {
        switching.delete(item.uuid);
    }
}

registerMedkitRule("chronalSphere", ["clockRunning"]);
registerItemMacros({
    identifier: "mmmChronalClock", name: "Chronal Sphere",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: check, activities: ["mmmChronalClock"]},
        {pass: "rollFinished", priority: 50, macro: toggle, activities: ["mmmChronalClock"]}
    ]}
});
