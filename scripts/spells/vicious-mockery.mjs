import {animate, caster, escape, registerSpell, setting, single, words} from "./spell-prompts.mjs?mmm=c2c558221e75cd487e16";

let spoken = new WeakSet();

async function insult({workflow}) {
    let target = single(workflow);
    if (!target?.actor || workflow.aborted || spoken.has(workflow)) return;
    spoken.add(workflow);
    let {item, actor, token, chatCard} = workflow;
    let valid = () => !workflow.aborted && single(workflow) === target;
    if (!setting(item, "composeInsult")) return;
    let text = await words(caster(workflow, valid), item, "insult",
        "<p>What do you say to <strong>" + escape(target.name) +
        "</strong>? Your line goes to chat. Leave it blank to cast silently at the table.</p>", "Taunt");
    if (!text || !valid()) return;
    let whisper = token?.document.hidden || target.document.hidden || chatCard?.blind ?
        game.users.filter(user => user.isGM).map(user => user.id) : chatCard?.whisper ?? [];
    await ChatMessage.implementation.create({speaker: ChatMessage.implementation.getSpeaker({actor, token: token?.document}),
        content: "<p><em>“" + escape(text).replaceAll("[", "&#91;").replaceAll("@", "&#64;") + "”</em></p>",
        whisper, blind: !!chatCard?.blind});
}

function impact({workflow}) {
    let target = single(workflow);
    if (!workflow.aborted && target && workflow.failedSaves.has(target)) animate(workflow, target, "#ff74bd");
}

registerSpell("viciousMockery", "Vicious Mockery", "1.0", "sound", {preambleComplete: insult, rollFinished: impact}, [
    {category: "mechanics", type: "checkbox", value: "composeInsult", label: "Offer to post a taunt in chat", default: true}
]);
