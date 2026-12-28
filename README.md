# Sandwake

Third-person desert worm racing for the browser. Ride an armoured worm, eat salt to grow longer and
faster, and unseat rivals by letting them crash into your flank.

**To play on your own:** download `docs/index.html` and double-click it. No install, no server, works offline.

**What is in it:** Race and Open desert, a campaign of ten short rides called *The coat*, three modes (Stragglers,
Runner-up and Gobstopper), two riders on one screen, and private rooms for up to eight friends in the hosted build.

## Controls

| | Keyboard / mouse | Gamepad | Touch |
|---|---|---|---|
| Steer | Mouse, or A / D, or arrows | Left stick | Drag on the left |
| Surge (boost) | Left click, W or Shift | RT or A | Surge button |
| Use power | E, Space or right click | X or B | Tap the power icon |
| Look back | Q | LB or Y | |
| Zoom / pause | Wheel / Esc | | |
| Start a campaign ride again | R | | |

**Two at one keyboard.** Top half: A and D steer, W surges, E uses the power, Q looks back. Bottom half: left and right
arrows steer, right Shift or up surges, Enter uses the power, down looks back. One gamepad goes to the bottom rider, two
go one each.

## Rules

- Salt makes you longer. Longer worms are faster but turn wider and are easier to hit.
- **A scrape is a bump.** It breaks one buckle, never more than one every two seconds, and only on the smaller worm. Two the
  same size: whoever leaned pays.
- **Your nose in somebody's side is a crash.** It breaks three. Nose to nose, the lighter one crashes; close weights both do.
- **Six buckles, then the warning, then the fall.** One grows back every 12 seconds.
- **Rivals are not as well strapped in as you.** They have three, and a crash throws them at once, so the way to unseat
  them is to let them drive into you.
- Riding close alongside a rival without touching ("skimming") refills surge quickly. So does big air.
- Stone pillars smash if you hit them. It costs speed and some length. A gate post only costs a moment's speed.
- **Race**: two laps through ten gates, 12 worms. The next gate burns bright, with lights on the sand leading to it.
  **Open desert**: endless, longest worm leads.

### Three more modes

- **Stragglers.** Twelve riders on the race course, no finish. Every time the leader takes a gate, whoever is last gets
  eaten. Gate one is free. Fall off and you get back on where you fell, which usually makes you last. Last one riding
  wins. About a minute and a half.
- **Runner-up.** Every twenty seconds the ring comes down on the longest worm. Everyone else banks the metres they are
  carrying. Eight strikes, the last one counts double, most banked wins. So you want to be second. Too long? Hit a stone,
  or ride into the storm. Just under three minutes.
- **Gobstopper.** A piece of the ring came down whole. It is too big to swallow and too good to put down. Six riders start
  in a circle round it. Bite it and it is in your mouth; to take it off somebody, hit it with your head. First to hold it
  for thirty seconds wins, and the seconds add up however often you lose it. About two minutes.
  - Nobody can be hurt. Ride your nose into somebody's side and you go up and over them. Nose to nose, you both bounce.
  - With your mouth full you are slower, more so the longer you have it, and your surge does not grow back. For the first
    second or so you are quick and nobody can touch it. If you lose it you are dizzy for a second.
  - Hit a stone with it in your mouth and you spit it out. The storm at the edge takes it off you and throws it back in.
  - Everybody is the same size and stays that way. Salt fills your surge. Relics only ever hold a Gale.
  - Whoever is losing gets hungrier, and a hungry worm rides harder. Rivals are a bit slower and clumsier with it than you.

### Relics

Pick up a stone relic for a random power. The further back you are, the bigger the powers you draw.

| Power | What it does |
|---|---|
| Gale / Triple Gale | One burst of speed, or three to use when you like |
| Ironhide | Bumps cost nothing; takes one crash or hit for you |
| Lodestone | Salt flies to you |
| Burrow | Dive under everyone; dodges anything |
| Thornglass | Leaves a thicket behind your tail |
| Sandpike | Hunts the rider just ahead of you. Jump it to dodge |
| Ringfall | Brings a shard of the planet's ring down on the leader, and only the leader |
| Quake | Staggers every other worm in the desert |

## Playing with friends

The hosted build adds **With friends** to the title screen: host a room, send the link, up to eight people, bots
fill the rest. Race, Open desert and Gobstopper can be played that way. The host's browser runs the match and friends
connect straight to it (WebRTC); if a network blocks that, traffic goes through the room server instead. If the host
leaves, the match ends.

**On Vercel.** Import this repo as a new project (`vercel.json` has the settings) and add one environment variable,
`INVITE_CODE`, set to any word you like. Without it nobody can get in. Share
`https://YOUR-SITE/?invite=YOUR-CODE`; the lobby's Copy invite link button adds the room for you.

**On your own machine.** `npm install && npm run build:online && npm start`, then open http://localhost:8080.
Friends need a way to reach that port (same Wi-Fi, or a tunnel).

## Working on it

```
npm install
npm run dev      # live-reloading dev server
npm run build    # writes dist/index.html, the single-file game (copy it over docs/index.html)
npm test         # contact rules, frame pacing, a simulated bad network, long matches, the three modes
```

| Folder | What is in it |
|---|---|
| `src/sim` | The whole game, with no graphics or browser code. `config.js` has every tuning number, `modes.js` the three new modes, `titan.js` how the big one moves. |
| `src/campaign` | The rides (`rides/01.js` to `11.js`), the script engine, the map, briefings and cards. A ride is a small file of data and hooks. Spoilers. |
| `src/render` | Three.js/WebGL2 renderer: terrain, worms, riders, cloth, dust, cutscenes, post. |
| `src/ui`, `src/audio` | Input, HUD, menus, synthesised sound and music. |
| `src/net`, `server`, `api` | Multiplayer. |
| `tools` | The tests, model sculptor (`sculpt.c`), texture baker. `npm run assets` rebuilds models (needs a C compiler). |
| `assets` | Baked models and textures. |

## How the netcode works

- `src/net/session.js`: the host runs the real `World` and sends state 15 times a second plus reliable events.
  Guests run the same movement code between updates, predict their own worm at once, and ease towards corrections.
- `src/net/wire.js`: packing and unpacking. `src/net/link.js`: WebRTC with relay fallback.
- `server/rooms.js` is the room server, `server/gate.js` the invite check; `api/room.js` and `middleware.js` run
  them on Vercel, `tools/serve.mjs` runs them anywhere.
- `npm test` includes a simulated bad network (up to 110 ms each way, 8% loss) and one staged crash per contact rule.

## Credits

Everything here (creatures, riders, textures, sound, music, world) was made for this project.
Three.js (MIT). Fonts: Big Shoulders Stencil and Barlow Semi Condensed (SIL OFL).
