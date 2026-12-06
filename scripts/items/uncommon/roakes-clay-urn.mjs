import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {buttons} from "../../prompts.mjs";
import {
    candidates,
    center,
    cr,
    destination,
    flags,
    gmSession,
    label,
    live,
    mod,
    review,
    save,
    warn
} from "../../spirit-items.mjs";

async function privateNote(content, data) {
    return ChatMessage.create({
        content,
        whisper: game.users.filter((u) => u.isGM).map((u) => u.id),
        flags: {[mod]: data}
    });
}

async function useUrn(p) {
    let {item, bearer, scene, name} = p;
    if (!live(bearer) || bearer.actor?.items.get(item.id) !== item) return;
    if (name === "Break Seal") {
        if (!flags(item).sealedSpirit) return;
        let record = await fromUuid(flags(item).sealedSpirit);
        let data = flags(record).sealedToken;
        if (!data) return;
        let token = scene.tokens.find((t) => flags(t).releasedFrom === record.uuid);
        if (!token) {
            let pos = destination(scene, data, center(bearer), false);
            if (!pos) return warn("There is no unoccupied space near the urn. Its spirit remains sealed.");
            let copy = foundry.utils.deepClone(data);
            delete copy._id;
            foundry.utils.setProperty(copy, "flags." + mod + ".releasedFrom", record.uuid);
            [token] = await scene.createEmbeddedDocuments("Token", [{...copy, ...pos}], {
                dnd5e: {autoRollNPCHP: "no"}
            });
        }
        if (token) {
            await item.update({["flags." + mod + ".-=sealedSpirit"]: null});
            await record.delete();
        }
        return;
    }
    let t = scene.tokens.get(p.ids[0]);
    let eligible = () =>
        live(bearer) &&
        bearer.actor?.items.get(item.id) === item &&
        candidates(scene, center(bearer), false).includes(t) &&
        !item.system.uses.spent &&
        !flags(item).sealedSpirit;
    if (!eligible()) return;
    if (name === "Automatic Success" || cr(t) >= 3) {
        await privateNote(label(t) + " automatically succeeds against the urn.", {});
        return;
    }
    if ((await save(t, "wis", 13)) !== false || !eligible() || cr(t) >= 3) return;
    let record = await JournalEntry.create({
        name: item.name + " · " + t.name,
        ownership: {default: 0},
        flags: {[mod]: {sealedToken: t.toObject()}}
    });
    try {
        await item.update({"system.uses.spent": 1, ["flags." + mod + ".sealedSpirit"]: record.uuid});
        await t.delete();
        if (live(t)) throw new Error("The spirit token is still on the scene.");
    } catch (error) {
        if (live(t)) {
            await item.update({"system.uses.spent": 0, ["flags." + mod + ".-=sealedSpirit"]: null});
            await record.delete();
        }
        throw error;
    }
}

export {useUrn};

export async function reviewUrn(item, scene, origin, follow, ids, offered, name, targetId, valid, source) {
    if (name === "Break Seal") {
        if (!flags(item).sealedSpirit) return;
        if (
            (await buttons(
                gmSession(valid),
                item.name,
                source + " is breaking the seal. Release the spirit beside the bearer?",
                [
                    ["Release spirit", "release"],
                    ["Cancel", "cancel"]
                ]
            )) !== "release"
        )
            return;
    } else {
        if (item.system.uses.spent || flags(item).sealedSpirit) return;
        let list = candidates(scene, origin, false);
        if (!list.length) return;
        let nominated = list.find((t) => t.id === targetId);
        let content =
            "Choose the spirit " +
            source +
            " is presenting the urn to. Confirm it can see or hear the bearer. CR 3 or higher succeeds automatically.";
        if (nominated) content += " Selected target: " + label(nominated) + ".";
        ids = await review(list, valid, item.name, content, true);
        if (!ids.length) return;
        let chosen = scene.tokens.get(ids[0]);
        if (!chosen) return;
        if (cr(chosen) === null) {
            let choice = await buttons(
                gmSession(valid),
                item.name,
                "This spirit has no listed CR. Which rule applies?",
                [
                    ["Roll the save", "save"],
                    ["Automatic success", "auto"]
                ]
            );
            if (!choice) return;
            if (choice === "auto") name = "Automatic Success";
        }
    }

    return {follow, origin, ids, offered, name};
}

async function onRoakesClayUrn({workflow}) {
    return await game.modules.get("motos-meticulous-machinations").api.spirits.prepare(workflow);
}

async function onRoakesClayUrnEvent({workflow}) {
    return await game.modules.get("motos-meticulous-machinations").api.spirits.resolve(workflow);
}

registerItemMacros({
    identifier: "mmmUncommonRoakesClayUrn",
    name: "Roake's Clay Urn",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: onRoakesClayUrn},
            {pass: "rollFinished", priority: 50, macro: onRoakesClayUrnEvent}
        ]
    }
});
