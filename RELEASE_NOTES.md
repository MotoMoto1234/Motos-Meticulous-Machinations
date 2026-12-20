# Moto’s Meticulous Machinations 1.0.4 for Foundry V13

I’ve added **48 automations**, bringing the [catalog](https://github.com/MotoMoto1234/Motos-Meticulous-Machinations/blob/v1.0.4/wiki/Catalog.md) to **935 entries across eight packs**. Highlights include Apocalypse Sorcery, College of Swords, Dhampir traits and six pieces of adventuring gear.

## Updating from 1.0.3

Restart the world and reload all clients. Check older actor and inventory copies in the **CPR Medkit**. Use **Machinations Species Traits** for Arisen’s Magical Fortification and **Machinations Items** for the scrolls, tattoos and Unified Might. Apply only the updates you need.

| Existing copy | Medkit upgrade | What to check |
| --- | --- | --- |
| Spell Scroll, cantrip or level 9 | 1.2 → 1.3 | Choose Inscribed Spell and Random Inscribed Spell |
| Spell Scroll, levels 1–3 | 1.3 → 1.4 | Both inscription activities |
| Spell Scroll, levels 4–5 | 1.1 → 1.2 | Both inscription activities |
| Spellwrought Tattoo, cantrip | 1.2 → 1.3 | Both inscription activities |
| Spellwrought Tattoo, levels 1–3 | 1.3 → 1.4 | Both inscription activities |
| Spellwrought Tattoo, levels 4–5 | 1.0 → 1.1 | Both inscription activities |
| Unified Might | 1.4 → 1.5 | Drink Yourself and Feed To Other |
| Magical Fortification (Arisen) | 1.0 → 1.1 | Saving Throw Ability in Configuration |

### What changes when you reapply

- **Spell Scrolls and Spellwrought Tattoos** — These 13 Medkits support both manual selection and a GM-only random roll. Use **Random Inscribed Spell** to generate loot or reroll an inscription. Use **Choose Inscribed Spell** when you already know the spell. Reapplying the Medkit keeps the inscribed name.
- **Unified Might** — With **Increase Current HP When Constitution Raises Maximum HP** enabled, gaining 12 maximum HP from the potion also raises current HP by 12, up to the new maximum. This defaults to on and works whether you drink it yourself or feed it to another creature.
- **Magical Fortification** — MMM can now prepare the actor safely while their inventory is still loading. Check **Saving Throw Ability** after applying the update. If you choose Wisdom, for example, you get advantage on magical Wisdom saves. Ordinary Wisdom saves and magical saves using other abilities are unchanged.

**Coming from 1.0.3.preview.3?** If you already applied the other updates, only Magical Fortification changed after that preview.

## 15 new spells

- **Angrboda’s Fury** — Pick a vulnerability. Immunity drops to normal damage.
- **Contagion** — Choose which ability the disease weakens.
- **Dispel Magic** — Target one creature. MMM groups ongoing effects from the same casting and checks each spell separately. The GM can supply unknown levels or resolve magic on an object. Higher-level spells use the caster’s spellcasting ability against DC 10 + the spell’s level.
- **Dissonant Whispers** — After a failed save, the target’s owner can pick a straight path or use the ruler for turns, hazards or a different movement mode. If the path fails validation, the owner can finish the movement manually.
- **Firther’s Shadow** — Probe memories with a private d6 roll for the GM.
- **Friends** — Check for combat and notify the target when the charm ends.
- **Lesser Restoration** — Pick one eligible condition to remove.
- **Message** — Send a private message to the target’s active owner or to the GM for an NPC. The target can reply immediately. Check silence and intervening barriers before sending.
- **Ray of Enfeeblement** — The 2024 spell calls for a Constitution save. A failed save applies disadvantage on Strength tests and subtracts 1d8 from damage rolls. The target gets a repeat save prompt at the end of its turn.
- **Reflect Magic** — Consume a polished silver mirror worth 100+ gp to redirect a spell if its caster fails an INT save.
- **Shadow Armor** — Gain radiant resistance and give attackers disadvantage.
- **Storm of Contamination** — Chain bolts to five more targets and track Contamination.
- **Vicious Mockery** — You can post a taunt before the save. The message follows the spell card’s visibility settings. Leave the text blank to skip it once, or disable **Offer to post a taunt in chat** in the Medkit.
- **Waves of Exhaustion** — Aim repeatable 60-foot cones of temporary Exhaustion.
- **Weave Detonation** — Pick who to spare inside the sphere.

## 10 new items

- **Blue Dragon Mask** — Dragon Sight, breath recharge and Legendary Resistance.
- **Cloak of Displacement** — When the wearer loses HP or temporary HP, the illusion drops until their next turn. An optional sound can play when an NPC attacks the displaced wearer.
- **Dragon-Touched Focus (Stirring)** — Select Chromatic for elemental damage, Gem for teleportation or Metallic for a saving throw ward. The Metallic option supports ally requests.
- **Strig Feather Robe** — Set INT or CHA to 22 and gain +1 to saves.
- **Caltrops** — Spread 20 caltrops to create a hazard. To recover them, use **Gather Caltrops** on their square. After 10 minutes of world time the stack regains 20.
- **Crowbar** — Claim advantage when leverage applies.
- **Oil** — Throw it, pour it or refill a lantern.
- **Rope** — Tie a knot or bind a creature. The bound creature gets **Rope · Break Free** with Acrobatics DC 15 to escape or Athletics DC 20 to burst the rope.
- **Tinderbox** — Kindle fuel or build a fire.
- **Torch** — Light the torch to use **Ignite Oil** or **Strike with Lit Torch**. When igniting oil, pick the square you want to light.

## 8 new class features

### Bard

- **Blade Flourish** — Track extra movement and choose Defensive, Slashing or Mobile. With Mobile Flourish, choose how far to push the target, then decide whether to spend your Reaction to follow. The movement picker checks for an open space within 5 feet of the target and spends the Reaction when you move.
- **Fighting Style: Two-Weapon Fighting** — Add your ability modifier to offhand damage, even on throws.
- **Countercharm** — The new **Countercharm Reaction Requests** world setting defaults to off. Turn it on to let an ally who fails a save against charm or fear ask for help first. The Bard still decides whether to spend the Reaction for a reroll with advantage.

### Apocalypse Sorcery

- **Unhinged Asservations** — Use **Create Spell Scroll** to scribe a spell with eligible Metamagic. The scribing step pays for the chosen option so reading that scroll won’t charge for it a second time.
- **Arcane Apocrypha** — Make a free scroll that expires at your next Long Rest.
- **Bear Witness** — Read a scroll as a Bonus Action during Innate Sorcery.
- **Forbidden Magic** — Use **Toggle Forbidden Magic Prompt** to control when you see the options. **Excessive** waives a costly material component for 2 Force damage per spell level. **Inexorable** prevents damage from breaking concentration and adds 1 Exhaustion when the spell ends. **Pyrrhic** makes every attack from the casting a critical hit at a cost of 4 maximum HP per spell level until the next Long Rest.
- **The End is Nigh** — Frighten chosen creatures and deal psychic and force damage.

## 3 new feats

- **Blessing of Angrboda and Bergelmir** — Prophetic Vision and Thunderous Strike.
- **Skirmisher** — Move 15 feet to unlock Strike and Fade.
- **Spell Resistant** — Pick a resistance and add 1d6 to a failed save against magic.

## 7 new Dhampir traits

- **Natural Attack (Fangs)** — Choose Strength or Dexterity for the attack.
- **Draining Attack** — Qualifying unarmed damage can grant temporary HP. You keep a higher existing total. The Medkit requires Natural Attack by default and can cap the drain at the HP and temporary HP the target actually lost.
- **Climber** — Climbing speed follows walking speed.
- **Well Protected** — Wearing armor switches the special AC calculation back to the standard one.
- **Eager Deceiver** — Adds Deception proficiency.
- **Magical Savvy (Friends)** and **Magical Savant (Charm Person)** — Each trait supplies its own Cast activity for the named spell.

## 5 new Monster Bits

- **Agile Predator** — Make the monster harder to hit during its own turn.
- **Ball Lightning Breath** — Let each target choose Dexterity or Constitution, then resolve the push and collisions.
- **Cinderbarb Sting** — A failed save leaves a burning wound for three turns. Another failure refreshes it.
- **Deadly Reach** — When an enemy enters the 15-foot radius in combat, choose an attack from the monster’s **Tidy5e Actions** section that can reach it.
- **Magic Reflection** — Reflect a single-target magical effect after a missed attack or successful save.

## Other changes on reload

- **Metamagic** shows timing, cost and remaining Sorcery Points for all ten options. Open an individual option for a reminder about when it applies and which key skips the opening chooser.
- **Counterspell** waits for Reflect Magic to resolve before offering a response.
- **Potion of Exertion** lets players advance past the extra action at initiative 1.
- **Ready Gunk** now uses the same CPR Medkit lookup as scrolls and tattoos.
- **Dialog styles** now use versioned filenames so clients pick up changes after an upgrade, including the Mass Cure Wounds and Mass Healing Word dialogs.
- **Rollies** supports item previews, recipient choices and GM handoffs when a separate macro requests them. The macro and world ledger are separate from MMM.

## Foundry V13

This release targets Foundry **13.351** and D&D 5e **5.2.5**. [V13 manifest](https://github.com/MotoMoto1234/Motos-Meticulous-Machinations/releases/download/latest-v13/module.json) · [Setup and dependencies](https://github.com/MotoMoto1234/Motos-Meticulous-Machinations/blob/v1.0.4/README.md#compatibility) · [Report an issue](https://github.com/MotoMoto1234/Motos-Meticulous-Machinations/issues)
