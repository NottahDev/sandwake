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
export const GATE_HALF = 56;       // half width of a race gate: a worm either side of you, and room to be wrong

export const RIDE = {
  base: 36, sizeBonus: 6, boost: 1.62, gale: 1.95, stun: 0.45,
  turn: 1.6, gravity: 23, startMass: 12,
  boostDrain: 24, boostRegen: 2.5, motePower: 1.6, skimPower: 26,
};
export const lenOf = m => Math.min(455, 44 + 3.3 * Math.pow(m, 0.72));
export const radOf = m => Math.min(8.2, 2.45 + 0.27 * Math.pow(m, 0.45));

// Contact rules. Everything that can shake a person loose comes off one count, the buckles on the saddle. A scrape breaks one, and only on the
// smaller worm. Your nose into somebody's side breaks `crash` of them. Never from holding on to gone: at nothing left there is a warning, and the
// next one is the fall. A rival has fewer, and a crash finishes them on the spot, or there would be nobody left to unseat.
//   bumps, rival: how many a person and a rival can take and still be on. recover: seconds for one to grow back.
//   again: seconds before the next touch can cost you, so one scrape is one bump. bigger: how much heavier counts as bigger
export const GRIP = { bumps: 6, rival: 3, crash: 3, recover: 12, crashAngle: 38, again: 2, bigger: 1.15 };
// Rivals in a race. `quick` and `slow` are the skill of the best and the worst of them, `pace` how much of his speed they ride at: the best and the worst again.
// `gentle` is what is left of that in the first races anybody ever rides. `lanes` is how far apart the outer two ride. A rival never turns back for a gate, so crossing its line counts for them however wide they were pushed: `wide` metres is most of the desert
// `temper` is how readily a hot head goes for a person's side when it is there to be hit, `calm` the seconds before it does so again. It is always the hot head who comes off
export const RIVALS = { quick: 1, slow: .3, pace: [1, .85], gentle: .97, temper: .06, calm: 9, lanes: 60, wide: 500 };

// The orb, in the one mode that has it. Where there are two numbers, the first is a person's and the second a rival's: this one is played against people you know, and it is on your side.
//   r: how big it is. held: how far in front of the head point a worm of radius r has it, along where the head is looking: it rests against the back of the jaws, so a fat worm has it deeper than a thin one. The picture is drawn from the same line
//   need: seconds with it that win. kind: metres of help when a head goes for it. mass: everybody is this heavy and stays so, or there would be a wall of worm in front of every mouth. rival: how much of your pace they ride at
//   kick, calm: how much faster a new mouth is, and for how many seconds nobody can touch it. slow: what is left of your pace after that. heavy: what is left `tire` seconds in. wind: the least surge you have when you bite, and it does not grow back until you lose it
//   daze: how long whoever lost it rides at `dizzy` of their pace. shut: how long before they can bite again. hungry: how much harder a worm rides after `starve` seconds without it, when it is `behind` seconds behind whoever leads
//   spit: how fast it flies when a stone knocks it out of you. lean: how hard a loose one pulls towards the nearest mouth. after: how many rivals are after it at once
export const ORB = { r: 5, held: r => ORB.r - .62 * r, need: 30, kind: [5, .5], mass: 12, rival: .93, kick: [1.45, 1.3], calm: [1.2, .8], slow: [.95, .92], heavy: [.82, .74], tire: 12, wind: 45, daze: 1, dizzy: .5, shut: 2, hungry: [.36, .14], starve: 17, behind: 12, spit: 26, gulp: [.7, 2.6], lean: 45, after: 3 };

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
// the campaign gives you these. They come after the seven above, and no bot ever wears one
export const EARNED = [
  { name: 'Harrow',  shell: '#8a7a63', hide: '#6d6a5e', glow: '#ffd79a', cloth: '#d8482b' },
  { name: 'Ring',    shell: '#e6dcc8', hide: '#b9a8d8', glow: '#9ff3ff', cloth: '#f4ead2' },
  { name: 'It',      shell: '#7d6650', hide: '#8d4438', glow: '#ffb347', cloth: '#d8482b' },
];
function norm(x, y, z) { const l = Math.hypot(x, y, z); return { x: x / l, y: y / l, z: z / l }; }
