import {devilsDueTrigger, offerDevilsDue} from "./devils-due.mjs";
import {bindGraveGrasp, escapeGrave, graveBinding, graveTurn} from "./grave-grasp.mjs";
import {ask, buttons, promptSession} from "./prompts.mjs";

const moduleId = "motos-meticulous-machinations";
const sizes = ["tiny","sm","med","lg","huge","grg"];
const damageBefore = new WeakMap();
const leechLocks = new Map();
const effectsFor = actor => Array.from(actor?.appliedEffects ?? []);
const flag = (effect, key) => effect?.flags?.[moduleId]?.[key];
const identifier = item => item?.flags?.["chris-premades"]?.info?.identifier;
const escape = text => foundry.utils.escapeHTML(String(text));
const hp = actor => actor.system.attributes.hp;
const maximumHP = actor => hp(actor).effectiveMax ?? hp(actor).max;
const noHealing = actor => actor.statuses.has("restrained") && effectsFor(actor).some(graveBinding);

async function animate(item, source, target, mode = "impact", viewers) {
    if ((!source && !target) || source?.document.hidden || target?.document.hidden ||
        !globalThis.Sequence || !game.modules.get("sequencer")?.active) return;
    const {itemUtils} = chrisPremades.utils;
    if (!itemUtils.getConfig(item,"playAnimation")) return;
    const file = String(itemUtils.getConfig(item,"animation") ?? "").trim();
    if (!file || (file.startsWith("jb2a.") && !globalThis.Sequencer?.Database?.entryExists(file))) return;
    try {
        const sequence = new Sequence();
        const effect = sequence.effect().file(file).atLocation((mode === "beam" ? source : target) ?? source);
        if (mode === "beam" && target && target !== source) effect.stretchTo(target);
        if (viewers?.length) effect.forUsers(viewers);
        await sequence.play();
    } catch (error) {
        console.warn("Machinations necromancy animation could not play", error);
    }
}

async function chooseLeechTargets(caster, config) {
    const scene = caster?.document.parent;
    if (!scene || canvas.scene !== scene) {
        ui.notifications.warn("Mass Leech requires the caster's token on this scene.");
        return false;
    }
    const nearby = token => {
        if (!["character","npc"].includes(token?.actor?.type) || token === caster ||
            (!game.user.isGM && token.document.hidden) || token.actor.statuses.has("dead")) return false;
        const distance = MidiQOL.getDistance(caster,token,{wallsBlock:true,includeCover:true});
        return distance >= 0 && distance <= 20;
    };
    const targets = canvas.tokens.placeables.filter(nearby);
    if (!targets.length) {
        ui.notifications.warn("Mass Leech found no eligible creatures within 20 feet.");
        return false;
    }
    const valid = () => canvas.scene === scene && scene.tokens.has(caster.id);
    const selected = await ask(promptSession(caster.actor,valid),{
        title:"Mass Leech",
        content:`<section style="padding:14px;border:1px solid #a089c9;border-radius:10px;background:#2a1e36;color:#f1e9fc;overflow-wrap:anywhere">
            <p>Choose which creatures within 20 feet to drain.</p>
            <p>Creatures of Small size or larger contribute to your healing.</p></section>`,
        inputs:[["checkbox",targets.map(token => ({name:token.id,label:token.name,
            options:{image:token.document.texture.src,isChecked:game.user.targets.has(token)}})),{displayAsRows:true}]],
        buttons:"okCancel"
    });
    if (!selected?.buttons || !valid()) return false;
    const chosen = targets.filter(token => selected[token.id] === true && scene.tokens.has(token.id) && nearby(token));
    if (!chosen.length) {
        ui.notifications.warn("Choose at least one creature for Mass Leech.");
        return false;
    }
    config.midiOptions ??= {};
    config.midiOptions.targetsToUse = new Set(chosen);
    config.midiOptions.ignoreUserTargets = true;
}

async function guardCast({activity, token, config}) {
    const id = identifier(activity.item);
    if (id === "devilsDue") {
        if (config.midiOptions?.workflowOptions?.[devilsDueTrigger]) return;
        ui.notifications.warn("Devil's Due is offered when another creature within 60 feet takes damage.");
        return false;
    }
    if (id === "massLeech") {
        return chooseLeechTargets(token ?? chrisPremades.utils.actorUtils.getFirstToken(activity.actor),config);
    }
    if (id !== "septicShock" && id !== "bloat") return;
    const midi = config.midiOptions;
    const selected = midi?.targetsToUse?.size ? midi.targetsToUse :
        midi?.targetUuids?.length ? midi.targetUuids.map(uuid => fromUuidSync(uuid)) : game.user.targets;
    const targets = Array.from(selected ?? [], entry => entry?.object ?? entry);
    const caster = token ?? chrisPremades.utils.actorUtils.getFirstToken(activity.actor);
    if (targets.length !== 1 || !targets[0]?.actor || !caster || !MidiQOL.canSee(caster,targets[0])) {
        ui.notifications.warn(`${activity.item.name} requires one creature you can see.`);
        return false;
    }
    if (id === "septicShock" && hp(targets[0].actor).value >= maximumHP(targets[0].actor)) {
        ui.notifications.warn("Septic Shock requires a creature missing Hit Points.");
        return false;
    }
}

function septicSave(target, workflow, details) {
    if (identifier(workflow.item) !== "septicShock" || !target.actor ||
        hp(target.actor).value >= maximumHP(target.actor) / 2) return;
    details.disadvantage = true;
    const choice = details.advantageByChoice?.con;
    if (choice) choice.disadvantage = true;
    for (const tracker of new Set([choice?.tracker,details.modifierTracker])) {
        tracker?.disadvantage?.add("septicShock","Septic Shock: below half Hit Points");
    }
}

async function finishSpell(workflow) {
    if (workflow.aborted) return;
    const spell = identifier(workflow.item);
    const hit = new Set([...(workflow.hitTargets ?? []), ...(workflow.hitTargetsEC ?? [])]);
    const viewers = workflow.chatCard?.whisper;
    if (spell === "septicShock") {
        const {actorUtils,genericUtils} = chrisPremades.utils;
        for (const target of hit) void animate(workflow.item,workflow.token,target,"impact",viewers);
        for (const target of workflow.failedSaves ?? []) {
            const actor = target.actor;
            if (!actor || actorUtils.checkTrait(actor,"ci","exhaustion")) continue;
            const current = Number(actor.system.attributes.exhaustion) || 0;
            if (current < 6) await genericUtils.update(actor,{"system.attributes.exhaustion":current + 1});
        }
    } else if (spell === "graveGrasp") {
        if (workflow.activity.id === "castGraveGrasp01") {
            const attack = workflow.item.system.activities.get("attackGraveGrasp");
            if (!attack) return;
            for (const target of workflow.targets ?? []) {
                await MidiQOL.completeActivityUse(attack.uuid, {
                    consume:{action:false,spellSlot:false,resources:false},
                    midiOptions:{ignoreUserTargets:true,targetUuids:[target.document.uuid],
                        workflowOptions:{notReaction:true,notBonusAction:true,targetConfirmation:"never"}}
                },{configure:false});
            }
            return;
        }
        for (const target of hit) {
            void animate(workflow.item,workflow.token,target,"impact",viewers);
            await bindGraveGrasp(workflow,target);
        }
    } else if (spell === "vileNecrosis" && hit.size) {
        const template = workflow.item.effects.find(effect => effect.name === "Vile Necrosis: Weakened");
        const dc = workflow.item.system.activities.get("saveSave1IIIIIII")?.save.dc.value;
        if (!template || !(dc > 0)) return ui.notifications.warn("Vile Necrosis could not determine the caster's save DC.");
        const weakened = CONFIG.statusEffects.some(effect => effect.id === "weakened");
        const {actorUtils,effectUtils} = chrisPremades.utils;
        for (const target of hit) {
            if (!target.actor || (weakened && actorUtils.checkTrait(target.actor,"ci","weakened"))) continue;
            void animate(workflow.item,workflow.token,target,"beam",viewers);
            const data = template.toObject();
            delete data._id;
            data.origin = workflow.item.uuid;
            if (weakened) data.statuses = ["weakened"];
            data.changes.push({key:"flags.midi-qol.OverTime",mode:5,priority:20,
                value:`turn=end,saveDC=${dc},saveAbility=con,saveRemove=true,saveMagic=true,allowIncapacitated=true,killAnim=true,label=Vile Necrosis`});
            await effectUtils.createEffect(target.actor,data);
        }
    }
}

function calculateDamage(target, damages, options) {
    const blocked = noHealing(target);
    const midi = options.midi;
    const source = ["spell","weapon"].includes(midi?.itemType) && midi.sourceActorUuid && fromUuidSync(midi.sourceActorUuid);
    const weakened = source && effectsFor(source).some(effect => flag(effect,"vileNecrosis"));
    if (!blocked && !weakened) return;
    for (const damage of damages) {
        if (blocked && damage.type === "healing") damage.value = 0;
        if (weakened && damage.value > 0 && damage.type in CONFIG.DND5E.damageTypes) damage.value *= 0.5;
    }
}

function tagDamage(token, {workflow, ditem}) {
    const spell = identifier(workflow?.item);
    if (spell !== "bloat" && spell !== "massLeech") return;
    const options = ditem?.calcDamageOptions?.midi;
    if (!options || !token?.actor || ditem.wasHit === false || workflow.aborted || !workflow.tokenUuid) return;
    if (spell === "massLeech" && sizes.indexOf(token.actor.system.traits.size) < 1) return;
    const necrotic = ditem.damageDetail?.filter(damage => damage.type === "necrotic")
        .reduce((sum,damage) => sum + Math.max(0, Number(damage.value) || 0),0);
    options.machinationsNecromancy = {spell,itemUuid:workflow.item.uuid,caster:workflow.tokenUuid,
        card:workflow.itemCardUuid,target:token.document.uuid,necrotic:Math.floor(necrotic ?? 0)};
}

function trackDamage(actor, _amount, updates, options) {
    if (!options) return;
    const health = hp(actor);
    const hpPath = "system.attributes.hp.value";
    const tempPath = "system.attributes.hp.temp";
    const get = key => updates[key] ?? foundry.utils.getProperty(updates,key);
    if (get(hpPath) > health.value && noHealing(actor)) {
        if (updates[hpPath] !== undefined) updates[hpPath] = health.value;
        else foundry.utils.setProperty(updates,hpPath,health.value);
    }
    if (game.users.activeGM?.id === game.user.id &&
        (get(hpPath) < health.value || get(tempPath) < (health.temp ?? 0))) {
        damageBefore.set(options,{uuid:actor.uuid,value:health.value,temp:health.temp ?? 0});
    }
}

async function bloat(item, caster, target, loss) {
    if (loss < (Number(target.actor.system.abilities.con.value) || Infinity) || target.actor.statuses.has("dead")) return;
    const doc = target.document;
    const existing = effectsFor(target.actor).find(effect => flag(effect,"bloat")?.tokenUuid === doc.uuid);
    if (existing) {
        await existing.update({origin:item.uuid,duration:{startRound:game.combat?.round,startTurn:game.combat?.turn,
            startTime:game.time.worldTime}});
        return;
    }
    const template = item.effects.find(effect => effect.name === "Bloat: Suspended");
    if (!template) return;
    const data = template.toObject();
    delete data._id;
    data.origin = item.uuid;
    const elevation = doc.elevation;
    const lift = /^(m|met(?:er|re)s?)$/i.test(doc.parent.grid.units?.trim()) ? 1.524 : 5;
    data.flags[moduleId] = {bloat:{tokenUuid:doc.uuid,elevation}};
    const movement = target.actor.system.attributes.movement;
    data.changes.push({key:"system.attributes.movement.climb",mode:5,priority:105,
        value:String(Math.max(Number(movement.walk) || 0, Number(movement.climb) || 0))});
    const effect = await chrisPremades.utils.effectUtils.createEffect(target.actor,data);
    if (!effect) return;
    try {
        await doc.update({elevation:elevation + lift},{teleport:true});
    } catch (error) {
        await effect.delete();
        throw error;
    }
    void animate(item,caster,target);
    const valid = () => !!fromUuidSync(effect.uuid);
    void buttons(promptSession(target.actor,valid),"Bloat",
        `<section style="padding:12px;border:1px solid #bf9dcc;border-radius:9px;background:#2b2136;color:#f9ecff">
            <p><strong>${escape(target.name)}</strong> rises 5 feet. You can only move by pushing or pulling on a fixed surface within reach.</p>
            <p>You return to your starting elevation when the suspension ends.</p></section>`,[["Understood","ok"]],{notice:true});
}

async function finishBloat(effect) {
    const data = flag(effect,"bloat");
    if (!data) return;
    const token = await fromUuid(data.tokenUuid);
    if (token?.actor?.uuid === effect.parent?.uuid && token.elevation !== data.elevation) {
        await token.update({elevation:data.elevation},{teleport:true});
    }
}

async function leech(item, caster, tag, loss) {
    const card = tag.card && fromUuidSync(tag.card);
    const amount = Math.min(loss,tag.necrotic);
    if (!card || !(amount > 0)) return;
    const earlier = leechLocks.get(card.uuid);
    const commit = (async () => {
        if (earlier) await earlier.catch(() => {});
        const ledger = card.getFlag(moduleId,"massLeech") ?? {total:0,targets:[]};
        if (ledger.targets.includes(tag.target)) return;
        const total = ledger.total + amount;
        const heal = Math.floor(total / 2) - Math.floor(ledger.total / 2);
        if (heal > 0) await MidiQOL.applyTokenDamageMany([{token:caster,totalDamage:-heal,
            damageDetail:[{value:heal,type:"healing",properties:new Set()}]}],item);
        await card.setFlag(moduleId,"massLeech",{total,targets:[...ledger.targets,tag.target]});
        const struck = fromUuidSync(tag.target)?.object;
        if (struck) void animate(item,struck,caster,"beam",card.whisper);
    })();
    leechLocks.set(card.uuid,commit);
    try {
        await commit;
    } finally {
        if (leechLocks.get(card.uuid) === commit) leechLocks.delete(card.uuid);
    }
}

function offerDamageReactions(actor, target, critical) {
    const seen = new Set();
    for (const source of canvas.tokens.placeables) {
        if (!source.actor || seen.has(source.actor.uuid) || source.actor.uuid === actor.uuid) continue;
        const item = source.actor.items.find(item => identifier(item) === "devilsDue");
        if (!item) continue;
        const distance = MidiQOL.getDistance(source,target,{wallsBlock:false,includeCover:false});
        if (distance < 0 || distance > 60) continue;
        seen.add(source.actor.uuid);
        void offerDevilsDue(source,target,item,critical,animate)
            .catch(error => console.error("Machinations Devil's Due failed",error));
    }
}

async function damageApplied(actor, _amount, options) {
    const before = options && damageBefore.get(options);
    if (!before || before.uuid !== actor.uuid) return;
    damageBefore.delete(options);
    const health = hp(actor);
    const loss = Math.max(0,before.value - health.value) + Math.max(0,before.temp - (health.temp ?? 0));
    if (!loss) return;
    const tag = options.midi?.machinationsNecromancy;
    const uuid = tag?.target ?? options.midi?.targetUuid;
    const target = (uuid && fromUuidSync(uuid)?.object) ?? actor.getActiveTokens()[0];
    if (!target || target.document.parent !== canvas.scene) return;
    offerDamageReactions(actor,target,!!options.midi?.isCritical);
    if (!tag) return;
    const item = fromUuidSync(tag.itemUuid), caster = fromUuidSync(tag.caster)?.object;
    if (!item || !caster) return;
    if (tag.spell === "bloat") await bloat(item,caster,target,loss);
    else if (tag.spell === "massLeech") await leech(item,caster,tag,loss);
}

Hooks.once("ready", () => {
    const module = game.modules.get(moduleId);
    module.api = {...module.api,necromancy:{finishSpell,escapeGrave,graveTurn}};
    Hooks.on("midi-qol.preTargeting",guardCast);
    Hooks.on("midi-qol.preTargetSave",septicSave);
    Hooks.on("midi-qol.preTargetDamageApplication",tagDamage);
    Hooks.on("dnd5e.preCalculateDamage",calculateDamage);
    Hooks.on("dnd5e.preApplyDamage",trackDamage);
    Hooks.on("dnd5e.applyDamage",(actor,amount,options) => {
        void damageApplied(actor,amount,options).catch(error => console.error("Machinations damage follow-up failed",error));
    });
    Hooks.on("deleteActiveEffect",effect => {
        if (game.users.activeGM?.id === game.user.id) void finishBloat(effect)
            .catch(error => console.error("Machinations could not land the Bloat target",error));
    });
});
