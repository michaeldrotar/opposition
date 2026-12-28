# Opposition

A paddle duel with stamina, spin and one burst of speed, from the Parallax universe. The front page shows the pros’ best moments, how the shots work, a live match between any two bots and where the game could go. The demo is a match to 7 against one of seven bots, from newcomer to pro, or against somebody online.

## Run

```sh
npm install
npm run dev    # http://localhost:5292, and /play for the demo
npx convex dev # in a second terminal, to play online
```

`npm run build` writes the front page and the demo to `dist`. `npm start` previews that build at the local address above. [stay-put-games](https://github.com/michaeldrotar/stay-put-games#publishing) publishes `main` to [opposition.stayputgames.com](https://opposition.stayputgames.com), database included, every night.

The first time, `npx convex dev` offers to run a database on your own computer, without an account. It keeps the address in `.env.local`. Then two browser windows can play each other. The relays only work on the website. Without a database there are only bots.

The renderer, its effects and the sound, in [`src/gfx`](src/gfx), [`src/scenes`](src/scenes) and [`src/audio`](src/audio), are copies of [Parallax](https://github.com/michaeldrotar/parallax)’s.

To record the videos in [`public/media`](public/media) again, run `npm i --no-save playwright ffmpeg-static` and then `npm run media`. The front page plays `pros.mp4`. [`scripts/media.ts`](scripts/media.ts) picks the shots.

Records and settings are kept in the browser. Those from the game’s old address, michaeldrotar.com/opposition, arrive through [`src/moved.ts`](src/moved.ts).

## Controls

| | Mouse | Touch | Keyboard |
| --- | --- | --- | --- |
| Move | Move | Drag anywhere | Arrow keys or WASD |
| Burst | Click | Burst button, or tap with a second finger | Space |
| Pause | Button | Button | Esc or P |

Settings open from the gear in the menus and from the pause screen. They turn the sound on or off, pick another name for online play and list the controls. On a touch screen they also set the side of the Burst button, and whether the paddle keeps going to where the finger was when it lifts, which is the default, or stops.

`M` mutes. Arrow keys and Enter work the menus. Back, Esc and the browser's back button go back one screen.

Pausing an online match stops it for both players, and a countdown of three seconds comes before it goes on. It works the same in every online match:

- Each player has three pauses in a match.
- For the first 20 seconds only whoever paused can resume. After that, both can.
- After a minute the game asks both players whether they are still there, and ends the match a minute later. Either can ask for another minute, up to five in the whole match. A match that ends this way has no winner.

Five minutes after a match without a rematch, the connection closes.

## Playing online

Everybody gets a random name, such as Blue Hippopotamus.

**Play online** lists everybody who is waiting for a match. Pick one, or host a game: **Public** puts it on the list, and **Private** leaves it off. Either has a five-letter code to type in and a link to send, which opens straight on the invitation. Whoever waits can play a bot in the meantime, with a badge that shows they are still in line and leads back. When somebody joins, both players see who it is and count down five seconds to the match. Leaving frees the place.

The top of the screen shows the ping and whether the browsers reach each other directly, through a relay or via the server.

## Counting visits and play

[count.js](https://github.com/michaeldrotar/stay-put-games#count-visits-and-play) from stayputgames.com counts visits, play time, frame rate and errors without cookies, on the live site only. [`vercel.json`](vercel.json) passes `/ingest` on to PostHog, which keeps the counts. [`privacy/index.html`](privacy/index.html) tells players what is counted, so update it whenever that changes.

The game adds these events through [`src/core/report.ts`](src/core/report.ts). Each also says how many seconds had been `played` since the page opened. Never send a name, a save or anything typed.

| Event | When | Properties |
| --- | --- | --- |
| `match_started` | A match begins | `against` (`ai` or `player`), `rival` (the AI) or `way` (`host`, `private` or `join`) |
| `match_over` | Somebody wins | the same, `won`, `score`, `score_against`, `seconds`, `longest_rally`, `bursts`, and `shots_` with each kind of shot. A match that was left has no `match_over`. |
| `replay_watched` | A replay starts | the same as `match_started` |
| `player_searched` | Looking for somebody online | `way` |
| `online_ended` | An online game ends, unless this player left it | `reason`, `met` somebody, `unfinished` |
| `game_left` | Leaving, from count.js | adds the `screen` |

## Rules

- Where the ball meets the paddle sets the angle it leaves at. How the paddle was moving sets the shot:

| | Still | With the ball | Against the ball |
| --- | --- | --- | --- |
| Walking | Set, flies true | Curl, bends | Cut, slows down |
| In a burst, or just after | | Comet, a fast Curl | Stall, fast, then brakes past the middle |

- Walking uses stamina, and an empty paddle has to rest. A burst crosses the whole court without any, then takes a while to come back. A Set returns a little of both.
- The ring on your side marks where the ball looks as if it will land. It leaves spin out.
- Power-ups appear on the centre line and go to whoever last hit the ball. Quicken speeds up the next shots, Split adds a ball, and Charge refills stamina and burst.
- Rallies speed up as they grow. Every ball that gets past somebody is a point. With another still in play, the rally goes on.
- Chance decides the serve and the power-ups, never where a shot goes.

## How it is built

[`src/core/sim.ts`](src/core/sim.ts) holds the rules. It runs in fixed steps from a seed and both players' inputs, and the same inputs give the same match in every browser. A replay is that list of inputs. To keep it so, the rules use no clock, no `Math.random`, and none of the `Math` functions that browsers round differently.

[`src/core/bots.ts`](src/core/bots.ts) holds the bots. They play through the same inputs as a person, with the same speed, stamina and burst. A level sets how fast a bot reacts, how much spin it reads, how well it guesses and aims, and how it spends its burst. `npm run ladder` plays them against each other: each should win most games against the one before it. Run it after changing the rules or a level.

### Online

[`src/net/duel.ts`](src/net/duel.ts) holds the netcode. Both browsers play the same match from the same seed and send each other only inputs. Each goes on with a guess at the other's, and when the real ones arrive it goes back and plays from there again. Neither side has an advantage: whoever runs ahead slows down slightly. Points count once both players' inputs are known. A pause travels with the inputs, so both stop and go on at the same moment of the match, and a replay leaves it out. Each player is on the left, or at the bottom of a tall screen, in their own view.

[`src/net/link.ts`](src/net/link.ts) connects the two over WebRTC, with [`convex/games.ts`](convex/games.ts) to list the games and pass on the connection details. If the browsers can’t reach each other directly, they try a Cloudflare TURN relay, and then [`api/relay.ts`](api/relay.ts) over a WebSocket. That relay only works once both players are on the same server, so they reconnect until they are. `/api/ice` gives out the TURN credentials. [`vercel.json`](vercel.json) points it at [stay-put-games](https://github.com/michaeldrotar/stay-put-games#relay-passes), which holds the key.

[Convex](https://convex.dev) holds the open games, which disappear when the host leaves or has been silent for 50 seconds. It tells the browsers when something changes, so they never ask over and over: its free allowance is shared with [Margin of Error](https://github.com/michaeldrotar/margin-of-error). A match takes up to about 50 of the million calls a month. Vercel needs `CONVEX_DEPLOY_KEY` to update the database and `VITE_CONVEX_URL` for the relay, both for the production site only.

After changing the rules, people with the old version open can't play people with the new one until they reload. The game tells them so.

Add `?dev` to the demo's address for `op` in the console, which holds the match, its tape, the online session and the renderer.

## Copyright

© 2026 Michael Drotar. All rights reserved. You're welcome to read the code, but not to copy or reuse it. Third-party parts keep their own licenses, listed in [licenses.txt](public/licenses.txt).
