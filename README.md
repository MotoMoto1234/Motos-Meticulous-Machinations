# Moto’s Meticulous Machinations

[![Foundry VTT 13.351](https://img.shields.io/badge/Foundry%20VTT-13.351-287D3C?style=for-the-badge&logo=foundryvirtualtabletop&logoColor=white)](#compatibility)
[![D&D 5e 5.2.5](https://img.shields.io/badge/D%26D%205e-5.2.5-A12635?style=for-the-badge&logo=dungeonsanddragons&logoColor=white)](#compatibility)
[![D&D 5e 5.3.3 supported, testing pending](https://img.shields.io/badge/D%26D%205e%205.3.3-Supported%20%28Testing%20Pending%29-785618?style=for-the-badge&logo=dungeonsanddragons&logoColor=white)](#compatibility)

[![Buy me a coffee on Ko-fi](https://img.shields.io/badge/Buy%20me%20a%20coffee-FF5E5B?style=for-the-badge&logo=kofi&logoColor=white)](https://ko-fi.com/motomoto0295)

> [!IMPORTANT]
> **My release-testing pledge**  
> I test every build in my live Foundry games before releasing it. Hotfixes are the only exception. This pledge applies to all of my Foundry modules.

Moto’s Meticulous Machinations (MMM) is a library of Foundry VTT automations for D&D 5e. Apply them to the items, spells, and features on your actors through the Cauldron of Plentiful Resources (CPR) Medkit.

## Compatibility

The supported baseline is Foundry VTT **13.351** and D&D 5e **5.2.5**. MMM also supports D&D 5e **5.3.3**, with compatibility testing still pending.

The initial release was built against CPR **1.5.51**, Midi-QOL **13.0.73**, Dynamic Active Effects **13.0.32**, and Times Up **13.1.9**. SocketLib and libWrapper are also required.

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

Mislead also requires an **Inaudible** status in the world. See the [FAQ](FAQ.md) for setup details.

## Install and apply an automation

1. In Foundry Setup, open **Add-on Modules → Install Module** and use this manifest URL.

   ```text
   https://github.com/MotoMoto1234/Motos-Meticulous-Machinations/releases/latest/download/module.json
   ```

2. Enable **Moto’s Meticulous Machinations** and its dependencies in your D&D 5e world.
3. In **Cauldron of Plentiful Resources → Compendium Options → Additional Compendiums**, enable the Machinations item packs you want to use.
4. Open an existing actor item, spell, or feature. In its **Medkit**, choose the Machinations entry under **Selected Automation** and click **Apply**. Check **Configuration** for automation-specific settings.

For manual installation, extract the release’s `module.zip` into Foundry’s `Data/modules` directory. Its top-level folder is `motos-meticulous-machinations`.

See the [FAQ](FAQ.md) for Midi-QOL settings, pack priority, and troubleshooting.

## Compendiums

| Pack | Contents |
| --- | --- |
| **Machinations Items** | Magic items, consumables, and special ammunition |
| **Machinations Granted Items** | Editable templates for items created during play. Unknown Elixir uses the stored spell template for its one-use grant. |
| **Machinations Spells** | Spell automations, including Moonbeam, Wall of Force, and Witch Bolt |
| **Machinations Class & Subclass Features** | Class features grouped with their subclasses, including Hex Slinger and permanent companion features |
| **Machinations Species Traits** | Species feature automations, including Arisen traits |
| **Machinations Feats** | Lucky, Protected, and an optional Cinematic Hero Points tracker |
| **Monster Bits** | Monster features for use on NPCs |
| **Machinations Companions** | Drake Companion, Steel Defender, and Otherworldly Steed actor templates |

Monster Bits entries include their item descriptions. The other item packs are automation templates with blank descriptions. Applying an automation through the CPR Medkit keeps the description from the item already in your world.

## Enhanced Dialogs

The GM can enable **Enhanced Dialogs** in **Configure Settings → Moto’s Meticulous Machinations**. This world setting applies to everyone and starts off. It styles Midi-QOL’s reaction and optional bonus dialogs, including the shared smite menu, plus the activity pickers and roll configuration dialogs used by D&D 5e and Midi-QOL. Attack, damage, saving throw, and ability check dialogs keep their existing controls and shortcuts.

When an attack dialog offers a throw option, an amber panel highlights the **Attack Mode** selector and names the available throw options.

## Paladin smites

Apply MMM to **Paladin’s Smite** in Machinations Class & Subclass Features and to each smite spell on the actor in Machinations Spells. Switch the full set together if the actor already uses CPR smite automations. A character without the class feature can use the same menu by applying MMM to their smite spells.

After a confirmed qualifying hit, available smites appear alongside other Midi-QOL options in the damage bonus menu. The Medkit configuration on **Paladin’s Smite** controls the automatic filters for that paladin. Without the class feature, a spell’s own settings control its offer. Choose a smite to pay its available cost, including the paladin’s free Divine Smite cast. Each spell also has an optional Sequencer/JB2A impact that can be configured in its own Medkit.

Use a smite’s cast activity as a fallback after a recent qualifying hit. The fallback can apply a separate damage roll if the original hit has already resolved. Ballistic Smite offers weapon damage conversion while a single-target hit is still resolving. Supernal Smite asks the GM to confirm spell effects and their cast levels before removal.

## Wild Magic Sorcerer

Apply MMM’s five **Wild Magic** Medkits from **Machinations Class & Subclass Features → Sorcerer → Wild Magic**. The surge feature tracks Sorcerer casts that actually spend a spell slot. For multiclass actors, set the source class on their Sorcerer spells. Use **Ready Advantage** before the roll for Tides of Chaos. Bend Luck asks the roller first, then asks the sorcerer whether to spend their Reaction and a Sorcery Point, and which direction to move the total.

The surge Medkit’s **Extended Surge Table** option adds the three house-rule outcomes at 101–112 and makes them available to Tamed Surge. The **97–100** result rolls a d6 for restoration. **Roll the Wild Magic Surge Table** and **Resolve a Surge Result** provide manual entry points.

The **Compendium Pack ID for Surge Summons** and **Compendium Pack ID for Random Surge Spells** settings can point to your preferred stat blocks and spells. Missing assets fall back to a GM prompt. Active Token Effects enables token-art overrides and the Blinding Radiance light. The Reincarnation prompt lets the GM choose or roll the new species and set returning HP. Species traits and choices are applied on the sheet.

## CPR summon token art

Supported CPR summons with placeholder token art use bundled D&D 5e tokens on future casts. This works with the world actors CPR has already imported. Per-spell Medkit art and custom prototype token art take priority. **CPR Summon Token Art** in the Machinations module settings can restore CPR defaults or prefer JB2A Premium animations. Sequencer resolves animation database entries. Tentacle of the Deeps uses a WebM from the installed JB2A Premium module directly. If a premium animation is unavailable, MMM uses bundled D&D 5e art where a match is available.

Invoke Duplicity defaults to a horizontally mirrored copy of the caster’s current token art in either MMM art mode.

## Optional Bleeding Out rules

**Manage Bleeding Out** is off by default. If you enable it, use the [FAQ](FAQ.md#should-i-turn-off-midi-qols-automatic-0-hp-status) to switch over from your existing 0 HP automation. The FAQ also covers custom Bleeding Out icons and token art.

## Optional Cinematic Hero Points

Open **Configure Settings → Moto’s Meticulous Machinations → Configure Hero Points** to enable the reminders and select when they appear. They start disabled and are sent privately to active player owners who have at least one point.

Enter the name of the feature on your character sheets, or enter its compendium UUID to match copies brought into the world. The module reads the feature’s item uses. To use the included **Cinematic Hero Points** tracker, drag it from **Machinations Feats** onto each character, then click **Use MMM Tracker** in the settings window and save. The tracker starts empty. Set the maximum and remaining uses on the character’s copy to reflect their balance. The GM and players award and spend points manually.

Four more reminders can be enabled individually. The first drop below half HP is tracked once per combat. The saving throw reminder needs a failed save with a known DC in Midi-QOL. The critical-hit reminders cover dealing and taking a critical hit confirmed by Midi-QOL.

## Repository layout

- `module.json` defines the Foundry module, its dependencies, and its release URLs.
- `scripts/` contains the module JavaScript.
- `packs/` contains the Foundry-ready compendiums.
- `packData/` contains the editable public compendium JSON. Use the [official Foundry VTT CLI](https://github.com/foundryvtt/foundryvtt-cli#api) to compile each source directory back to the corresponding `packs/` directory.

