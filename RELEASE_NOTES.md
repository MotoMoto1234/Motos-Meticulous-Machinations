# Moto's Meticulous Machinations v0.1.33

This Foundry V13 security update fixes HTML injection in player-to-GM prompts. Update the module and reload all connected clients.

- Remote prompts identify the sender and render text and approved formatting on the receiving client. Only the sender can cancel the prompt or update its countdown.
- Resource spending checks ownership or authorization. Defender Honey, Luck Points, and Indomitable support one-time approval from the resource owner. Some actions that run on the GM client now ask the GM to confirm.
- Charger checks the charge and calculates the push destination on the client applying the move. Musician resolves the configured local audio file on each recipient.
- The Orc War Chief's Battle Cry escapes actor and token names in chat. Refresh Battle Cry on any Orc War Chief previously imported into a world. The runtime fixes take effect on reload.

Twelve local test suites passed, including simulated player and GM clients. Live multiplayer testing is still pending.
