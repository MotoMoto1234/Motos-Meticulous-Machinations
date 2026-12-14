let moduleId = "motos-meticulous-machinations";
let setting = "combatAmmunitionReminder";
let lowAmmoThreshold = 5;
let rounds = new Map();
let dialogs = new Map();
let escape = value => foundry.utils.escapeHTML(value ?? "");

function ammunition(actor) {
    return actor.items.filter(item => item.type === "consumable" && item.system.type?.value === "ammo")
        .map(item => {
            let quantity = Number(item.system.quantity);
            return {name: item.name, quantity: Number.isFinite(quantity) ? Math.max(0, quantity) : 0};
        })
        .sort((left, right) => left.name.localeCompare(right.name));
}

function combatCharacters(combat, isGM) {
    let actors = new Map();
    for (let combatant of combat.combatants) {
        let actor = combatant.actor;
        if (actor?.type !== "character") continue;
        if (!isGM && (!actor.testUserPermission(game.user, "OWNER") ||
            !actor.items.some(item => item.type === "weapon" && item.system.properties.has("amm")))) continue;
        if (!actors.has(actor.uuid)) actors.set(actor.uuid, {actor, ammo: ammunition(actor)});
    }
    return Array.from(actors.values()).sort((left, right) => left.actor.name.localeCompare(right.actor.name));
}

function badge(quantity) {
    let color = quantity === 0 ? "#ffb2a4" : quantity <= lowAmmoThreshold ? "#ffd181" : "#c3dfce";
    let label = quantity === 0 ? "EMPTY" : quantity <= lowAmmoThreshold ? "LOW" : "READY";
    return `<span style="color:${color};font-size:10px;letter-spacing:1px;white-space:nowrap;">${label}</span>`;
}

function playerContent(entries) {
    return entries.map(({actor, ammo}) => `<section style="margin-top:16px;">
        <h3 style="margin:0 0 10px;border:0;color:#f5e4c5;font-family:Georgia,serif;font-size:21px;overflow-wrap:anywhere;">${escape(actor.name)}</h3>
        ${ammo.length ? ammo.map(({name, quantity}) => `<div style="display:flex;align-items:center;gap:14px;padding:10px 12px;margin:6px 0;background:#ffffff08;border:1px solid #b9955738;border-radius:7px;">
            <strong style="flex:none;font-size:28px;color:#f5e4c5;font-variant-numeric:tabular-nums;min-width:38px;text-align:center;">${quantity}</strong>
            <div style="flex:1;min-width:0;"><div style="color:#eee4d4;overflow-wrap:anywhere;">${escape(name)}</div><div style="font-size:11px;color:#bbae99;">remaining in inventory</div></div>${badge(quantity)}
        </div>`).join("") : `<p style="color:#bbae99;margin:8px 0;">No ammunition carried.</p>`}
    </section>`).join("");
}

function gmContent(entries) {
    let cell = "padding:7px 6px;border-bottom:1px solid #b9955729;vertical-align:top;overflow-wrap:anywhere;";
    let compact = "width:1%;white-space:nowrap;text-align:right;";
    let rows = entries.map(({actor, ammo}) => {
        if (!ammo.length) return `<tr><th scope="row" style="${cell}color:#f5e4c5;text-align:left;font-weight:600;">${escape(actor.name)}</th><td colspan="3" style="${cell}color:#bbae99;">No ammunition carried</td></tr>`;
        return ammo.map(({name, quantity}, index) => `<tr>
            ${index === 0 ? `<th scope="rowgroup" rowspan="${ammo.length}" style="${cell}color:#f5e4c5;text-align:left;font-weight:600;">${escape(actor.name)}</th>` : ""}
            <td style="${cell}color:#eee4d4;">${escape(name)}</td>
            <td style="${cell}${compact}color:#f5e4c5;font-weight:700;font-variant-numeric:tabular-nums;">${quantity}</td>
            <td style="${cell}text-align:right;">${badge(quantity)}</td>
        </tr>`).join("");
    }).join("");
    return `<table style="width:100%;table-layout:auto;border-collapse:collapse;background:transparent;margin:12px 0 0;font-size:12px;">
        <thead><tr style="color:#c5aa7c;text-align:left;font-size:10px;letter-spacing:1px;white-space:nowrap;">
            <th style="${cell}">NAME</th><th style="${cell}">AMMO</th><th style="${cell}${compact}">LEFT</th><th style="${cell}${compact}">STATUS</th>
        </tr></thead><tbody>${rows}</tbody></table>`;
}

async function showReport(combat) {
    let isGM = game.user.isGM;
    let entries = combatCharacters(combat, isGM);
    if (!entries.length) return;
    let priorDialog = dialogs.get(combat.id);
    if (priorDialog) await priorDialog.close();
    let content = `<section style="background:radial-gradient(ellipse at top right,#3d3424 0%,#201e1b 50%,#151716 100%);border:1px solid #a88a54;border-radius:10px;padding:16px;color:#eee4d4;line-height:1.4;overflow-wrap:anywhere;">
        <div style="font-size:10px;letter-spacing:3px;color:#cfb27d;">${isGM ? "THE QUARTERMASTER’S LEDGER" : "BEFORE THE FIRST VOLLEY"}</div>
        <h2 style="font-family:Georgia,serif;font-size:${isGM ? "24px" : "28px"};color:#f5e4c5;border:0;margin:8px 0 4px;">${isGM ? "Ammunition Muster" : "Check Your Quiver"}</h2>
        <p style="font-size:12px;color:#bbae99;margin:0 0 12px;">${escape(combat.name ?? "Combat")} &bull; ${isGM ? `${entries.length} PC${entries.length === 1 ? "" : "s"} in the encounter` : "Combat begins. Make every shot count."}</p>
        <div style="max-height:${isGM ? "60vh" : "52vh"};overflow-y:auto;">${isGM ? gmContent(entries) : playerContent(entries)}</div>
        <p style="font-size:10px;color:#bbae99;border-top:1px solid #b9955738;padding-top:10px;margin:14px 0 0;text-wrap:balance;">Starting inventory &bull; Low at ${lowAmmoThreshold} or fewer &bull; No ammo consumed</p>
    </section>`;
    let dialog = new foundry.applications.api.DialogV2({
        window: {title: isGM ? "Ammunition Muster — GM" : "Check Your Quiver", resizable: true},
        position: {width: Math.min(isGM ? 540 : 400, Math.max(300, globalThis.innerWidth - 40))},
        content,
        buttons: [{action: "dismiss", label: isGM ? "Ledger Reviewed" : "Ready for Battle", icon: "fa-solid fa-check", default: true}],
        modal: false
    });
    if (!isGM && game.settings.get(moduleId, "enhancedMidiDialogs")) {
        dialog.addEventListener("render", () => {
            dialog.element.dataset.mmmMidiDialog = "ammunition";
            let footer = dialog.element.querySelector(".dialog-form > .form-footer");
            footer?.classList.add("dialog-buttons");
            footer?.querySelector("button[data-action=dismiss]")?.classList.add("dialog-button");
        });
    }
    dialog.addEventListener("close", () => {
        if (dialogs.get(combat.id) === dialog) dialogs.delete(combat.id);
    }, {once: true});
    dialogs.set(combat.id, dialog);
    try {
        await dialog.render({force: true});
    } catch (error) {
        if (dialogs.get(combat.id) === dialog) dialogs.delete(combat.id);
        throw error;
    }
}

Hooks.once("init", () => {
    game.settings.register(moduleId, setting, {
        name: "MMM.CombatAmmunitionReminder.Name", hint: "MMM.CombatAmmunitionReminder.Hint",
        scope: "world", config: true, type: Boolean, default: false
    });
});

Hooks.once("ready", () => {
    for (let combat of game.combats) rounds.set(combat.id, combat.round ?? 0);
});

Hooks.on("createCombat", combat => rounds.set(combat.id, combat.round ?? 0));

Hooks.on("deleteCombat", combat => {
    rounds.delete(combat.id);
    let dialog = dialogs.get(combat.id);
    if (dialog) void dialog.close().catch(error => console.error("Machinations ammunition reminder", error));
});

Hooks.on("updateCombat", (combat, changed) => {
    if (!Object.hasOwn(changed, "round")) return;
    let previousRound = rounds.get(combat.id);
    let currentRound = combat.round ?? 0;
    rounds.set(combat.id, currentRound);
    if (previousRound !== 0 || currentRound <= 0 || !game.settings.get(moduleId, setting)) return;
    void showReport(combat).catch(error => {
        console.error("Machinations ammunition reminder", error);
        ui.notifications.error("The ammunition report could not open. See the console for details.");
    });
});
