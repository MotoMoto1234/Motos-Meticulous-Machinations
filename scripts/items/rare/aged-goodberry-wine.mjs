import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=e2c636f045d744196ea5";

async function onWineRecipientCheck({workflow}) {
    let recipient = workflow.targets.first()?.actor;
    if (workflow.targets.size !== 1 || !recipient) {
        ui.notifications.warn("Choose exactly one creature to drink a serving of Aged Goodberry Wine.");
        workflow.aborted = true;
        return;
    }
    if (recipient.items.some(item => item.flags["chris-premades"]?.info?.identifier === "agedGoodberryWineRecovery")) {
        ui.notifications.warn("Finish this creature's existing wine Hit Dice session before serving another dose.");
        workflow.aborted = true;
    }
}

async function onDrinkAgedGoodberryWine({workflow}) {
    let {effectUtils, genericUtils, itemUtils, socketUtils, workflowUtils} = chrisPremades.utils;
    let wineRecoveryFeature = {"name":"Wine — Spend Hit Dice","type":"feat","img":"icons/consumables/drinks/wine-amphora-clay-red.webp","system":{"uses":{"max":"1","spent":0,"recovery":[]},"description":{"value":""},"activities":{"wineRecovery0001":{"_id":"wineRecovery0001","name":"Spend Hit Dice","type":"utility","activation":{"type":"special","value":0,"override":true},"consumption":{"targets":[{"type":"itemUses","target":"","value":"1","scaling":{"mode":""}}],"spellSlot":false},"target":{"affects":{"type":"self","count":"1"},"template":{},"prompt":false,"override":true},"range":{"units":"self","override":true},"roll":{"prompt":false,"visible":false},"effects":[],"midiProperties":{"confirmTargets":"never"}}}},"flags":{"chris-premades":{"info":{"identifier":"agedGoodberryWineRecovery","version":"1.0"},macros: {midi: {item: ["mmmRareAgedGoodberryWineWineHitDiceSession"]}}}}};
    if (workflow.aborted || workflow.targets.size !== 1) return;
    let target = workflow.targets.first();
    let recipient = target.actor;
    if (!recipient) return;
    let data = workflow.item.effects.get("PKMrTlcrxBd0C4TH").toObject();
    delete data._id;
    data.duration.startTime = game.time.worldTime;
    data.flags["chris-premades"].agedGoodberryWine = {expiresAt: game.time.worldTime + 3600};
    let effect = recipient.effects.find(effect => effect.flags["chris-premades"]?.info?.identifier === "agedGoodberryWineEffect");
    if (effect) await genericUtils.update(effect, data);
    else effect = await effectUtils.createEffect(recipient, data, {identifier: "agedGoodberryWineEffect"});
    let feature = foundry.utils.deepClone(wineRecoveryFeature);
    feature.flags["chris-premades"].agedGoodberryWine = {effectUuid: effect.uuid};
    let [created] = await itemUtils.createItems(recipient, [feature], {parentEntity: effect});
    let owner = socketUtils.firstOwner(recipient);
    if (!owner?.active) {
        ui.notifications.warn("The wine's bonuses are active. Use Wine — Spend Hit Dice from the recipient's sheet when an owner is available.");
        return;
    }
    await workflowUtils.completeItemUse(created, {consumeUsage: true}, {asUser: owner.id, checkGMStatus: true, configureDialog: false,
        targetUuids: [target.document.uuid], workflowOptions: {targetConfirmation: "none", allowIncapacitated: true}});

}

registerItemMacros({
    identifier: "mmmRareAgedGoodberryWine",
    name: "Aged Goodberry Wine",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: onWineRecipientCheck},
            {pass: "rollFinished", priority: 50, macro: onDrinkAgedGoodberryWine}
        ]
    }
});

async function onWineHitDiceSession({workflow}) {
    let {dialogUtils, genericUtils, socketUtils} = chrisPremades.utils;
    if (workflow.aborted) return;
    let effect = await fromUuid(workflow.item.flags["chris-premades"]?.agedGoodberryWine?.effectUuid);
    if (!effect?.active || game.time.worldTime >= effect.flags["chris-premades"].agedGoodberryWine.expiresAt) {
        ui.notifications.warn("This wine recovery session has expired.");
        await genericUtils.remove(workflow.item);
        return;
    }
    let owner = socketUtils.firstOwner(workflow.actor);
    if (!owner?.active) return;
    let panel = text => `<section style="padding:18px;border:1px solid #c5a072;border-radius:14px;background:linear-gradient(140deg,#331425,#552536,#323e2b);color:#f9ebdf;line-height:1.6;overflow-wrap:anywhere;"><div style="font-size:10px;letter-spacing:3px;color:#e6c19c;">AGED GOODBERRY WINE · BERRIES & BLOSSOMS</div><h2 style="border:0;color:#f5d4bd;">A Restorative Vintage</h2>${text}</section>`;
    let used = 0;
    try {
        while (workflow.actor.items.has(workflow.item.id) && effect.active && game.time.worldTime < effect.flags["chris-premades"].agedGoodberryWine.expiresAt) {
            let pools = new Map();
            if (workflow.actor.type === "npc") {
                let hd = workflow.actor.system.attributes.hd;
                if (hd.value > 0) pools.set("d" + hd.denomination, hd.value);
            } else {
                for (let cls of workflow.actor.system.attributes.hd.classes) {
                    let hd = cls.system.hd;
                    if (hd.value > 0) pools.set(hd.denomination, (pools.get(hd.denomination) ?? 0) + hd.value);
                }
            }
            let hp = workflow.actor.system.attributes.hp;
            let content = panel(`<p><strong>HP: ${hp.value} / ${hp.effectiveMax}</strong></p><p>Spend any number of available Hit Dice, one at a time. Each heals normally, including your Constitution modifier and applicable Hit Die features, plus <strong>1 extra HP</strong>.</p><p>You have spent <strong>${used}</strong> Hit Dice during this serving.</p><p>For one hour: <strong>+1d4 to Wisdom and Charisma ability checks and saving throws</strong>, including skills using those abilities. This serving also nourishes you for one day.</p><p style="font-size:12px;color:#ddc1b4;">This does not complete a short rest or restore other resources. Close this window or choose Finished to stop spending dice.</p>`);
            let buttons = [...pools].map(([die, count]) => [`Spend 1${die} (${count} available)`, die]);
            buttons.push([pools.size ? "Finished — keep remaining Hit Dice" : "No Hit Dice available — finish", "finish"]);
            let choice = await dialogUtils.buttonDialog("Aged Goodberry Wine — Spend Hit Dice", content, buttons, {userId: owner.id});
            if (!pools.has(choice)) break;
            let rolls = await workflow.actor.rollHitDie({denomination: choice, rolls: [{parts: ["1"], data: workflow.actor.getRollData()}]}, {configure: false},
                {data: {flavor: "Aged Goodberry Wine — Hit Die healing + 1 extra HP"}});
            if (!rolls?.length) break;
            used++;
        }
    } finally {
        if (workflow.actor.items.has(workflow.item.id)) await genericUtils.remove(workflow.item);
    }
}

registerItemMacros({
    identifier: "mmmRareAgedGoodberryWineWineHitDiceSession",
    name: "Wine Hit Dice Session",
    midi: {
        item: [
            {
                pass: "rollFinished",
                priority: 50,
                macro: onWineHitDiceSession
            }
        ]
    }
});
