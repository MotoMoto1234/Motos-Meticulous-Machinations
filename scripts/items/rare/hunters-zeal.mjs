import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";

async function onCheckHuntersZealRecipient({workflow}) {
    let {genericUtils} = chrisPremades.utils;
    let recipient = workflow.targets.first()?.actor;
    if (workflow.targets.size !== 1 || !recipient) {
        ui.notifications.warn("Choose exactly one recipient for Hunter's Zeal.");
        return true;
    }
    let existing = recipient.effects.find(effect => effect.flags["chris-premades"]?.info?.identifier === "huntersZealEffect");
    if (existing) {
        if (game.time.worldTime >= existing.flags["chris-premades"].huntersZeal.expiresAt) await genericUtils.remove(existing);
        else {
            ui.notifications.warn("Hunter's Zeal is already active on this creature. Finish that effect before using another dose.");
            return true;
        }
    }
}

async function onGrantHuntersZeal({workflow}) {
    let {effectUtils} = chrisPremades.utils;
    let huntersZealEffect = {"name":"Hunter's Zeal","description":"","transfer":false,"disabled":false,"statuses":[],"duration":{"seconds":3600},"changes":[{"key":"system.traits.di.value","value":"poison","mode":2,"priority":20},{"key":"system.traits.ci.value","value":"poisoned","mode":2,"priority":20},{"key":"flags.chris-premades.CR.cursed","value":"1","mode":5,"priority":20}],"flags":{"chris-premades":{"info":{"identifier":"huntersZealEffect","version":"1.0"},macros: {effect: ["mmmRareHuntersZealHunterSZealExhaustion"]}}}};
    if (workflow.aborted) return;
    let recipient = workflow.targets.first()?.actor;
    if (workflow.targets.size !== 1 || !recipient) return;
    let effectData = foundry.utils.deepClone(huntersZealEffect);
    effectData.img = workflow.item.img;
    effectData.duration.startTime = game.time.worldTime;
    effectData.flags["chris-premades"].huntersZeal = {expiresAt: game.time.worldTime + 3600};
    await effectUtils.createEffect(recipient, effectData, {identifier: "huntersZealEffect"});

}

registerItemMacros({
    identifier: "mmmRareHuntersZeal",
    name: "Hunter's Zeal",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: onCheckHuntersZealRecipient},
            {pass: "rollFinished", priority: 50, macro: onGrantHuntersZeal}
        ]
    }
});

async function onHunterSZealExhaustion({trigger}) {
    let {genericUtils} = chrisPremades.utils;
    if (trigger.options?.undo) return;
    let key = Symbol.for("myScripts.huntersZealEnded");
    globalThis[key] ??= new Set();
    if (globalThis[key].has(trigger.entity.uuid)) return;
    globalThis[key].add(trigger.entity.uuid);
    try {
        let recipient = trigger.entity.parent;
        let exhaustion = Number(recipient.system.attributes.exhaustion ?? 0) + 1;
        await genericUtils.update(recipient, {"system.attributes.exhaustion": exhaustion});
        let name = recipient.name.replace(/[&<>]/g, character => ({"&": "&amp;", "<": "&lt;", ">": "&gt;"})[character]);
        await ChatMessage.implementation.create({speaker: ChatMessage.implementation.getSpeaker({actor: recipient}),
            content: `<p><strong>Hunter's Zeal ends.</strong> ${name} gains 1 Exhaustion (now ${exhaustion}).</p>`});
    } catch (error) {
        globalThis[key].delete(trigger.entity.uuid);
        throw error;
    }
}

registerItemMacros({
    identifier: "mmmRareHuntersZealHunterSZealExhaustion",
    name: "Hunter's Zeal Exhaustion",
    effect: [
        {
            pass: "deleted",
            priority: 50,
            macro: onHunterSZealExhaustion
        }
    ]
});
