# Opposition

A paddle duel with stamina, spin and one burst of speed, from the Parallax universe. The front page shows the pros’ best moments, how the shots work, a live match between any two bots and where the game could go. The demo is a match to 7 against one of seven bots, from newcomer to pro, or against somebody online, by the standard rules, by the rule of the day or by your own. In Together, two players keep one rally going instead.

## Run

```sh
npm install
npm run dev    # http://localhost:5292, and /play for the demo
npx convex dev # in a second terminal, to play online
```

`npm run build` writes the front page and the demo to `dist`. `npm start` previews that build at the local address above. [stay-put-games](https://github.com/michaeldrotar/stay-put-games#publishing) publishes `main` to [opposition.stayputgames.com](https://opposition.stayputgames.com), database included, every night.

The first time, `npx convex dev` offers to run a database on your own computer, without an account. It keeps the address in `.env.local`, and then asks for `CLERK_JWT_ISSUER_DOMAIN`, which [Ranked matches](#ranked-matches) explains. Then two browser windows can play each other. The relays only work on the website. Without a database there are only bots.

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

## The daily rule

**Daily rule** plays by one of eight changes to the rules, the same for everybody, against a bot, with whoever else wants to play it or with a friend. They take turns in the order of [`src/core/daily.ts`](src/core/daily.ts), and the next one comes at midnight UTC.

| | |
| --- | --- |
| Twin wells | Two dark stars bend every shot. They are as far from one player as from the other, and elsewhere for every serve. |
| Long night | Only the ball gives light. There are no landing marks, and you always see a little of your own paddle. |
| Open sky | No walls. A ball that goes out at the top comes in at the bottom. |
| Meteor shower | Every seven seconds a small ball falls towards each player. Missing it costs nothing, but once somebody returns it, it counts like any other. First to 11. |
| Low gravity | Every ball falls towards the bottom, or to the right of a tall screen. |
| Heavy legs | Half the stamina, and bursts come back twice as fast. |
| Snowball | The ball grows with every hit, until it is a little wider than a paddle. |
| Moving net | The centre line drifts to one side and then the other, and power-ups go with it. A Well stays where it was taken. |

- The landing marks know the dark stars, the gravity and the missing walls. Spin and a Well still fool them.
- A match keeps its rule after midnight, and so does its rematch.
- These matches don’t count in the results against bots.

`/play?daily` opens the rule of the day. With `npm run dev`, `now` tries another day on either page, such as [`/play?daily&now=2026-12-31`](http://localhost:5292/play?daily&now=2026-12-31).

A daily rule is a custom game. To add one, give it a choice in [`src/core/custom.ts`](src/core/custom.ts), numbers in `termsOf`, and a line in `DAILY`. Whatever bends or wraps a flight belongs in the `sky` of a match, so that landing marks and bots know about it.

## Custom games

**Custom game** changes the rules, for a match against a bot or one hosted online, public or private. The match in the background plays by them. The browser keeps the last ones.

| | Choices, the standard one in bold |
| --- | --- |
| Points to win | 3, 5, **7**, 11, 15 |
| Time limit | **none**, 1, 2, 3 or 5 minutes |
| Ball speed | slow, **normal**, fast, very fast |
| Long rallies speed up | never, **normally**, quickly |
| Balls | **1**, 2, 3 |
| Spin | off, **normal**, wild |
| Ball size | **normal**, grows with every hit |
| Landing marks | **on**, off |
| Paddle speed | **normal**, fast, follows you: the paddle is always where the pointer is, and doesn't tire |
| Paddle size | small, **normal**, large |
| Stamina | **on**, half, off |
| Burst | off, **normal**, twice, quick refill |
| Dark stars | **none**, two |
| Gravity | **none**, low |
| Meteors | **none**, shower |
| Walls | **on**, off |
| Light | **normal**, only the ball |
| Centre line | **still**, drifts |
| Quicken, Split, Charge, Lantern, Well and Veil | **on** or off, each by itself |
| Power-ups appear | rarely, **normally**, often |

- When time is up, the rally in play decides. If that makes it even, the next point wins.
- The list of games, the invitation and the countdown show what a hosted game changes. A rematch keeps it.
- Custom matches don't count in the results against bots, and ranked matches are never custom.
- Without landing marks, or with light only from the ball, a Lantern still shows where the ball will land.
- Bots play by the same rules. They move a paddle that follows the hand no faster than a person would.

[`src/core/custom.ts`](src/core/custom.ts) lists the choices and turns them into text such as `points:3, stamina:off`, which holds only what differs from the standard game. That text travels with a hosted game and is what gets counted. `termsOf` in [`src/core/sim.ts`](src/core/sim.ts) says what each choice does.

## Together

**Play together** is for two players who keep one rally going. It ends when a ball gets past either of them, and the score is the number of hits. Nobody wins or loses.

- It starts gently, and is the same for everybody. The ball starts at 60% of its speed in a match, and every hit adds 4.5% of that, up to 125 hits. The paddles start more than twice as long, and shrink to their normal size over the first 50 hits.
- The only power-ups are Charge and Lantern, and both help both players. The others would make it harder for the partner.
- It can be hosted online, public or private. The list of games, the invitation and the countdown say that it is Together. Pauses and leaving work as in other online matches.
- The bot partner is always Alnitak, the best one. It plays Sets, as close to the other paddle as it can.
- The browser keeps the best rally with a bot and the best with a person. Together doesn't count in the results against bots.
- `/play?together` opens it.

Its rules are part of [`src/core/sim.ts`](src/core/sim.ts), behind the text `mode:together`, which travels with a hosted game like that of a custom one. [`src/play/together.ts`](src/play/together.ts) holds its screens. `npm run together` lets bots of every level play it, to see how long rallies last. Run it after changing its rules.

## Events

**Events** on the start screen shows what comes back every year and what it offers. While one is on, the start screen says so. Midnight is part of every match. The others change how the ball plays, so each is a game of its own, against a bot, with whoever else wants to play it or with a friend. Finishing one match of it, or at Midnight any match, earns its cosmetic for good, win or lose. Each can be turned on and off on the Events screen, and only the player who has it sees it.

| | When, by UTC date | What happens | Earns |
| --- | --- | --- | --- |
| Perseids | August 10 to 16 | Every five seconds a meteor crosses the whole court towards each player. Missing it costs nothing, but once somebody returns it, it counts like any other ball. First to 11. | Meteor ball |
| Eclipse | October 25 to 31 | The moon crosses the middle of the court and hides balls, their landing marks and power-ups. With a Lantern you see through it. | Corona paddle |
| First snow | December 19 to 26 | Snow lies on the whole court, and the ball leaves a track in it. Fresh tracks are fast, and drifts take up to 45% of a ball’s speed. | Aurora trail |
| Midnight | December 31 to January 6 | Every hit sets off a firework, bigger as the rally grows | Firework score burst |

- The landing marks know the snow. Bots don’t see behind the moon either.
- A match of an event still earns its cosmetic after the last day, and so does its rematch.
- Matches of an event don’t count in the results against bots.

[`src/core/calendar.ts`](src/core/calendar.ts) lists the events and cosmetics. [`src/core/twists.ts`](src/core/twists.ts) has the rules of the three that are a game of their own. Like a daily rule, each is a custom game, with a choice of its own that the Custom game screen doesn’t show. [`src/play/skies.ts`](src/play/skies.ts) draws the moon and the snow, [`src/play/fireworks.ts`](src/play/fireworks.ts) the fireworks and [`src/play/wear.ts`](src/play/wear.ts) the other cosmetics. With reduced motion, fireworks, flames and falling snow keep still.

The game server can’t load `calendar.ts` or `now.ts`, so whatever it needs to know about an event belongs in `twists.ts`.

To try one on another day, run `npm run dev` and open `/play?event=eclipse`, or `snow`, `perseids` or `midnight`. `?event=none` turns them off. Builds, such as the live site, ignore both.

## Daily challenge

**Daily challenge**, also at `/play?challenge`, is one match to 7 by the standard rules, the same for everybody that day. Days change at midnight UTC. The rival climbs from Proxima on Monday to Alnitak on Sunday, and the day also picks the seeds.

- Everybody gets the same serves and power-ups in the same order. `even` in the `Setup` of [`src/core/sim.ts`](src/core/sim.ts) gives the power-ups dice of their own, so that how somebody plays changes neither.
- The first match of a day is the scored try. Starting it uses it up. If it isn't played to the end, there is no score. After that the match can be played again without scoring.
- The score is the average of what the points are worth, up to 1000. A point won is worth 1000, less 50 for every return after the first, but at least 600. A point lost is worth 80 for every return, up to 400.
- The shared text has the challenge's number, the score, a square for every point and the link, but not who the rival is.
- The last scored try is kept in the browser. Challenge matches don't count in the results against bots.

[`src/core/challenge.ts`](src/core/challenge.ts) makes the match, the score and the text, and [`src/play/challenge.ts`](src/play/challenge.ts) keeps the try and draws the screens. With `npm run dev`, `/play?challenge&now=2027-01-03T23:59:50Z` starts the clock at another time, for the events too. It goes together with `event`. The built site ignores both.

## Ranked matches

**Play ranked** takes a [Stay Put Games account](https://github.com/michaeldrotar/stay-put-games#keep-saves-in-an-account), and asks guests to sign in or create one. It finds a match by itself, and every match counts for the [leaderboard](https://opposition.stayputgames.com/leaderboard). [`src/core/rank.ts`](src/core/rank.ts) holds the ratings, the ranks and the limits.

- For the first 30 seconds only somebody with a similar rating will do. After that the game says so and takes anybody else who is looking. Losing to a much better player costs very little: 2 points if they are 400 ahead, instead of 12 against an equal.
- The database picks the seed once both players are connected.
- Both browsers keep signing everything that both players have done. At the end, each sends the match with the other's signature on it, and [`convex/ranked.ts`](convex/ranked.ts) plays it again to see who won. So nobody can invent a result, change a move afterwards or hide a defeat.
- Whoever leaves loses. If the connection breaks and one player has nothing to say about it, that player loses. If both say that the other is gone, both lose. Both also lose if a pause runs out.
- Each player has their own step: how far one match can move their rating. It starts at 64 in every season, because little is known about them yet, and goes down to 24 over their first 10 matches. So the two players of a match can win and lose different amounts. Between equals each gets or loses half their step.
- The same two players can only change each other's rating three times a day.
- Ranks are real stars, from Proxima to Alnitak, with their colours. The bots have the same names, so a rank always says that it is one and has a pointed star, where a bot has a round dot.
- Players with a rank have a paddle in its colour, on both screens, and others in the colour of their name. [`src/play/paddles.ts`](src/play/paddles.ts) picks both colours. The player’s own paddle also has a white line behind it, and says “You” before each serve. The marks for where the ball will land are always blue in a ranked match, so that they never look like a Lantern’s.
- The leaderboard draws the best hundred as a sky, brightest at the top, above a table of the same players. [`src/site/sky.ts`](src/site/sky.ts) draws it. Past seasons are at `/leaderboard?season=2027-1`, with the year and the quarter.
- A season is a quarter of a year, and the first one runs until the end of March 2027. In a new one the leaderboard starts empty, everybody plays five placement matches again, and their rating starts halfway between the last one and 1000. The database keeps past seasons.
- This doesn't stop somebody from letting a program play for them, or from losing on purpose. The inputs of every ranked match are kept for 30 days, to look into it.

[`src/net/account.ts`](src/net/account.ts) loads the studio's sign-in, and [`convex/auth.config.ts`](convex/auth.config.ts) lets the database trust it. That needs `CLERK_JWT_ISSUER_DOMAIN`: `https://clerk.stayputgames.com` for the live database, and for a local one `npx convex env set CLERK_JWT_ISSUER_DOMAIN https://usable-bengal-4902.clerk.accounts.dev`. To sign in locally, also run the studio site and start the game with `VITE_ACCOUNT` set to its `/account` address.

When somebody deletes their account, Clerk calls `/clerk-events` at the database's `.convex.site` address, and [`convex/accounts.ts`](convex/accounts.ts) deletes everything kept with it. That needs a [Clerk webhook](https://dashboard.clerk.com/~/webhooks) for `user.deleted`, and its secret as `CLERK_WEBHOOK_SIGNING_SECRET` in the database.

Raise `RULES` in [`src/core/sim.ts`](src/core/sim.ts) whenever the same inputs would play out differently. Only players with the same rules meet.

## Counting visits and play

[count.js](https://github.com/michaeldrotar/stay-put-games#count-visits-and-play) from stayputgames.com counts visits, play time, frame rate and errors without cookies, on the live site only. [`vercel.json`](vercel.json) passes `/ingest` on to PostHog, which keeps the counts. [`privacy/index.html`](privacy/index.html) tells players what is counted, so update it whenever that changes.

The game adds these events through [`src/core/report.ts`](src/core/report.ts). Each also says how many seconds had been `played` since the page opened. Never send a name, a save or anything typed.

| Event | When | Properties |
| --- | --- | --- |
| `match_started` | A match begins | `against` (`ai` or `player`), `rival` (the AI) or `way` (`host`, `private`, `rank` or `join`), `rules` of a custom game, `mode`, whether it was the `scored` try for the daily challenge, and `rematch` if the last match was against the same rival by the same rules |
| `match_over` | Somebody wins | the same without `rematch`, `won`, `score`, `score_against`, `seconds`, `longest_rally`, `bursts`, and `shots_` with each kind of shot. A match that was left has no `match_over`. In Together it means that the rally is over: `longest_rally` is the result, and there is no `won`, `score` or `score_against`. |
| `replay_watched` | A replay starts | the same as `match_over` until `won` |
| `player_searched` | Looking for somebody online | `way`, `rules` of a custom game, and `mode` |
| `online_ended` | An online game ends, unless this player left it | `reason` (`account` if a ranked match was refused without one), `met` somebody, `unfinished`, `rules` of a custom game, and `mode` |
| `game_left` | Leaving, from count.js | adds the `screen`, and `mode` during a rally of Together |

`rules` says what a custom game changed, such as `points:3, stamina:off`, and the same game always has the same `rules`. `mode` is `daily` for a match of the daily rule and `event` for one of Perseids, Eclipse or First snow, which have `rules` too, `challenge` for the daily challenge, and `together` for Together, which always has the same rules and so doesn't send them. Standard and custom games have none, so a standard match has neither `mode` nor `rules`. An online match counts once for each of its two players. The [dashboard](https://us.posthog.com/project/61509/dashboard/2571635) shows which custom games are popular and which are played again.

## Rules

- Where the ball meets the paddle sets the angle it leaves at. How the paddle was moving sets the shot:

| | Still | With the ball | Against the ball |
| --- | --- | --- | --- |
| Walking | Set, flies true | Curl, bends | Cut, slows down |
| In a burst, or just after | | Comet, a fast Curl | Stall, fast, then brakes past the middle |

- Walking uses stamina, and an empty paddle has to rest. A burst crosses the whole court without any, then takes a while to come back. A Set returns a little of both.
- The ring on your side marks where the ball looks as if it will land. It leaves spin and gravity out.
- Power-ups appear on the centre line and go to whoever last hit the ball. Quicken speeds up the next shots, Split adds a ball, and Charge refills stamina and burst. Lantern turns the ring into where the ball really will land, for the next three returns. Well puts a dark star on the centre line that bends every ball, for ten seconds or until the next serve. Veil hides this ball and the next two shots from the rival once they are past the net, with their rings, unless the rival has a Lantern.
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

Add `?dev` to the demo's address for `op` in the console, which holds the match, its tape, the online session and the renderer. It works in local copies, and on the website [only for admins](https://github.com/michaeldrotar/stay-put-games#admin-pages).

## Copyright

© 2026 Michael Drotar. All rights reserved. You're welcome to read the code, but not to copy or reuse it. Third-party parts keep their own licenses, listed in [licenses.txt](public/licenses.txt).
