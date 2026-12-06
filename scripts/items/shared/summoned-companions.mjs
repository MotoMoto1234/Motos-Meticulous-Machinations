export function registerSummonConsumption(state, mod) {
    Hooks.on("dnd5e.activityConsumption", (activity, config, message, updates) => {
        let item = activity.actor?.items.get(activity.item.id);
        if (!state(item).common?.retainSummon || activity.type !== "summon" || item.system.quantity <= 1) return;
        let spend = updates.item.find((row) => row._id === item.id && row["system.uses.spent"] === 1);
        if (!spend) return;
        let remaining = item.toObject();
        remaining._id = foundry.utils.randomID();
        remaining.system.quantity = item.system.quantity - 1;
        remaining.system.uses.spent = 0;
        for (let key of ["placedSummon", "woundUntil", "plantedAt"]) delete remaining.flags[mod][key];
        (updates.create ??= []).push(remaining);
        spend["system.quantity"] = 1;
    });
}

export function registerSummonEligibility(alreadyPlaced) {
    Hooks.on("dnd5e.preSummon", (activity, profile) => {
        if (alreadyPlaced(activity, profile)) {
            ui.notifications.warn("This item has already placed its summon.");
            return false;
        }
    });
}

export function prepareCompanionTurn(r, a, config, mod) {
    if (r.broom || r.windDays) {
        let holder = a.getUsageToken();
        if (!holder) return false;
        config.tokenUpdates["flags." + mod + (r.broom ? ".broomHolder" : ".initiativeHolder")] = holder.uuid;
        config.actorUpdates["system.attributes.hp.value"] = config.actor.system.attributes.hp.max;
        if (r.windDays) {
            config.tokenUpdates["flags." + mod + ".domesticWonder"] = true;
            config.tokenUpdates["flags." + mod + ".summonExpires"] = game.time.worldTime + r.windDays * 86400;
        }
    }
}

export function prepareDismissal(r, config, mod, a) {
    if (r.dismiss) {
        config.tokenUpdates.disposition = CONST.TOKEN_DISPOSITIONS.FRIENDLY;
        config.tokenUpdates["flags." + mod + ".dismissOnDeath"] = true;
        if (!r.serpent) {
            config.actorUpdates["system.traits.languages.value"] = [...a.actor.system.traits.languages.value];
            config.actorUpdates["system.traits.languages.custom"] = a.actor.system.traits.languages.custom;
        }
    }
}

export function registerSummonPlacement(state, mod, update, turnHolder, syncCompanionTurn) {
    Hooks.on("dnd5e.postSummon", async (activity, profile, tokens) => {
        let source = activity.actor?.items.get(activity.item.id);
        if (tokens.length && state(source).common?.retainSummon) {
            let r = state(source).common,
                patch = {["flags." + mod + ".placedSummon"]: tokens[0].uuid};
            if (r.multiple) patch["flags." + mod + ".placements"] = (state(source).placements ?? 0) + 1;
            if (r.orcStone) {
                if (state(source).placedSummon === tokens[0].uuid || state(source).stoneDust) return;
                if (patch["flags." + mod + ".placements"] === 3)
                    Object.assign(patch, {
                        name: "Orc Stone · Summoned Spirits",
                        ["flags." + mod + ".stoneDust"]: true,
                        "system.attuned": false,
                        "system.attunement": "",
                        "system.equipped": false,
                        "system.weight.value": 0,
                        "system.price.value": 0
                    });
            }
            if (r.knight)
                patch["flags." + mod + ".usedProfiles"] = [...(state(source).usedProfiles ?? []), profile.uuid];
            if (r.ink) patch["flags." + mod + ".rechargeAt"] = game.time.worldTime + 259200;
            await update(source, patch);
        }
        if (state(source).common?.broom || state(source).common?.windDays) {
            for (let token of tokens) {
                let owner = game.combat?.combatants.find((c) => c.token?.uuid === turnHolder(token));
                if (owner) await syncCompanionTurn(owner, token);
            }
            return;
        }
        if (state(activity.item).common?.actorName !== "Flying Wonder" && !state(activity.item).common?.dismiss)
            return;
        let combat = game.combat;
        let owner = combat?.combatants.find((c) => c.actor?.uuid === activity.actor.uuid);
        if (owner?.initiative == null) return;
        let entries = tokens
            .filter((t) => !combat.combatants.some((c) => c.tokenId === t.id && c.sceneId === t.parent.id))
            .map((t) => ({
                tokenId: t.id,
                sceneId: t.parent.id,
                actorId: t.actorId,
                initiative: owner.initiative - (state(source).common?.serpent ? 0 : 0.01)
            }));
        if (entries.length)
            await chrisPremades.utils.genericUtils.createEmbeddedDocuments(combat, "Combatant", entries);
    });
}

export function registerSummonCombatantCreation(syncHolder) {
    Hooks.on("createCombatant", syncHolder);
}

export function registerSummonCombatantUpdate(syncHolder) {
    Hooks.on("updateCombatant", (owner, changes) => {
        if ("initiative" in changes) return syncHolder(owner);
    });
}

export function registerSummonExpiry(primaryGM, state, setDomesticPower, update, mod, marker, remove) {
    Hooks.on("updateWorldTime", async (time) => {
        if (!primaryGM()) return;
        for (let scene of game.scenes)
            for (let t of scene.tokens)
                if (state(t).summonExpires && state(t).summonExpires <= time) {
                    if (state(t).domesticWonder) await setDomesticPower(t, 0);
                    else if (state(t).windUpWonder) {
                        await t.actor.toggleStatusEffect("unconscious", {active: true});
                        await update(t, {["flags." + mod + ".summonExpires"]: 0});
                    } else if (
                        state(t).clockworkItem &&
                        state(await fromUuid(state(t).clockworkItem)).common?.retainSummon
                    ) {
                        let inactive =
                            marker(t.actor, "unwoundVox") ??
                            (await chrisPremades.utils.effectUtils.createEffect(
                                t.actor,
                                {
                                    name: "Vox Seeker · Unwound",
                                    img: t.actor.img,
                                    origin: t.uuid,
                                    transfer: false,
                                    statuses: ["incapacitated"],
                                    changes: ["walk", "climb"].map((speed) => ({
                                        key: "system.attributes.movement." + speed,
                                        mode: 5,
                                        value: "0",
                                        priority: 20
                                    })),
                                    flags: {
                                        [mod]: {commonEffect: {kind: "unwoundVox"}},
                                        dae: {stackable: "noneName"}
                                    }
                                },
                                {animate: false}
                            ));
                        if (inactive) {
                            await update(t, {
                                ["flags." + mod + ".unwoundEffect"]: inactive.id,
                                ["flags." + mod + ".summonExpires"]: 0
                            });
                        }
                    } else await remove(t);
                }
    });
}

export function registerCompanionInitiative(mod, turnHolder) {
    libWrapper.register(
        mod,
        "CONFIG.Combat.documentClass.prototype._sortCombatants",
        function (wrapped, a, b) {
            if (a.initiative !== b.initiative) return wrapped(a, b);
            let holder = (c) =>
                turnHolder(c.token) &&
                c.parent.combatants.find(
                    (other) => other.token?.uuid === turnHolder(c.token) && other.initiative === c.initiative
                );
            let first = holder(a),
                second = holder(b);
            if (first === b) return 1;
            if (second === a) return -1;
            if (first !== second) return wrapped(first || a, second || b);
            return wrapped(a, b);
        },
        "WRAPPER"
    );
}
