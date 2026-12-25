# Your first automation

[Wiki home](Home.md) · [Catalog](Catalog.md) · [FAQ](../FAQ.md)

## Prepare the world

1. Install MMM using the [manifest and installation steps](../README.md#install-and-apply-an-automation). Enable the required modules and keep an active GM connected.
2. On the GM and player clients, check **Midi-QOL → Enable roll automation support**. Then review the [workflow settings](../FAQ.md#which-midi-qol-settings-should-i-use). For targeted activities, set **Require targets to be selected** to **Always**, choose a hit-checking option, and use a damage card.
3. As GM, open **CPR → Compendium Options → Additional Compendiums**. Look for Machinations Items, Spells, Class & Subclass Features, Species Traits, and Feats. MMM registers these five sources when a GM opens the world.
4. Keep the existing priorities for your first test. You can select a source for one item without changing any other actor.

## Try a spell

Try **Witch Bolt (2024)** on a test actor with a spell slot available. Work on a copy if you have custom activities, macros, or effects.

1. Open the spell on the actor’s sheet. Click the **CPR Medkit** in the item window.
2. Under **Selected Automation**, choose the matching entry from **Machinations Spells**. Click **Apply**. The Medkit keeps your description and replaces activities and effects.
3. Reopen the Medkit. Confirm the source and leave **Configuration → Offer Ongoing Damage at Turn Start** enabled.
4. Put the caster and one target in combat on the same scene, within 60 ft (18 m) of each other and with a clear line of sight. On the caster’s turn, target that creature and use **Cast**.
5. Check the caster’s Effects for **Witch Bolt Tether**. Even if the attack misses, the 2024 spell can maintain the tether. You can do this test without the lightning animation.
6. Keep Concentration, stay in range, and advance to the caster’s next turn with their Bonus Action available. Look for **Send another surge?** Choose **Deal 1d12 Lightning** or **Skip This Turn**. If you skip, you can still use **Ongoing Damage** from the spell later that turn.

To compare two automations, use separate copies of the actor and verify the selected source on each.

## Choose a default source

**Prefer MMM before all others** moves enabled MMM sources ahead of competing sources in CPR. Lower numbers are searched first, so a priority of zero or a negative number can be normal. Switching the setting off restores the previous priorities. Uncheck an individual pack in **Additional Compendiums** to keep it disabled across reloads.

A change of priority affects source selection. To change an existing actor’s automation, use **Apply** on the chosen entry or use the Medkit’s update control when it offers a newer version. For linked sets such as [paladin smites](../README.md#paladin-smites), update the related features and spells together.

## Upgrade from 1.0.4

Restart the world and reload all clients. In the CPR Medkit, update existing copies from **Machinations Items** or **Machinations Spells**. The [release notes](../RELEASE_NOTES.md) list all 15 changes. If you skipped releases, also check the earlier sections below.

- **Cataclysm ammunition** (all five types) and **Orros Mark of Fate** need versions **1.1** and **1.6** respectively.
- For [spell curses](GM-Settings.md#spell-curses), update Angrboda’s Fury, Contagion, Grievous Wounds, Ray of Enfeeblement, Siphon Time and Weave Detonation to **1.1**, Bone-Chilling Smite to **1.4**, Vile Necrosis to **1.2** and Wilting Smite to **1.1.16**. **Apply Cursed** starts off.

## Upgrade from 1.0.3

Restart the world and reload all clients. Check older actor and inventory copies in the **CPR Medkit**. Select **Machinations Items** for the first six rows or **Machinations Species Traits** for Magical Fortification. Apply only the updates you need.

| Existing copy | Target version | What to check |
| --- | --- | --- |
| Spell Scroll, cantrip or level 9 | 1.3 | Choose Inscribed Spell and Random Inscribed Spell |
| Spell Scroll, levels 1–3 | 1.4 | Both inscription activities |
| Spell Scroll, levels 4–5 | 1.2 | Both inscription activities |
| Spellwrought Tattoo, cantrip | 1.3 | Both inscription activities |
| Spellwrought Tattoo, levels 1–3 or 4–5 | 1.4 for 1–3, 1.1 for 4–5 | Both inscription activities |
| Unified Might | 1.5 | Drink Yourself and Feed To Other |
| Magical Fortification (Arisen) | 1.1 | Saving Throw Ability in Configuration |

GMs can roll or reroll a random inscription. Reapplying the Medkit preserves inscribed names. Unified Might now raises current HP by the amount gained when Constitution increases maximum HP. You can turn that off in Configuration. Magical Fortification handles actor preparation before the inventory is available and applies advantage to magical saves for the selected ability.

## Upgrade from 1.0.2

Back up your world and save any custom activities or effects. Follow the [1.0.3 upgrade steps](#upgrade-from-103) as well. On actors using these spells, select **Machinations Spells** in the CPR Medkit and apply the following updates.

| Spell | Version |
| --- | --- |
| Encase in Ice | 1.4 |
| Mirror Image | 1.1 |
| Moonbeam | 1.2.19 |
| Rageful Nimbus | 1.4 |
| Sand Structure | 1.2 |
| Shillelagh | 1.2 |

To switch an existing Potion of Vitality to the 2024 automation, choose **Machinations Items → Potion of Vitality 1.1.1**. The Hit Dice benefit works with CPR’s Arcane Vigor and Wither and Bloom. Keep those spells on their existing CPR entries.

## Upgrade from 1.0.1

End any active Mislead spells. Follow the [1.0.2 upgrade steps](#upgrade-from-102) above. On existing copies of **Mislead**, also apply **Machinations Spells → Mislead 1.10** in the CPR Medkit. Check the [GM setup](../FAQ.md#how-do-i-set-up-mislead).

## Upgrade from 1.0.0

Include the [six spell updates](#upgrade-from-102) when upgrading directly to 1.0.5.

Back up the world and save any custom activities and effects. Update MMM, restart the world and reload all clients. On actors using these automations, update **Risk 1.2**, **Mislead 1.10**, **Elixir of Life Protection 1.1** and **Culling Sickle 1.2** in the CPR Medkit. For **Touched by Vecna 1.3**, follow the rename steps below.

Gunslingers can apply each of the seven [new features](https://github.com/MotoMoto1234/Motos-Meticulous-Machinations/blob/v1.0.1/RELEASE_NOTES.md#gunslinger-and-trick-shot) separately from **Machinations Class & Subclass Features**. Check the Risk Dice remaining after updating Risk.

## Touched by Vecna

MMM renamed the **Touch of Death** Dark Gift to **Touched by Vecna**. Only rename the gift with the **Death Touch** activity. Leave any class feature named **Touch of Death** alone.

1. Check that **Machinations Feats → Dark Gifts & Bargains** lists **Touched by Vecna**. If the pack is missing from CPR, have a GM enable it under **Additional Compendiums**.
2. On each bearer’s sheet, rename the existing gift to **Touched by Vecna** and save it. CPR uses the saved name to find updates. Keep that copy to avoid a duplicate.
3. Save any custom activities or effects before applying the update. Open the **CPR Medkit**, select **Machinations Feats** under **Selected Automation** and click **Apply**. This also fixes older copies that still point to **Machinations Class & Subclass Features**.
4. Reopen the Medkit and confirm **Machinations Feats**, version **1.3**. Check the description and any **Touched by Vecna hit sound** selection under **Configuration**.

## Upgrade from a playtest build

**Coming from a 1.0.3 preview?** Compare your copies with the [Medkit versions above](#upgrade-from-103). Since preview 3, only Magical Fortification changed.

**Coming from a 1.0.2 preview?** Follow the [1.0.2 upgrade steps](#upgrade-from-102) and compare each spell’s version with the table. Skip copies that already have the listed version.

**Coming from an earlier playtest?** Back up the world and save copies of any hand-edited activities and effects. Update MMM, restart the world, and reload connected clients. Script changes such as Guardian Coil and Tentacle Lash take effect on reload. Apply updated Medkits only to copies you use.

If you used the Dark Gift from Machinations Class & Subclass Features, follow the [Touched by Vecna upgrade steps](#touched-by-vecna).

### Other updates since 0.1.34-pre.9

Use the Medkit update control where available. For each affected copy, check the source and compare its version with the table. After applying, verify the remaining uses and any custom settings. If you skipped earlier playtests, check your other MMM entries for updates too.

| Source | Updated automations |
| --- | --- |
| Machinations Items | Draught of the Echoing Step **1.4**, Durability **1.4**, Dust of Deliciousness **1.1**, Gristaline **1.1** |
| Machinations Class & Subclass Features | Martial Form **1.2**, Risk **1.2**, Threatening Presence **1.2** |
| Machinations Spells | Astral Flood **1.2**, At Your Side **1.1**, Aura of Vitality **1.2.32**, Call to Action **1.2**, Daydream **1.1**, Encase in Ice **1.3**, Lightning Arrow **1.1**, Maelfa's Quickened Class **1.3**, Marrow Transplant **1.4**, Mislead **1.10**, Moonbeam **1.2.18**, Orros Mark of Fate **1.5**, Rageful Nimbus **1.3**, Sanguine Secrets **1.2**, Shielding Word **1.5**, Tamh Gon's Fiery Festival Feast **1.2**, Wall of Force **1.3** |

**Monster Bits and companions.** These packs are outside the five automatic Medkit sources. If you copied **Fear Aura** to an NPC, compare it with Monster Bits **Fear Aura 1.1**. For an existing **Orc War Chief**, check **Battle Cry** and **Aggressive** against the new companion template. Preserve custom edits when refreshing these copies. New summons use the updated template.

## Troubleshooting

| Symptom | First check |
| --- | --- |
| No Machinations source | Have a GM open the world. Check that the pack is enabled and that the entry exists in the [catalog](Catalog.md). |
| The pack is visible but there is no match | Compare the name, document type, and source rules year. Look for a match under the other rules year before changing an actor’s source details. |
| A player can see the match but cannot apply it | Ask the GM to apply it or review CPR’s **Medkit Apply Automation Permissions** and **Medkit Update Automation Permissions**. |
| The imported entry has a blank description | Use the Medkit on your own described item. Monster Bits is the exception. |
| An item’s spell is missing | Check **Display in Spellbook** on the Cast activity, then look under **Spells → Additional Spells**. [Item guide](Items-and-Ammunition.md) |
| An ally never receives a prompt | Check the actual roll, ownership, eligibility, and available resources. [Reaction guide](Combat-and-Reactions.md) |
| An effect outlasts its timer | Check **Enable Times Up** and confirm that a GM is connected. |
| A visual is missing | Check the feature’s Medkit configuration and its [optional integrations](../README.md#optional-integrations). |

If you can reproduce the problem, [include these details in an issue](../README.md#help-and-feedback).
