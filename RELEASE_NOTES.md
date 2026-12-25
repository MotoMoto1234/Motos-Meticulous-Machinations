# Moto’s Meticulous Machinations 1.0.5 for Foundry V13

I’ve added **30 entries** to the [catalog](https://github.com/MotoMoto1234/Motos-Meticulous-Machinations/blob/v1.0.5/wiki/Catalog.md), bringing it to **965 across eight packs**. This includes 15 ammunition variants, two granted actions and eight Monster Bits for a ship that bites back.

## Updating from 1.0.4

Restart the world and reload all clients. Check these **15 existing copies** in the CPR Medkit. Choose **Machinations Items** for ammunition and **Machinations Spells** for spells. Apply the updates you use.

| Existing copy | Medkit upgrade | What changed |
| --- | --- | --- |
| Cataclysm Arrows, Bolts, Blowgun Needles, Firearm Bullets and Sling Bullets | 1.0 → 1.1 | Necrotic Pulse now handles damage and the stun save together. A successful save prevents the stun and still takes full damage. |
| Orros Mark of Fate | 1.5 → 1.6 | Cast Orros Mark of Fate avoids a second Reaction charge when the cast already spends one. |
| Angrboda’s Fury, Contagion, Grievous Wounds, Ray of Enfeeblement, Siphon Time and Weave Detonation | 1.0 → 1.1 | Adds Apply Cursed in Mechanics. |
| Bone-Chilling Smite | 1.3 → 1.4 | Adds Apply Cursed to the smite’s lasting effect. |
| Vile Necrosis | 1.1 → 1.2 | Adds Apply Cursed. |
| Wilting Smite | 1.1.15 → 1.1.16 | Adds Apply Cursed. |

**Spell curses are optional.** Check **Apply Cursed** on individual spells or enable **Health & Conditions → Force Cursed on Supported Spells** for all nine. Both start off. The world setting overrides individual choices for new effects and preserves those choices when turned off. Ray of Enfeeblement marks only the failed-save effect. Siphon Time marks only Time Stolen.

**Remove Curse** or clearing Cursed on a creature ends its marked effects. Removing a cursed Contagion this way skips its poison recovery save. Other ways of removing Poisoned still use that save.

## Spell, feat and Gunslinger features

- **Hypnotic Pattern** shows creatures immune to Charmed as immune on the save card and skips their rolls.
- **Shield Master** offers Shield Bash after a qualifying hit. Confirm it was part of the Attack action, then choose a push or knockdown on a failed Strength save. Interpose Shield can spend a Reaction to prevent damage on a qualifying successful save. Equip a shield to use these benefits.
- **Gut Shot** slows the victim and imposes disadvantage on attacks. The victim gets **Dislodge Projectile** and can replace one attack to end the effect. You can turn off the start-of-turn reminder in the Medkit.
- **Counter-Mage** adds Abjuration-Breaker, Antimagic Shot and Inured to Magic. Abjuration-Breaker suppresses magical defenses for the ranged attack. Antimagic Shot works with Gut Shot. When a failed save against magic is close enough, Inured to Magic offers a Reaction to add 1d6.

## 16 new items

- **Boots of Speed** use **Click Heels** to toggle the effect, track time remaining and recharge on a Long Rest.
- **Slaying ammunition** rolls a creature type when created. You can set it in the Medkit. A damaging hit against the matching type triggers the Slaying save. Available as Arrow of Slaying, Bolt of Slaying, Needle of Slaying, Firearm Bullet of Slaying and Sling Bullet of Slaying.
- **Bloodseeker ammunition** checks the selected stack and grants advantage against wounded creatures. Available as Bloodseeker Arrows, Bloodseeker Crossbow Bolts, Bloodseeker Blowgun Needles, Bloodseeker Firearm Bullets and Bloodseeker Sling Bullets.
- **Althemone ammunition** uses **Open Pouch** to roll a mix of Banishment, Fulguration, Stunning and Tracking ammunition. GMs can choose the mix. Tracking grants a temporary action to locate the marked creature. Available as Arrows of Althemone, Bolts of Althemone, Blowgun Needles of Althemone, Firearm Bullets of Althemone and Sling Bullets of Althemone.

## Eight new Monster Bits

- **Anchor Smash**, **Broadside** and **Tail Strike** give the ship melee and ranged attacks with weapon masteries. Tail Strike also tracks recharge.
- **Keelmaw Bite** grapples a victim for **Swallow**. Keep a GM connected and CPR’s Grapple: Escape entry available. While inside, the victim takes acid damage and gains **Escape the Keelmaw**. Choose Strength or Dexterity to escape, then place the creature beside the mimic on a success.
- **Strangling Sails** restrains creatures and deals damage at the end of their turns. **Undertow of the Damned** pulls victims and can prevent Reactions.
- **Legendary Resolve** gives the monster turns at configurable initiative counts. The GM can trade a turn for healing and Legendary Resistance, then spend a use on a failed save. The Medkit includes lair options.

Both granted actions live in **Machinations Granted Items**. Gut Shot and Swallow grant them automatically.

## New world settings and controls

Open [MMM settings](https://github.com/MotoMoto1234/Motos-Meticulous-Machinations/blob/v1.0.5/wiki/GM-Settings.md). Search opens matching sections. Clearing the search restores the previous layout, and saving includes changes in collapsed sections. The new options start off. If you use standalone encounter, Medkit color or Medkit shortcut scripts, disable the corresponding scripts and reload clients before enabling their MMM equivalents.

- **Encounters & Combat Tracker** has seven independent switches. Exclude tokens at exactly 0 HP before combat, link combat to the viewed scene, deselect tokens on encounter creation, open the floating tracker on creation, close it on deletion, skip Dead turns or show combatants individually. Skipping checks Dead status. An unconscious creature still gets its turn.
- **Reaction Used** on the token HUD lets owners and GMs correct the count when multi-reaction icons and Midi reaction tracking are enabled. Left-click to spend one, right-click to restore one and hover to check the count. Manual changes leave HP and Focus alone.
- **Cast Activity Spell Tooltips** previews spells in the activity picker. **Activity-Only Chat Card Titles** uses the activity’s name and icon on new cards when Midi’s Display Activity Name is enabled.
- **Custom Medkit Colors** marks current MMM copies in turquoise, adds a blue dot for configuration and shows available updates in orange. **Medkit Shortcuts** lets GMs right-click for Embedded Macros, Shift-click for Dev Tools or Shift-right-click on an NPC item for Generic Features.

## Fixes that take effect after a reload

- **Liquid Arcana** and **Potion of Spell Recovery** distinguish Pact Magic from ordinary spell slots and recheck the available slots before restoring them.
- **Weavebend** avoids charging the same Reaction twice. Follow-up weapon attacks from **Touched by Vecna** and **Blood Fury Tattoo** use a special activation for that attack, leaving the original weapon unchanged.
- Remote spell selection stays open for the player without the normal prompt timeout.

Built for **Foundry VTT 13.351** and **D&D 5e 5.2.5**. [V13 manifest](https://github.com/MotoMoto1234/Motos-Meticulous-Machinations/releases/download/latest-v13/module.json) · [Setup and dependencies](https://github.com/MotoMoto1234/Motos-Meticulous-Machinations/blob/v1.0.5/README.md#compatibility) · [Report an issue](https://github.com/MotoMoto1234/Motos-Meticulous-Machinations/issues)
