# Parallax Duel

A paddle duel with stamina, spin and one boost of speed, from the Parallax universe. The front page shows grandmasters playing with and without anomalies, a live match with every anomaly to switch on and off, how the shots work, a live match between any two bots, and the weekly challenge with those of the last three months. The demo is a match to 7 against one of seven bots, from newcomer to grandmaster, or against somebody online, by the standard rules, by those of the week or by your own.

## Run

```sh
npm install
npm run dev    # http://localhost:5292, and /play for the demo
npx convex dev # in a second terminal, to play online
```

`npm run build` writes the front page and the demo to `dist`. `npm start` previews that build at the local address above. [stay-put-games](https://github.com/michaeldrotar/stay-put-games#publishing) publishes `main` to [parallaxduel.stayputgames.com](https://parallaxduel.stayputgames.com), database included, every night.

The first time, `npx convex dev` offers to run a database on your own computer, without an account. It keeps the address in `.env.local`, and then asks for `CLERK_JWT_ISSUER_DOMAIN`, which [Ranked matches](#ranked-matches) explains. Then two browser windows can play each other. The relays only work on the website. Without a database there are only bots.

The renderer, its effects and the sound, in [`src/gfx`](src/gfx), [`src/scenes`](src/scenes) and [`src/audio`](src/audio), come from [Parallax Ascension](https://github.com/michaeldrotar/parallax-ascension), with only what this game needs.

To record the videos in [`public/media`](public/media) again, run `npm i --no-save playwright ffmpeg-static` and then `npm run media`. `demo.mp4` is the game’s main video. The front page, [Stay Put Games](https://www.stayputgames.com) and [michaeldrotar.com](https://www.michaeldrotar.com) all play the same copy of it, which [stay-put-games](https://github.com/michaeldrotar/stay-put-games#demo-videos) keeps on Cloudflare. The front page shows `chaos.jpg` where there is no WebGL 2. [`scripts/media.ts`](scripts/media.ts) picks the shots, and `npm run media -- find 6 6 "walls:off"` lists moments worth showing by any rules.

[What the game keeps](#what-the-game-keeps) says where records and settings are. The game used to be Opposition, at opposition.stayputgames.com and before that at michaeldrotar.com/opposition. [`vercel.json`](vercel.json) answers the pages of opposition.stayputgames.com with [`moved/index.html`](moved/index.html), which sends players on to the same page here with their saves in the link. Whoever has saves at both addresses gets them combined. For players who come straight to `/play` here, the page asks the old address for their saves in a hidden frame, on every visit until it has answered once. Somebody new waits for that for up to 2.5 seconds before their first game. If it takes longer or can’t be reached, the game opens without it, and adds the saves on a later visit. [`src/moved.ts`](src/moved.ts) has the rules for all this. The names under which browsers and the database keep things still begin with `opposition`, so that nobody loses anything.

## Controls

| | Mouse | Touch | Keyboard | Controller |
| --- | --- | --- | --- | --- |
| Move | Move | Drag anywhere | Arrow keys or WASD | Left stick or d-pad |
| Boost | Click | Boost button, or tap with a second finger | Space | Bottom button, or any shoulder button |
| Pause | Button | Button | Esc | Right middle button |
| Settings | Gear | Gear | Esc on the main menu | Left middle button, or the right one on the main menu |
| Details of a game’s rules | Details, at the top | Details, at the top | `I` | Top button |

What moves behind the menus and on the front page skips frames on a screen that shows 120 a second or more. **Limit frame rate in background**, a setting that is off by default, draws 30 frames a second while the page has no focus, in matches too. Everything else goes on at its full rate, so online matches play out the same.

Without focus the game is silent, except for the chime when a player has been found. **Play sound in background**, also off by default, keeps the sound on, on a hidden page too.

The gear for the settings is at the top right of every screen, and during a match the pause button is next to it. While the match is paused, it’s a play button that resumes. The pointer stays visible over the court, unless a controller is in use and the paddle follows the mouse.

Opening the settings during a match pauses it, and closing them leads to the pause menu. They turn the sound and earned rewards on or off, pick another name for online play and list the controls. With a mouse they also set whether the paddle follows it, which is the default. A click on the court boosts either way. On a touch screen they also set the side of the Boost button, and whether the paddle keeps going to where the finger was when it lifts, which is the default, or stops.

`M` mutes. Arrow keys or WASD and Enter work the menus, in the same way as the d-pad of a controller. Back, Esc and the browser's back button go back one screen.

### Controller

Any controller that the browser gives the [standard mapping](https://w3c.github.io/gamepad/#remapping) works, from the moment a button is pressed. [`src/play/pad.ts`](src/play/pad.ts) reads it and [`src/play/focus.ts`](src/play/focus.ts) moves the focus.

- In menus the left stick or d-pad moves the focus, the bottom button selects and the right one goes back. On Nintendo controllers it’s the other way round, as on their consoles. The right stick scrolls. The top button turns the details of a game’s rules on and off. The game shows the letters or shapes that are on the buttons of Xbox, PlayStation and Nintendo controllers, by the `id` that the browser gives. For any other controller it shows where a button is.
- Left and right go through everything on the screen in order, and up and down from row to row, with the lobby, sound, pause and settings buttons at the top. On a slider, left and right change it.
- The game goes by whatever was used last: controller, mouse, touch or keyboard. In a menu, the first press on a controller only shows where the focus is.
- The further the stick leans, the faster the paddle goes, up to the speed of a key. On an upright court left and right move it.
- If the controller in use disconnects during a match, the match pauses, unless the player has no pause left.
- Controllers that can vibrate do so lightly when the player hits the ball. The settings turn that off.
- The leaderboard and the front page scroll with a stick, and the button that goes back returns to the game if the player came from there. Selecting a text field opens the [on-screen keyboard](https://github.com/michaeldrotar/stay-put-games#readme) that all Stay Put Games share. Signing in takes a real keyboard, and the link to the account page is left out for controllers.

Pausing an online match stops it for both players, and a countdown of three seconds comes before it goes on. It works the same in every online match:

- Each player has three pauses in a match. The button says how many are left. With none left, it and the gear still open their screens, which say that the ball is still in play.
- When the player can’t pause for another reason, the button says why: the match hasn’t started or is over, or the other player has paused.
- For the first 20 seconds only whoever paused can resume. After that, both can.
- After a minute the game asks both players whether they are still there, and ends the match a minute later. Either can ask for another minute, up to five in the whole match. A match that ends this way has no winner.

Five minutes after a match without a rematch, the connection closes.

## Playing online

Everybody gets a random name, such as Blue Hippopotamus.

The start screen asks what to play, and the next one who to play with:

- **Versus** is the standard game: **Ranked**, **Unranked**, **Invite a friend** or **Against AI**.
- **Weekly challenge** plays by the rules of this week or a past one: **Find a player**, **Invite a friend** or **Against AI**.
- A **holiday** has a button of its own above these while it is on, in its colors, and the same three ways to play.
- **Custom** has **Create a game** at the top, which changes the rules, and then **Create lobby** opens one for them. The custom games that are open to anybody are listed below it. The player’s own custom lobby comes first, as **Your lobby**, also while only a friend can join it, and leads back there.

Everything but a match against an AI starts in a lobby. It names the kind of game and shows who is there and who is awaited:

- **Anybody can join** is a switch. It starts on, or off for **Invite a friend**, and can change at any time. The lobby, its link and its code stay the same.
- While it is on, the player meets whoever has waited longest for the same kind of game, or the next one to come. A custom game is also on the list.
- **Invite a friend** has a link, which opens straight on the invitation, and a five-letter code to type in under **Enter a code** on the start screen. Both work whatever the switch says.
- **Play an AI while you wait** picks a rival for a match by the same rules. The match is paused meanwhile, and **Back to the match** goes on with it.
- **Main menu** keeps the lobby open. The top of every screen says how the lobby stands: looking or waiting, for how long, who is here, connecting, the match starting or the search ended. It also leads back to the lobby. So does choosing the same kind of game again. Anything that would close the lobby asks first.
- **Leave lobby** closes it. A match against an AI that was paused for it stays.

A ranked match has the same lobby without the switch and the invitation. When somebody is found, both players see who it is and count down five seconds to the match.

The top of the screen shows the ping and whether the browsers reach each other directly, through a relay or via the server.

### Without a connection

Once a browser has opened `/play`, the game also starts without internet, from a copy that [`vite.config.ts`](vite.config.ts) adds with [Stubworks](https://github.com/michaeldrotar/stubworks#play-without-internet). The homepage and the leaderboard aren’t in it, and `/` opens the game then. No copy is made on plain `localhost`, so to try it, build the game, run `npx vite preview`, open `http://duel.localhost:4173/play` and stop the server.

The copy may be older than what the browser kept last, so [`src/core/saved.ts`](src/core/saved.ts) leaves alone whatever it doesn’t know in a save.

[`src/net/lobby.ts`](src/net/lobby.ts) tells whether the database can be reached. Without it, matches against AIs, the weeks that the browser has seen, custom rules and the settings all work, and everything is kept.

- What takes a connection stays in its place, says so and can’t be pressed. It works again by itself. [`src/play/cards.ts`](src/play/cards.ts) lists which buttons that is.
- A lobby that loses its connection says so, and goes on with the same link and code once it’s back. Nothing else begins by itself then.
- **Create a game** also leads to a match against an AI.
- The start screen says it in place of the links that would leave the game.
- An invitation says it, can be tried again and opens by itself.
- Whoever was signed in still is. Their results are kept for their account and sent once it can be reached.

## Weekly challenge

**Weekly challenge**, also at `/play?weekly`, plays by one set of rules, the same for everybody. A week begins on Sunday at 0:00 UTC.

The database picks the challenge when the week begins and records it: when it began, and a copy of its name, texts and rules. Only [an admin](#edit-a-week) changes it after that, so challenges, anomalies and power-ups can come and go in the code at any time. [`convex/crons.ts`](convex/crons.ts) starts that on time, and the first browser that finds a week missing does it too. That also fills in any of the 12 weeks before this one, the oldest first, so all of them are there from the first visit. Two at once still give one challenge for a week. Nobody sees a week before it begins.

The challenge is any of these 24, mostly of one or two [anomalies](#custom-games), but none from the 12 weeks before or after and, if possible, none that shares an anomaly with the week right before or after:

| | | What it changes |
| --- | --- | --- |
| Binary stars | Every shot has to find its way past two dark stars. | `stars:twin` |
| Moonwalk | Everything arcs, and two boosts let you leap after it. | `boosts:2, gravity:low` |
| Supernova | Every hit makes the ball faster. Two boosts help you keep up. | `rally:fast, boosts:2` |
| Shooting stars | Small balls rain through the dark. | `points:15, light:ball, meteors:on` |
| Force field | A shield behind you stops one ball per point. | `shields:on` |
| Wormhole | Wild curls leave on one side and come back on the other. | `spin:wild, walls:off` |
| Tidal drift | Power-ups everywhere, and the centre line carries them away. | `points:9, powerups:double, net:drifts` |
| Nebula | Drifting clouds slow down any ball inside them. | `zones:slow` |
| Black hole | Two dark stars, and no light but the ball. | `stars:twin, light:ball` |
| Great red spot | A storm wanders over the court and throws the ball off its path. | `twister:on` |
| Moonfall | Small balls arc down on you. | `points:15, meteors:on, gravity:low` |
| White dwarf | Tiny paddles, with three boosts in store. | `size:60, boosts:3` |
| Red giant | Huge paddles, for a ball fast enough to need them. | `points:9, ball:165, size:160` |
| Three bodies | Dark stars, low gravity and wild spin all pull at the ball. | `spin:wild, stars:twin, gravity:low` |
| Deep space | No walls, and no light but the ball. | `light:ball, walls:off` |
| Asteroid belt | Small balls rain in, and a shield stops one ball per point. | `points:15, meteors:on, shields:on` |
| Escape velocity | The ball arcs, until it flies too fast to fall. | `rally:fast, gravity:low` |
| Big bang | Anything can happen: another anomaly for every point. | `chaos:on` |
| Rogue planet | The centre line won’t stay put, and the ball won’t slow down. | `rally:fast, net:drifts` |
| Gas giant | Slow clouds, a storm, and a pull that tires you twice as fast. | `points:9, stamina:half, zones:slow, twister:on` |
| Light speed | The fastest ball there is, and paddles to match. | `ball:200, paddle:200` |
| Dark matter | Something in the dark slows the ball down. | `light:ball, zones:slow` |
| Free fall | No floor. What drops out at the bottom comes in at the top. | `walls:off, gravity:low` |
| Solar storm | Meteors, a whirl and wild spin, all at once. | `points:15, spin:wild, meteors:on, twister:on` |

- The landing marks know the dark stars, the gravity, the missing walls and whatever drifts over the court. Spin and a Well still fool them.
- In the dark, bots know where the other paddle is only while light falls on it.
- A match keeps its rules when the week ends.
- These matches don’t count in the results against bots.

### Past weeks

The 12 weeks before this one can still be played, against anybody, a friend or an AI. The weekly screen lists them below this week, those where somebody waits for an opponent first. `/play?weekly=2027-01-04` opens the week that began on that day. The game server only opens a weekly match of this week or one of these, by the rules that it has recorded.

When a part of a week’s rules is gone from [`src/core/custom.ts`](src/core/custom.ts), the week is shown and played without it. If nothing is left, that is the standard game. A choice that stays but comes to mean something else should get another name in the text, so that past weeks don’t change with it.

The browser keeps the weeks it has seen. Without a connection, they can be played against AIs.

### Change the challenges

[`src/core/weekly.ts`](src/core/weekly.ts) has the challenges and how one is picked, and [`convex/weeks.ts`](convex/weeks.ts) records it. [`src/net/weeks.ts`](src/net/weeks.ts) tells the pages which weeks there are, and [`src/play/weekly.ts`](src/play/weekly.ts) draws the screens.

Every challenge is a custom game. To add one, give it a line in `CHALLENGES`, with the text that a custom game by the same rules has. Something new first needs a choice in `custom.ts` and numbers in `termsOf`. Whatever bends or wraps a flight belongs in the `sky` of a match, so that landing marks and bots know about it. Nothing here may use `import.meta`, because the game server reads it too.

### Edit a week

[`/admin/weeks`](https://parallaxduel.stayputgames.com/admin/weeks), which [`/admin`](https://parallaxduel.stayputgames.com/admin) links to, changes the name, the texts and the rules of this week or a past one. It can start from any of the challenges above. The rules are set with the form that **Create a game** has, from [`src/play/rules.ts`](src/play/rules.ts), and two bots play by them beside it. [`src/admin/weeks.ts`](src/admin/weeks.ts) makes the page.

Open pages show the change within a second. Whoever waits for a player then waits by the new rules. A match that has begun goes on by the old ones, and so does its rematch.

`weeks:edit` in [`convex/weeks.ts`](convex/weeks.ts) only takes this from [admins](https://github.com/michaeldrotar/stay-put-games#admin-pages), whose pass has `admin` among its `roles`. A database on your own computer takes it from anybody: Convex tells every database its own address in `CONVEX_CLOUD_URL`, and there that is `http://127.0.0.1`. Nobody can set that variable, so it can’t happen to one on the internet.

### On the front page

Tiles show this week and the past ones, the newest first. They scroll sideways, by swiping, with the two buttons or with the arrow keys. This week is twice as wide and twice as high as the others, which are in two rows, read column by column.

The week that somebody points at, focuses or taps shows two bots playing by its rules behind its text. [`src/site/weeks.ts`](src/site/weeks.ts) makes the tiles. [`src/site/live.ts`](src/site/live.ts) draws the match with the game’s own [`src/play/court.ts`](src/play/court.ts). It loads when the first week is picked. With reduced motion it is a still picture, and without WebGL 2 there is only the text.

## Holidays

Eight holidays come back every year, each with a match by its own rules. Finishing one, against anybody and win or lose, earns its reward for good. It can be turned on and off in the settings, and only the player who has it sees it.

| | Holiday | What happens | Earns |
| --- | --- | --- | --- |
| Perseids | `perseids` | Every five seconds a meteor crosses the whole court towards each player. Missing it costs nothing, but once somebody returns it, it counts like any other ball. First to 11. | Meteor ball |
| Eclipse | `halloween` | The moon hides the middle of the court for ten seconds at a time. Then it slides off for seven, and is all gone for only one of them. Nothing shows behind it: no ball, trail, landing mark or power-up. Only a power-up that somebody gets there flashes through. A Lantern shows its holder the balls behind the moon and their true paths. | Corona paddle |
| Harvest | `thanksgiving` | Every hit of a rally ripens fruit on vines, and a ball takes along up to four that it flies through once they are ripe. Each makes the point worth one more, for whoever wins it. First to 15. | Autumn gust |
| First snow | `christmas` | Snow lies on the whole court, and the ball clears a track in it. The snow sticks to the ball, which gets up to five times as big and up to 40% slower. A boost knocks it all off. In a fresh track there is hardly any to gather. | Aurora trail |
| Double star | `valentines` | Two balls circle each other as they fly, and a paddle that meets both sends them back together. A boost parts them: one races ahead and the other follows. If the paddle meets only one, that one plays on alone. Each ball counts one point. First to 9, without Split. | Rose touch |
| Moonbow | `st-patricks` | A rainbow stands over the court. A ball that flies into one end rides along it and leaves at the other. The near end makes a shot faster, and the far end sends it back to whoever hit it. | Rainbow bounce |
| Midnight | `new-year` | Only the ball gives light, as in Long night, until a hit sets off a firework. That lights the court around it for almost two seconds, and more of it as the rally grows. | Firework score burst |
| Starlings | `easter` | Every ball bounces off the four eggs on the court. The second hit opens one, and the starling in it makes the paddle of whoever hit the ball 20% longer until the next serve, with up to three on one paddle. A long rally gets new eggs. | Starling companion |

- When a holiday begins and ends is in the [schedule](https://github.com/michaeldrotar/stay-put-games#holidays) that all Stay Put Games share. Two can be on at once, and the one that started last comes first. Holidays are only for players who are online: there is none until the schedule has answered on this visit, whatever the browser remembers. After that it stays until the page is closed, also when the connection is lost, so no match changes its look. Without an answer the game asks again, after longer and longer waits and as soon as the browser is online. A holiday that comes that late is on the start screen the next time that it opens.
- `/play?holiday=halloween` opens the holiday’s screen while it is on, and the start screen otherwise.
- The game server opens a holiday’s match only by exactly the rules of a holiday, whether one is on or not. A match that began while its holiday was on can be finished after it, and still earns the reward. With `?on=`, only local copies earn one.
- The landing marks know the dark stars, the gravity, the missing walls, the snow, the eggs and whatever drifts over the court. Spin and a Well still fool them.
- A snowball is as big as it looks for paddles, walls and power-ups. The better a bot aims, the more it saves its boost for a big one.
- An egg can send a ball back to whoever hit it, and missing it then costs the point as usual. The better bots know that at once, the others when it comes back.
- The colour that a ball rides on says how it leaves the rainbow: red goes up, violet goes down. Until it rides, the landing marks show it straight on, and the better bots know. Its two ends go up and down on opposite sides of the court, a serve never rides, and a shot rides only once.
- The moon of Eclipse goes by the ticks of the match, whatever happens in it, so it is the same for both players and in a replay. A serve waits in front of it, with dots along its way as far as the edge of the sun, and dips behind it as it flies off.
- Bots don’t see behind the moon either without a Lantern. In the dark they know where the other paddle is only while light falls on it.
- The two of Double star line up side by side on their way to a paddle, so that both get there at once. Each has a landing mark, and together these show how much of the paddle they take up.
- A firework depends only on the hit, so both players of an online match get the same light. It fades slowly enough that the court doesn’t flicker.
- Two fruits begin to grow at the serve and with every other hit, as far from one player as from the other, up to four at once. They are ripe two hits later. The ball keeps its fruit through every hit, boost and shield. A second ball from a Split carries none, and a Veil hides fruit only where it hides the ball.
- The better a bot aims, the more it goes for fruit, unless the point would win the match anyway.
- These matches don’t count in the results against bots.

### On the homepage

While a holiday is on, it takes the whole first screen, with its own scene and a button straight into its match. If two are on, that is the one that started last, and a link leads to the other.

The usual first screen never shows before it. The first screen stays empty until the schedule has answered, for up to 2.5 seconds after the page was opened, and a script in [`index.html`](index.html) sees to that before anything is painted. If it takes longer, the usual one shows. Nobody waits without a connection, or if no holiday is on by what the browser remembers of the schedule. The start screen of the game waits in the same way.

Harvest has its play icon in the sky, because its words reach down to the end, and First snow in the middle of its court.

### Look at a holiday early

[`/admin/holidays`](https://parallaxduel.stayputgames.com/admin/holidays), which [`/admin`](https://parallaxduel.stayputgames.com/admin) links to, shows admins each holiday with its next dates and its homepage playing, and two at once. From there they can open the homepage, the game modes and a match. [`src/admin/holidays.ts`](src/admin/holidays.ts) makes the page.

Its links use `?on=`. `?on=2027-10-31` shows [the homepage](http://localhost:5292/?on=2027-10-31) and [the game](http://localhost:5292/play?on=2027-10-31) as at noon UTC on that day. `&also=christmas` has another holiday on too, by starting the next one early. `&dev` keeps an admin’s visits and matches out of the counts. Links between the two pages keep all three. This works for admins and on local copies. Two players who both open a holiday this way meet online like on the day. `VITE_ACCOUNT=http://localhost:5311/account` takes the schedule from a studio site at that address.

### Add a holiday

Give it an entry in `HOLIDAYS` in [`src/core/holidays.ts`](src/core/holidays.ts), with its `id` in the schedule. Its rules are those of a custom game, and [`src/core/twists.ts`](src/core/twists.ts) has what only holidays bring. That is enough for the button, the lobby and online play. Its reward goes into `COSMETICS`, and its first screen needs words and a scene.

[`src/art.ts`](src/art.ts) has the pictures for the button and the rewards. [`src/site/holiday.ts`](src/site/holiday.ts) has the words of each first screen and [`src/site/holiday.css`](src/site/holiday.css) what their layouts share. Each scene has a file in [`src/site/scenes`](src/site/scenes), some with a layout beside it, and draws with [`pen.ts`](src/site/scenes/pen.ts). [`src/site/scenes.ts`](src/site/scenes.ts) plays them. The pictures of some holidays are in [`src/art`](src/art) and [`src/art-valentines.ts`](src/art-valentines.ts), and what only their matches have is in [`src/core`](src/core): the two balls of Double star in [`pair.ts`](src/core/pair.ts), the fruit of Harvest in [`harvest.ts`](src/core/harvest.ts), the eggs of Starlings in [`eggs.ts`](src/core/eggs.ts), the rainbow in [`moonbow.ts`](src/core/moonbow.ts) and what snow does to a ball in [`snowball.ts`](src/core/snowball.ts). [`src/net/holidays.ts`](src/net/holidays.ts) loads the schedule. [`src/play/holidays.ts`](src/play/holidays.ts) draws the game’s screens, [`src/play/skies.ts`](src/play/skies.ts) the moon and the snow, [`src/play/snowball.ts`](src/play/snowball.ts) the snowball, [`src/play/harvest.ts`](src/play/harvest.ts) the fruit and the leaves of Autumn gust, [`src/play/starlings.ts`](src/play/starlings.ts) the eggs and the birds, [`src/play/moonbow.ts`](src/play/moonbow.ts) the rainbow and its reward, [`src/play/fireworks.ts`](src/play/fireworks.ts) the fireworks, [`src/play/valentines.ts`](src/play/valentines.ts) the two of Double star with their reward, and [`src/play/wear.ts`](src/play/wear.ts) the other rewards. With reduced motion, fireworks, flames, falling snow and leaves keep still.

## Custom games

**Create a game** under **Custom** changes the rules for a lobby. The match in the background plays by them. The screen has two parts: **Game rules**, from the points to the power-ups, and **Anomalies**.

The game rules are a slider for the points and a row of buttons for each of the others. The default is marked, and a changed setting has a bar beside its name. Anomalies have their default beside the heading, which is also the way back to it:

| | In the text | Choices, the default in bold |
| --- | --- | --- |
| Points to win | `points` | `3` to `15`, **7** |
| Ball speed | `ball` | `60`, `80`, **100**, `135`, `165` or `200`% |
| Paddle speed | `paddle` | `70`, **100** or `200`%. At `200`, a rested paddle gets to every ball of the usual speed. |
| Paddle size | `size` | `60`, `80`, **100**, `130` or `160`% |
| Stamina | `stamina` | `half`, **normal**, `double`, or `off`: paddles never tire |
| Boosts | `boosts` | `0`, **1**, `2` or `3` in store |
| Power-ups | `powerups` | `off`, `half`, **normal** or `double`: half or twice as many as usual |

Anomalies can be switched on in any mix:

| | In the text | |
| --- | --- | --- |
| Twin wells | `stars:twin` | Two dark stars bend every shot. |
| Long night | `light:ball` | Only the ball gives light. A Lantern still shows where it will land. |
| Open sky | `walls:off` | A ball that goes out at the top comes in at the bottom. |
| Meteor shower | `meteors:on` | Small balls rain in. Missing one costs nothing. |
| Low gravity | `gravity:low` | Every ball falls to one side. |
| Moving net | `net:drifts` | The centre line drifts, and power-ups go with it. Without power-ups it can’t be switched on. |
| Wild spin | `spin:wild` | Every shot bends twice as much. |
| Runaway | `rally:fast` | Every hit makes the ball 6% faster than it was at the serve, up to 120%, instead of 1.5% and 45%. |
| Shields | `shields:on` | A shield behind each paddle stops the first ball that gets past, and sends it back. Both are there again for the next point. |
| Slow zones | `zones:slow` | Two patches circle the middle on opposite sides, and take 62% of the speed of a ball inside them. |
| Twister | `twister:on` | A whirl wanders over the court and takes along any ball that touches it, the way it turns. |
| Chaos | `chaos:on` | Another anomaly for every point, announced before the serve. It leaves out those that are on already, and never picks the same twice in a row. |

Above the form are settings to use again. Pressing one fills in the form. Nothing shows until there are any:

- **Recent** has the last 10 that the player opened a lobby for or played, the newest first and each once. The weekly challenge isn’t among them.
- **Favorites** are those with a star: as many as the player likes, or up to 200 with an account. They don’t count towards the 10.
- A star counts at once, but everything stays in its place until the player leaves the screen. Pressing it again undoes it. A setting that loses its star becomes the newest recent one.
- [`src/play/shelf.ts`](src/play/shelf.ts) looks after both lists, and leaves out what no longer exists.

The form keeps the last settings for as long as the session of the browser, also when the page is loaded again. They are gone once its player signs out, on whatever page that happens. **Reset all** brings back the standard rules.

**Filter** above the open games leaves only those that have everything the player picks, defaults included. It has the same two parts as the form, and favorites to pick as a whole. Its button says how many games that leaves, keeps up with them, and goes back to the list, which shows what it is filtered by. If no game matches, **Set up a game like this** opens the form with what was picked. Without open games there is nothing to filter. The player’s own lobby neither counts nor goes by the filter. [`src/play/filter.ts`](src/play/filter.ts) does that.

`/play?custom=` with the text of some rules opens the screen with them filled in, such as [`/play?custom=stars%3Atwin%2C%20light%3Aball`](http://localhost:5292/play?custom=stars%3Atwin%2C%20light%3Aball). They join the recent settings once the player creates the lobby or plays. A custom game can’t have the `event` of a holiday: the page and the game server both leave it out. It never counts as the weekly challenge or a holiday’s match and never earns a reward, whatever its rules.

**Absolute chaos** on the front page shows two bots playing with every anomaly but Chaos, which only picks from the others. Visitors switch them on and off in the middle of a point, and **Play this** opens the rules at `/play?custom=…`. [`src/site/chaos.ts`](src/site/chaos.ts) has the switches. The match is the one that also plays behind the weeks, from [`src/site/live.ts`](src/site/live.ts), so there is never more than one. While it is paused, it still follows the switches.

The moving pictures on the front page are the video or the scene of a holiday, this match, the shots and the match between two bots. Each is a button all over that pauses and plays it. As on a video, an icon in the middle shows which of the two a press did, then shrinks and fades out, and a play icon stays for as long as the picture is paused. A picture stops while it is out of sight, and one that somebody has paused stays paused. With reduced motion, or if the browser refuses to play the video, they start paused. On a holiday it is where no words are, such as in the middle of the new year’s number, in the hole in the egg or under the rainbow. [`src/site/moving.ts`](src/site/moving.ts) does this.

- Using a boost leaves the others in store. They come back one after the other, 11 seconds each. The ring behind the paddle and on the Boost button has a part for each.
- The speed of a paddle is the same for a mouse, a finger, keys and a controller. A faster one gets further before it tires. With keys or a d-pad, a fast paddle takes a quarter of a second to reach its speed, so that a tap moves it only a little.
- Wherever a game’s rules show, on the custom and the weekly screens and on the front page, they are icons on two rows: the game rules in the order of the form, and then the anomalies. A row without any is left out. Green arrows and numbers are more than usual, yellow ones less, and a red cross is none. Anomalies are violet, and one icon stands for all of them together. A row that is too long ends with how many more there are. The details list each icon with its name and, unless that says enough, what it does. Screen readers get those whether or not the details show. [`src/play/tags.ts`](src/play/tags.ts) draws both.
- Only the game has the details. Details at the top of its screen turns the details on and off for every screen, until the page is closed. While they are on, the selected card shows them in place of its icons, and never more than one does. On a screen about a single game, that game shows them until a card is selected. With keys or a controller, the card that has the focus is selected. With a mouse or a finger, pressing a card selects it, and its Join or Play button is what joins or opens it. While the details are off, pressing the card does that too. The selected card stays where it is on the screen, as far as the list can scroll. Beside Details are the keys or buttons for the menus, if the player uses those and there is room. [`src/play/details.ts`](src/play/details.ts) does that.
- A rematch keeps the rules.
- Custom matches don't count in the results against bots, and ranked matches are never custom.
- Bots play by the same rules.

[`src/core/custom.ts`](src/core/custom.ts) lists the choices with their names, texts and icons and turns them into text such as `points:9, ball:135, stars:twin`, which holds only what differs from the standard game. Anything else in it counts as standard. That text travels with a hosted game and is what gets counted. `termsOf` in [`src/core/sim.ts`](src/core/sim.ts) says what each choice does.

[`src/core/powerups.ts`](src/core/powerups.ts) lists the power-ups with their names, texts, colours and icons, for the court and the front page. [`src/core/anomalies.ts`](src/core/anomalies.ts) does the same for the anomalies. A new one needs a line there, a choice in `custom.ts` and what that does in `termsOf`. Chaos then picks it too. Whatever drifts over the court goes by the time since the serve, so that landing marks and bots know where it will be. [`src/play/hazards.ts`](src/play/hazards.ts) draws slow zones, the twister, shields and the flames of Runaway. [`src/play/rules.ts`](src/play/rules.ts) draws the screen.

## Ranked matches

**Ranked** takes a [Stay Put Games account](https://github.com/michaeldrotar/stay-put-games#keep-saves-in-an-account), and asks guests to sign in or create one. It finds a match by itself, and every match counts for the [leaderboard](https://parallaxduel.stayputgames.com/leaderboard). [`src/core/rank.ts`](src/core/rank.ts) holds the ratings, the ranks and the limits.

- For the first 30 seconds only somebody with a similar rating will do. After that the game says so and takes anybody else who is looking. Losing to a much better player costs very little: 2 points if they are 400 ahead, instead of 12 against an equal.
- The database picks the seed once both players are connected.
- Both browsers keep signing everything that both players have done. At the end, each sends the match with the other's signature on it, and [`convex/ranked.ts`](convex/ranked.ts) plays it again to see who won. So nobody can invent a result, change a move afterwards or hide a defeat.
- The match starts once both browsers have its seed. Each signs it at that moment, and nobody plays on without the other's signature. If it hasn't started for both after 15 seconds, or somebody leaves before that, it counts for neither. Whoever claims that it never started is refuted by their own signature, which the other player's browser sends in.
- After that, whoever leaves loses. If the connection breaks and one player has nothing to say about it, that player loses. If both say that the other is gone, both lose. Both also lose if a pause runs out.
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

## What the game keeps

A player’s name, favorites, recent custom games, the lessons they have seen, the AI they picked last, their results against AIs, their rewards and their settings stay in the browser. With a [Stay Put Games account](https://github.com/michaeldrotar/stay-put-games#keep-saves-in-an-account), the game’s own database keeps them too, all but the settings.

[`src/play/keeper.ts`](src/play/keeper.ts) is the browser’s side and [`convex/saves.ts`](convex/saves.ts) the database’s:

- Everything is in the browser at once, so playing never waits, with or without a connection.
- One call sends what is new and gets back how everything stands. There is one when the page opens or comes back after 10 minutes, one 30 seconds after the last change, such as the result of a match, and one when the page goes out of sight with something left to send. Whatever fails is tried again after 5 seconds, then after longer and longer waits of up to 5 minutes, and as soon as the browser is online or the page is back. So is telling the database who is signed in, in [`src/net/account.ts`](src/net/account.ts).
- The top of the settings says where a player’s progress is saved: in their account, in the browser only, or not in their account yet.
- While somebody’s progress can’t get to their account, whatever the reason, the start screen says so, and that it’s safe on the device and goes there by itself.
- A device sends only what was changed on it, so two devices never undo each other’s changes. For the same thing, such as the name, the last one that arrives counts. Whatever got no answer is sent again under the same ID, and the database takes it once.
- Signing in adds what somebody had as a guest to their account: favorites, recent games, lessons, results and rewards. An account that has a name and an AI already keeps them. The browser lets go of the guest’s save only once it has kept the account’s, or the database has it.
- [`src/play/device.ts`](src/play/device.ts) keeps the settings, which are for one device alone, whoever plays on it. The database still takes some of them from versions of the game that sent them, and gives them back to those, but nothing else uses them.
- Signing out clears the rest from the browser. Whatever couldn’t be sent stays there, unseen, until the same player signs in again.

The database takes the browser’s word for all of this, and only leaves out what makes no sense. A value of the wrong kind, in the browser or in what it sends, never keeps the rest from being saved. Only [ranked matches](#ranked-matches) are checked.

### Go back to an earlier version

The database keeps the last 10 versions of what each player had, and 3 more that are at least a day apart. They go when the account is deleted. To list them with a player’s Clerk ID, and to restore one:

```sh
npx convex run saves:earlier '{"user":"user_…"}'
npx convex run saves:restore '{"copy":"…"}'
```

That is for a database on your own computer. `--prod` makes it the live one. What a restored version replaces is kept as an earlier one. Open pages show it once they next ask the database, and add what they haven’t sent so far.

## Counting visits and play

[count.js](https://github.com/michaeldrotar/stay-put-games#count-visits-and-play) from stayputgames.com counts visits, play time, frame rate and errors without cookies, on the live site only. [`vercel.json`](vercel.json) passes `/ingest` on to PostHog, which keeps the counts. [`privacy/index.html`](privacy/index.html) tells players what is counted, so update it whenever that changes.

The game adds these events through [`src/core/report.ts`](src/core/report.ts). Each also says how many seconds had been `played` since the page opened. Never send a name, a save or anything typed.

| Event | When | Properties |
| --- | --- | --- |
| `match_started` | A match begins | `against` (`ai` or `player`), `rival` (the AI) or `way` (`host` from a lobby that anybody could join by then, `private` from one that only a friend could, `rank`, or `join` for a game that was picked or a friend’s), `rules` of a custom game, `mode`, `holiday`, `past`, `searching` if it is against an AI and began while waiting for a player, who would cut it short, and `rematch` if the last match was against the same rival by the same rules |
| `match_over` | Somebody wins | the same without `rematch`, `won`, `score`, `score_against`, `seconds`, `longest_rally`, `bursts`, and `shots_` with each kind of shot. A match that was left has no `match_over`. |
| `replay_watched` | A replay starts | the same as `match_over` until `won` |
| `player_searched` | Opening a lobby or joining one | `way` as the lobby was opened, `rules` of a custom game, `mode`, `holiday` and `past` |
| `online_ended` | An online game ends, unless this player left it | `reason` (`account` if a ranked match was refused without one), `met` somebody, `unfinished`, `rules` of a custom game, `mode`, `holiday` and `past` |
| `game_left` | Leaving, from count.js | adds the `screen` |

`rules` says what a custom game changed, such as `points:3, stamina:off`, and the same game always has the same `rules`. `mode` is `weekly` for a match of a weekly challenge and `holiday` for a holiday’s, whose rules are in `rules` too. `past` is added if that week was over when the match began or the lobby opened, and `holiday` says which one it was, such as `halloween`. Standard and custom games have none, so a standard match has neither `mode` nor `rules`. An online match counts once for each of its two players. The [dashboard](https://us.posthog.com/project/61509/dashboard/2571635) shows which custom games are popular and which are played again.

## Rules

- Where the ball meets the paddle sets the angle it leaves at. How the paddle was moving sets the shot:

| | Still | With the ball | Against the ball |
| --- | --- | --- | --- |
| Walking | Set, flies true | Curl, bends | Cut, slows down |
| In a boost, or just after | | Comet, a fast Curl | Stall, fast, then brakes past the middle |

- Walking uses stamina, and an empty paddle has to rest. A boost crosses the whole court without any, then takes a while to come back. A Set returns a little of both.
- The ring on your side marks where the ball looks as if it will land. It leaves spin and gravity out.
- Power-ups appear on the centre line and go to whoever last hit the ball. Quicken speeds up the next shots, Split adds a ball, and Charge refills stamina and boost. Lantern turns the ring into where the ball really will land, for the next three returns. Well puts a dark star on the centre line that bends every ball, for ten seconds or until the next serve. Veil hides this ball and the next two shots from the rival once they are past the net, with their rings, unless the rival has a Lantern.
- Rallies speed up as they grow. Every ball that gets past somebody is a point. With another still in play, the rally goes on.
- Chance decides the serve and the power-ups, never where a shot goes.

## How it is built

[`src/core/sim.ts`](src/core/sim.ts) holds the rules. It runs in fixed steps from a seed and both players' inputs, and the same inputs give the same match in every browser. A replay is that list of inputs. To keep it so, the rules use no clock, no `Math.random`, and none of the `Math` functions that browsers round differently.

[`src/core/bots.ts`](src/core/bots.ts) holds the bots. They play through the same inputs as a person, with the same speed, stamina and boost, and see only what a person on their side could: `shown` in the rules says how much of a ball a player sees, and `lamps` and `lightOn` how much light falls on a spot in the dark. The game draws by the same numbers. Whatever is out of sight, a bot remembers as it last saw it. A level sets how fast a bot reacts, how much spin it reads, how well it guesses and aims, and how it spends its boost. `npm run ladder` plays them against each other: each should win most games against the one before it. Run it after changing the rules or a level.

[`src/core/stars.ts`](src/core/stars.ts) lists the stars that bots and ranks are named after, with their colours. The levels, such as newcomer, are only in `bots.ts`. Pages say `{{many}}`, `{{first}}` and `{{last}}` for how many there are and for the first and last of them, and [`src/site/fill.ts`](src/site/fill.ts) puts the words in while the site is built.

### Online

[`src/net/duel.ts`](src/net/duel.ts) holds the netcode. Both browsers play the same match from the same seed and send each other only inputs. Each goes on with a guess at the other's, and when the real ones arrive it goes back and plays from there again. Neither side has an advantage: whoever runs ahead slows down slightly. Points count once both players' inputs are known. A pause travels with the inputs, so both stop and go on at the same moment of the match, and a replay leaves it out. Each player is on the left, or at the bottom of a tall screen, in their own view.

[`src/net/link.ts`](src/net/link.ts) connects the two over WebRTC, with [`convex/games.ts`](convex/games.ts) to list the games and pass on the connection details. If the browsers can’t reach each other directly, they try a Cloudflare TURN relay, and then [`api/relay.ts`](api/relay.ts) over a WebSocket. That relay only works once both players are on the same server, so they reconnect until they are. `/api/ice` gives out the TURN credentials. [`vercel.json`](vercel.json) points it at [stay-put-games](https://github.com/michaeldrotar/stay-put-games#relay-passes), which holds the key.

[Convex](https://convex.dev) holds the weekly challenges and the open games, which disappear when the host leaves or has been silent for 50 seconds. It tells the browsers when something changes, so they never ask over and over: its free allowance is shared with [Margin of Error](https://github.com/michaeldrotar/margin-of-error). A match online takes up to about 50 of the million calls a month. An account takes about one for each match against an AI and one for each visit. Vercel needs `CONVEX_DEPLOY_KEY` to update the database and `VITE_CONVEX_URL` for the relay, both for the production site only.

After changing the rules, people with the old version open can't play people with the new one until they reload. The game tells them so.

Add `?dev` to the demo's address for `op` in the console, which holds the match, its tape, the online session and the renderer. It works in local copies, and on the website [only for admins](https://github.com/michaeldrotar/stay-put-games#admin-pages).

## Copyright

© 2026 Michael Drotar. All rights reserved. You're welcome to read the code, but not to copy or reuse it. Third-party parts keep their own licenses, listed in [licenses.txt](public/licenses.txt).
