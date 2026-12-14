import {registerMedkitRule} from "../../lib/utilities/medkit.mjs?mmm=2fbf96c57a942fd1079a";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";
import {moduleId} from "../../lib/utilities/item.mjs?mmm=2fbf96c57a942fd1079a";
import {ask, promptSession} from "../../lib/utilities/prompts.mjs?mmm=2fbf96c57a942fd1079a";
import {chat, owned, pick, warn} from "../../lib/utilities/activity.mjs?mmm=2fbf96c57a942fd1079a";

let completed = new WeakSet();

async function prepareDisk({workflow: w}) {
    let item = owned(w);

    if (!item || w.aborted) return true;
    if (w.activity.name === "Arm Disk") {
        let trigger = await pick(w, "Select the manufacturer's trigger.", [
            ["Impact", "impact"],
            ["Timed", "timed"],
            ["Proximity (armed after 30 seconds)", "proximity"],
            ["Custom trigger", "custom"]
        ]);
        if (!trigger) return true;
        let time = game.time.worldTime;
        if (trigger === "timed") {
            let reply = await ask(promptSession(w.actor), {
                title: item.name,
                content: "Set the delay in seconds, up to ten minutes.",
                inputs: [["number", [{name: "seconds", label: "Delay"}]]],
                buttons: "okCancel"
            });
            if (!reply?.buttons || String(reply.seconds ?? "").trim() === "" || !Number.isFinite(Number(reply.seconds)) || Number(reply.seconds) < 0 || Number(reply.seconds) > 600) return true;
            time += Number(reply.seconds);
        } else if (trigger === "proximity") time += 30;
        await item.setFlag(moduleId, "armed", {trigger, time});
        await chat(w, "Disk armed. Use Detonate Explosive Disk when the trigger occurs.");
        return true;
    }
    if (w.activity.name === "Identify Payload") {
        await w.actor.rollSkill({skill: "arc", ability: "int", target: 13});
        return true;
    }
    if (w.activity.name === "Disarm Disk") {
        if (!w.actor.system.skills.arc?.value) return warn("Arcana proficiency is required.");
        let [roll] = (await w.actor.rollToolCheck({tool: "thief", ability: "dex", target: 13})) ?? [];
        if (!roll) return true;
        if (roll.total >= 13) await item.update({"system.uses.spent": 1});
        else if (roll.total <= 8) await chat(w, "The disk triggers. Use Detonate Explosive Disk at its location.");
        return true;
    }
    if ((item.flags[moduleId]?.armed?.time ?? 0) > game.time.worldTime)
        return warn("The disk’s arming delay has not elapsed.");
}

async function applyDisk({workflow: w}) {
    if (w.aborted || completed.has(w) || w.activity.type !== "save" || !w.damageRolls?.length) return;
    completed.add(w);
    let total = w.damageRolls?.reduce((sum, roll) => sum + roll.total, 0);
    if (Number.isFinite(total))
        await chat(
            w,
            "Objects and structures in the blast take " + 3 * total + " damage before their own defenses."
        );
}

registerItemMacros({
    identifier: "mmmCommonBlastDisk",
    name: "Blast Disk",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareDisk},
        {pass: "rollFinished", priority: 50, macro: applyDisk}
    ]}
});

registerMedkitRule("blastDiskCommon", ["armed"]);
