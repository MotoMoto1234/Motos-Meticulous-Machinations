import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";

export async function heightenedSenses(workflow, genericUtils, effectUtils) {
    
    if (workflow.aborted) return;
    let targetToken = workflow.targets.first();
    if (workflow.targets.size !== 1 || !targetToken?.actor) {
        ui.notifications.warn("Paranoia needs exactly one recipient.");
        return;
    }
    let recipient = targetToken.actor;
    let existing = recipient.effects.find(
        (effect) => effect.flags["chris-premades"]?.info?.identifier === "paranoiaEffect"
    );
    let effectData = {
        name: "Paranoia",
        img: workflow.item.img,
        description: "",
        transfer: false,
        disabled: false,
        duration: {seconds: 28800, startTime: game.time.worldTime},
        changes: [{key: "system.traits.ci.value", mode: 2, value: "surprised", priority: 20}],
        flags: {
            "chris-premades": {
                info: {identifier: "paranoiaEffect", version: "1.0"},
                paranoia: {expiresAt: game.time.worldTime + 28800},
                macros: {d20: ["mmmCommonParanoiaAFleetingSuspicion"], item: ["mmmCommonParanoiaAFleetingSuspicion"]}
            }
        }
    };
    if (existing) {
        effectData.flags["chris-premades"].paranoia = {
            ...existing.flags["chris-premades"].paranoia,
            expiresAt: game.time.worldTime + 28800
        };
        await genericUtils.update(existing, effectData);
    } else await effectUtils.createEffect(recipient, effectData, {identifier: "paranoiaEffect"});
    ui.notifications.info("Paranoia: the recipient cannot be surprised for 8 hours. Something feels wrong...");
}

async function onHeightenedSenses({workflow}) {
    let {effectUtils, genericUtils} = chrisPremades.utils;
    return await heightenedSenses(workflow, genericUtils, effectUtils);
}

registerItemMacros({
    identifier: "mmmCommonParanoia",
    name: "Paranoia",
    midi: {
        item: [
            {pass: "rollFinished", priority: 50, macro: onHeightenedSenses}
        ]
    }
});

async function onAFleetingSuspicion({trigger, message}) {
    let {dialogUtils, genericUtils, socketUtils} = chrisPremades.utils;
    let chance = 0.15;
    let cooldownMs = 5 * 60 * 1000;
    let messages = [
        "You counted everyone before entering. Count again.",
        "You turn before the sound comes. Nothing is there. Nothing you can see.",
        "For a moment, your shadow seems reluctant to follow.",
        "Someone almost says your name. Almost.",
        "You have the sudden, absolute urge to check behind you.",
        "Your own breathing sounds a little too close to your ear.",
        "You remember closing that door. You are almost certain.",
        "The silence feels rehearsed.",
        "A familiar face seems unfamiliar for the length of a blink.",
        "You could swear the room held its breath when you did.",
        "Something about your reflection suggests it noticed you first.",
        "You feel watched. When you look, the feeling politely moves behind you."
    ];
    let equipmentMessages = [
        "Your fingers close around the weapon. For a moment, something closes its fingers over yours.",
        "You check the buckle twice. You cannot remember checking it the first time.",
        "The familiar weight of your equipment feels reassuring. Why does that worry you?",
        "You reach for your gear and hesitate, suddenly certain it has been moved."
    ];
    if (!trigger.entity.active) return;
    let expiresAt = trigger.entity.flags["chris-premades"]?.paranoia?.expiresAt;
    if (Number.isFinite(expiresAt) && game.time.worldTime >= expiresAt) return;
    let owner = socketUtils.firstOwner(trigger.entity.parent);
    if (!owner?.active) return;
    let key = Symbol.for("myScripts.paranoiaDialogs");
    globalThis[key] ??= new Set();
    if (globalThis[key].has(trigger.entity.uuid)) return;
    let now = Date.now();
    let previous = trigger.entity.flags["chris-premades"]?.paranoia ?? {};
    if (now - (previous.lastShown ?? 0) < cooldownMs || Math.random() >= chance) return;
    globalThis[key].add(trigger.entity.uuid);
    try {
        let pool = trigger.item ? equipmentMessages : messages;
        if (trigger.item?.type !== "weapon") pool = pool.filter(message => !message.includes("weapon"));
        let options = pool.filter(message => message !== previous.lastMessage);
        let chosen = options[Math.floor(Math.random() * options.length)];
        await genericUtils.update(trigger.entity, {
            "flags.chris-premades.paranoia.lastShown": now,
            "flags.chris-premades.paranoia.lastMessage": chosen
        });
        let content = `<section style="background:radial-gradient(ellipse at top,#30233b,#100f16);border:1px solid #746285;border-radius:12px;padding:24px;color:#e6ddeb;line-height:1.7;text-align:center;">
        <div style="font-size:10px;letter-spacing:4px;color:#b297c5;">SOMETHING IS WRONG</div>
        <div style="font-size:28px;color:#b9a3cc;margin:14px;"><i class="fas fa-eye"></i></div>
        <p style="font-family:Georgia,serif;font-size:19px;">${chosen}</p>
        <p style="font-size:11px;color:#9a8ba5;margin-top:22px;">Paranoia &bull; A fleeting suspicion, not a revealed fact.</p>
    </section>`;
        dialogUtils.buttonDialog("Did you hear that?", content, [["Look over your shoulder", "done"]], {userId: owner.id})
            .catch(error => console.error("Paranoia dialog", error))
            .finally(() => globalThis[key].delete(trigger.entity.uuid));
    } catch (error) {
        globalThis[key].delete(trigger.entity.uuid);
        throw error;
    }
}

async function onUnsettlingEquipment({trigger, message}) {
    let {dialogUtils, genericUtils, socketUtils} = chrisPremades.utils;
    let chance = 0.15;
    let cooldownMs = 5 * 60 * 1000;
    let messages = [
        "You counted everyone before entering. Count again.",
        "You turn before the sound comes. Nothing is there. Nothing you can see.",
        "For a moment, your shadow seems reluctant to follow.",
        "Someone almost says your name. Almost.",
        "You have the sudden, absolute urge to check behind you.",
        "Your own breathing sounds a little too close to your ear.",
        "You remember closing that door. You are almost certain.",
        "The silence feels rehearsed.",
        "A familiar face seems unfamiliar for the length of a blink.",
        "You could swear the room held its breath when you did.",
        "Something about your reflection suggests it noticed you first.",
        "You feel watched. When you look, the feeling politely moves behind you."
    ];
    let equipmentMessages = [
        "Your fingers close around the weapon. For a moment, something closes its fingers over yours.",
        "You check the buckle twice. You cannot remember checking it the first time.",
        "The familiar weight of your equipment feels reassuring. Why does that worry you?",
        "You reach for your gear and hesitate, suddenly certain it has been moved."
    ];
    if (!trigger.entity.active) return;
    let expiresAt = trigger.entity.flags["chris-premades"]?.paranoia?.expiresAt;
    if (Number.isFinite(expiresAt) && game.time.worldTime >= expiresAt) return;
    let owner = socketUtils.firstOwner(trigger.entity.parent);
    if (!owner?.active) return;
    let key = Symbol.for("myScripts.paranoiaDialogs");
    globalThis[key] ??= new Set();
    if (globalThis[key].has(trigger.entity.uuid)) return;
    let now = Date.now();
    let previous = trigger.entity.flags["chris-premades"]?.paranoia ?? {};
    if (now - (previous.lastShown ?? 0) < cooldownMs || Math.random() >= chance) return;
    globalThis[key].add(trigger.entity.uuid);
    try {
        let pool = trigger.item ? equipmentMessages : messages;
        if (trigger.item?.type !== "weapon") pool = pool.filter(message => !message.includes("weapon"));
        let options = pool.filter(message => message !== previous.lastMessage);
        let chosen = options[Math.floor(Math.random() * options.length)];
        await genericUtils.update(trigger.entity, {
            "flags.chris-premades.paranoia.lastShown": now,
            "flags.chris-premades.paranoia.lastMessage": chosen
        });
        let content = `<section style="background:radial-gradient(ellipse at top,#30233b,#100f16);border:1px solid #746285;border-radius:12px;padding:24px;color:#e6ddeb;line-height:1.7;text-align:center;">
        <div style="font-size:10px;letter-spacing:4px;color:#b297c5;">SOMETHING IS WRONG</div>
        <div style="font-size:28px;color:#b9a3cc;margin:14px;"><i class="fas fa-eye"></i></div>
        <p style="font-family:Georgia,serif;font-size:19px;">${chosen}</p>
        <p style="font-size:11px;color:#9a8ba5;margin-top:22px;">Paranoia &bull; A fleeting suspicion, not a revealed fact.</p>
    </section>`;
        dialogUtils.buttonDialog("Did you hear that?", content, [["Look over your shoulder", "done"]], {userId: owner.id})
            .catch(error => console.error("Paranoia dialog", error))
            .finally(() => globalThis[key].delete(trigger.entity.uuid));
    } catch (error) {
        globalThis[key].delete(trigger.entity.uuid);
        throw error;
    }
}

registerItemMacros({
    identifier: "mmmCommonParanoiaAFleetingSuspicion",
    name: "A Fleeting Suspicion",
    d20: [
        {
            pass: "postEvaluation",
            priority: 100,
            macro: onAFleetingSuspicion
        }
    ],
    item: [
        {
            pass: "actorEquipped",
            priority: 100,
            macro: onUnsettlingEquipment
        }
    ]
});
