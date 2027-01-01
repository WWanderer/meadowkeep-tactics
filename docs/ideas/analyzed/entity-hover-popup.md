# Entity Hover Popup Improvements

## Goals
Make active effects on a hovered entity immediately readable at a glance without guessing where each buff or debuff came from.

## Requirements
- **Spell source icon:** Every active effect (buff, debuff, status, timed shield, aura) shows the icon of the spell that applied it (tracked via `sourceId` / `sourceSpellId`).
- **Visible duration:** Show remaining turns (`2t`, `1t`, etc.) on every timed effect.
- **Combined multi-effect buffs:** Group buffs from the same spell when they share max stacks and duration (e.g., `Ironclad Strike` displays `+4% All Res` and `+5 Base Dmg` together under one row/icon with stack count, instead of separate raw chips).
- **Scannable layout:** Replace flat text chips with structured rows: `[Spell Icon] [Effect summary] [×Stacks] [Nt]`.
