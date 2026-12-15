# GM settings

[Wiki home](Home.md) · [Catalog](Catalog.md) · [FAQ](../FAQ.md)

Open **Configure Settings → Moto’s Meticulous Machinations**. Start with the options your table wants. These settings can apply to the whole world. Use the individual item’s **Medkit → Configuration** for its own options.

## First session checklist

| Setting | Starting behavior | Why change it |
| --- | --- | --- |
| Prefer MMM before all others | Off | Give enabled MMM sources first priority when CPR finds more than one match. |
| Combat Ammunition Reminder | Off | Show players their ammunition and give the GM a [starting inventory report](Items-and-Ammunition.md#combat-ammunition-reminder). |
| Flash of Genius Reaction Requests | Off | Let a player [ask an artificer for help](Combat-and-Reactions.md#flash-of-genius) when a bonus could rescue a failed save with a known DC. |
| Deft Deflection Reaction Requests | Off | Let the ally who was hit request help first. By default eligible Gunslingers get the prompt directly. Set HP limits, minimum success chance, character restrictions and reserved Risk Dice in the feature's Medkit. |
| Free Counterspell Against Spell Attacks | Off | Offer [2024 Counterspell against spell attacks from weapons and features](../FAQ.md#how-do-i-switch-to-mmm-counterspell). The attempt costs no slot and spends the Reaction only if it stops the attack. Limited innate uses still apply. |
| Pending Dialog Sound | Silent | Play a sound once for everyone when a waiting notice appears in chat. Choose a local audio file or enter an audio URL. Clear the field to silence it. |
| Configure Special Conditions | Default effect names | [Match your world’s Active Effect names](#special-conditions) for madness, Mummy Rot, and drains. |
| Enhanced Dialogs | Off | Give reaction menus, optional bonuses, activity choices, and roll dialogs a common appearance while keeping controls and shortcuts. |
| Review Concentration Loss | Off | Ask the GM before ending Concentration for selected events. |
| Manage Bleeding Out | Off | Use MMM’s 0 HP handling and turn-start death saves. |
| Configure Hero Points | Reminders off | Send private reminders to eligible players who have points left. |
| Configure Reaction Icons | Off | Show the remaining Reactions on tokens, the combat tracker, the actor’s Effects tab and Visual Active Effects. |
| Configure Weapon Masteries | Paired Vex icons, both optional groups off | Choose Vex markers and configure homebrew and third-party masteries. |
| CPR Summon Token Art | Bundled art | Keep CPR’s defaults or use installed JB2A animations for supported summons. |

## Concentration

Leave D&D 5e’s Concentration tracking active. In **Midi-QOL → Workflow Settings → Concentration**, choose **Roll Concentration Item**. Enable **Review Concentration Loss** in MMM. For each cause you want to review, turn off its automatic removal in Midi.

- For a failed save, uncheck **Remove concentration on failed concentration save**.
- For incapacitation, uncheck **Remove concentration when incapacitated status applied**.

Leave a cause checked to keep Midi’s automatic handling for it. When the GM gets a prompt, **End Concentration** removes it and **Keep Concentrating** preserves it. Closing the prompt also preserves it. Midi’s separate cleanup when effects are removed still applies.

## Bleeding Out

Make the change between encounters. Set the rightmost **Add effect when HP = 0** selector in Midi’s **Workflow Settings → Mechanics** to **Do Not Update**. Avoid a second status with the same name. Enable **Manage Bleeding Out** and reload.

At 0 HP, MMM applies Bleeding Out and Prone. The owner or GM rolls a death save at the start of the turn. If the counters and HP do not change after the roll, the turn stays open and the GM receives a warning. With **Yes + damage card**, damage can count failures automatically. With **No + damage card**, adjudicate those failures manually.

If you already have a 0 HP workflow you like, leave this option off. [Status conflicts](../FAQ.md#should-i-turn-off-midi-qols-automatic-0-hp-status) · [Custom icon and optional token art](../FAQ.md#how-do-i-change-the-bleeding-out-icon)

## Reaction icons and Vex

**Configure Reaction Icons** lets you choose an image and tint for the final Reaction spent, one left, or two or more left. The lightning icon defaults to red for the last Reaction spent, purple for one left and blue for two or more left. Clear just the tint fields and save to restore those colors while keeping your images. Clear a path to use it with your chosen tint. **Reset icons** restores all three paths and tints when you save. The display follows Midi’s recorded usage. Setting an icon does not grant a Reaction. With **Boon: Severed Reaction** active, the first spend shows icon 2 and the second shows icon 1. Icon 3 requires at least two Reactions left after a spend. Turning this setting off restores the original Reaction Used artwork. You can enter a Foundry image path or an HTTP(S) image URL.

**Configure Weapon Masteries** changes the way CPR’s pending Vex is displayed. Paired icons share a color across attacker and target. The private marker mode uses Sequencer and falls back to paired icons without it. Select **CPR default** to use CPR’s own display. Changes affect new Vexes. Leaving private mode hides existing private markers immediately. [Vex details](../FAQ.md#how-do-i-show-pending-vex-targets)

Homebrew covers Attrition and Ethereal. Third-party covers Brutal and Scatter. Each group remembers its selections while disabled. Disable the matching standalone world script before enabling a mastery in MMM. [Optional masteries and Tactical Master](../FAQ.md#how-do-i-configure-optional-weapon-masteries)

## Special conditions

Open **Configure Special Conditions** if your table uses different Active Effect names. For example, if your short-term madness effect is named **Fleeting Madness**, enter that name so Chi-Balancing Tea can recognize it. Matching ignores capitalization. Leave a field blank to use its default.

| Condition | Default effect name |
| --- | --- |
| Short-term madness | Lesser Madness |
| Long-term madness | Greater Madness |
| Mummy Rot | Mummy Rot |
| Max HP drain | HP Drained |
| Ability drain | Ability Drained |

## Table rules and visuals

- **Cinematic Hero Points.** Choose a tracker and reminder events. Players and the GM still award and spend points manually. [Tracker setup](../README.md#optional-cinematic-hero-points)
- **Point-Blank Volumetric Cones.** This option starts off and appears with Levels – Volumetric Templates active. On gridless scenes it checks nearby tokens crossed by both edges of a caster-anchored cone, including elevation and collision checks. It does not run in active 3D preview.
- **CPR Summon Token Art.** Custom token art takes priority over placeholder replacements. [Art modes](../README.md#cpr-summon-token-art) · [Creature-by-creature defaults](../defaultTokens.md)
- **Enhanced Dialogs.** When the roll offers a thrown attack, an amber panel draws attention to the Attack Mode selector. [Affected controls](../README.md#enhanced-dialogs)
