import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";

export async function castWithSubtleCrystal(workflow, trigger, actorUtils, dialogUtils) {
    if (workflow.aborted) return;
    if (Number(trigger.entity.system.quantity) < 1) return;
    let eligible = (spell) =>
        Array.from(spell.system.activities).filter(
            (activity) =>
                activity.activation.type === "action" &&
                Number(activity.activation.value ?? 1) === 1 &&
                !activity.midiProperties?.automationOnly
        );
    let spells = actorUtils.getCastableSpells(workflow.actor).filter((spell) => eligible(spell).length);
    if (!spells.length) {
        ui.notifications.warn("No castable one-action spells were found.");
        return;
    }
    let content = `<section style="background:linear-gradient(145deg,#0b172c,#213d57);border:1px solid #80cbea;border-radius:12px;padding:18px;color:#edfaff;line-height:1.55;">
    <div style="letter-spacing:3px;color:#8bdcf4;font-size:11px;">A THOUGHT WITHOUT A SOUND</div>
    <h2 style="border:0;color:#edfaff;"><i class="fas fa-gem"></i> Mind Crystal: Subtle</h2>
    <p>Choose a spell with a casting time of <strong>1 action</strong>. This casting needs no verbal or somatic components. Material components still apply.</p>
    <p style="padding:12px;background:#ffffff0b;border-left:3px solid #e3bf77;color:#f6dfaf;"><strong>Do not use this crystal if you intend to use any Metamagic option on this spell.</strong> Only one mind crystal may modify the casting.</p>
    <p>By choosing a spell, you confirm you are holding this crystal and will follow those restrictions. Once casting begins, one crystal is consumed and <strong>50 gp</strong> is added to your currency.</p>
</section>`;
    let selection = await dialogUtils.selectDocumentDialog("Mind Crystal (Subtle)", content, spells, {
        showSpellLevel: true,
        sortAlphabetical: true,
        addNoneDocument: true
    });
    if (!selection) return;
    let activities = eligible(selection);
    let activityId = activities[0].id;
    if (activities.length > 1) {
        activityId = await dialogUtils.selectDialog("Choose Spell Activity", content, {
            label: "One-action activity",
            name: "activity",
            options: {options: activities.map((activity) => ({value: activity.id, label: activity.name}))}
        });
        if (!activityId) return;
    }
    let spellCopy = selection.clone(
        {
            "system.properties": Array.from(selection.system.properties).filter(
                (property) => !["vocal", "verbal", "somatic"].includes(property)
            )
        },
        {keepId: true}
    );
    spellCopy.updateSource({
        "flags.chris-premades.macros.midi.item": [...new Set([...(spellCopy.flags["chris-premades"]?.macros?.midi?.item ?? []), "mmmSpendSubtleCrystal"])],
        "flags.chris-premades.subtleCrystalSource": trigger.entity.id
    });
    await MidiQOL.completeActivityUse(
        spellCopy.system.activities.get(activityId),
        {
            consume: {resources: true, spellSlot: true},
            consumeUsage: true,
            midiOptions: {
                targetUuids: Array.from(game.user.targets).map((target) => target.document.uuid),
                configureDialog: true
            }
        },
        {configure: true}
    );
}

async function onCastWithSubtleCrystal({workflow, trigger}) {
    let {actorUtils, dialogUtils} = chrisPremades.utils;
    return await castWithSubtleCrystal(workflow, trigger, actorUtils, dialogUtils);
}

registerItemMacros({
    identifier: "mmmCommonMindCrystalSubtle",
    name: "Mind Crystal (Subtle)",
    midi: {
        item: [
            {pass: "rollFinished", priority: 50, macro: onCastWithSubtleCrystal}
        ]
    }
});

async function spendCrystal({workflow}) {
    let {genericUtils} = chrisPremades.utils;
    if (workflow.aborted || workflow.subtleCrystalConsumed) return;
    let crystal = workflow.actor.items.get(workflow.item.flags["chris-premades"]?.subtleCrystalSource);
    if (!crystal || Number(crystal.system.quantity) < 1) {
        workflow.aborted = true;
        ui.notifications.warn("The Subtle Mind Crystal is no longer available. Casting stopped; check any spell resources already consumed.");
        return;
    }
    workflow.subtleCrystalConsumed = true;
    if (Number(crystal.system.quantity) > 1) await genericUtils.update(crystal, {"system.quantity": Number(crystal.system.quantity) - 1});
    else await genericUtils.remove(crystal);
    await genericUtils.update(workflow.actor, {"system.currency.gp": Number(workflow.actor.system.currency.gp ?? 0) + 50});
    ui.notifications.info("Subtle Mind Crystal used: verbal and somatic components removed for this casting. Added 50 gp to the caster's currency.");
}

registerItemMacros({
    identifier: "mmmSpendSubtleCrystal", name: "Mind Crystal (Subtle)",
    midi: {item: [{pass: "preambleComplete", priority: 1, macro: spendCrystal}]}
});
