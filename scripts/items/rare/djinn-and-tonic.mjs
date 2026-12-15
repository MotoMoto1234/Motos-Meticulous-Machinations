import {withinFeet, sceneFeet, pushInScene, feetLabel} from "../../lib/utilities/distance.mjs?mmm=809d70322e7e450942f5";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";

async function onDjinnTonicCheck({workflow}) {
    if (workflow.item.flags["chris-premades"]?.djinnVariant !== "rare") return;
    let recipient = workflow.targets.first()?.actor;
    if (recipient?.effects.some(effect => effect.active && effect.flags["chris-premades"]?.info?.identifier === "djinnTonicGas")) {
        ui.notifications.warn("This creature already has Djinn and Tonic's Gaseous Form. End it before using another rare dose.");
        workflow.aborted = true;
    }
}

async function onDrinkDjinnAndTonic({workflow}) {
    let {dialogUtils, effectUtils, genericUtils, itemUtils, socketUtils} = chrisPremades.utils;
    let djinnEndFeature = {"name":"End Gaseous Form — Djinn and Tonic","type":"feat","img":"icons/consumables/potions/bottle-round-flask-fumes-purple.webp","system":{"activities":{"djinnEndForm0001":{"_id":"djinnEndForm0001","type":"utility","name":"End Gaseous Form","activation":{"type":"action","value":1,"override":true},"consumption":{"targets":[],"spellSlot":false},"range":{"units":"self","override":true},"target":{"affects":{"type":"self","count":"1"},"template":{},"prompt":false,"override":true},"roll":{"prompt":false,"visible":false},"effects":[]}},"description":{"value":""}},"flags":{"chris-premades":{"info":{"identifier":"djinnTonicEndForm","version":"1.0"},macros: {midi: {item: ["mmmRareDjinnAndTonicEndDjinnGaseousForm"]}}}}};
    if (workflow.aborted || workflow.targets.size !== 1) return;
    let recipientToken = workflow.targets.first();
    let recipient = recipientToken.actor;
    if (!recipient) return;
    let rare = workflow.item.flags["chris-premades"].djinnVariant === "rare";
    let breezeData = workflow.item.effects.get("djinnBreezeEff01").toObject();
    delete breezeData._id;
    breezeData.duration.startTime = game.time.worldTime;
    breezeData.flags["chris-premades"].djinn = {expiresAt: game.time.worldTime + 3600};
    let oldBreeze = recipient.effects.find(effect => effect.flags["chris-premades"]?.info?.identifier === "djinnTonicBreeze");
    if (oldBreeze) await genericUtils.update(oldBreeze, breezeData);
    else await effectUtils.createEffect(recipient, breezeData, {identifier: "djinnTonicBreeze"});
    if (rare) {
        let gasData = workflow.item.effects.get("djinnGasEffect01").toObject();
        delete gasData._id;
        gasData.duration.startTime = game.time.worldTime;
        gasData.flags["chris-premades"].djinn = {expiresAt: game.time.worldTime + 600, tokenUuid: recipientToken.document.uuid};
        let gas = await effectUtils.createEffect(recipient, gasData, {identifier: "djinnTonicGas"});
        let feature = foundry.utils.deepClone(djinnEndFeature);
        feature.flags["chris-premades"].djinn = {effectUuid: gas.uuid};
        await itemUtils.createItems(recipient, [feature], {parentEntity: gas, favorite: true});
    }
    let owner = socketUtils.firstOwner(recipient);
    if (!owner?.active) return;
    let content = `<section style="padding:18px;border-radius:14px;border:1px solid #91c7b4;background:linear-gradient(145deg,#182e32,#273d48,#344337);color:#edf8f1;line-height:1.6;overflow-wrap:anywhere;"><div style="font-size:10px;letter-spacing:3px;color:#b9ddbd;">DJINN AND TONIC · JUNIPER & MIST</div><h2 style="border:0;color:#daf1db;">A Drink with Atmosphere</h2><p>A magical breeze tousles your hair and clothing dramatically for <strong>one hour</strong>. Juniper, elderberry, peach, and lavender linger on your tongue.</p><p><strong>The alcohol affects you twice as much</strong> as an ordinary beverage. Resolve intoxication with the GM; no condition or numerical penalty is imposed.</p>${rare ? "<p>You also become mist for <strong>10 minutes, without concentration</strong>. You have 10-foot flight, nonmagical damage resistance, and advantage on Strength, Dexterity, and Constitution saves.</p><p>You cannot attack or cast spells. Speaking, manipulating objects, carrying equipment as mist, and slipping through narrow openings require normal table adjudication.</p><p>Use <strong>End Gaseous Form</strong> on your sheet as an Action to return early. The form also ends at 0 HP. When it ends, nearby Large-or-smaller creatures—including allies—face a DC 15 Strength save against a 10-foot push and Prone.</p>" : ""}</section>`;
    await dialogUtils.buttonDialog(workflow.item.name, content, [["Let the breeze take me", "ok"]], {userId: owner.id});

}

async function onDjinnTonicRematerialization({trigger}) {
    let {actorUtils, dialogUtils, effectUtils, socketUtils, tokenUtils, workflowUtils} = chrisPremades.utils;
    let djinnBurstFeature = {"name":"Djinn and Tonic — Rematerialization","type":"feat","img":"icons/consumables/potions/bottle-round-flask-fumes-purple.webp","system":{"activities":{"djinnBurstSave01":{"type":"save","_id":"djinnBurstSave01","sort":0,"activation":{"type":"special","value":0,"override":true},"consumption":{"targets":[],"spellSlot":false},"description":{},"duration":{"units":"inst","override":true},"effects":[],"flags":{},"range":{"value":30,"units":"ft","override":true},"target":{"affects":{"type":"creature","count":"","choice":false},"template":{},"override":true,"prompt":false},"uses":{"max":"","spent":0,"recovery":[]},"visibility":{"level":{},"requireAttunement":false,"requireIdentification":false,"requireMagic":false},"damage":{"parts":[],"onSave":"none"},"save":{"ability":["str"],"dc":{"calculation":"","formula":"15"}},"useConditionText":"","useConditionReason":"","effectConditionText":"","macroData":{"name":"","command":""},"ignoreTraits":{"idi":false,"idr":false,"idv":false,"ida":false,"idm":false},"midiProperties":{"ignoreTraits":[],"triggeredActivityId":"none","triggeredActivityConditionText":"","triggeredActivityTargets":"targets","triggeredActivityRollAs":"self","confirmTargets":"never","automationOnly":false,"identifier":"","autoConsume":false,"forceConsumeDialog":"default","forceRollDialog":"default","forceDamageDialog":"default","autoTargetType":"any","autoTargetAction":"default","otherActivityCompatible":true,"otherActivityAsParentType":true,"displayActivityName":false,"rollMode":"default","chooseEffects":false,"toggleEffect":false,"ignoreFullCover":false,"removeChatButtons":"default","magicEffect":false,"magicDamage":false,"noConcentrationCheck":false,"skipConcentrationCheck":false,"autoCEEffects":"default","triggeredActivityConsume":true,"triggeredActivityConfigure":true},"isOverTimeFlag":false,"overTimeProperties":{"saveRemoves":true,"preRemoveConditionText":"","postRemoveConditionText":"","rollAs":"target"},"otherActivityId":"none","otherActivityAsParentType":true,"friendlySave":"default","name":"Rematerialization"}}},"flags":{"chris-premades":{"info":{"identifier":"djinnTonicRematerialization","version":"1.0"}}}};
    if (trigger.options?.undo || !trigger.entity.flags["chris-premades"]?.djinn) return;
    let recipient = trigger.entity.parent;
    let sourceDocument = await fromUuid(trigger.entity.flags["chris-premades"].djinn.tokenUuid);
    let source = sourceDocument?.object ?? actorUtils.getFirstToken(recipient);
    if (!source?.document || source.document.parent.id !== canvas.scene?.id) {
        ui.notifications.warn("Djinn and Tonic has ended, but its recipient has no token on the active canvas. Resolve the 30-foot rematerialization burst manually.");
        await ChatMessage.implementation.create({whisper: [socketUtils.gmID()], content: "<p><strong>Djinn and Tonic:</strong> Gaseous Form ended. No usable token was available. Manually resolve DC 15 Strength saves for Large-or-smaller creatures within 30 feet; failures are pushed 10 feet and knocked Prone.</p>"});
        return;
    }
    let targets = source.document.parent.tokens.filter(document => document.actor && document.actor.uuid !== recipient.uuid && ["tiny", "sm", "med", "lg"].includes(document.actor.system.traits.size))
        .map(document => document.object).filter(token => token && withinFeet(tokenUtils.getDistance(source, token, {wallsBlock: true}), 30, source.document.parent));
    let owner = socketUtils.firstOwner(recipient);
    if (owner?.active) {
        let content = `<section style="padding:18px;border-radius:14px;border:1px solid #91c7b4;background:linear-gradient(145deg,#182e32,#354e59,#344337);color:#edf8f1;line-height:1.6;"><div style="font-size:10px;letter-spacing:3px;color:#b9ddbd;">DJINN AND TONIC · REMATERIALIZATION</div><h2 style="border:0;color:#daf1db;">A Most Dramatic Return</h2><p>Your mist gathers into solid form with a roaring rush of air!</p><p><strong>${targets.length} nearby creature${targets.length === 1 ? "" : "s"}</strong> must make a <strong>DC 15 Strength save</strong>. On a failure, each is pushed <strong>${feetLabel(10)} away</strong> and knocked <strong>Prone</strong>.</p><p>Large and smaller creatures are affected, including allies. Walls limit the burst and forced movement. Your one-hour dramatic breeze continues for its remaining duration.</p></section>`;
        dialogUtils.buttonDialog("Djinn and Tonic — A Rush of Air", content, [["A spectacular entrance", "ok"]], {userId: owner.id}).catch(error => console.error("Djinn and Tonic notice failed", error));
    }
    if (!targets.length) return;
    let result = await workflowUtils.syntheticItemDataRoll(djinnBurstFeature, recipient, targets, {options: {workflowOptions: {allowIncapacitated: true}}});
    if (!result || result.aborted) return ui.notifications.warn("Rematerialization saves were cancelled. Resolve the burst manually.");
    for (let target of result.failedSaves) {
        await effectUtils.applyConditions(target.actor, ["prone"]);
        await pushInScene(source, target, sceneFeet(source.document.parent, 10));
    }

}

async function onDjinnGaseousFormRestrictions({workflow, trigger}) {
    let {workflowUtils} = chrisPremades.utils;
    if (!trigger.entity.active) return;
    if (workflow.item.type === "spell" || workflowUtils.isAttackType(workflow, "attack")) {
        ui.notifications.warn("Gaseous Form prevents attacks and spellcasting. Use End Gaseous Form to return first.");
        workflow.aborted = true;
    }
}

registerItemMacros({
    identifier: "mmmRareDjinnAndTonic",
    name: "Djinn and Tonic",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: onDjinnTonicCheck},
            {pass: "rollFinished", priority: 50, macro: onDrinkDjinnAndTonic}
        ]
    }
});

registerItemMacros({
    identifier: "mmmRareDjinnAndTonicDjinnAndTonicGaseousFormEffect",
    name: "Djinn and Tonic",
    effect: [
        {pass: "deleted", priority: 50, macro: onDjinnTonicRematerialization}
    ],
    midi: {
        actor: [
            {pass: "preItemRoll", priority: 1, macro: onDjinnGaseousFormRestrictions}
        ]
    }
});

async function onEndDjinnGaseousForm({workflow}) {
    let {genericUtils} = chrisPremades.utils;
    if (workflow.aborted) return;
    let gas = await fromUuid(workflow.item.flags["chris-premades"]?.djinn?.effectUuid);
    if (gas) await genericUtils.remove(gas);
}

registerItemMacros({
    identifier: "mmmRareDjinnAndTonicEndDjinnGaseousForm",
    name: "End Djinn Gaseous Form",
    midi: {
        item: [
            {
                pass: "rollFinished",
                priority: 50,
                macro: onEndDjinnGaseousForm
            }
        ]
    }
});
