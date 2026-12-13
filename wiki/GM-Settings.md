# GM settings

[Wiki home](Home.md) · [Catalog](Catalog.md) · [FAQ](../FAQ.md)

Open **Configure Settings → Moto’s Meticulous Machinations**. Start with the options your table wants. These settings can apply to the whole world. Use the individual item’s **Medkit → Configuration** for its own options.

## First session checklist

| Setting | Starting behavior | Why change it |
| --- | --- | --- |
| Prefer MMM before all others | Off | Give enabled MMM sources first priority when CPR finds more than one match. |
| Combat Ammunition Reminder | Off | Show players their ammunition and give the GM a [starting inventory report](Items-and-Ammunition.md#combat-ammunition-reminder). |
| Enhanced Dialogs | Off | Give reaction menus, optional bonuses, activity choices, and roll dialogs a common appearance while keeping controls and shortcuts. |
| Review Concentration Loss | Off | Ask the GM before ending Concentration for selected events. |
| Manage Bleeding Out | Off | Use MMM’s 0 HP handling and turn-start death saves. |
| Configure Hero Points | Reminders off | Send private reminders to eligible players who have points left. |
| Configure Reaction Icons | Off | Show different token icons or tints according to the Reactions remaining. |
| Configure Weapon Masteries | Paired Vex icons | Change who sees the pending Vex marker. |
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

**Configure Reaction Icons** lets you choose an image and tint for the final Reaction spent, one left, or two or more left. The display follows Midi’s recorded usage. Setting an icon does not grant a Reaction. You can enter a Foundry image path or an HTTP(S) image URL.

**Configure Weapon Masteries** changes the way CPR’s pending Vex is displayed. Paired icons share a color across attacker and target. The private marker mode uses Sequencer and falls back to paired icons without it. Select **CPR default** to use CPR’s own display. Changes affect newly applied Vexes. [Vex details](../FAQ.md#how-do-i-show-pending-vex-targets)

## Table rules and visuals

- **Cinematic Hero Points.** Choose a tracker and reminder events. Players and the GM still award and spend points manually. [Tracker setup](../README.md#optional-cinematic-hero-points)
- **Point-Blank Volumetric Cones.** This option starts off and appears with Levels – Volumetric Templates active. On gridless scenes it checks nearby tokens crossed by both edges of a caster-anchored cone, including elevation and collision checks. It does not run in active 3D preview.
- **CPR Summon Token Art.** Custom token art takes priority over placeholder replacements. [Art modes](../README.md#cpr-summon-token-art) · [Creature-by-creature defaults](../defaultTokens.md)
- **Enhanced Dialogs.** When the roll offers a thrown attack, an amber panel draws attention to the Attack Mode selector. [Affected controls](../README.md#enhanced-dialogs)
