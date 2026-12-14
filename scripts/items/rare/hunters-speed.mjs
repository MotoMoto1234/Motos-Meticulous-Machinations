import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";

async function onDrinkHunterSpeed({workflow}) {
    let {effectUtils, genericUtils, rollUtils} = chrisPremades.utils;
    if (workflow.aborted || workflow.targets.size !== 1) return;
    let target = workflow.targets.first();
    if (!target.actor) return;
    let roll = await rollUtils.rollDice("1d4");
    let extraAttacks = roll.total + 1;
    let data = workflow.item.effects.get("3pKyg8n1diSVsBqI").toObject();
    delete data._id;
    data.name = `Hunter's Speed (+${extraAttacks} attacks)`;
    data.duration.startTime = game.time.worldTime;
    data.flags["chris-premades"].huntersSpeed = {extraAttacks, d4: roll.total, expiresAt: game.time.worldTime + 60, muted: false, lastTurn: null, doseId: foundry.utils.randomID()};
    let existing = target.actor.effects.find(effect => effect.flags["chris-premades"]?.info?.identifier === "huntersSpeedEffect");
    if (existing) await genericUtils.update(existing, data);
    else await effectUtils.createEffect(target.actor, data, {identifier: "huntersSpeedEffect"});
    await roll.toMessage({speaker: ChatMessage.implementation.getSpeaker({token: target}),
        flavor: `<strong>Hunter's Speed:</strong> +${extraAttacks} additional attacks each time you take the Attack action, and a 90-foot flying speed, for one minute. Add these attacks to your normal Attack action count.`});

}

async function onHunterSpeedTurnReminder({trigger}) {
    let {dialogUtils, genericUtils, socketUtils} = chrisPremades.utils;
    if (!trigger.entity.active || !trigger.token?.actor) return;
    let state = trigger.entity.flags["chris-premades"]?.huntersSpeed;
    if (!state || state.muted || game.time.worldTime >= state.expiresAt) return;
    let turnKey = `${trigger.token.combatant?.combat?.id}:${trigger.currentRound}:${trigger.currentTurn}`;
    if (state.lastTurn === turnKey) return;
    let owner = socketUtils.firstOwner(trigger.token.actor);
    if (!owner?.active) return;
    await genericUtils.update(trigger.entity, {"flags.chris-premades.huntersSpeed.lastTurn": turnKey});
    let extra = state.extraAttacks;
    let doseId = state.doseId;
    let content = `<section style="padding:19px;border:1px solid #caa25c;border-radius:14px;background:linear-gradient(140deg,#29251b,#33434a,#594122);color:#fbefd4;line-height:1.6;overflow-wrap:anywhere;"><div style="font-size:10px;letter-spacing:3px;color:#efd296;">HUNTER'S SPEED · WINGS OF OBOJIMA</div><h2 style="border:0;color:#ffe0a0;">The Hunter Takes Flight</h2><div style="font-size:30px;text-align:center;font-weight:bold;color:#ffe0a0;">+${extra} ATTACKS</div><p>Whenever you take the <strong>Attack action</strong>, add <strong>${extra} attacks</strong> to the number you normally make.</p><p><strong>Total = your usual Attack action attacks + ${extra}.</strong><br>If you normally make 1 attack: ${extra + 1} total.<br>If you normally make 2 attacks: ${extra + 2} total.</p><p>Your dose rolled <strong>${state.d4}</strong> on its d4. This result stays fixed for the dose; it is not rerolled each turn.</p><p><strong>Flying speed: 90 feet</strong> (a higher existing speed is preserved). This does not grant extra Actions or add attacks to Reactions or Bonus Actions.</p><p style="font-size:12px;color:#dfd1b5;">Hiding reminders does not end the potion. A fresh dose enables reminders again.</p></section>`;
    let result = await dialogUtils.buttonDialog("Hunter's Speed — Turn Reminder", content,
        [["Got it — remind me next turn", "keep"], ["Don't remind me again for this dose", "mute"]], {userId: owner.id});
    if (result !== "mute") return;
    let current = trigger.token.actor.effects.get(trigger.entity.id);
    if (current?.flags["chris-premades"]?.huntersSpeed?.doseId !== doseId) return;
    await genericUtils.update(current, {"flags.chris-premades.huntersSpeed.muted": true});

}

registerItemMacros({
    identifier: "mmmRareHuntersSpeed",
    name: "Hunter's Speed",
    midi: {
        item: [
            {pass: "rollFinished", priority: 50, macro: onDrinkHunterSpeed}
        ]
    }
});

registerItemMacros({
    identifier: "mmmRareHuntersSpeedHuntersSpeedEffect",
    name: "Hunter's Speed",
    combat: [
        {pass: "turnStart", priority: 100, macro: onHunterSpeedTurnReminder}
    ]
});
