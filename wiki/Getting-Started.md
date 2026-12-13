# Your first automation

[Wiki home](Home.md) · [Catalog](Catalog.md) · [FAQ](../FAQ.md)

## Prepare the world

1. Install MMM using the [manifest and installation steps](../README.md#install-and-apply-an-automation). Enable the required modules and keep an active GM connected.
2. On the GM and player clients, check **Midi-QOL → Enable roll automation support**. Then review the [workflow settings](../FAQ.md#which-midi-qol-settings-should-i-use). For targeted activities, set **Require targets to be selected** to **Always**, choose a hit-checking option, and use a damage card.
3. As GM, open **CPR → Compendium Options → Additional Compendiums**. Look for Machinations Items, Spells, Class & Subclass Features, Species Traits, and Feats. MMM registers these five sources when a GM opens the world.
4. Keep the existing priorities for your first test. You can select a source for one item without changing any other actor.

## Try a spell

Use a test actor with a spell you already own, such as **Witch Bolt**. Work on a copy if you have custom activities, macros, or effects.

1. Open the spell on the actor’s sheet. Click the **CPR Medkit** in the item window.
2. Under **Selected Automation**, choose the matching entry from **Machinations Spells**. Click **Apply**. The Medkit keeps your description and replaces activities and effects.
3. Reopen the Medkit. Check its source and review **Configuration** for choices specific to this spell.
4. Place the caster and a target on the same scene. Select the caster, target a creature within range, and cast from the sheet. Check that Midi-QOL resolves the attack. A miss is a valid result.
5. If you want to compare two automations, use separate copies of the actor and verify the selected source on each.

## Choose a default source

**Prefer MMM before all others** moves enabled MMM sources ahead of competing sources in CPR. Lower numbers are searched first, so a priority of zero or a negative number can be normal. Switching the setting off restores the previous priorities. Uncheck an individual pack in **Additional Compendiums** to keep it disabled across reloads.

A change of priority affects source selection. To change an existing actor’s automation, use **Apply** on the chosen entry or use the Medkit’s update control when it offers a newer version. For linked sets such as [paladin smites](../README.md#paladin-smites), update the related features and spells together.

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
