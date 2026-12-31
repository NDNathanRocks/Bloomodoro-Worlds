# Bloomodoro Worlds

Tiny worlds that grow when you focus together. Friends join one world by link, focus on
the same timer, and their characters (and pets) tend a 3D garden that grows every round.

## What's in it
- **A shared timer that stays in step.** The server keeps one end time per round and every
  device counts down to it, with clock correction. If a phone sleeps or a connection drops,
  your seat is kept for 3 minutes and you rejoin on reconnect.
- **Four worlds:** Blossom Meadow, Frost Hollow, Dune Moon, Tide Atoll. A bloom in the middle
  opens as a round goes on. Each finished round plants a seedling for everyone present and
  grows every plant, and landmarks unlock with total time (bench, lanterns, pond, cabin,
  windmill, great tree).
- **Progression:** XP for every focused minute (20% more with friends), levels with titles,
  8 milestones, and unlockable colours, headwear, accessories and 7 pets (with a starter set free from the start: 8 colours, 4 hats, glasses, a backpack and Pip the chick) that follow you
  around and curl up while you focus. The server checks every unlock.
- **Gentle social bits:** an optional "what are you focusing on" line that floats up as the
  round starts, reactions, emotes, thought clouds, chat, moods, nudges, and high fives or hugs
  when you walk up to a friend during a break. After each round there's a quick "how did that
  feel?" check-in.
- **Your journey:** level, daily goal, streak, totals, last 7 days, milestones, and a share card.
- **The host runs the timer.** Whoever makes a world is its host: only they start, pause,
  skip, reset or change the timer, and resetting asks first because it resets everyone.
  Others can ask the host to pause. A pause shows a banner for everyone, and hosting passes
  to the next person if the host is gone for a minute. The host can hand it over any time.
- **Rewards as you go:** a live XP counter, little milestones at 25, 50 and 75 percent, a
  pulse in the last 10 seconds, and a round summary with confetti and level-ups.
- **Friends and community worlds:** add friends from a world and see when they're focusing.
  After a short first-round tutorial, anyone can join the always-on community worlds (Job Hunt
  HQ, Study Hall, Deep Work Den), which run rounds on their own and have a small wins board.
  Listing your own world for everyone opens at level 12, up to 2 worlds each.
- **Kind by default:** hateful slurs, sexual content and "kill yourself" style messages are
  blocked (even with spaced-out letters or look-alike numbers), everyday swearing is softened
  with dots, and links, emails, phone numbers and social handles are kept out of community
  worlds. People who flood the chat are slowed down, three blocked messages in 10 minutes pause
  someone's chat for 10 minutes, board posts can be reported (three reports or the host hides
  them), and anyone can mute someone for themselves. The server has the final say on all of it.
- **The bloom:** the big flower in the middle opens with the round, glows through the last
  stretch, and bursts into full bloom with a petal storm and a beam of light when a round ends.
- **A reward for every milestone:** each milestone unlocks something (Night owl brings Hoot the
  owl), and new things can be worn with one tap.
- **Try before you earn:** tap any locked hat, pet, aura or trail to see it on your character, with
  how to get it and the real odds, and pick one as your goal.
- **Sound moods** made live in the browser: World sounds, Lo-fi cafe, Rainy cabin, Forest
  morning, Ocean night and Deep focus, with music volume and a fine-tune mixer.
- **Lock screen timer:** while sound is on, the round shows on the phone's lock screen with a
  progress bar (Media Session). In browsers that support it you can turn on alerts for
   when a round ends or someone pauses while you're away (Web Push).
- **Works offline:** with no connection you focus in your own world, and finished rounds are
  saved and counted once you're back online.
- **Sign in** with Google, with Apple in the iPhone app, or as a guest. A guest's progress moves over the first time they
  sign in with Google.

## Run it locally
```bash
npm install
npm start            # http://localhost:3000
```
Add `?demo` to the address to try it alone with three pretend friends and 2-minute rounds.

| Setting | What it's for |
| --- | --- |
| `DATABASE_URL` | Postgres connection string (Supabase works). Without it, data goes to `data/store.json`. |
| `GOOGLE_CLIENT_ID` | Google sign-in. Without it only guest sign-in shows. |
| `SESSION_SECRET` | Any long random string, so sign-ins survive restarts (Render makes one for you). |

## Database (Supabase, free)
1. Sign in at supabase.com → New project. Pick any name, set a database password, region
   West US (Oregon) or close to you.
2. When it's ready: Connect (top bar) → **Session pooler** → copy the URI. It looks like
   `postgresql://postgres.xxxx:[YOUR-PASSWORD]@aws-0-us-west-1.pooler.supabase.com:5432/postgres`.
   Put your database password in place of `[YOUR-PASSWORD]`. Use the session pooler one,
   because Render's free plan can't reach Supabase's direct address.
3. Paste it as `DATABASE_URL` on Render. The app creates its two tables (`fg_users`,
   `fg_rooms`) by itself on first start.

Supabase pauses a free project after a week with no use; opening its dashboard wakes it.

## Put it online (Render, free)
Vercel's serverless functions can't hold the live connection the shared timer needs, so this
runs as a normal Node web service.
1. render.com → New → Blueprint → connect GitHub and pick this repo. It reads `render.yaml`.
2. Fill in `DATABASE_URL` (and `GOOGLE_CLIENT_ID` later), then Apply.
3. Your app is at `https://bloomodoro-worlds.onrender.com` (or a similar name Render shows).

The free plan sleeps after about 15 quiet minutes, so the first visit after that takes
around a minute. Live rooms keep it awake while people are focusing.

## Google sign-in
1. console.cloud.google.com → create a project.
2. APIs & Services → OAuth consent screen → External → app name "Bloomodoro Worlds", your
   email → save. While it's in Testing, add your friends' Gmail addresses as test users.
3. Credentials → Create credentials → OAuth client ID → Web application.
4. Authorized JavaScript origins: your Render address (and `http://localhost:3000`).
5. Copy the Client ID into `GOOGLE_CLIENT_ID` on Render. It redeploys by itself.

## iPhone app

`mobile/` wraps the same web app for iPhone and adds a native Live Activity. GitHub builds it
on a Mac for the simulator (`.github/workflows/ios.yml`), with no Apple account needed.
`mobile/NEXT-STEPS.md` lists what the account owner still has to do. Design mockups:
`npm run mockups`. The 3D code (three.js) is kept in `public/js/vendor/three`.

## Files
- `server.js`: web server, rooms over Socket.IO, Google token check, progress
- `store.js`: Postgres or file storage
- `public/js/room.js`: room and timer rules, shared by the server and the offline demo
- `public/js/progression.js`: levels, XP, cosmetics, pets, milestones
- `public/js/world.js`: the three.js worlds, plants, landmarks, characters and pets
- `public/js/look.js`: light, dark or match the device · `shell.js`: small rules behind Home and the timer bar
- `public/js/main.js`: screens and controls · `audio.js`: sounds · `net.js` / `demo.js`: connections

## v5: focus tools, safety and a friendlier social bar

- **Character editor**: tabs for Look, Hats, Extras and Pets, a big live preview, item tiles that show what you're wearing, locks that say how far away they are, and a Surprise me button.
- **Keeps playing with the screen off**: your sound mood is recorded into a loop the phone plays like music, so ambience continues when the phone is locked.
- **Strict mode**: quick trips of up to 30 seconds at a time are fine; a longer stretch away wilts your sprout for that round (no plant, no XP). A push alert reminds you to come back. On iPhone, Guided Access gives a real lock.
- **Daily quests**, **focus tags** ("where your time goes"), a **friends weekly leaderboard**, a **streak chip** and a **breathing exercise** on breaks.
- **Social bar**: React (emoji in Cheer, Kind, Calm and Feels groups plus Recent), Emote (your character acts it out), Thought (a bubble with quick ideas) and Aim (your goal and tag for the round, and what everyone else is working on).
- **Safety**: rate limits per network, bot checks on sign-up, socket origin checks and connection caps, longer world codes and cut-offs for code guessing, strict security headers (CSP, no framing, HSTS), reserved names, put-down and threat detection, look-alike letter tricks caught, slow mode for brand-new players in open worlds, block, report (several reports remove someone for an hour), host remove or ban, and locked worlds.

## v6: more worlds, profiles, QR codes and break games

- **Ten worlds**: Blossom Meadow, Frost Hollow, Dune Moon, Tide Atoll, plus Neon Heights (a cyberpunk city where focus builds towers and tech), Coral Deep (an underwater reef with fish schools and jellyfish), Moonspell Academy (floating candles, books and potions), Cinder Peaks (flowing magma), Beat Block (a block party with a stage, disco ball and equaliser) and Iron Grove (an open-air gym with a running track). Each has its own growing "plants", landmarks and sounds; in Beat Block characters dance and sing while focusing, in Iron Grove they lift, jog and squat.
- **Focus levels**: Gentle, Steady (a stay-awake focus screen that dims a little, and a check-in after 30 minutes with no taps, then a pause) and Strict (also: away more than 30 seconds at a time wilts the round).
- **Your worlds**: every world you've planted or joined, with its growth stage, plants and next landmark.
- **Profile and settings**: a picture (your character's face, an emoji sticker or your Google photo; no uploads), name, a short "about you", focus defaults, sound, privacy (who can send friend requests, whether friends see you online) and account (sign out, delete my account).
- **QR cards**: a cute friend code (scan it and you're friends straight away) and a world invite card.
- **Break games**: opt in during a break and play short, seeded games with everyone who's in: Petal Flap, Maze Dash, Pair Up, Petal Catch and Four in a Row, plus Reel It In (reef and tide), Power Up (neon), Beat Tap (Beat Block) and Rep Rush (Iron Grove). Live scores, a team total and a winner each round; a daily quest for playing.
