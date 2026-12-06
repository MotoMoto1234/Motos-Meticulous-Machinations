let fired = new WeakSet();
let twisted = new WeakSet();

export async function arrowOfEchoedWounds(macroItem, args, actor, workflow, token) {
    let FLAG = "echoedWound";
    let LODGE = "EchoedWoundLodge",
        PULL = "LodgedPullOut000",
        TORN = "LodgedTornWound0";
    let name = "Arrow of Echoed Wounds";
    let lodged = !!macroItem?.getFlag("midi-qol", "lodgedArrow");

    if (args[0] === "on") {
        let woundId = args.at(-1).effectId;
        if (!woundId || actor.items.some(i => i.getFlag("midi-qol", "lodgedArrow") === woundId)) return;
        let macro = macroItem?.flags?.dae?.macro;
        await actor.createEmbeddedDocuments("Item", [
            {
                name: "Lodged Arrow",
                type: "feat",
                img: macroItem?.img ?? "icons/svg/aura.svg",
                system: {
                    description: {
                        value: `<p>An arrow of echoed wounds is lodged in you. As an action, you can try to pull it out with a DC 18 Wisdom (Medicine) check: on a success the wound closes; on a failure it tears, dealing 4d6 piercing damage.</p>`
                    },
                    activities: {
                        [PULL]: {
                            _id: PULL,
                            type: "utility",
                            name: "Pull Out",
                            activation: {type: "action", value: 1},
                            target: {affects: {type: "self"}},
                            range: {units: "self"}
                        },
                        [TORN]: {
                            _id: TORN,
                            type: "damage",
                            name: "Torn Wound",
                            activation: {type: "special"},
                            target: {affects: {type: "self"}},
                            range: {units: "self"},
                            damage: {parts: [{number: 4, denomination: 6, types: ["piercing"]}]},
                            midiProperties: {
                                automationOnly: true,
                                otherActivityCompatible: false,
                                forceConsumeDialog: "never"
                            }
                        }
                    }
                },
                flags: {
                    "midi-qol": {lodgedArrow: woundId, onUseMacroName: "[postActiveEffects]ItemMacro"},
                    ...(macro ? {dae: {macro}} : {})
                }
            }
        ]);
        return;
    }
    if (args[0] === "off") {
        let woundId = args.at(-1).effectId;
        if (!woundId) return;
        let ids = actor.items.filter(i => i.getFlag("midi-qol", "lodgedArrow") === woundId).map(i => i.id);
        if (ids.length) await actor.deleteEmbeddedDocuments("Item", ids);
        return;
    }

    if (
        args[0]?.tag === "OnUse" &&
        args[0].macroPass === "postActiveEffects" &&
        workflow?.ammunition?.id === macroItem?.id
    ) {
        if (workflow.aborted || !workflow.activity?.attack || fired.has(workflow)) return;
        let targets = [...new Set([...workflow.hitTargets, ...(workflow.hitTargetsEC ?? [])])]
            .filter(t => t.actor && t.actor.type !== "vehicle" && chrisPremades.utils.actorUtils.typeOrRace(t.actor) !== "object");
        fired.add(workflow);
        let lodge = workflow.ammunition.system.activities.get(LODGE);
        if (targets.length && lodge)
            await MidiQOL.completeActivityUse(
                lodge,
                {
                    consume: false,
                    midiOptions: {
                        ignoreUserTargets: true, targetUuids: targets.map(t => t.document.uuid),
                        workflowOptions: {targetConfirmation: "none"}
                    }
                },
                {configure: false},
                {}
            );
        return;
    }

    if (args[0]?.tag === "TargetOnUse" && args[0].macroPass === "isDamaged") {
        let di = workflow?.damageItem;
        if (!di || di.actorUuid !== actor.uuid || twisted.has(di) || (di.hpDamage ?? 0) + (di.tempDamage ?? 0) <= 0) return;
        twisted.add(di);
        let roll = await new Roll("2d6[piercing]").evaluate();
        await roll.toMessage({
            speaker: ChatMessage.getSpeaker({actor}),
            flavor: `${name}: the arrow twists in the wound`
        });
        MidiQOL.modifyDamageBy({damageItem: di, value: roll.total, type: "piercing", reason: name});
        return;
    }

    if (
        lodged &&
        args[0]?.tag === "OnUse" &&
        args[0].macroPass === "postActiveEffects" &&
        workflow?.activity?.id === PULL
    ) {
        let [check] = (await actor.rollSkill({skill: "med", target: 18}, {}, {})) ?? [];
        if (!check) return;
        let wound = actor.effects.get(macroItem.getFlag("midi-qol", "lodgedArrow"));
        if (!wound?.getFlag("midi-qol", FLAG)) return;
        if ((check?.total ?? 0) >= 18) {
            if (wound)
                await MidiQOL.socket().executeAsGM("removeEffects", {actorUuid: actor.uuid, effects: [wound.id]});
            return ChatMessage.create({
                speaker: ChatMessage.getSpeaker({actor}),
                content: `<strong>${name}</strong>: the arrow comes free and the wound closes.`
            });
        }
        await ChatMessage.create({
            speaker: ChatMessage.getSpeaker({actor}),
            content: `<strong>${name}</strong>: the arrow tears as it is pulled and stays lodged.`
        });
        let torn = macroItem.system.activities.get(TORN);
        let me = token?.document?.uuid ?? token?.uuid;
        if (torn && me)
            await MidiQOL.completeActivityUse(
                torn,
                {
                    consume: false,
                    midiOptions: {
                        targetUuids: [me],
                        workflowOptions: {
                            targetConfirmation: "none",
                            autoRollDamage: "always",
                            autoFastDamage: true
                        }
                    }
                },
                {configure: false},
                {}
            );
    }
}
