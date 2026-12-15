import * as distance from "../lib/utilities/distance.mjs?mmm=e2c636f045d744196ea5";

let moduleId = "motos-meticulous-machinations";
let preference = "preferMMM";
let history = "medkitCompendiums";
let packs = ["machinations-items", "machinations-spells", "machinations-class-features",
    "machinations-species-traits", "machinations-feats"];
let pending = Promise.resolve();

Hooks.once("init", () => {
    let mod = game.modules.get(moduleId);
    mod.api = {...mod.api, distance};
    game.settings.register(moduleId, preference, {
        name: "MMM.PreferMMM.Name", hint: "MMM.PreferMMM.Hint",
        scope: "world", config: true, type: Boolean, default: false, onChange: schedule
    });
    game.settings.register(moduleId, history, {scope: "world", config: false, type: Object, default: {}});
});

async function synchronize() {
    if (!game.users.activeGM?.isSelf || !game.modules.get("chris-premades")?.active) return;
    let available = packs.filter(name => game.packs.get(moduleId + "." + name)?.metadata.type === "Item");
    if (!available.length) return;
    let current = game.settings.get("chris-premades", "additionalCompendiums");
    if (!current || typeof current !== "object" || Array.isArray(current)) return;
    let prefer = game.settings.get(moduleId, preference);
    let previous = game.settings.get(moduleId, history);
    let saved = {...previous};
    let next = {...current};
    let priorities = Object.values(current).filter(Number.isFinite);
    let last = Math.max(49, ...priorities);
    let enabled = [];
    for (let name of available) {
        let id = moduleId + "." + name;
        if (!Object.hasOwn(saved, name)) {
            if (!Object.hasOwn(next, id)) next[id] = ++last;
            saved[name] = null;
        }
        let priority = next[id];
        if (!Number.isFinite(priority)) {
            saved[name] = null;
            continue;
        }
        let prior = saved[name]?.assigned === priority ? saved[name].prior : priority;
        enabled.push({name, id, prior});
    }

    let managed = new Set(enabled.map(pack => pack.id));
    let others = Object.keys(next).filter(id => !managed.has(id)).map(id => next[id]).filter(Number.isFinite);
    let ceiling = others.length ? Math.ceil(Math.min(...others)) - 1 : Infinity;
    enabled.sort((a, b) => a.prior - b.prior);
    for (let {name, id, prior} of enabled.reverse()) {
        let assigned = prefer && others.length ? Math.min(prior, ceiling) : prior;
        ceiling = Math.ceil(assigned) - 1;
        next[id] = assigned;
        saved[name] = assigned === prior ? null : {prior, assigned};
    }
    if (enabled.some(({id}) => next[id] !== current[id])) {
        await chrisPremades.utils.genericUtils.setCPRSetting("additionalCompendiums", next);
    }
    if (JSON.stringify(saved) !== JSON.stringify(previous)) await game.settings.set(moduleId, history, saved);
}

function schedule() {
    if (!game.ready || !game.users.activeGM?.isSelf) return;
    pending = pending.then(synchronize).catch(error => {
        console.error("MMM could not configure CPR Additional Compendiums.", error);
        ui.notifications.warn("MMM could not update CPR’s Additional Compendiums. Check the console and reload to retry.");
    });
    return pending;
}

Hooks.once("cprReady", schedule);
for (let event of ["createSetting", "updateSetting"]) Hooks.on(event, setting => {
    if (setting.key === "chris-premades.additionalCompendiums" && game.settings.get(moduleId, preference)) return schedule();
});
