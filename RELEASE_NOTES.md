# Moto’s Meticulous Machinations 1.0.3 for Foundry V13

This release adds **10 very rare items, nine spells and six Monster Bits**. The [catalog](https://github.com/MotoMoto1234/Motos-Meticulous-Machinations/blob/v1.0.3/wiki/Catalog.md) now lists 887 entries across eight packs, counting variants separately.

## Medkits to check when updating from 1.0.2

Check these six spells on actors that use them. If a copy has the older version, select **Machinations Spells** in the CPR Medkit and click **Apply**. CPR can now tell that the following activities belong to an existing spell. Using them no longer counts as a fresh cast for MMM’s Counterspell and Quickened Spell checks.

| Spell | Previous | Current | Follow-up activity |
| --- | --- | --- | --- |
| Encase in Ice | 1.3 | 1.4 | Slippery Ice – Dexterity Save |
| Mirror Image | 1.0 | 1.1 | Adjust Images |
| Moonbeam | 1.2.18 | 1.2.19 | Move Beam and Review Beam |
| Rageful Nimbus | 1.3 | 1.4 | Retribution Strike – Manual Trigger |
| Sand Structure | 1.1 | 1.2 | Dismiss Sand Structure |
| Shillelagh | 1.1 | 1.2 | End Shillelagh |

**Already using CPR’s Potion of Vitality?** To switch to MMM’s 2024 version, choose **Machinations Items → Potion of Vitality 1.1.1**. Arcane Vigor and Wither and Bloom can stay on their CPR entries.

## Nine new spells

| Spell | What happens at the table |
| --- | --- |
| Fenris’s Howl | Pick a point and choose creatures to make Wisdom saves. The caster’s Speed and extra necrotic damage track the remaining Frightened targets. |
| Forced Hesitation | React to an Initiative roll. On a failed save, the target takes psychic damage and loses Initiative equal to the highest damage die. A manual cast is also available. |
| Mass Cure Wounds | Same process as CPR's automation except the dialog is prettier and there are quality of life improvements. |
| Mass Healing Word | In my own game I found that players often confused this spell with Mass Cure Wounds and targetting had a 50% chance of being messed up, this fixes that issue by making the workflow seem the same as Mass Cure Wounds though it follows the items real rules. |
| Pawn of the Wyrd | Interrupt a supported Reaction, including Counterspell. The interrupted creature loses that Reaction and the caster gives up their next one. |
| Serpent Sting | Use the shared on-hit picker or cast after a qualifying weapon hit. The spell adds poison damage and handles immunity, Poisoned and repeat Constitution saves. |
| Shield-Maiden’s Favor | Reduce incoming attack damage using the chosen slot. Enable **ally requests** in the Medkit to let allies ask for protection. Optional filters cover critical hits, low HP, heavy hits and drops to zero. |
| Spirit Guardians | My version has a manual save activity that can be fired when these types of automations inevitably fail to work as intended, otherwise this is probably nearly identical to CPR's with the exception of prettier dialogs and the GM handoff/timeout system for dialogs in place. |
| Veil of the Reaper | A qualifying hit grants Invisibility at the end of that turn. The effect ends at the start of the caster’s next turn. |

## Ten new very rare items

| Item | What happens at the table |
| --- | --- |
| Abjurer’s Bangle | Clasp the bangle on a willing wearer. Their Reaction can redirect damage to a 120 HP ward, with any excess passing through. |
| Aboleth Ramen | Share the meal with eligible diners. It extends melee weapon reach by 10 feet on the diner’s turn and adds 3 psychic damage on the first qualifying hit each turn. |
| Animated Inks | Bind a creature of CR 7 or lower from CPR’s configured monster compendium. Binding splits a stack. Successful placement spends the use and starts the ten-minute summon. |
| Blood Pact Pendants | Both wearers agree on the HP sacrifice. When the pact saves one wearer, the other falls unconscious at 0 HP. The maximum HP reductions end and the pendants crack. |
| Bloody Marilith | Refresh the drinker’s Reaction each turn for one minute. The automation also tracks repeat doses. |
| Bottled Abyss | Apply psychic damage and a Constitution save. Failure brings blindness, blocks Long Rest benefits and starts daily saves until recovery or a cure. |
| Bracelet of Rock Magic | Track petrification immunity, the curse and its rebound. Three Flesh to Stone casts unlock 13 Stone Shape casts. The spent bracelet turns to lead. |
| Chronal Sphere | Toggle the spectral clock as a Bonus Action. Haste and Slow each work once without Concentration, with support for Haste’s lethargy and Slow’s repeat saves and delayed casts. The clock still works when both are spent. |
| Potion of Healing (Supreme) | Drink as a Bonus Action or feed another creature as an Action at touch range. Both restore 10d4 + 20 HP and consume one dose. |
| Potion of Vitality | Clear Exhaustion and Poisoned. For 24 hours, maximize healing from spent Hit Dice while preserving modifiers. This works without Rest Recovery.  I also pledge to ensure this has compatibility with other features and items automated by MMM or CPR, only taking over an automation from CPR if its absolutely necessary. |

## Other changes to existing automations

These changes take effect when clients reload. Existing copies of the following automations can keep their current Medkits.

- **Quickened Spell** now includes MMM’s Counterspell cast in same-turn spell checks. The separate saving throw does not count as a second cast. Counterspell itself cannot be Quickened.
- **Counterspell and reaction prompts** check whether Pawn of the Wyrd interrupts a Reaction before payment. Counterspell rechecks the turn and the caster’s availability after the prompt.
- **Devil’s Due** applies Potion of Vitality before doubling critical healing. **Splattering Smite** checks the potion on each healing turn, so later rolls return to normal when the potion expires.
- **Aged Goodberry Wine, Blessing of the Moon Spirit and Ornithogalum Dragon Elixir** benefit when the drinker spends Hit Dice to heal. CPR’s **Arcane Vigor, Wither and Bloom, Healing Surge, Healer and Healing Machine** also support the benefit. Free Hit Die rolls and damage rolls such as Wilting Smite are unchanged.
- **Animated Inks** rechecks the configured compendium, the selected creature and the CR limit before binding. If the selection becomes unavailable, the player can choose again.
- **Bleeding Out** recognizes Blood Pact revivals and handles death saves, further damage and recovery for the unconscious partner.

## Six new Monster Bits

Each passive adds the indicated ability modifier to AC. Check the creature’s existing AC calculation before applying a bonus it may already include.

| Strength | Dexterity | Constitution | Intelligence | Wisdom | Charisma |
| --- | --- | --- | --- | --- | --- |
| Titanic Guard | Elusive Footwork | Iron Hide | Calculated Defense | Watchful Instinct | Fiendish Blessing |

## Foundry V13

This release targets Foundry **13.351** and D&D 5e **5.2.5**. [V13 manifest](https://github.com/MotoMoto1234/Motos-Meticulous-Machinations/releases/download/latest-v13/module.json) · [Setup and dependencies](https://github.com/MotoMoto1234/Motos-Meticulous-Machinations/blob/v1.0.3/README.md#compatibility) · [Report an issue](https://github.com/MotoMoto1234/Motos-Meticulous-Machinations/issues)
