# Sandwake

Third-person desert worm racing for the browser. Ride an armoured worm, eat salt to grow longer and
faster, and unseat rivals by making them crash into your flank.

**To play on your own:** open https://nottahdev.github.io/sandwake/, or download `docs/index.html` and double-click it.
No install, no server, works offline.

## Controls

| | Keyboard / mouse | Gamepad | Touch |
|---|---|---|---|
| Steer | Mouse, or A / D, or arrows | Left stick | Drag on the left |
| Surge (boost) | Left click, W or Shift | RT or A | Surge button |
| Use power | E, Space or right click | X or B | Tap the power icon |
| Look back | Q | LB or Y | |
| Zoom / pause | Wheel / Esc | | |

## Rules

- Salt makes you longer. Longer worms are faster but turn wider and are easier to hit.
- **Glancing contact is a bump.** You have three points of grip; each bump costs one, and the next bump after
  that throws you off. Grip comes back one point every 14 seconds.
- **Drive your face into the side of a worm and you are out instantly.** Nose to nose, the heavier worm wins;
  close weights both lose.
- Riding close alongside a rival without touching ("skimming") refills surge quickly. So does big air.
- Stone pillars and gate obelisks smash if you hit them. It costs a little speed and spills some salt.
- **Race**: two laps through ten gates, 12 worms. The next gate burns bright, with lights on the sand leading to it.
  **Open desert**: endless, longest worm leads.

### Relics

Pick up a stone relic for a random power. The further back you are, the bigger the powers you draw.

| Power | What it does |
|---|---|
| Gale / Triple Gale | One burst of speed, or three to use when you like |
| Ironhide | Bumps cost nothing; survives one crash or hit |
| Lodestone | Salt flies to you |
| Burrow | Dive under everyone; dodges anything |
| Thornglass | Leaves a thicket behind your tail |
| Sandpike | Hunts the rider just ahead of you. Jump it to dodge |
| Ringfall | Brings a shard of the planet's ring down on the leader, and only the leader |
| Quake | Staggers every other worm in the desert |

## Playing with friends

The hosted build adds **With friends** to the title screen: host a room, send the link, up to eight people, bots
fill the rest. The host's browser runs the match and friends connect straight to it (WebRTC); if a network blocks
that, traffic goes through the room server instead. If the host leaves, the match ends.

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
npm test         # contact rules, simulated network, and bots playing both modes
```

| Folder | What is in it |
|---|---|
| `src/sim` | The whole game, with no graphics or browser code. `config.js` has every tuning number. |
| `src/render` | Three.js/WebGL2 renderer: terrain, worms, riders, cloth, dust, cutscenes, post. |
| `src/ui`, `src/audio` | Input, HUD, menus, synthesised sound and music. |
| `src/net`, `server`, `api` | Multiplayer. |
| `tools` | Model sculptor (`sculpt.c`), texture baker, soak test. `npm run assets` rebuilds models (needs a C compiler). |
| `assets` | Baked models and textures. |

Add `?dev&q=high` to the dev URL for a `G` console handle and to skip automatic resolution scaling.

## How the netcode works

- `src/net/session.js`: the host runs the real `World` and sends state 15 times a second plus reliable events.
  Guests run the same movement code between updates, predict their own worm at once, and ease towards corrections.
- `src/net/wire.js`: packing and unpacking. `src/net/link.js`: WebRTC with relay fallback.
- `server/rooms.js` is the room server, `server/gate.js` the invite check; `api/room.js` and `middleware.js` run
  them on Vercel, `tools/serve.mjs` runs them anywhere.
- `npm test` includes a simulated bad network (up to 110 ms each way, 8% loss) and one check per contact rule.

## Credits

Everything here (creatures, riders, textures, sound, music, world) was made for this project.
Three.js (MIT). Fonts: Big Shoulders Stencil and Barlow Semi Condensed (SIL OFL).
