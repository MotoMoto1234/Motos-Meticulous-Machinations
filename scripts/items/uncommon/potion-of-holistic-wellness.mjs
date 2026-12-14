import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";

export async function holisticCleansing(
    workflow,
    actorUtils,
    effectUtils,
    genericUtils,
    socketUtils,
    dialogUtils
) {
    if (workflow.aborted || workflow.holisticWellnessResolved) return;
    let targetToken = workflow.targets.first();
    if (workflow.targets.size !== 1 || !targetToken?.actor) {
        ui.notifications.warn("Holistic Wellness needs exactly one recipient.");
        return;
    }
    workflow.holisticWellnessResolved = true;
    let recipient = targetToken.actor;
    let protectedConditions = new Set([
        "grappled",
        "prone",
        "restrained",
        "dead",
        "concentrating",
        CONFIG.specialStatusEffects.CONCENTRATING
    ]);
    if (recipient.system.attributes.hp?.value === 0) {
        protectedConditions.add("bleeding-out").add("stable").add("unconscious");
    }
    let knownConditions = new Set(CONFIG.statusEffects.map((status) => status.id));
    let cleared = new Set();
    let review = new Set();
    let escape = (value) =>
        String(value).replace(/[&<>]/g, (character) => ({"&": "&amp;", "<": "&lt;", ">": "&gt;"})[character]);
    let conditionName = (condition) =>
        game.i18n.localize(CONFIG.statusEffects.find((status) => status.id === condition)?.name ?? condition);
    let effects = actorUtils
        .getEffects(recipient)
        .filter((effect) => effect.active && !effect.flags.dae?.autoCreated);
    for (let effect of effects) {
        let conditions = effectUtils.getConditions(effect);
        if (
            recipient.system.attributes.hp?.value === 0 &&
            /^(bleeding out|stable|unconscious)$/i.test(effect.name)
        )
            continue;
        let removable = Array.from(conditions).filter(
            (condition) => knownConditions.has(condition) && !protectedConditions.has(condition)
        );
        if (!removable.length) continue;
        if (Array.from(conditions).some((condition) => protectedConditions.has(condition))) {
            review.add(effect.name + ": also grants a protected condition; review manually.");
            continue;
        }
        if (!effect.parent.effects.has(effect.id)) continue;
        await genericUtils.remove(effect);
        for (let condition of removable) cleared.add(conditionName(condition) + " (" + effect.name + ")");
    }
    let exhaustion = Number(recipient.system.attributes.exhaustion ?? 0);
    if (exhaustion > 0) {
        await genericUtils.update(recipient, {"system.attributes.exhaustion": 0});
        cleared.add("Exhaustion: " + exhaustion + " → 0");
    }
    let remaining = actorUtils.getEffects(recipient).filter((effect) => effect.active);
    for (let effect of remaining) {
        let conditions = Array.from(effectUtils.getConditions(effect)).filter(
            (condition) => knownConditions.has(condition) && !protectedConditions.has(condition)
        );
        if (!conditions.length) continue;
        if (effect.flags.dae?.autoCreated) continue;
        review.add(effect.name + ": " + conditions.map(conditionName).join(", ") + " remains; review manually.");
    }
    let list = cleared.size
        ? "<ul>" + Array.from(cleared, (entry) => "<li>" + escape(entry) + "</li>").join("") + "</ul>"
        : "<p>No removable condition effects were found.</p>";
    let notes = review.size
        ? '<div style="padding:12px;border-left:3px solid #d3ad60;"><strong>Needs review</strong><ul>' +
          Array.from(review, (entry) => "<li>" + escape(entry) + "</li>").join("") +
          "</ul></div>"
        : "";
    let content = `<section style="background:linear-gradient(145deg,#172b22,#354231);border:1px solid #d8bc77;border-radius:12px;padding:20px;color:#fff5db;line-height:1.55;">
    <div style="color:#e7cd8d;font-size:11px;letter-spacing:2px;">VANILLA &bull; HONEY &bull; A SPRING BREEZE</div>
    <h2 style="color:#fff5db;border:0;"><i class="fas fa-leaf"></i> A Little Wholeness</h2>
    <p>A warm calm settles over <strong>${escape(targetToken.name)}</strong>.</p>
    <div style="background:#ffffff09;border-radius:8px;padding:12px;"><strong>Conditions cleansed</strong>${list}</div>
    ${notes}
    <p style="font-size:12px;color:#e3d8b9;">The potion's 4d8 + 4 healing is handled by its normal healing roll. Grappled, Prone, Restrained, death, and concentration are preserved.</p>
</section>`;
    await ChatMessage.implementation.create({
        content,
        speaker: ChatMessage.implementation.getSpeaker({token: targetToken})
    });
    let owner = socketUtils.firstOwner(recipient);
    await dialogUtils.buttonDialog("Potion of Holistic Wellness", content, [["Breathe easy", "done"]], {
        userId: owner?.active ? owner.id : game.user.id
    });
}

async function onHolisticCleansing({workflow}) {
    let {actorUtils, dialogUtils, effectUtils, genericUtils, socketUtils} = chrisPremades.utils;
    return await holisticCleansing(workflow, actorUtils, effectUtils, genericUtils, socketUtils, dialogUtils);
}

registerItemMacros({
    identifier: "mmmUncommonPotionOfHolisticWellness",
    name: "Potion of Holistic Wellness",
    midi: {
        item: [
            {pass: "rollFinished", priority: 50, macro: onHolisticCleansing}
        ]
    }
});
