import {sceneFeet} from "../../lib/utilities/distance.mjs?mmm=4f20b322f76d35425579";
import {animate, choose, exclusive, field, mod, owned, remove, state, update, utils, warn} from "./adventuring-gear.mjs?mmm=4f20b322f76d35425579";

function profile(item) {
    let id = item.system.identifier || item.name.toLowerCase();
    if (id === "torch" || state(item).gear === "torch") return {radius: 20, duration: 3600};
    if (id === "candle") return {radius: 5, duration: 3600};
    if (id === "lamp") return {radius: 15};
    if (/^(lantern-?bullseye|bullseye-?lantern)$/.test(id)) return {radius: 60, angle: 90};
    if (/^(lantern|lantern-?hooded|hooded-?lantern)$/.test(id)) return {radius: 30};
}

function flame(item) {
    return item.actor.effects.find(effect => state(effect).lightSource === item.uuid);
}

function remaining(item) {
    let light = state(item).gearLight;
    if (!light) return 0;
    let elapsed = light.since == null ? 0 : Math.max(0, game.time.worldTime - light.since);
    return Math.max(0, light.seconds - elapsed);
}

export function lit(item) {
    return remaining(item) > 0 && !!flame(item)?.active;
}

export async function pickLight(w, mode) {
    let items = w.actor.items.filter(item => {
        let p = profile(item);
        if (!p || (!p.duration && !item.system.quantity)) return false;
        if (mode === "fuel") return !p.duration && !remaining(item);
        if (mode === "douse") return lit(item);
        return !lit(item) && (remaining(item) || (p.duration && item.system.quantity));
    });
    if (!items.length) return warn(mode === "fuel" ? "No empty lamp or lantern is available." :
        mode === "douse" ? "No flame is burning." : "No light is ready. Fill empty lamps and lanterns with Oil first.");
    let id = await choose(w, "Choose a light source.", items.map(item => [item.name + " · " +
        Math.ceil((remaining(item) || profile(item).duration || 21600) / 60) + " min", item.id]));
    let item = items.find(item => item.id === id);
    if (item) return tend(w, item, mode);
}

export async function tend(w, item, mode) {
    if (!w.token) return warn("Select a token to tend its light.");
    return exclusive(item, async () => {
        if (!owned(item) || !owned(w.item) || item.actor !== w.actor) return;
        let p = profile(item);
        if (!p) return;
        let seconds = remaining(item);
        let old = flame(item);
        if (mode === "fuel") {
            if (p.duration || seconds || !item.system.quantity || w.item.system.quantity < 1) return warn("No oil can be added.");
            await update(w.item, {"system.quantity": w.item.system.quantity - 1});
            try { await update(item, {[field("gearLight")]: {seconds: 21600, since: null}}); }
            catch (error) {
                await update(w.item, {"system.quantity": w.item.system.quantity + 1});
                throw error;
            }
            animate(w);
            return;
        }
        if (mode === "douse") {
            if (!old) return warn("The flame is already out.");
            await update(item, {[field("gearLight")]: {seconds, since: null}});
            await remove(old);
            return;
        }
        if (lit(item)) return warn("This light is already burning.");
        let fresh = !seconds && !!p.duration;
        if ((!seconds && !fresh) || ((!p.duration || fresh) && item.system.quantity < 1)) return warn("No fuel remains.");
        if (old) await remove(old);
        if (fresh) seconds = p.duration;
        let scene = w.token.document.parent;
        let changes = [["bright", sceneFeet(scene, p.radius), 4], ["dim", sceneFeet(scene, p.radius * 2), 4],
            ["color", "#ff973e", 5], ["alpha", 0.22, 5], ["animation", JSON.stringify({type: "torch", speed: 3, intensity: 4}), 5]];
        if (p.angle) changes.push(["angle", p.angle, 5]);
        let effect = await utils().effectUtils.createEffect(item.actor, {
            name: item.name + " · Lit", img: item.img, origin: item.uuid, transfer: false,
            flags: {[mod]: {lightSource: item.uuid}}, duration: {seconds},
            changes: changes.map(([key, value, mode]) => ({key: "ATL.light." + key, value: String(value), mode, priority: 30}))
        }, {parentEntity: item, animate: false});
        if (!effect) return;
        let patch = {[field("gearLight")]: {seconds, since: game.time.worldTime}};
        if (fresh) patch["system.quantity"] = item.system.quantity - 1;
        try { await update(item, patch); }
        catch (error) {
            await remove(effect);
            throw error;
        }
        if (!game.modules.get("ATL")?.active) warn("Enable Active Token Effects (ATL) for mechanical token lighting.");
        if (w.item !== item) animate(w);
        if (state(item).gear === "torch") animate(w, w.token, item, effect);
    });
}
