# Agent Rules — dofus-clone

## Deterministic, Non-Flaky Tests

When writing or editing Vitest tests in `tests/`:

1. **Never rely on random state from `generateDungeonRoom`.** Spawn positions, arena dimensions, enemy resistances, elite modifiers, hazards, and zones vary across runs.
2. **Keep grid dimensions in sync.** Whenever replacing `state.tiles`, immediately set `state.width = state.tiles[0].length` and `state.height = state.tiles.length`.
3. **Explicitly place every living unit.** Set `.pos` for every unit involved in the assertion, and mark unused units `u.alive = false` (or park them off-line) so they cannot randomly block Line of Sight or movement.
4. **Reset mutable combat state.** Explicitly clear fields that affect the assertion (`res`, `buffs`, `statuses`, `shield`, `zones`, `eliteModifiers`, `biomeHazardKind`, `ap`, `mp`).
5. **Control randomness.** Pass an explicit seeded `rng` or spy on `Math.random` (`vi.spyOn(Math, 'random')`, restored in cleanup) whenever testing crits, loot, procedural generation, or blessing rolls.
6. **Verify repeatability.** Run new or modified tests multiple times in a row (e.g. 5× `npx vitest run`) before finishing.
