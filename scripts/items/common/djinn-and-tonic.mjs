import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";

export async function drinkDjinnAndTonic(
    workflow,
    genericUtils,
    effectUtils,
    itemUtils,
    socketUtils,
    dialogUtils
) {
    let djinnEndFeature = {
        name: "End Gaseous Form — Djinn and Tonic",
        type: "feat",
        img: "icons/consumables/potions/bottle-round-flask-fumes-purple.webp",
        system: {
            activities: {
                djinnEndForm0001: {
                    _id: "djinnEndForm0001",
                    type: "utility",
                    name: "End Gaseous Form",
                    activation: {type: "action", value: 1, override: true},
                    consumption: {targets: [], spellSlot: false},
                    range: {units: "self", override: true},
                    target: {affects: {type: "self", count: "1"}, template: {}, prompt: false, override: true},
                    roll: {prompt: false, visible: false},
                    effects: []
                }
            },
            description: {value: ""}
        },
        flags: {
            "chris-premades": {
                info: {identifier: "djinnTonicEndForm", version: "1.0"},
                macros: {midi: {item: ["mmmCommonDjinnAndTonicEndDjinnGaseousForm"]}}
            }
        }
    };
    if (workflow.aborted || workflow.targets.size !== 1) return;
    let recipientToken = workflow.targets.first();
    let recipient = recipientToken.actor;
    if (!recipient) return;
    let rare = workflow.item.flags["chris-premades"].djinnVariant === "rare";
    let breezeData = workflow.item.effects.get("djinnBreezeEff01").toObject();
    delete breezeData._id;
    breezeData.duration.startTime = game.time.worldTime;
    breezeData.flags["chris-premades"].djinn = {expiresAt: game.time.worldTime + 3600};
    let oldBreeze = recipient.effects.find(
        (effect) => effect.flags["chris-premades"]?.info?.identifier === "djinnTonicBreeze"
    );
    if (oldBreeze) await genericUtils.update(oldBreeze, breezeData);
    else await effectUtils.createEffect(recipient, breezeData, {identifier: "djinnTonicBreeze"});
    if (rare) {
        let gasData = workflow.item.effects.get("djinnGasEffect01").toObject();
        delete gasData._id;
        gasData.duration.startTime = game.time.worldTime;
        gasData.flags["chris-premades"].djinn = {
            expiresAt: game.time.worldTime + 600,
            tokenUuid: recipientToken.document.uuid
        };
        let gas = await effectUtils.createEffect(recipient, gasData, {identifier: "djinnTonicGas"});
        let feature = foundry.utils.deepClone(djinnEndFeature);
        feature.flags["chris-premades"].djinn = {effectUuid: gas.uuid};
        await itemUtils.createItems(recipient, [feature], {parentEntity: gas, favorite: true});
    }
    let owner = socketUtils.firstOwner(recipient);
    if (!owner?.active) return;
    let content = `<section style="padding:18px;border-radius:14px;border:1px solid #91c7b4;background:linear-gradient(145deg,#182e32,#273d48,#344337);color:#edf8f1;line-height:1.6;overflow-wrap:anywhere;"><div style="font-size:10px;letter-spacing:3px;color:#b9ddbd;">DJINN AND TONIC · JUNIPER & MIST</div><h2 style="border:0;color:#daf1db;">A Drink with Atmosphere</h2><p>A magical breeze tousles your hair and clothing dramatically for <strong>one hour</strong>. Juniper, elderberry, peach, and lavender linger on your tongue.</p><p><strong>The alcohol affects you twice as much</strong> as an ordinary beverage. Resolve intoxication with the GM; no condition or numerical penalty is imposed.</p>${rare ? "<p>You also become mist for <strong>10 minutes, without concentration</strong>. You have 10-foot flight, nonmagical damage resistance, and advantage on Strength, Dexterity, and Constitution saves.</p><p>You cannot attack or cast spells. Speaking, manipulating objects, carrying equipment as mist, and slipping through narrow openings require normal table adjudication.</p><p>Use <strong>End Gaseous Form</strong> on your sheet as an Action to return early. The form also ends at 0 HP. When it ends, nearby Large-or-smaller creatures—including allies—face a DC 15 Strength save against a 10-foot push and Prone.</p>" : ""}</section>`;
    await dialogUtils.buttonDialog(workflow.item.name, content, [["Let the breeze take me", "ok"]], {
        userId: owner.id
    });
}

async function onDrinkDjinnAndTonic({workflow}) {
    let {dialogUtils, effectUtils, genericUtils, itemUtils, socketUtils} = chrisPremades.utils;
    return await drinkDjinnAndTonic(workflow, genericUtils, effectUtils, itemUtils, socketUtils, dialogUtils);
}

registerItemMacros({
    identifier: "mmmCommonDjinnAndTonic",
    name: "Djinn and Tonic",
    midi: {
        item: [
            {pass: "rollFinished", priority: 50, macro: onDrinkDjinnAndTonic}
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
    identifier: "mmmCommonDjinnAndTonicEndDjinnGaseousForm",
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
