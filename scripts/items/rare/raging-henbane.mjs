import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";

async function onRagingHenbaneTurnReminders({trigger}) {
    let {dialogUtils, genericUtils, socketUtils} = chrisPremades.utils;
    if (!trigger.entity.active || !trigger.token?.actor) return;
    if (trigger.entity.updateDuration().remaining <= 0) return;
    let turnKey = `${trigger.token.combatant?.combat?.id}:${trigger.currentRound}:${trigger.currentTurn}`;
    if (trigger.entity.flags["chris-premades"]?.ragingHenbane?.lastTurn === turnKey) return;
    let owner = socketUtils.firstOwner(trigger.token.actor);
    let gm = game.users.get(socketUtils.gmID());
    if (!gm?.active || !gm.isGM) gm = game.users.find(user => user.active && user.isGM);
    let recipients = new Map();
    if (owner?.active) recipients.set(owner.id, owner.isGM ? "combined" : "player");
    if (gm) recipients.set(gm.id, owner?.id === gm.id ? "combined" : "gm");
    if (!recipients.size) return;
    await genericUtils.update(trigger.entity, {"flags.chris-premades.ragingHenbane.lastTurn": turnKey});
    let name = String(trigger.token.name).replace(/[&<>]/g, character => ({"&": "&amp;", "<": "&lt;", ">": "&gt;"})[character]);
    let prompts = [];
    for (let [userId, role] of recipients) {
        let intro = role === "player" ? `<strong>${name}</strong>, the black mushroom stirs in your blood. Your turn begins with a violent urge.`
            : `<strong>${name}</strong> starts their turn under <strong>Raging Henbane</strong>. ${role === "gm" ? "The owner is also receiving a reminder." : "Resolve this reminder for the creature you control."}`;
        let content = `<section style="box-sizing:border-box;padding:19px;border:1px solid #ab843f;border-radius:14px;background:linear-gradient(145deg,#151b13,#303322,#352018);color:#eee7d4;line-height:1.6;overflow-wrap:anywhere;">
        <div style="font-size:10px;letter-spacing:3px;color:#c5b46d;">RAGING HENBANE · THE BLACK BLOOM</div>
        <h2 style="border:0;color:#e7c579;">${role === "player" ? "The Hunger Commands" : "A Violent Turn Begins"}</h2>
        <p>${intro}</p>
        <p>If at least one creature is within the <strong>reach or range of the currently-held weapon</strong>, immediately spend a <strong>Reaction</strong> to make <strong>one weapon attack</strong> against a <strong>randomly determined eligible creature</strong>.</p>
        <p><strong>Allies are eligible too.</strong> Determine the creatures in reach/range, randomly select one, then resolve the attack and mark the Reaction used. If none are eligible, no attack is required.</p>
        <p style="font-size:12px;color:#d4c9a8;">This is a reminder: it does not select targets, roll attacks, or spend a Reaction. If the creature cannot take a Reaction, resolve that restriction with the GM.</p>
        <p style="font-size:12px;color:#d4c9a8;">While active: resistance to nonmagical bludgeoning, piercing, and slashing damage. Duration: 1 minute.</p>
    </section>`;
        prompts.push(dialogUtils.buttonDialog("Raging Henbane — " + (role === "player" ? "Turn Reminder" : "GM Reminder"), content,
            [[role === "player" ? "Understood — resolve the urge" : "Understood — oversee the Reaction", "acknowledge"]], {userId}));
    }
    await Promise.allSettled(prompts);

}

registerItemMacros({
    identifier: "mmmRareRagingHenbaneRagingHenbaneEffect",
    name: "Raging Henbane",
    combat: [
        {pass: "turnStart", priority: 100, macro: onRagingHenbaneTurnReminders}
    ]
});
