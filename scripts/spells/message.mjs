import {buttons} from "../lib/utilities/prompts.mjs?mmm=c2c558221e75cd487e16";
import {animate, banner, caster, escape, registerSpell, single, utils, words} from "./spell-prompts.mjs?mmm=c2c558221e75cd487e16";

let delivered = new WeakSet();

function owner(actor) {
    let id = actor.type === "npc" ? game.users.activeGM?.id : utils().socketUtils.firstOwner(actor, true);
    let user = game.users.get(id);
    if (!user?.active || (!user.isGM && !actor.testUserPermission(user, "OWNER"))) return;
    if (user.isGM && actor.type !== "npc" && actor.hasPlayerOwner) return;
    return user.id;
}

async function whisper({workflow}) {
    if (workflow.aborted || delivered.has(workflow)) return;
    delivered.add(workflow);
    let target = single(workflow);
    let actor = target?.actor;
    let id = actor && owner(actor);
    if (!id) {
        ui.notifications.warn("Message needs a single target with an active owner, or an active GM for an NPC.");
        return;
    }
    let valid = () => !workflow.aborted && single(workflow) === target && target.actor === actor && owner(actor) === id;
    let sender = caster(workflow, valid);
    let recipient = {userId: id, actorName: actor.name, valid};
    let {item} = workflow;
    let text = await words(sender, item, "compose", "<p>Only <strong>" + escape(target.name) +
        "</strong> will hear you. Check silence and intervening barriers before sending.</p>", "Whisper");
    if (!text || !valid()) return;
    animate(workflow, target, "#95daff", [...new Set([id, game.user.id])]);
    let reply = await words(recipient, item, "reply", "<p><strong>" + escape(workflow.token?.name ?? workflow.actor.name) +
        "</strong> whispers</p><p>“" + escape(text) + "”</p>", "Reply (optional)");
    if (!reply || !valid()) return;
    await buttons(sender, item.name, "<p><strong>" + escape(target.name) + "</strong> replies</p><p>“" +
        escape(reply) + "”</p>", [["Listen", "heard"]], {notice: true, rollMode: "selfroll", reaction: banner(item, "listen")});
}

registerSpell("message", "Message", "1.0", "sound", {rollFinished: whisper});
