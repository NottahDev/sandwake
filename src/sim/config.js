// Every gameplay number worth tuning lives here.
export const TITLE = 'SANDWAKE';
export const TICK = 1 / 60;
export const SIZE = 2400;          // heightmap extent, metres
export const GRID = 1024;          // heightmap resolution
export const WORLD_R = 900;        // the storm wall starts here
export const SPINE = 1.5;          // metres between recorded body points
export const PATH_CAP = 320;       // body points kept per worm (caps length at ~470 m)
export const WIND = { x: 0.88, z: 0.475 };          // unit vector, direction the sand travels
export const SUN = norm(-0.62, 0.30, -0.72);        // direction *towards* the sun
export const LAPS = 2;
export const GATES = 10;
export const GATE_HALF = 34;       // half width of a race gate

export const RIDE = {
  base: 36, sizeBonus: 6, boost: 1.62, gale: 1.95, stun: 0.45,
  turn: 1.6, gravity: 23, startMass: 12,
  boostDrain: 24, boostRegen: 2.5, motePower: 1.6, skimPower: 26,
};
export const lenOf = m => Math.min(455, 44 + 3.3 * Math.pow(m, 0.72));
export const radOf = m => Math.min(8.2, 2.45 + 0.27 * Math.pow(m, 0.45));

// Contact rules. A glancing blow costs a rider one point of grip; steer your face into someone's side and it is over.
export const GRIP = { bumps: 3, recover: 14, crashAngle: 38, again: .85 };

// odds: chance weight when you are leading, mid-pack, and last. Trailing riders get the big stuff.
export const POWERS = {
  gale:     { name: 'Gale',        time: 3.4, odds: [1, 3, 2],     hint: 'A burst of free speed' },
  gale3:    { name: 'Triple Gale', time: 2.3, odds: [0, 1.2, 3.4], hint: 'Three bursts, use them when you like' },
  iron:     { name: 'Ironhide',    time: 12,  odds: [3, 2, 1.2],   hint: 'Bumps cost nothing. Survive one crash or hit' },
  lode:     { name: 'Lodestone',   time: 11,  odds: [2, 1.6, .8],  hint: 'Salt flies to you' },
  burrow:   { name: 'Burrow',      time: 4.2, odds: [2.2, 1.6, 1.4], hint: 'Dive under everyone. Dodges anything' },
  glass:    { name: 'Thornglass',  time: 0,   odds: [4, 1.6, .2],  hint: 'Leaves a razor thicket behind your tail' },
  pike:     { name: 'Sandpike',    time: 0,   odds: [.2, 3, 2.2],  hint: 'Hunts the rider just ahead of you' },
  ringfall: { name: 'Ringfall',    time: 0,   odds: [0, .7, 1.7],  hint: 'Calls a shard of the ring down on the leader' },
  quake:    { name: 'Quake',       time: 0,   odds: [0, .4, 1.9],  hint: 'Staggers every other worm in the desert' },
};
export const POWER_KEYS = Object.keys(POWERS);

export const NAMES = ['Veshka', 'Old Harrow', 'Tamsin Ro', 'Quillon', 'Brack', 'Ijo the Loud', 'Nine Knots', 'Sister Vale', 'Morrow', 'Calder Finch', 'Pim', 'Ossa', 'Dray', 'Ulla Kesh', 'Bent Marrow', 'Saffy Lund'];
// shell, hide, glow, cloth
export const LIVERIES = [
  { name: 'Umber',   shell: '#5b4336', hide: '#c23a4e', glow: '#29e6d2', cloth: '#d8482b' },
  { name: 'Bone',    shell: '#b3a184', hide: '#1f8f8c', glow: '#ffb347', cloth: '#1f6f78' },
  { name: 'Slate',   shell: '#434c58', hide: '#7d4cc0', glow: '#7ab8ff', cloth: '#e8b53a' },
  { name: 'Verdigris', shell: '#4c665a', hide: '#d9812b', glow: '#9dff6e', cloth: '#7b2f5c' },
  { name: 'Garnet',  shell: '#6a2c2a', hide: '#e0a92f', glow: '#ff5a6e', cloth: '#e9e0cf' },
  { name: 'Basalt',  shell: '#2c2a2f', hide: '#2a7fd0', glow: '#c08bff', cloth: '#3f7f4a' },
  { name: 'Ochre',   shell: '#9a6a2e', hide: '#3fa563', glow: '#5cf0ff', cloth: '#2c3f7a' },
];
function norm(x, y, z) { const l = Math.hypot(x, y, z); return { x: x / l, y: y / l, z: z / l }; }
