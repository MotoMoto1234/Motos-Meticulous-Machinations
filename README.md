# Moto’s Meticulous Machinations

[![Foundry VTT 13.351](https://img.shields.io/badge/Foundry%20VTT-13.351-287D3C?style=for-the-badge&logo=foundryvirtualtabletop&logoColor=white)](#compatibility)
[![D&D 5e 5.2.5](https://img.shields.io/badge/D%26D%205e-5.2.5-A12635?style=for-the-badge&logo=dungeonsanddragons&logoColor=white)](#compatibility)

[![Buy me a coffee on Ko-fi](https://img.shields.io/badge/Buy%20me%20a%20coffee-FF5E5B?style=for-the-badge&logo=kofi&logoColor=white)](https://ko-fi.com/motomoto0295)

[Install MMM](#install-and-apply-an-automation) · [1.0.5 release notes](RELEASE_NOTES.md) · [V13 wiki](wiki/Home.md) · [Browse all eight packs](wiki/Catalog.md) · [First automation](wiki/Getting-Started.md) · [FAQ](FAQ.md) · [Report an issue](https://github.com/MotoMoto1234/Motos-Meticulous-Machinations/issues)

Moto’s Meticulous Machinations (MMM) adds D&D 5e automations to the items, spells, and features already on your actors. Choose a Machinations entry in the **Cauldron of Plentiful Resources (CPR) Medkit**. Midi-QOL handles the rolls, and MMM brings decisions to the people who can make them.

For example, a fighter misses a saving throw by one. The fighter’s player can ask for **Bend Luck**. The sorcerer sees the request and decides whether to spend a Reaction and a Sorcery Point. You can also choose smites after a hit, track a permanent companion across scenes, or let the GM review a failed Concentration save.

> [!IMPORTANT]
> **My release-testing pledge**  
> I test every build in my live Foundry games before releasing it. Hotfixes are the only exception. This pledge applies to all of my Foundry modules.

## Start here

| I want to… | Open |
| --- | --- |
| Update the Dark Gift formerly called Touch of Death | [Touched by Vecna](wiki/Getting-Started.md#touched-by-vecna) |
| Upgrade a playtest world | [Upgrade from a playtest build](wiki/Getting-Started.md#upgrade-from-a-playtest-build) |
| Set up a world and try one automation | [First session walkthrough](wiki/Getting-Started.md) |
| Check whether a particular item or feature is covered | [Catalog by compendium and folder](wiki/Catalog.md) |
| Play a sorcerer, manage spell choices, or respond to another player | [Metamagic](wiki/Metamagic.md) · [Wild Magic](wiki/Wild-Magic.md) · [Combat and reactions](wiki/Combat-and-Reactions.md) |
| Use a magic item, special ammunition, or an item spell | [Items and ammunition](wiki/Items-and-Ammunition.md) |
| Keep the same companion from one scene to the next | [Permanent companions](wiki/Companions.md) |
| Choose which table rules, prompts, and visuals to enable | [GM settings](wiki/GM-Settings.md) |
| Find a missing prompt or fix a Medkit match | [Troubleshooting](wiki/Getting-Started.md#troubleshooting) · [Detailed FAQ](FAQ.md) |

**Already using CPR?** Leave your current pack priorities in place and try MMM on one actor. Save a copy of any hand-edited activities or effects before applying a Medkit. The existing description stays, but the activities and effects are replaced.

## Compatibility

MMM 1.0.5 targets **Foundry VTT 13.351** and **D&D 5e 5.2.5**. This build is for Foundry V13.

I’m not testing D&D 5e **5.3.3** myself. If you run into a compatibility issue, please [report it](https://github.com/MotoMoto1234/Motos-Meticulous-Machinations/issues) with steps to reproduce it. I expect most fixes to be straightforward.

| Required dependency | Minimum in the manifest | Version used for development |
| --- | --- | --- |
| D&D 5e | 5.2.5 | 5.2.5 |
| Cauldron of Plentiful Resources (CPR) | 1.5.51 | 1.5.55 |
| Midi-QOL | 13.0.73 | 13.0.74 |
| Dynamic Active Effects (DAE) | 13.0.32 | 13.0.34 |
| Times Up | Unspecified | 13.1.9 |
| SocketLib and libWrapper | Unspecified | Versions unverified |

Keep an active GM connected and enable **Times Up** for effect expiry. On each GM and player client, turn on **Enable roll automation support** in Midi-QOL.

### Required Midi-QOL workflow settings

Open **Midi-QOL → Workflow Settings → Workflow** and set these three options.

| Setting | Required value |
| --- | --- |
| **Require targets to be selected** | **Always**, so activities that require a target check for one both in and out of combat. |
| **Auto check if attack hits target** | Any **Check** option. Choose who sees the result. |
| **Auto apply damage to target** | **Yes + damage card** or **No + damage card**. |

Under **Concentration**, set **Force a concentration save when damage taken** to **Roll Concentration Item**. The [Midi-QOL settings guide](FAQ.md#which-midi-qol-settings-should-i-use) covers saves, reactions, and automatic effects.

With **No + damage card**, Walloping Ammunition uses Midi’s confirmed hit. Dispelling, Goading, Paralyzing, Treant, and Ice-Trapping ammunition use Midi’s calculated damage for the target. The GM can apply the card afterward.

### Required setting for item spells

Enable **Display in Spellbook** on each item’s D&D 5e **Cast** activity. This includes Cast activities on temporary grants. Players cast the linked spell from **Spells → Additional Spells** on their character sheet. Reapply the updated item Medkit to pick up this setting on an existing item.

### Optional integrations

Install these add-ons for the features listed below. Some individual automations require an add-on even though MMM itself can run without it.

| Add-on | What it enables |
| --- | --- |
| **Sequencer and JB2A** | Animations for supported items, spells, and features. Use the JB2A pack that contains the asset selected in the Medkit. |
| **Eye Candy** | Eldritch Smite’s optional screen shake, purple flash, or both. |
| **Active Token Effects (ATL)** | Temporarily swaps a token’s art to the configured Bleeding Out image when **Use Bleeding Out Image as Token Art** is enabled. |
| **TokenMagic FX** | Mirror Image’s duplicate-token visuals. |
| **Rideable** | Mount and dismount actions for the Drake Companion and Otherworldly Steed. |
| **Wall Height** | Required for Wall of Force’s automated placement and wall elevation limits. |
| **Levels Auto Cover (AutoCover)** | Required in **API mode** for Rageful Nimbus to check cover from the cloud’s position. |
| **Levels and Levels – Volumetric Templates** | Adds 3D cone checks for Humperdink’s Halitosis. |
| **Tidy 5e Sheets** | Displays the custom sheet sections used by some automations, such as **Quickened Class** for generated lesson spells. |

**Mislead** is GM-only. It requires Sequencer and exactly one NPC named **Combat Dummy** in the Actors sidebar. [Set up Mislead](FAQ.md#how-do-i-set-up-mislead)

## Install and apply an automation

1. In Foundry Setup, open **Add-on Modules → Install Module** and use this URL for Foundry V13 installations and updates.

   ```text
   https://github.com/MotoMoto1234/Motos-Meticulous-Machinations/releases/download/latest-v13/module.json
   ```

2. Enable **Moto’s Meticulous Machinations** and its dependencies in your D&D 5e world.
3. When a GM opens the world, MMM adds its five automation packs to CPR’s **Additional Compendiums**. To give them first priority, turn on **Configure Settings → Moto’s Meticulous Machinations → Prefer MMM before all others**.
4. Open an existing actor item, spell, or feature. In its **Medkit**, choose the Machinations entry under **Selected Automation** and click **Apply**. Check **Configuration** for automation-specific settings.

To spot applied MMM automations at a glance, enable [Custom Medkit Colors](wiki/GM-Settings.md#custom-medkit-colors) under **CPR, Compendiums & Summons**. Turquoise marks a current MMM automation, a blue dot indicates configuration options, and orange flags an update.

In the same section, enable [Medkit Shortcuts](wiki/GM-Settings.md#medkit-shortcuts) to give GMs quick access to item tools. Right-click the Medkit for **Embedded Macros**, Shift-click for **Dev Tools**, or Shift-right-click for **Generic Features** on NPC items. If you use the standalone shortcut script, disable it and reload first.

For manual installation, extract the release’s `module.zip` into Foundry’s `Data/modules` directory. Its top-level folder is `motos-meticulous-machinations`.

See the [FAQ](FAQ.md) for Midi-QOL settings, pack priority, and troubleshooting.

## Compendiums

The five Medkit sources are **Items**, **Spells**, **Class & Subclass Features**, **Species Traits**, and **Feats**. When a GM opens the world, MMM adds new sources after your existing ones. **Granted Items**, **Monster Bits**, and **Companions** serve different purposes and stay out of automatic registration. The [full catalog](wiki/Catalog.md) lists every document by its Foundry folder, including ammunition variants and companion actors.

| Pack | Contents |
| --- | --- |
| **Machinations Items** | Magic items, potions, consumables, and special ammunition. Try **Prepare Patches** on the Robe of Useful Items. |
| **Machinations Granted Items** | Editable templates for items created during play. Unknown Elixir uses the stored spell template for its one-use grant. |
| **Machinations Spells** | Spell automations, including Moonbeam, Siphon Time, Tentacle Lash, Wall of Force, and Witch Bolt |
| **Machinations Class & Subclass Features** | Class features grouped with their subclasses, including the ten 2024 Metamagic options, Hex Slinger, Wild Magic, and Path of the Primal Spirit |
| **Machinations Species Traits** | Species feature automations, including Arisen traits and the Cyclopian’s Savant of Secrets |
| **Machinations Feats** | Charger, Lucky, Lightning Caster, Musician, Touched by Vecna, and the Cinematic Hero Points tracker |
| **Monster Bits** | Individual NPC abilities such as Arcane Aegis, Fear Aura, and Reactive Barrier |
| **Machinations Companions** | Actor templates including the Drake Companion, Steel Defender, Otherworldly Steed, and Primal Spirit |

Monster Bits entries include their item descriptions. The other item packs are automation templates with blank descriptions. Applying an automation through the CPR Medkit keeps the description from the item already in your world.

## Player choices during combat

- **Metamagic.** Apply the 2024 Metamagic feature and the options the character knows. Open **Metamagic Settings** to choose when you want prompts. Hold **B** by default when starting a spell to skip the opening chooser. Seeking and Empowered Spell have separate prompts. [See all ten options](wiki/Metamagic.md).
- **Reactions.** The 2024 Counterspell automation can respond to another Counterspell. Selected prompts, including Guardian Coil and Weavebend, can pass to the active GM if the player disconnects or times out. [Check who receives each prompt](wiki/Combat-and-Reactions.md).
- **Companions.** Bind a world actor once and reuse linked tokens. For the Path of the Primal Spirit, use **Bind Permanent Spirit** on Primal Guardian or Primal Striker before summoning. [Set up a companion](wiki/Companions.md).

## Tools for the GM

Open **Configure Settings → Moto’s Meticulous Machinations** and expand a section or search for a setting. The [GM settings guide](wiki/GM-Settings.md) covers defaults, dependencies, and interactions with CPR and Midi-QOL.

- **[Encounters & Combat Tracker](wiki/GM-Settings.md#encounters--combat-tracker)** has seven independent options for adding tokens, linking scenes, clearing token selection, opening and closing the tracker, skipping Dead turns and displaying individual combatants. All seven start off.
- **Combat Ammunition Reminder** shows each eligible player their inventory when combat begins. The GM sees participating characters together, with low and empty stacks highlighted.
- **Review Concentration Loss** lets the GM resolve selected causes of Concentration loss. Set up the corresponding Midi-QOL options first.
- **[Configure Reaction Icons](wiki/GM-Settings.md#reaction-used-on-the-token-hud)** is under **Reactions**. Turn on **Enable multi-reaction icons** to show how many Reactions a creature has left. On the token’s status HUD, **left-click Reaction Used** to mark one spent or **right-click** to restore one. With three Reactions, successive left-clicks go from no marker to **blue → purple → red**. Right-click to step back.
- **Configure Weapon Masteries** controls Vex markers and [optional masteries](FAQ.md#how-do-i-configure-optional-weapon-masteries). Homebrew and third-party masteries have separate switches. Both default to off.

## Enhanced Dialogs

The GM can enable **Enhanced Dialogs** in **Configure Settings → Moto’s Meticulous Machinations**. This world setting applies to everyone and starts off. It styles Midi-QOL’s reaction and optional bonus dialogs, including the shared smite menu, plus the activity pickers and roll configuration dialogs used by D&D 5e and Midi-QOL. Attack, damage, saving throw, and ability check dialogs keep their existing controls and shortcuts.

When an attack dialog offers a throw option, an amber panel highlights the **Attack Mode** selector and names the available throw options.

## Cast Activity Spell Tooltips

Enable **Cast Activity Spell Tooltips** in MMM’s world settings to preview spells when hovering over Cast options in the D&D 5e or Midi-QOL activity picker. This setting starts off and works independently of **Enhanced Dialogs**.

MMM looks for a visible linked spell, then the actor’s cached copy. If neither is available, MMM checks only the **Spell Compendium** selected in CPR. The player must have access to that pack and the activity name must match exactly one spell in it. A preview leaves the activity’s spell link and casting costs unchanged.

## Activity-Only Chat Card Titles

Enable **Activity-Only Chat Card Titles** in MMM’s world settings and check **Display Activity Name** on the activity’s Midi-QOL tab. For example, a new **Spirit Guardians: Manual Save** card will show **Manual Save**. The header uses the activity’s icon when it has distinct artwork and keeps the item icon otherwise.

This setting starts off. It leaves existing messages, item names and roll labels unchanged and works independently of **Enhanced Dialogs**.

## Paladin smites

Apply MMM to **Paladin’s Smite** in Machinations Class & Subclass Features and to each smite spell on the actor in Machinations Spells. Switch the full set together if the actor already uses CPR smite automations. A character without the class feature can use the same menu by applying MMM to their smite spells.

After a confirmed qualifying hit, available smites appear alongside other Midi-QOL options in the damage bonus menu. The Medkit configuration on **Paladin’s Smite** controls the automatic filters for that paladin. Without the class feature, a spell’s own settings control its offer. Choose a smite to pay its available cost, including the paladin’s free Divine Smite cast. Each spell also has an optional Sequencer/JB2A impact that can be configured in its own Medkit.

Use a smite’s cast activity as a fallback after a recent qualifying hit. The fallback can apply a separate damage roll if the original hit has already resolved. Ballistic Smite offers weapon damage conversion while a single-target hit is still resolving. Supernal Smite asks the GM to confirm spell effects and their cast levels before removal.

## Wild Magic Sorcerer

Apply the **2024 Wild Magic** features your sorcerer knows. When a Sorcerer spell spends a slot, MMM can offer a surge check. If you’ve spent **Tides of Chaos**, the cast recharges it and triggers a surge. **Bend Luck** lets allies request help before the sorcerer commits a Reaction and a Sorcery Point.

[Set up Wild Magic, choose surge results, and configure the extended table](wiki/Wild-Magic.md) · [See who gets a Bend Luck prompt](wiki/Combat-and-Reactions.md#bend-luck)

## CPR summon token art

**CPR Summon Token Art** fills placeholder images on future summons, including summons from actors CPR has already imported. Custom Medkit art, prototype token images and randomized token art take priority. The default uses bundled D&D 5e tokens and Foundry icons. Choose **CPR defaults** to leave all artwork to CPR.

Choose **Prefer JB2A animations (Patreon or Free)** to use the installed JB2A edition. You only need one edition. If an animation is missing or fails to load, MMM uses [bundled artwork](defaultTokens.md). Sequencer resolves animation keys. The Patreon tentacle uses its WebM directly.

Invoke Duplicity defaults to a horizontally mirrored copy of the caster’s current token art in either MMM art mode.

## Optional Bleeding Out rules

**Manage Bleeding Out** is off by default. If you enable it, use the [FAQ](FAQ.md#should-i-turn-off-midi-qols-automatic-0-hp-status) to configure Midi-QOL’s 0 HP settings. The FAQ also covers custom Bleeding Out icons and token art.

## Optional Cinematic Hero Points

Open **Configure Settings → Moto’s Meticulous Machinations → Configure Hero Points** to enable the reminders and select when they appear. They start disabled and are sent privately to active player owners who have at least one point.

Enter the name of the feature on your character sheets, or enter its compendium UUID to match copies brought into the world. The module reads the feature’s item uses. To use the included **Cinematic Hero Points** tracker, drag it from **Machinations Feats** onto each character, then click **Use MMM Tracker** in the settings window and save. The tracker starts empty. Set the maximum and remaining uses on the character’s copy to reflect their balance. The GM and players award and spend points manually.

Four more reminders can be enabled individually. The first drop below half HP is tracked once per combat. The saving throw reminder appears when the player can see the save total and DC and the character misses by exactly one. The critical-hit reminders cover dealing and taking a critical hit confirmed by Midi-QOL.

## Help and feedback

If an automation behaves unexpectedly, [open an MMM issue](https://github.com/MotoMoto1234/Motos-Meticulous-Machinations/issues). Include the actor feature, rules year, selected Medkit source, Foundry and module versions, and the steps that reproduce it. For a missing prompt, tell me who made the roll, who owned the character, and who saw the dialog. Please leave private character data and published rules text out of reports.

## License and attribution

See the [MIT license](LICENSE) for MMM’s original work and the [SRD 5.2 notice](NOTICE.md) for material adapted in Monster Bits.

## Repository layout

- [The V13 wiki](wiki/Home.md) contains guides and a searchable catalog. [FAQ.md](FAQ.md) covers detailed settings and troubleshooting.
- `module.json` defines the Foundry module, its dependencies, and its release URLs.
- `scripts/` contains the module JavaScript.
- `packs/` contains the Foundry-ready compendiums.
- `packData/` contains the editable public compendium JSON. Use the [official Foundry VTT CLI](https://github.com/foundryvtt/foundryvtt-cli#api) to compile each source directory back to the corresponding `packs/` directory.

