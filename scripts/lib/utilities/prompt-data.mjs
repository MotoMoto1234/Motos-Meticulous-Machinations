import {localImagePath} from "./local-media.mjs?mmm=4f20b322f76d35425579";
import {rolliesPrompt} from "./rollies-prompt.mjs?mmm=4f20b322f76d35425579";

let layout = new Set(["section", "aside", "div", "p", "h2", "h3", "h4", "strong", "em", "b", "i", "ul", "ol", "li", "br", "span", "small"]);
let fieldTypes = new Set(["button", "checkbox", "radio", "selectAmount", "selectOption", "text", "number"]);
let shortText = value => typeof value === "string" ? value.slice(0, 512) : "";
let escaped = value => foundry.utils.escapeHTML(value);

let reactionFeatures = new Map([
    ["legendaryResolve", {name: "Legendary Resolve", steps: {
        turn: {label: "Start of turn", subtitle: "Act now or recover your strength"},
        resist: {label: "Legendary Resistance", subtitle: "Turn failure into success"}
    }}],
    ["nauticalResolve", {name: "Legendary Resolve", steps: {
        turn: {label: "The ship’s bell · Start of turn", subtitle: "Take the helm or mend the hull"},
        resist: {label: "Legendary Resistance", subtitle: "Weather the storm"}
    }}],
    ["keelmaw", {name: "Escape the Keelmaw", steps: {
        save: {label: "Below decks · 1 action", subtitle: "Choose how to break through the hull"},
        exit: {label: "Overboard · Placement", subtitle: "Choose a clear space beside the hull"}
    }}],
    ["caltrops", {name: "Caltrops", steps: {use: {label: "Adventuring gear", subtitle: "Scatter or gather the spikes"}}}],
    ["oil", {name: "Oil", steps: {use: {label: "Adventuring gear", subtitle: "Prepare a flask"}}}],
    ["rope", {name: "Rope", steps: {use: {label: "Adventuring gear", subtitle: "Knots and bindings"}}}],
    ["crowbar", {name: "Crowbar", steps: {use: {label: "Adventuring gear", subtitle: "Find a point of leverage"}}}],
    ["torch", {name: "Torch", steps: {use: {label: "Adventuring gear", subtitle: "Tend the flame"}}}],
    ["tinderbox", {name: "Tinderbox", steps: {use: {label: "Adventuring gear", subtitle: "Strike flint against steel"}}}],
    ["dispelMagic", {name: "Dispel Magic", steps: {
        review: {label: "Abjuration · GM", subtitle: "Identify the lingering magic"}
    }}],
    ["lesserRestoration", {name: "Lesser Restoration", steps: {
        choose: {label: "Abjuration · Touch", subtitle: "Choose one affliction to lift"}
    }}],
    ["friends", {name: "Friends", steps: {
        combat: {label: "Enchantment · GM", subtitle: "Are these creatures fighting each other?"}
    }}],
    ["message", {name: "Message", steps: {
        compose: {label: "Transmutation · Private", subtitle: "Send a whisper"},
        reply: {label: "Private whisper", subtitle: "Reply in a whisper"},
        listen: {label: "Private whisper", subtitle: "A voice returns"}
    }}],
    ["dissonantWhispers", {name: "Dissonant Whispers", steps: {
        flee: {label: "Enchantment · Reaction", subtitle: "Flee the discordant melody"}
    }}],
    ["viciousMockery", {name: "Vicious Mockery", steps: {
        insult: {label: "Enchantment · Optional", subtitle: "Make it sting"}
    }}],
    ["forcedHesitation", {name: "Forced Hesitation", owner: "Pull the threads of awareness", ownerLabel: "Enchantment · 1 reaction"}],
    ["pawnOfTheWyrd", {name: "Pawn of the Wyrd", owner: "Let the Norns cut the thread", ownerLabel: "Divination · 1 reaction"}],
    ["deftDeflectionManeuver", {name: "Deft Deflection", request: "Call for covering fire", owner: "Deflect the attack"}],
    ["riskGunslinger", {name: "Skin of Your Teeth", owner: "A split-second escape"}],
    ["pinballShot", {name: "Pinball Shot", steps: {bounce: {label: "Trick Shot", subtitle: "Choose the next target"}}}],
    ["fancyGunplay", {name: "Speed Loader", steps: {reload: {label: "Fancy Gunplay", subtitle: "No action required"}}}],
    ["counterspell", {
        name: "Counterspell", owner: "Choose how to interrupt the spell", ownerLabel: "Abjuration · 1 reaction",
        steps: {free: {label: "Abjuration · No spell slot", subtitle: "Interrupt a spell attack"}}
    }],
    ["primalBodyBlock", {name: "Body Block", request: "Call for protection", owner: "Take the damage instead"}],
    ["primalHarry", {name: "Harry", request: "Ask for an opening", owner: "Distract the foe"}],
    ["bloodFuryTattoo", {name: "Blood Fury Tattoo", owner: "Blood begets blood", ownerLabel: "Reaction · Retaliation"}],
    ["bloodPactPendants", {name: "Blood Pact Pendants", steps: {
        offer: {label: "One-minute ritual", subtitle: "Choose the price of the bond"},
        accept: {label: "One-minute ritual", subtitle: "Seal the pact in blood"}
    }}],
    ["braceletOfRockMagic", {name: "Bracelet of Rock Magic", steps: {
        affinity: {label: "GM · Flesh to Stone", subtitle: "The curse of the earth"}
    }}],
    ["bottledAbyss", {name: "Bottled Abyss", steps: {
        cure: {label: "Lingering poison", subtitle: "Break the nightmare"}
    }}],
    ["protectionFromEvilAndGood", {
        name: "Protection from Evil and Good",
        steps: {review: {label: "GM · Review the saving throw", subtitle: "Does the ward apply?"}}
    }],
    ["shieldingWord", {
        name: "Shielding Word", request: "A Moment to Call for Aid", owner: "Speak the Warding Word",
        steps: {pool: {label: "Temporary HP", subtitle: "Choose Your Protection"}}
    }],
    ["guardianCoil", {name: "Guardian Coil", request: "Call to the Deep", owner: "Interpose the Tentacle"}],
    ["shieldMaidensFavor", {name: "Shield-Maiden’s Favor", request: "Call for a shield", owner: "Interpose the spectral shield", ownerLabel: "Abjuration · 1 reaction"}],
    ["flashOfGenius", {name: "Flash of Genius", request: "A Spark of Insight", owner: "A Spark of Insight"}],
    ["countercharm", {name: "Countercharm", request: "Call for a counterpoint", owner: "Break the spell with a song",
        ownerLabel: "Bard · 1 reaction", steps: {self: {label: "Bard · 1 reaction", subtitle: "Find your voice"}}}],
    ["bladeFlourish", {name: "Blade Flourish", steps: {
        choose: {label: "College of Swords · On hit", subtitle: "Choose your flourish"},
        die: {label: "Master’s Flourish", subtitle: "Choose your die"},
        slash: {label: "Slashing Flourish", subtitle: "Choose who else the blade reaches"},
        push: {label: "Mobile Flourish", subtitle: "Drive your foe back"},
        follow: {label: "Mobile Flourish · 1 reaction", subtitle: "Follow the opening"}
    }}],
    ["bendLuck", {name: "Bend Luck", request: "A Twist of Fate", owner: "A Twist of Fate"}],
    ["weaveDetonation", {name: "Weave Detonation", steps: {
        exclude: {label: "Divination · Higher-level cast", subtitle: "Spare threads of fate"},
        repeat: {label: "End of turn · No action", subtitle: "Break free of the weave"}
    }}],
    ["wavesOfExhaustion", {name: "Waves of Exhaustion", steps: {
        wave: {label: "Necromancy · Magic action", subtitle: "Send out a wave of gray light"}
    }}],
    ["stormOfContamination", {name: "Storm of Contamination", steps: {
        primary: {label: "Evocation · 1 action", subtitle: "Choose the first strike"},
        branches: {label: "Delerium lightning", subtitle: "Choose up to five more targets"}
    }}],
    ["magicReflection", {name: "Magic Reflection", owner: "Turn the magic back on its source", ownerLabel: "Mirror magic · 1 reaction"}],
    ["reflectMagic", {name: "Reflect Magic", steps: {
        owner: {label: "Abjuration · Reaction", subtitle: "Raise the silver hexagons"},
        redirect: {label: "Deflection · Your choice", subtitle: "Turn the spell from your space"},
        review: {label: "GM · Resolution", subtitle: "Resolve the intercepted spell"}
    }}],
    ["rayOfEnfeeblement", {name: "Ray of Enfeeblement", steps: {
        save: {label: "Necromancy · End of turn", subtitle: "Shake off the draining magic"}
    }}],
    ["firthersShadow", {name: "Firther’s Shadow", steps: {
        probe: {label: "Enchantment · 1 action", subtitle: "Reach into the linked mind"}
    }}],
    ["contagion", {name: "Contagion", steps: {
        choose: {label: "Necromancy · Touch", subtitle: "Choose the ability the disease weakens"}
    }}],
    ["angrbodasFury", {
        name: "Angrboda’s Fury", steps: {
            choose: {label: "ᚨ  ·  Wrath of the giant goddess  ·  ᚨ", subtitle: "Choose the damage that breaks through"},
            save: {label: "ᚨ  ·  End of turn  ·  ᚨ", subtitle: "Resist the giant goddess’s curse"}
        }
    }],
    ["strigFeatherRobe", {
        name: "Strig Feather Robe", steps: {
            attune: {label: "First attunement", subtitle: "A single feather, a thousand plumes"}
        }
    }],
    ["dragonTouchedFocusStirring", {
        name: "Dragon-Touched Focus", request: "Call for a metallic ward", owner: "Shelter a creature in golden scales",
        steps: {
            family: {label: "Stirring · Attunement", subtitle: "Choose the dragon’s hoard"},
            chromatic: {label: "Chromatic · Once per casting", subtitle: "Infuse one damage roll"},
            gem: {label: "Gem · Teleport", subtitle: "Step through the crystal"},
            aid: {label: "Metallic · Saving throw", subtitle: "Choose a protective ward"}
        }
    }],
    ["blueDragonMask", {
        name: "Blue Dragon Mask", steps: {
            legendary: {label: "Legendary Resistance · No reaction", subtitle: "Defy a failed saving throw"},
            sight: {label: "Dragon Sight", subtitle: "See beyond the veil"},
            review: {label: "Dragon Breath · GM", subtitle: "Review a breath weapon"},
            recharge: {label: "Dragon Breath", subtitle: "Roll for Recharge 6"},
            tongue: {label: "Dragon Tongue", subtitle: "Speak with draconic authority"}
        }
    }],
    ["shieldMaster", {name: "Shield Master", steps: {
        bash: {label: "Shield Bash · Once on your turn", subtitle: "Follow through on the hit"},
        impact: {label: "Shield Bash · Strength save failed", subtitle: "Choose how to drive them back"},
        interpose: {label: "Interpose Shield · 1 reaction", subtitle: "Turn aside the blow"}
    }}],
    ["spellResistant", {
        name: "Spell Resistant", steps: {
            choose: {label: "Magical Resilience", subtitle: "Choose the damage your ward resists"},
            resist: {label: "Magic Resistant · No reaction", subtitle: "Strengthen your ward"}
        }
    }],
    ["defenderHoney", {name: "Defender Honey", request: "Someone Can Stand With You", owner: "Stand Between Them and Harm"}],
    ["persistentSteelDeflect", {
        name: "Deflect Attack", request: "Incoming Strike", owner: "Interpose the Defender", ownerLabel: "Use the defender’s reaction"
    }],
    ["persistentDrakeInfusedStrikes", {
        name: "Infused Strikes", request: "Draconic Aid", owner: "Infuse the Strike", ownerLabel: "Use the drake’s reaction"
    }],
    ["devilsDue", {name: "Devil's Due", owner: "Claim Your Due", steps: {dice: {label: "Spend Hit Dice"}}}],
    ["nobleSacrifice", {name: "Noble Sacrifice", owner: "Give of Your Life", steps: {confirm: {label: "GM · Confirm the trigger"}}}],
    ["weavebendCustom", {
        name: "Weavebend", owner: "Catch the Threads?",
        steps: {redirect: {label: "Redirect the spell"}, review: {label: "GM · Resolve the spell"}}
    }],
    ["ingeniousMovement", {
        name: "Ingenious Movement",
        steps: {choose: {label: "Choose a traveler"}, consent: {label: "Teleport offer"}, destination: {label: "Choose a destination"}}
    }],
    ["encaseInIce", {
        name: "Encase in Ice",
        steps: {
            cast: {label: "Spell placement"}, escape: {label: "Escape options"}, help: {label: "Request help"},
            approve: {label: "Use your action"}, save: {label: "End of turn · Strength save"},
            result: {label: "Escape result"}, status: {label: "Frozen condition"}
        }
    }],
    ["callToAction", {name: "Call to Action", owner: "Answer the Call", steps: {help: {label: "Choose a target for Help"}}}]
]);

function bannerStep(feature, stage) {
    if (stage === "owner" && feature.owner) {
        return {label: feature.ownerLabel ?? "Use your reaction", subtitle: feature.owner};
    }
    if (feature.request && (stage === "request" || stage === "available")) {
        return {label: stage === "request" ? "Request an ally’s reaction" : "Reaction available", subtitle: feature.request};
    }
    if (feature.steps && typeof stage === "string" && Object.hasOwn(feature.steps, stage)) return feature.steps[stage];
}

function promptImage(value) {
    if (typeof value !== "string") return;
    let path = value.trim();
    if (!/^(?:https?:)?\/\//i.test(path)) return localImagePath(path);
    try {
        return new URL(path, globalThis.document?.baseURI).href;
    } catch {
        return;
    }
}

export function promptContent({content, reaction, point}) {
    if (!reaction || (point && !content)) return content;
    let feature = reactionFeatures.get(reaction.feature);
    if (!feature) return content;
    let step = bannerStep(feature, reaction.stage);
    if (!step) return content;
    let img = promptImage(reaction.img);
    let subtitle = shortText(reaction.subtitle) || step.subtitle;
    return `<section class="mmm-reaction-banner" data-feature="${reaction.feature}">
        <div class="mmm-reaction-label">${step.label}</div>
        <header>${img ? `<img alt="" src="${escaped(img)}">` : ""}
            <div><h2>${feature.name}</h2>${subtitle ? `<em>${escaped(subtitle)}</em>` : ""}</div>
        </header>
        ${content ?? ""}
    </section>`;
}

export function promptParts(content) {
    let template = document.createElement("template");
    template.innerHTML = content ?? "";
    function read(node) {
        if (node.nodeType === 3) return [node.textContent];
        if (node.nodeType !== 1 || ["script", "style", "template"].includes(node.localName)) return [];
        let children = Array.from(node.childNodes).flatMap(read);
        return layout.has(node.localName) ? [{tag: node.localName, children}] : children;
    }
    return Array.from(template.content.childNodes).flatMap(read);
}

function renderBody(parts, countdown) {
    if (!Array.isArray(parts)) throw new Error("Invalid prompt body");
    let count = 0, length = 0;
    function render(part, depth) {
        if (++count > 4096 || depth > 32) throw new Error("Prompt body too large");
        if (typeof part === "string") {
            length += part.length;
            if (length > 65536) throw new Error("Prompt text too long");
            return escaped(part);
        }
        if (!layout.has(part?.tag) || !Array.isArray(part.children)) throw new Error("Invalid prompt body");
        if (part.tag === "br") return "<br>";
        return `<${part.tag}>${part.children.map(child => render(child, depth + 1)).join("")}</${part.tag}>`;
    }
    let html = parts.map(part => render(part, 0)).join("");
    let timer = countdown ? "<p data-mmm-prompt-timer hidden></p>" : "";
    return html || timer ? `<section class="mmm-remote-prompt">${html}${timer}</section>` : "";
}

function fieldName(value, choice = false) {
    if (typeof value !== "string" || !value || value.length > 512 || (!choice && !/^[\w-]+$/.test(value)) ||
        value.split(".").some(key => ["constructor", "prototype", "__proto__"].includes(key))) throw new Error("Invalid prompt field name");
    return value;
}

function fieldOptions(type, options = {}) {
    let values = {image: promptImage(options.image), isChecked: options.isChecked === true};
    for (let key of ["minAmount", "maxAmount", "currentAmount", "weight"]) {
        let value = options[key];
        if (Number.isInteger(value) && value >= 0 && value <= 1000) values[key] = value;
    }
    if (Number.isFinite(options.currentValue)) values.currentValue = options.currentValue;
    if (typeof options.currentValue === "string") values.currentValue = shortText(options.currentValue);
    if (type === "selectOption" && Array.isArray(options.options)) {
        values.options = options.options.slice(0, 2048).map(({label, value}) => ({
            label: shortText(label), value: Number.isFinite(value) ? value : shortText(value)
        }));
    }
    return values;
}

function localField(field) {
    let image = field.options?.image;
    if (typeof image !== "string" || !/\s/.test(image)) return field;
    return {...field, options: {...field.options, image: image.replace(/\s/g, encodeURIComponent)}};
}

export function localPrompt(spec) {
    let inputs = (spec.inputs ?? []).map(([type, fields, options]) => [type, fields.map(localField), options]);
    let prompt = {...spec, content: promptContent(spec), inputs};
    return spec.rollies && game.user.isGM ? rolliesPrompt(prompt, spec) : prompt;
}

function receivedInputs(groups = []) {
    if (!Array.isArray(groups) || groups.length > 64) throw new Error("Invalid prompt fields");
    return groups.map(([type, fields, group = {}]) => {
        if (!fieldTypes.has(type) || !Array.isArray(fields) || fields.length > 512) throw new Error("Invalid prompt field");
        let choice = type === "button" || type === "radio";
        let rows = fields.map(({name, label, options}) => ({
            name: fieldName(name, choice), label: shortText(label), options: fieldOptions(type, options)
        }));
        let settings = {displayAsRows: group.displayAsRows === true};
        if (Number.isFinite(group.totalMax)) settings.totalMax = group.totalMax;
        if (group.radioName) settings.radioName = fieldName(group.radioName);
        return [type, rows, settings];
    });
}

function receivedPoint({sceneId, label, size, icon, drawOutline, rememberControlled}) {
    let point = {
        sceneId: shortText(sceneId), label: shortText(label),
        size: size === 0.5 ? size : canvas.scene?.grid?.distance
    };
    let image = promptImage(icon);
    if (image) point.icon = image;
    if (typeof drawOutline === "boolean") point.drawOutline = drawOutline;
    if (typeof rememberControlled === "boolean") point.rememberControlled = rememberControlled;
    return point;
}

function receivedSpellBrowser({collection, min, max}) {
    if (!Number.isInteger(min) || !Number.isInteger(max) || min < 0 || max > 9 || min > max ||
        !shortText(collection) || collection.length > 512) throw new Error("Invalid spell browser request");
    return {collection, min, max};
}

export function receivedPrompt(spec, sender, countdown) {
    let content = renderBody(spec.parts ?? [], countdown);
    let result = {
        title: `MMM · ${shortText(sender.name)} · ${shortText(spec.title)}`,
        content: promptContent({content, reaction: spec.reaction, point: spec.point}),
        inputs: receivedInputs(spec.inputs),
        buttons: ["yesNo", "okCancel", "ok", "cancel"].includes(spec.buttons) ? spec.buttons : undefined,
        presentation: ["optional", "lightningCaster", "gutShot", "counterMage"].includes(spec.presentation) ? spec.presentation : undefined
    };
    if (spec.requiredRadio) {
        let {name, buttons} = spec.requiredRadio;
        if (!Array.isArray(buttons)) throw new Error("Invalid prompt radio buttons");
        result.requiredRadio = {name: fieldName(name), buttons: buttons.slice(0, 512).map(button => fieldName(button, true))};
    }
    if (spec.point) result.point = receivedPoint(spec.point);
    if (spec.spellBrowser) result.spellBrowser = receivedSpellBrowser(spec.spellBrowser);
    if (spec.rollies && sender.isGM && sender.id === game.users.activeGM?.id && !game.user.isGM) {
        return rolliesPrompt(result, spec);
    }
    return result;
}
