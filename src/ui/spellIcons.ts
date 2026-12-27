import type { SpellElement } from '../types.ts';

interface ElementPalette {
  bg0: string;
  bg1: string;
  glow: string;
  fg: string;
  accent: string;
  frame: string;
}

const PALETTES: Record<SpellElement, ElementPalette> = {
  earth:   { bg0: '#3f230e', bg1: '#1e1006', glow: '#b45309', fg: '#fef3c7', accent: '#f59e0b', frame: '#d97706' },
  wind:    { bg0: '#064e3b', bg1: '#022c22', glow: '#10b981', fg: '#ecfdf5', accent: '#6ee7b7', frame: '#34d399' },
  fire:    { bg0: '#7f1d1d', bg1: '#3b0808', glow: '#ef4444', fg: '#fef2f2', accent: '#fb923c', frame: '#f87171' },
  water:   { bg0: '#0c4a6e', bg1: '#041f31', glow: '#0ea5e9', fg: '#f0f9ff', accent: '#7dd3fc', frame: '#38bdf8' },
  light:   { bg0: '#713f12', bg1: '#2e1a05', glow: '#eab308', fg: '#fefce8', accent: '#fde047', frame: '#facc15' },
  dark:    { bg0: '#3b0764', bg1: '#1a032e', glow: '#9333ea', fg: '#faf5ff', accent: '#e879f9', frame: '#c084fc' },
  neutral: { bg0: '#334155', bg1: '#111827', glow: '#64748b', fg: '#f8fafc', accent: '#cbd5e1', frame: '#94a3b8' },
};

type BgStyle = 0 | 1 | 2 | 3 | 4 | 5;

type Motif =
  | 'fist' | 'rock' | 'hammer' | 'crack' | 'boot' | 'sword' | 'dagger' | 'spear'
  | 'bow' | 'arrow' | 'arrows' | 'hook' | 'shield' | 'dome' | 'wall' | 'crown'
  | 'heart' | 'leaf' | 'flower' | 'sun' | 'moon' | 'star' | 'flame' | 'meteor'
  | 'wave' | 'drop' | 'ice' | 'tornado' | 'cloud' | 'bolt' | 'skull' | 'eye'
  | 'ghost' | 'trap' | 'mine' | 'flask' | 'vial' | 'cauldron' | 'turret' | 'wrench'
  | 'beacon' | 'sprite' | 'golem' | 'vine' | 'rune' | 'swap' | 'leap' | 'wings'
  | 'bell' | 'fang' | 'claw' | 'whip' | 'hand' | 'orb' | 'spiral' | 'palm'
  | 'kick' | 'ring' | 'mortar' | 'coil';

type Accent =
  | 'none' | 'push' | 'pull' | 'aoe' | 'cross' | 'poison' | 'ap' | 'mp'
  | 'heal' | 'shield' | 'crit' | 'stealth' | 'charge' | 'cleanse' | 'burn'
  | 'mark' | 'rx' | 'tp' | 'swap' | 'up' | 'down' | 'multi';

// [motif, accent, bgStyle, angleDeg]
type IconSpec = readonly [Motif, Accent, BgStyle, number];

const MOTIFS: Record<Motif, string> = {
  fist: '<path d="M16 24v-7a2 2 0 0 1 4 0v-2a2 2 0 0 1 4 0v-1a2 2 0 0 1 4 0v2a2 2 0 0 1 4 0v9c0 6-3 10-8 10h-2c-5 0-8-4-8-9v-2h2z" fill="FG" stroke="INK" stroke-width="2" stroke-linejoin="round"/><path d="M20 22h11M20 27h8" stroke="INK" stroke-width="1.7" stroke-linecap="round"/>',
  rock: '<path d="M14 31l3-11 9-6 9 4 2 11-7 7H19z" fill="FG" stroke="INK" stroke-width="2" stroke-linejoin="round"/><path d="M17 20l9 4 9-6M26 24l-2 12" stroke="INK" stroke-width="1.6" stroke-linejoin="round" fill="none"/>',
  hammer: '<path d="M23 22v15" stroke="FG" stroke-width="5" stroke-linecap="round"/><path d="M13 14h22v10H13z" rx="2" fill="FG" stroke="INK" stroke-width="2"/><path d="M23 24v13" stroke="INK" stroke-width="1.6"/>',
  crack: '<path d="M11 33l7-6 6 2 7-7 6 3" fill="none" stroke="FG" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M24 10l-4 10h7l-5 12" fill="none" stroke="ACC" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>',
  boot: '<path d="M18 12h9v14l9 4v6H15v-8l3-3z" fill="FG" stroke="INK" stroke-width="2" stroke-linejoin="round"/><path d="M15 32h21" stroke="ACC" stroke-width="2.5"/>',
  sword: '<path d="M33 10l5 5-17 17-5-5z" fill="FG" stroke="INK" stroke-width="2" stroke-linejoin="round"/><path d="M13 27l8 8M15 33l-5 5" stroke="ACC" stroke-width="3" stroke-linecap="round"/>',
  dagger: '<path d="M35 12L19 28l-3-3 14-14z" fill="FG" stroke="INK" stroke-width="2" stroke-linejoin="round"/><path d="M14 23l11 11M16 32l-5 5" stroke="ACC" stroke-width="3" stroke-linecap="round"/>',
  spear: '<path d="M13 35l21-21" stroke="FG" stroke-width="3" stroke-linecap="round"/><path d="M36 10l-9 3 6 6z" fill="ACC" stroke="INK" stroke-width="1.8" stroke-linejoin="round"/>',
  bow: '<path d="M18 10c14 6 14 22 0 28" fill="none" stroke="FG" stroke-width="3.5" stroke-linecap="round"/><line x1="18" y1="11" x2="18" y2="37" stroke="ACC" stroke-width="1.6"/><path d="M13 24h22M30 19l6 5-6 5" fill="none" stroke="FG" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>',
  arrow: '<path d="M11 35l24-24" stroke="FG" stroke-width="3.5" stroke-linecap="round"/><path d="M37 9l-10 3 7 7z" fill="ACC" stroke="INK" stroke-width="1.8" stroke-linejoin="round"/><path d="M11 35l-2-6 6 2M11 35l6 2-2-6" stroke="FG" stroke-width="1.8" stroke-linejoin="round" fill="none"/>',
  arrows: '<path d="M10 31l16-16M26 15l-7 2 5 5z" stroke="FG" stroke-width="2.6" stroke-linecap="round" fill="ACC"/><path d="M18 37l18-18M36 19l-7 2 5 5z" stroke="FG" stroke-width="2.6" stroke-linecap="round" fill="ACC"/><path d="M12 21l11-11" stroke="ACC" stroke-width="2.4" stroke-linecap="round"/>',
  hook: '<path d="M14 14l14 14" stroke="FG" stroke-width="3" stroke-linecap="round"/><path d="M27 27c5 5 11 1 8-6l-4 1" fill="none" stroke="ACC" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>',
  shield: '<path d="M24 9l13 5v10c0 8-5.5 13-13 16-7.5-3-13-8-13-16V14z" fill="FG" stroke="INK" stroke-width="2" stroke-linejoin="round"/><path d="M24 13v22M15 21h18" stroke="ACC" stroke-width="3" stroke-linecap="round"/>',
  dome: '<path d="M10 31a14 14 0 0 1 28 0z" fill="FG" stroke="INK" stroke-width="2" stroke-linejoin="round"/><path d="M16 31a8 8 0 0 1 16 0" fill="none" stroke="ACC" stroke-width="2.5"/>',
  wall: '<rect x="11" y="14" width="26" height="22" rx="2" fill="FG" stroke="INK" stroke-width="2"/><path d="M11 21h26M11 28h26M20 14v7M30 21v7M20 28v8" stroke="INK" stroke-width="1.8"/>',
  crown: '<path d="M11 32l2-15 6 7 5-11 5 11 6-7 2 15z" fill="FG" stroke="INK" stroke-width="2" stroke-linejoin="round"/><rect x="11" y="32" width="26" height="4" rx="1" fill="ACC" stroke="INK" stroke-width="1.6"/>',
  heart: '<path d="M24 37C12 29 10 21 15 15c3.5-3.5 8-2.5 9 1.5 1-4 5.5-5 9-1.5 5 6 3 14-9 22z" fill="FG" stroke="INK" stroke-width="2" stroke-linejoin="round"/>',
  leaf: '<path d="M14 34c2-16 14-22 23-22-1 10-7 21-23 22z" fill="FG" stroke="INK" stroke-width="2" stroke-linejoin="round"/><path d="M14 34l14-14" stroke="ACC" stroke-width="2.2" stroke-linecap="round"/>',
  flower: '<circle cx="24" cy="15" r="5" fill="FG" stroke="INK" stroke-width="1.8"/><circle cx="33" cy="24" r="5" fill="FG" stroke="INK" stroke-width="1.8"/><circle cx="24" cy="33" r="5" fill="FG" stroke="INK" stroke-width="1.8"/><circle cx="15" cy="24" r="5" fill="FG" stroke="INK" stroke-width="1.8"/><circle cx="24" cy="24" r="5" fill="ACC" stroke="INK" stroke-width="1.8"/>',
  sun: '<circle cx="24" cy="24" r="8" fill="FG" stroke="INK" stroke-width="2"/><path d="M24 9v4M24 35v4M9 24h4M35 24h4M13.5 13.5l3 3M31.5 31.5l3 3M34.5 13.5l-3 3M16.5 31.5l-3 3" stroke="ACC" stroke-width="2.8" stroke-linecap="round"/>',
  moon: '<path d="M30 11a13 13 0 1 0 6 22 10 10 0 1 1-6-22z" fill="FG" stroke="INK" stroke-width="2" stroke-linejoin="round"/>',
  star: '<path d="M24 9l4.5 9.5 10.5 1.4-7.6 7.3 1.9 10.4L24 32.6l-9.3 5 1.9-10.4L9 19.9l10.5-1.4z" fill="FG" stroke="INK" stroke-width="2" stroke-linejoin="round"/>',
  flame: '<path d="M24 9c3 6 11 9 11 19a11 11 0 0 1-22 0c0-6 4-10 6-13 0 4 2 5 3 5-1-5 0-8 2-11z" fill="FG" stroke="INK" stroke-width="2" stroke-linejoin="round"/><path d="M24 23c2 3 5 5 5 9a5 5 0 0 1-10 0c0-3 3-6 5-9z" fill="ACC"/>',
  meteor: '<circle cx="20" cy="29" r="9" fill="FG" stroke="INK" stroke-width="2"/><path d="M25 21l11-11M22 15l10-6M31 27l8-9" stroke="ACC" stroke-width="2.8" stroke-linecap="round"/>',
  wave: '<path d="M9 28c4-10 10-12 16-4 4 5 9 4 14-2v10H9z" fill="FG" stroke="INK" stroke-width="2" stroke-linejoin="round"/><path d="M11 20c4-6 10-7 14-1" fill="none" stroke="ACC" stroke-width="2.5" stroke-linecap="round"/>',
  drop: '<path d="M24 10c7 10 11 15 11 20a11 11 0 0 1-22 0c0-5 4-10 11-20z" fill="FG" stroke="INK" stroke-width="2" stroke-linejoin="round"/><path d="M20 30a4 4 0 0 0 4 4" stroke="ACC" stroke-width="2.5" stroke-linecap="round" fill="none"/>',
  ice: '<path d="M24 9v30M11 17l26 14M37 17L11 31" stroke="FG" stroke-width="3.2" stroke-linecap="round"/><path d="M24 9l4 4M24 9l-4 4M24 39l4-4M24 39l-4-4" stroke="ACC" stroke-width="2" stroke-linecap="round"/>',
  tornado: '<path d="M12 14h24M15 20h18M18 26h13M20 32h9M23 38h4" stroke="FG" stroke-width="3.4" stroke-linecap="round"/>',
  cloud: '<path d="M15 32h19a6 6 0 0 0 1-11.9A8 8 0 0 0 20 17a6 6 0 0 0-5 15z" fill="FG" stroke="INK" stroke-width="2" stroke-linejoin="round"/>',
  bolt: '<path d="M27 9L14 26h9l-3 13 14-18h-9z" fill="FG" stroke="INK" stroke-width="2" stroke-linejoin="round"/>',
  skull: '<path d="M14 24a10 10 0 0 1 20 0v6h-4v5H18v-5h-4z" fill="FG" stroke="INK" stroke-width="2" stroke-linejoin="round"/><circle cx="20" cy="24" r="2.4" fill="INK"/><circle cx="28" cy="24" r="2.4" fill="INK"/><path d="M22 31v4M26 31v4" stroke="INK" stroke-width="1.8"/>',
  eye: '<path d="M9 24c4-7 9-10 15-10s11 3 15 10c-4 7-9 10-15 10s-11-3-15-10z" fill="FG" stroke="INK" stroke-width="2" stroke-linejoin="round"/><circle cx="24" cy="24" r="5" fill="ACC" stroke="INK" stroke-width="1.8"/><circle cx="24" cy="24" r="2" fill="INK"/>',
  ghost: '<path d="M14 36V22a10 10 0 0 1 20 0v14l-4-3-3 3-3-3-3 3-3-3z" fill="FG" stroke="INK" stroke-width="2" stroke-linejoin="round"/><circle cx="20" cy="21" r="2.2" fill="INK"/><circle cx="28" cy="21" r="2.2" fill="INK"/>',
  trap: '<path d="M11 30l4-10 4 6 5-10 5 10 4-6 4 10v5H11z" fill="FG" stroke="INK" stroke-width="2" stroke-linejoin="round"/>',
  mine: '<circle cx="24" cy="25" r="9" fill="FG" stroke="INK" stroke-width="2"/><path d="M24 11v5M24 34v5M10 25h5M33 25h5M14 15l4 4M30 31l4 4M34 15l-4 4M18 31l-4 4" stroke="ACC" stroke-width="2.6" stroke-linecap="round"/><circle cx="24" cy="25" r="3" fill="INK"/>',
  flask: '<path d="M20 11h8M21 11v9l-9 15a2 2 0 0 0 2 3h20a2 2 0 0 0 2-3l-9-15v-9" fill="FG" stroke="INK" stroke-width="2" stroke-linejoin="round"/><path d="M16 30h16l3 6H13z" fill="ACC"/>',
  vial: '<rect x="19" y="13" width="10" height="23" rx="5" fill="FG" stroke="INK" stroke-width="2"/><rect x="17" y="10" width="14" height="4" rx="1" fill="ACC" stroke="INK" stroke-width="1.6"/><path d="M19 26h10" stroke="ACC" stroke-width="3"/>',
  cauldron: '<path d="M12 20h24c0 10-4 17-12 17s-12-7-12-17z" fill="FG" stroke="INK" stroke-width="2"/><path d="M14 18h20" stroke="ACC" stroke-width="3" stroke-linecap="round"/><circle cx="20" cy="13" r="2.4" fill="ACC"/><circle cx="28" cy="11" r="2" fill="ACC"/>',
  turret: '<rect x="14" y="20" width="16" height="12" rx="3" fill="FG" stroke="INK" stroke-width="2"/><rect x="28" y="23" width="10" height="6" rx="1" fill="ACC" stroke="INK" stroke-width="1.8"/><path d="M16 32l-4 6M28 32l4 6" stroke="FG" stroke-width="3" stroke-linecap="round"/>',
  wrench: '<path d="M13 35l15-15" stroke="FG" stroke-width="5" stroke-linecap="round"/><circle cx="31" cy="17" r="7" fill="FG" stroke="INK" stroke-width="2"/><path d="M31 17l6-6" stroke="INK" stroke-width="5" stroke-linecap="round"/>',
  beacon: '<path d="M24 37V19M17 37h14" stroke="FG" stroke-width="3.5" stroke-linecap="round"/><circle cx="24" cy="15" r="5" fill="ACC" stroke="INK" stroke-width="1.8"/><path d="M14 15a10 10 0 0 1 20 0M10 15a14 14 0 0 1 28 0" fill="none" stroke="FG" stroke-width="1.8" stroke-linecap="round"/>',
  sprite: '<circle cx="24" cy="24" r="7" fill="FG" stroke="INK" stroke-width="2"/><path d="M17 22c-7-7-10-1-5 6M31 22c7-7 10-1 5 6" fill="ACC" stroke="INK" stroke-width="1.6"/>',
  golem: '<path d="M13 18l5-6h12l5 6-2 17H15z" fill="FG" stroke="INK" stroke-width="2" stroke-linejoin="round"/><rect x="18" y="20" width="4" height="3" fill="ACC"/><rect x="26" y="20" width="4" height="3" fill="ACC"/>',
  vine: '<path d="M13 37c2-12 10-10 12-18s8-8 10-9" fill="none" stroke="FG" stroke-width="3.4" stroke-linecap="round"/><path d="M19 25l-5-2M27 19l5 2M22 17l-3-5" stroke="ACC" stroke-width="2.6" stroke-linecap="round"/>',
  rune: '<path d="M24 10l12 14-12 14-12-14z" fill="none" stroke="FG" stroke-width="3"/><path d="M24 10v28M16 24h16" stroke="ACC" stroke-width="2.4" stroke-linecap="round"/>',
  swap: '<path d="M12 19h20l-5-5M36 29H16l5 5" fill="none" stroke="FG" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>',
  leap: '<path d="M10 34c4-18 22-22 28-6" fill="none" stroke="FG" stroke-width="3" stroke-linecap="round"/><path d="M38 20v9h-9" fill="none" stroke="ACC" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>',
  wings: '<path d="M24 26c-6-10-14-12-15-4 1 6 6 9 15 10 9-1 14-4 15-10-1-8-9-6-15 4z" fill="FG" stroke="INK" stroke-width="2" stroke-linejoin="round"/>',
  bell: '<path d="M14 31c0-10 3-17 10-17s10 7 10 17l3 3H11z" fill="FG" stroke="INK" stroke-width="2" stroke-linejoin="round"/><circle cx="24" cy="36" r="3" fill="ACC" stroke="INK" stroke-width="1.6"/>',
  fang: '<path d="M14 14h20l-3 18-4-10-3 10-3-10-4 10z" fill="FG" stroke="INK" stroke-width="2" stroke-linejoin="round"/>',
  claw: '<path d="M14 12c2 9 4 17 3 25M24 10c1 10 2 18 1 27M34 13c-1 9-2 16-3 24" fill="none" stroke="FG" stroke-width="3.2" stroke-linecap="round"/>',
  whip: '<path d="M11 35c5-12 18-2 22-14s-6-10-12-4" fill="none" stroke="FG" stroke-width="3.2" stroke-linecap="round"/><circle cx="21" cy="17" r="2.6" fill="ACC"/>',
  hand: '<path d="M14 26v-7a2 2 0 0 1 4 0v5-9a2 2 0 0 1 4 0v9-10a2 2 0 0 1 4 0v10-8a2 2 0 0 1 4 0v13c0 6-4 10-8 10s-8-4-8-10z" fill="FG" stroke="INK" stroke-width="2" stroke-linejoin="round"/>',
  orb: '<circle cx="24" cy="24" r="11" fill="FG" stroke="INK" stroke-width="2"/><path d="M17 20a9 9 0 0 1 11-4" stroke="ACC" stroke-width="2.6" stroke-linecap="round" fill="none"/><circle cx="24" cy="24" r="4" fill="ACC"/>',
  spiral: '<path d="M24 24c0-2 3-2 3 0s-4 5-6 3-3-8 1-10 11-1 12 5-3 14-11 14" fill="none" stroke="FG" stroke-width="2.8" stroke-linecap="round"/>',
  palm: '<path d="M14 27c0-6 2-11 4-11s2 6 3 6 2-11 4-11 2 10 3 10 2-9 4-9 2 9 2 14c0 6-4 10-10 10s-10-4-10-9z" fill="FG" stroke="INK" stroke-width="2" stroke-linejoin="round"/>',
  kick: '<path d="M11 33l16-14 8-2 2 5-10 5-10 10z" fill="FG" stroke="INK" stroke-width="2" stroke-linejoin="round"/>',
  ring: '<circle cx="24" cy="24" r="12" fill="none" stroke="FG" stroke-width="4"/><circle cx="24" cy="24" r="6" fill="none" stroke="ACC" stroke-width="2.4"/>',
  mortar: '<path d="M12 29l18-16 6 6-16 16z" fill="FG" stroke="INK" stroke-width="2" stroke-linejoin="round"/><circle cx="15" cy="34" r="4" fill="ACC" stroke="INK" stroke-width="1.8"/>',
  coil: '<path d="M24 37V19M18 22h12M16 28h16M18 34h12" stroke="FG" stroke-width="3" stroke-linecap="round"/><circle cx="24" cy="14" r="4" fill="ACC" stroke="INK" stroke-width="1.8"/>',
};

const ACCENTS: Record<Accent, string> = {
  none: '',
  push: '<path d="M34 38h9M39 34l4 4-4 4" stroke="ACC" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  pull: '<path d="M43 38h-9M38 34l-4 4 4 4" stroke="ACC" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  aoe: '<circle cx="38" cy="38" r="5" fill="none" stroke="ACC" stroke-width="2.2"/><circle cx="38" cy="38" r="1.8" fill="ACC"/>',
  cross: '<path d="M38 33v10M33 38h10" stroke="ACC" stroke-width="2.4" stroke-linecap="round"/>',
  poison: '<circle cx="37" cy="39" r="3" fill="#4ade80" stroke="INK" stroke-width="1.2"/><circle cx="42" cy="34" r="2.1" fill="#86efac" stroke="INK" stroke-width="1"/>',
  ap: '<path d="M38 32l2 4 4 1-3 3 .5 4-3.5-2-3.5 2 .5-4-3-3 4-1z" fill="#fbbf24" stroke="INK" stroke-width="1"/>',
  mp: '<path d="M34 34h5v5l4 2v3H33v-5z" fill="#2dd4bf" stroke="INK" stroke-width="1"/>',
  heal: '<path d="M38 33v10M33 38h10" stroke="#4ade80" stroke-width="3.2" stroke-linecap="round"/>',
  shield: '<path d="M38 32l5 2v4c0 3-2 5-5 6-3-1-5-3-5-6v-4z" fill="#38bdf8" stroke="INK" stroke-width="1.2"/>',
  crit: '<path d="M38 31l1.8 4.2L44 37l-4.2 1.8L38 43l-1.8-4.2L32 37l4.2-1.8z" fill="#fde047" stroke="INK" stroke-width="1"/>',
  stealth: '<path d="M32 38c3-4 9-4 12 0-3 4-9 4-12 0z" fill="#c084fc" stroke="INK" stroke-width="1.2"/>',
  charge: '<circle cx="38" cy="38" r="5" fill="#fef08a" stroke="INK" stroke-width="1.2"/><circle cx="38" cy="38" r="2" fill="#b45309"/>',
  cleanse: '<path d="M38 32l1.2 3.8L43 37l-3.8 1.2L38 42l-1.2-3.8L33 37l3.8-1.2z" fill="#f8fafc" stroke="INK" stroke-width="1"/>',
  burn: '<path d="M38 32c2 3 4 4 4 7a4 4 0 0 1-8 0c0-2 2-4 4-7z" fill="#fb923c" stroke="INK" stroke-width="1.1"/>',
  mark: '<circle cx="38" cy="38" r="4.5" fill="none" stroke="#fb7185" stroke-width="2"/><path d="M38 31v4M38 41v4M31 38h4M41 38h4" stroke="#fb7185" stroke-width="1.6"/>',
  rx: '<circle cx="36" cy="39" r="3" fill="#fb923c" stroke="INK" stroke-width="1"/><circle cx="41" cy="35" r="3" fill="#38bdf8" stroke="INK" stroke-width="1"/>',
  tp: '<path d="M33 41l4-7 4 3 3-5" stroke="#a5b4fc" stroke-width="2.4" stroke-linecap="round" fill="none"/>',
  swap: '<path d="M33 36h9M39 33l3 3-3 3M42 40h-9M36 37l-3 3 3 3" stroke="#e879f9" stroke-width="1.8" stroke-linecap="round" fill="none"/>',
  up: '<path d="M38 42v-8M34 38l4-4 4 4" stroke="#fde047" stroke-width="2.4" stroke-linecap="round" fill="none"/>',
  down: '<path d="M38 34v8M34 38l4 4 4-4" stroke="#fb7185" stroke-width="2.4" stroke-linecap="round" fill="none"/>',
  multi: '<circle cx="34" cy="39" r="2.2" fill="ACC"/><circle cx="40" cy="39" r="2.2" fill="ACC"/><circle cx="37" cy="34" r="2.2" fill="ACC"/>',
};

function renderBg(bgStyle: BgStyle, idKey: string, pal: ElementPalette): string {
  const gradId = `sg_${idKey}`;
  if (bgStyle === 0) {
    return `<defs><radialGradient id="${gradId}" cx="50%" cy="42%" r="65%"><stop offset="0%" stop-color="${pal.glow}"/><stop offset="100%" stop-color="${pal.bg1}"/></radialGradient></defs><rect width="48" height="48" fill="url(#${gradId})"/>`;
  }
  if (bgStyle === 1) {
    return `<defs><linearGradient id="${gradId}" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="${pal.glow}"/><stop offset="100%" stop-color="${pal.bg1}"/></linearGradient></defs><rect width="48" height="48" fill="url(#${gradId})"/>`;
  }
  if (bgStyle === 2) {
    return `<rect width="48" height="48" fill="${pal.bg0}"/><path d="M24 24L4 0h14zM24 24l24-20v14zM24 24l20 24H30zM24 24L0 44V30z" fill="${pal.glow}" opacity="0.38"/>`;
  }
  if (bgStyle === 3) {
    return `<rect width="48" height="48" fill="${pal.bg1}"/><path d="M24 4l20 20-20 20L4 24z" fill="${pal.glow}" opacity="0.45"/>`;
  }
  if (bgStyle === 4) {
    return `<rect width="48" height="48" fill="${pal.bg0}"/><circle cx="24" cy="24" r="19" fill="none" stroke="${pal.glow}" stroke-width="5" opacity="0.38"/><circle cx="24" cy="24" r="10" fill="${pal.glow}" opacity="0.32"/>`;
  }
  return `<rect width="48" height="48" fill="${pal.bg0}"/><path d="M0 0h48L0 48z" fill="${pal.glow}" opacity="0.34"/><path d="M48 0v48H0z" fill="${pal.bg1}" opacity="0.6"/>`;
}

// Explicit unique specs for all 240 hero spells across all 12 classes
const SPELL_ICON_SPEC: Record<string, IconSpec> = {
  // 1. Berserker (20)
  berserker_blood_cleave: ['sword', 'burn', 0, -18],
  berserker_cauterize_fang: ['fang', 'burn', 1, 0],
  berserker_crimson_nova: ['ring', 'burn', 2, 0],
  berserker_immolation_lunge: ['boot', 'burn', 3, 12],
  berserker_hemorrhage_pyre: ['meteor', 'burn', 4, 0],
  berserker_blood_drink: ['fang', 'heal', 0, -12],
  berserker_sanguine_lash: ['whip', 'pull', 1, 0],
  berserker_vein_rend: ['claw', 'burn', 2, 0],
  berserker_crimson_feast: ['skull', 'heal', 3, 0],
  berserker_exsanguinate: ['dagger', 'crit', 4, 0],
  berserker_blood_pull: ['hook', 'pull', 0, 0],
  berserker_gale_reap: ['dagger', 'heal', 1, 14],
  berserker_assault_swap: ['swap', 'crit', 2, 0],
  berserker_tempest_rush: ['kick', 'push', 3, 0],
  berserker_maelstrom_fury: ['tornado', 'pull', 4, 0],
  berserker_blood_pact: ['heart', 'up', 0, 0],
  berserker_transposition: ['swap', 'tp', 1, 0],
  berserker_coagulation: ['drop', 'shield', 2, 0],
  berserker_reckless_leap: ['leap', 'up', 3, 0],
  berserker_undying_rage: ['crown', 'up', 4, 0],

  // 2. Archer (20)
  archer_feather_shot: ['arrow', 'none', 0, 0],
  archer_retreat_shot: ['bow', 'push', 1, -10],
  archer_gale_arrow: ['arrow', 'push', 2, 8],
  archer_tailwind_volley: ['arrows', 'multi', 3, 0],
  archer_hurricane_shaft: ['tornado', 'aoe', 4, 0],
  archer_spark_arrow: ['arrow', 'burn', 0, 12],
  archer_flare_bolt: ['sun', 'down', 1, 0],
  archer_sun_volley: ['arrows', 'cross', 2, 0],
  archer_blaze_trap: ['trap', 'burn', 3, 0],
  archer_supernova_arrow: ['meteor', 'aoe', 4, 0],
  archer_frost_arrow: ['ice', 'mp', 0, 0],
  archer_pin_down: ['arrow', 'mp', 1, 18],
  archer_icicle_pierce: ['spear', 'aoe', 2, 0],
  archer_rime_snare: ['trap', 'mp', 3, 0],
  archer_glacial_skewer: ['ice', 'ap', 4, 0],
  archer_eagle_eye: ['eye', 'up', 0, 0],
  archer_tumble: ['leap', 'none', 1, 14],
  archer_camouflage: ['leaf', 'shield', 2, 0],
  archer_grappling_hook: ['hook', 'tp', 3, 0],
  archer_sharpshooter: ['bow', 'ap', 4, 0],

  // 3. Healer (20)
  healer_radiant_word: ['heart', 'heal', 0, 0],
  healer_sunbeam: ['sun', 'down', 1, 0],
  healer_bloom_pulse: ['flower', 'cross', 2, 0],
  healer_sanctuary_glyph: ['rune', 'heal', 3, 0],
  healer_dawn_chorus: ['bell', 'cleanse', 4, 0],
  healer_dew_bolt: ['drop', 'heal', 0, 0],
  healer_soothing_mist: ['cloud', 'heal', 1, 0],
  healer_time_sap: ['spiral', 'ap', 2, 0],
  healer_tidal_font: ['wave', 'mp', 3, 0],
  healer_deluge_renewal: ['drop', 'ap', 4, 0],
  healer_zephyr_dart: ['arrow', 'none', 0, 15],
  healer_refreshing_breeze: ['leaf', 'heal', 1, 0],
  healer_gale_ward: ['wings', 'push', 2, 0],
  healer_cyclone_bell: ['bell', 'push', 3, 0],
  healer_tempest_blessing: ['tornado', 'heal', 4, 0],
  healer_gust_of_wind: ['ring', 'push', 0, 0],
  healer_breeze_tonic: ['vial', 'ap', 1, 0],
  healer_aegis_veil: ['shield', 'cleanse', 2, 0],
  healer_rescue_swap: ['swap', 'heal', 3, 0],
  healer_guardian_angel: ['wings', 'shield', 4, 0],

  // 4. Paladin (20)
  paladin_radiant_smite: ['sword', 'crit', 0, 0],
  paladin_zeal_strike: ['sword', 'shield', 1, 0],
  paladin_judgment_smite: ['sun', 'down', 2, 0],
  paladin_sunbreaker: ['hammer', 'crit', 3, 0],
  paladin_divine_execution: ['spear', 'crit', 4, 0],
  paladin_bastion_smite: ['shield', 'push', 0, 0],
  paladin_oath_chain: ['hook', 'mark', 1, 0],
  paladin_shield_slam: ['hammer', 'push', 2, 0],
  paladin_crushing_vow: ['shield', 'mark', 3, 0],
  paladin_cataclysm_smite: ['hammer', 'ap', 4, 0],
  paladin_mending_smite: ['sword', 'heal', 0, 0],
  paladin_lay_on_hands: ['hand', 'heal', 1, 0],
  paladin_purifying_smite: ['spear', 'cleanse', 2, 0],
  paladin_blessing_of_grace: ['heart', 'cleanse', 3, 0],
  paladin_martyr_smite: ['crown', 'heal', 4, 0],
  paladin_aura_protection: ['dome', 'shield', 0, 0],
  paladin_aura_dread: ['skull', 'down', 1, 0],
  paladin_challenging_roar: ['bell', 'mark', 2, 0],
  paladin_righteous_charge: ['shield', 'tp', 3, 0],
  paladin_aura_sanctuary: ['ring', 'heal', 4, 0],

  // 5. Artificer (20)
  artificer_slag_shot: ['mortar', 'none', 0, 0],
  artificer_incendiary_bolt: ['arrow', 'poison', 1, 0],
  artificer_shrapnel_mortar: ['mortar', 'cross', 2, 0],
  artificer_blast_mine: ['mine', 'push', 3, 0],
  artificer_hellfire_barrage: ['meteor', 'down', 4, 0],
  artificer_rivet_slug: ['bolt', 'none', 0, 12],
  artificer_caltrop_toss: ['trap', 'mp', 1, 0],
  artificer_drill_ram: ['spear', 'push', 2, 0],
  artificer_tremor_charge: ['mine', 'mp', 3, 0],
  artificer_siege_breaker: ['hammer', 'down', 4, 0],
  artificer_bolt_wrench: ['wrench', 'heal', 0, 0],
  artificer_arc_beam: ['bolt', 'none', 1, -12],
  artificer_magnetic_pull: ['coil', 'pull', 2, 0],
  artificer_tesla_coil: ['coil', 'ap', 3, 0],
  artificer_ion_cannon: ['bolt', 'ap', 4, 20],
  artificer_deploy_turret: ['turret', 'none', 0, 0],
  artificer_barricade: ['wall', 'shield', 1, 0],
  artificer_overclock: ['bolt', 'burn', 2, 0],
  artificer_spring_pad: ['leap', 'tp', 3, 0],
  artificer_deploy_beacon: ['beacon', 'shield', 4, 0],

  // 6. Summoner (20)
  summoner_dew_dart: ['drop', 'none', 0, 0],
  summoner_spirit_link: ['heart', 'shield', 1, 0],
  summoner_mist_ripple: ['wave', 'heal', 2, 0],
  summoner_tidal_tether: ['hook', 'ap', 3, 0],
  summoner_fae_monsoon: ['tornado', 'heal', 4, 0],
  summoner_thorn_lash: ['whip', 'none', 0, 0],
  summoner_grasping_roots: ['vine', 'mp', 1, 0],
  summoner_bramble_patch: ['vine', 'cross', 2, 0],
  summoner_briar_snare: ['vine', 'aoe', 3, 18],
  summoner_worldtree_wrath: ['leaf', 'aoe', 4, 0],
  summoner_spirit_bolt: ['orb', 'none', 0, 0],
  summoner_hex_whisper: ['skull', 'poison', 1, 0],
  summoner_soul_siphon: ['ghost', 'heal', 2, 0],
  summoner_wailing_curse: ['moon', 'down', 3, 0],
  summoner_phantom_requiem: ['ghost', 'ap', 4, 0],
  summoner_summon_sprite: ['sprite', 'heal', 0, 0],
  summoner_wild_whip: ['whip', 'up', 1, 0],
  summoner_summon_golem: ['golem', 'shield', 2, 0],
  summoner_spirit_shift: ['swap', 'tp', 3, 0],
  summoner_pack_call: ['crown', 'ap', 4, 0],

  // 7. Mage (20)
  mage_ember_lance: ['spear', 'burn', 0, 0],
  mage_cinder_bolt: ['flame', 'none', 1, 0],
  mage_flame_wave: ['wave', 'burn', 2, 0],
  mage_meteor_glyph: ['rune', 'burn', 3, 0],
  mage_cataclysm: ['meteor', 'burn', 5, 18],
  mage_ice_shard: ['ice', 'none', 0, 0],
  mage_snap_freeze: ['ice', 'ap', 1, -15],
  mage_frost_nova: ['star', 'mp', 2, 0],
  mage_glacier_push: ['wave', 'push', 3, 0],
  mage_absolute_zero: ['ice', 'down', 4, 15],
  mage_chain_spark: ['bolt', 'down', 0, 0],
  mage_void_pulse: ['orb', 'aoe', 1, 0],
  mage_rift_pull: ['spiral', 'pull', 2, 0],
  mage_entropy_rune: ['rune', 'ap', 3, 0],
  mage_singularity: ['moon', 'aoe', 4, 0],
  mage_arcane_swap: ['swap', 'none', 0, 0],
  mage_mana_barrier: ['dome', 'shield', 1, 0],
  mage_blink: ['star', 'tp', 2, 0],
  mage_leyline_surge: ['bolt', 'ap', 3, 0],
  mage_prismatic_ward: ['dome', 'cross', 4, 0],

  // 8. Martial (20)
  martial_gale_palm: ['palm', 'none', 0, 0],
  martial_flying_kick: ['kick', 'tp', 1, 0],
  martial_dragon_push: ['claw', 'push', 2, 0],
  martial_whirlwind_kick: ['kick', 'aoe', 3, 18],
  martial_typhoon_strike: ['tornado', 'push', 4, 0],
  martial_sun_palm: ['palm', 'none', 0, 0],
  martial_crescent_sweep: ['moon', 'heal', 1, 0],
  martial_chakra_burst: ['sun', 'heal', 2, 0],
  martial_golden_bell: ['bell', 'shield', 3, 0],
  martial_ascendant_fist: ['fist', 'heal', 4, 0],
  martial_shadow_jab: ['fist', 'none', 0, -10],
  martial_viper_fang: ['fang', 'poison', 1, 0],
  martial_pressure_point: ['hand', 'ap', 2, 0],
  martial_tendon_sweep: ['claw', 'mp', 3, 0],
  martial_death_touch: ['skull', 'down', 4, 0],
  martial_chi_stance: ['orb', 'up', 0, 0],
  martial_step_through: ['boot', 'tp', 1, 0],
  martial_submission: ['hook', 'crit', 2, 0],
  martial_breath_of_focus: ['cloud', 'cleanse', 3, 0],
  martial_flowing_counter: ['ring', 'ap', 4, 0],

  // 9. Assassin (20)
  assassin_shadow_shiv: ['dagger', 'crit', 0, 0],
  assassin_mark_prey: ['eye', 'mark', 1, 0],
  assassin_throat_slit: ['claw', 'crit', 2, 0],
  assassin_dusk_fang: ['fang', 'tp', 3, 0],
  assassin_eclipse_execute: ['moon', 'crit', 4, 0],
  assassin_snare_trap: ['trap', 'mp', 0, 0],
  assassin_repel_trap: ['trap', 'push', 1, 0],
  assassin_drag_trap: ['trap', 'pull', 2, 0],
  assassin_quicksand_trap: ['trap', 'down', 3, 0],
  assassin_cataclysm_trap: ['mine', 'aoe', 4, 0],
  assassin_venom_dart: ['arrow', 'poison', 0, 0],
  assassin_corrosive_mist: ['cloud', 'poison', 1, 0],
  assassin_rupture_gale: ['tornado', 'poison', 2, 0],
  assassin_pandemic_lash: ['whip', 'poison', 3, 0],
  assassin_wither_tempest: ['skull', 'poison', 4, 0],
  assassin_vanish: ['ghost', 'stealth', 0, 0],
  assassin_fear_shove: ['hand', 'push', 1, 0],
  assassin_shadow_step: ['boot', 'stealth', 2, 0],
  assassin_phantom_swap: ['swap', 'crit', 3, 0],
  assassin_trap_detonate: ['mine', 'crit', 4, 0],

  // 10. Placer (20)
  placer_undertow: ['wave', 'pull', 0, 0],
  placer_brine_splash: ['drop', 'down', 1, 0],
  placer_mire_bind: ['spiral', 'mp', 2, 0],
  placer_vortex_draw: ['spiral', 'pull', 3, 0],
  placer_abyssal_dread: ['skull', 'down', 4, 0],
  placer_gale_kick: ['kick', 'push', 0, 0],
  placer_slipstream: ['swap', 'mp', 1, 0],
  placer_cyclone_leap: ['leap', 'push', 2, 0],
  placer_tailwind_surge: ['wings', 'mp', 3, 0],
  placer_tempest_toss: ['tornado', 'push', 5, -14],
  placer_stone_palm: ['palm', 'shield', 0, 0],
  placer_quake_slam: ['crack', 'mp', 1, 0],
  placer_bulwark_throw: ['rock', 'up', 2, 0],
  placer_granite_skin: ['wall', 'shield', 3, 0],
  placer_tectonic_drop: ['hammer', 'down', 5, 14],
  placer_hoist: ['hand', 'up', 0, 0],
  placer_hurl: ['leap', 'push', 1, 0],
  placer_anchor_ward: ['shield', 'shield', 2, 0],
  placer_rescue_pull: ['hook', 'cleanse', 3, 0],
  placer_colossus_pact: ['crown', 'shield', 4, 0],

  // 11. Spellsword (20)
  spellsword_sun_edge: ['sword', 'charge', 0, 0],
  spellsword_aegis_arc: ['shield', 'charge', 1, 0],
  spellsword_prism_wave: ['star', 'cross', 2, 0],
  spellsword_radiant_lunge: ['spear', 'charge', 3, 0],
  spellsword_halo_nova: ['sun', 'aoe', 4, 0],
  spellsword_ember_sigil: ['rune', 'burn', 0, 0],
  spellsword_flame_sweep: ['flame', 'charge', 1, 0],
  spellsword_cinder_burst: ['orb', 'burn', 2, 0],
  spellsword_pyre_step: ['leap', 'burn', 3, 0],
  spellsword_meteor_arcana: ['meteor', 'charge', 4, -18],
  spellsword_void_slash: ['sword', 'heal', 0, 0],
  spellsword_reaper_arc: ['moon', 'charge', 1, 0],
  spellsword_dusk_cleave: ['ring', 'charge', 2, 0],
  spellsword_shadow_lance: ['spear', 'heal', 3, 0],
  spellsword_umbral_storm: ['tornado', 'aoe', 4, 0],
  spellsword_arcane_edge: ['dagger', 'charge', 0, 0],
  spellsword_blink_strike: ['sword', 'tp', 1, -15],
  spellsword_runic_ward: ['rune', 'shield', 2, 0],
  spellsword_spell_parry: ['shield', 'charge', 3, 0],
  spellsword_convergence: ['star', 'ap', 4, 0],

  // 12. Alchemist (20)
  alchemist_ember_flask: ['flask', 'burn', 0, 0],
  alchemist_alembic_toss: ['vial', 'cross', 1, 0],
  alchemist_flash_burn: ['flame', 'down', 2, 0],
  alchemist_magma_vial: ['cauldron', 'burn', 3, 0],
  alchemist_inferno_distill: ['meteor', 'rx', 4, 0],
  alchemist_tonic_flask: ['flask', 'heal', 0, 0],
  alchemist_mist_bomb: ['cloud', 'cross', 1, 0],
  alchemist_frost_brine: ['ice', 'mp', 2, 0],
  alchemist_soothing_pool: ['drop', 'cleanse', 3, 0],
  alchemist_deluge_flask: ['wave', 'rx', 4, 0],
  alchemist_lumen_vial: ['vial', 'shield', 0, 0],
  alchemist_sun_elixir: ['flask', 'up', 1, 0],
  alchemist_purify_spray: ['cloud', 'cleanse', 2, 0],
  alchemist_golden_catalyst: ['sun', 'aoe', 3, 0],
  alchemist_panacea_flask: ['cauldron', 'shield', 4, 0],
  alchemist_splash_step: ['drop', 'tp', 0, 0],
  alchemist_stir_draft: ['spiral', 'pull', 1, 0],
  alchemist_distill: ['vial', 'ap', 2, 0],
  alchemist_volatile_mix: ['cauldron', 'rx', 3, 0],
  alchemist_magnum_opus: ['star', 'rx', 4, 0],
};

const SVG_CACHE = new Map<string, string>();

function fallbackSpec(effects: readonly { kind: string; zoneKind?: string; status?: string }[]): IconSpec {
  const zone = effects.find((e) => e.kind === 'place_zone');
  if (zone) return [zone.zoneKind === 'trap' ? 'trap' : zone.zoneKind === 'puddle' ? 'flask' : 'rune', 'aoe', 2, 0];
  if (effects.some((e) => e.kind === 'heal')) return ['heart', 'heal', 0, 0];
  if (effects.some((e) => e.kind === 'shield')) return ['shield', 'shield', 1, 0];
  if (effects.some((e) => e.kind === 'status' && e.status === 'poison')) return ['skull', 'poison', 3, 0];
  if (effects.some((e) => e.kind === 'push' || e.kind === 'pull')) return ['wave', 'push', 2, 0];
  return ['star', 'none', 0, 0];
}

export function getSpellIconSvg(
  spellId: string,
  element: SpellElement,
  effects: readonly { kind: string; zoneKind?: string; status?: string }[],
): string {
  const cacheKey = `${spellId}:${element}`;
  const cached = SVG_CACHE.get(cacheKey);
  if (cached) return cached;

  const pal = PALETTES[element];
  const [motif, accent, bgStyle, angle] = SPELL_ICON_SPEC[spellId] ?? fallbackSpec(effects);
  const safeId = spellId.replace(/[^a-z0-9_]/gi, '_');
  const bg = renderBg(bgStyle, safeId, pal);

  const motifRaw = MOTIFS[motif] ?? MOTIFS.star;
  const motifMarkup = motifRaw
    .replaceAll('FG', pal.fg)
    .replaceAll('ACC', pal.accent)
    .replaceAll('INK', '#140f0a');

  const accentRaw = ACCENTS[accent] ?? '';
  const accentMarkup = accentRaw.replaceAll('ACC', pal.accent).replaceAll('INK', '#140f0a');

  const transformAttr = angle !== 0 ? ` transform="rotate(${angle} 24 24)"` : '';

  const svg =
    `<svg class="spell-svg" viewBox="0 0 48 48" width="100%" height="100%" aria-hidden="true" data-spell-icon="${safeId}">` +
    bg +
    `<rect x="1" y="1" width="46" height="46" fill="none" stroke="${pal.frame}" stroke-width="2" opacity="0.72"/>` +
    `<g${transformAttr}>${motifMarkup}</g>` +
    accentMarkup +
    `</svg>`;

  SVG_CACHE.set(cacheKey, svg);
  return svg;
}
