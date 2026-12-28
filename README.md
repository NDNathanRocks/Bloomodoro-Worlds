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
  Hosts can also list their own world publicly.
- **Sound moods** made live in the browser: World sounds, Lo-fi cafe, Rainy cabin, Forest
  morning, Ocean night and Deep focus, with music volume and a fine-tune mixer.
- **Lock screen timer:** while sound is on, the round shows on the phone's lock screen with a
  progress bar (Media Session). On a Home Screen install (iOS 16.4+, Android, desktop) you can
  turn on alerts for when a round ends or someone pauses while you're away (Web Push).
- **Installable:** Add to Home Screen on iPhone or Android, or install from Chrome on a laptop.
- **Sign in** with Google, or as a guest. A guest's progress moves over the first time they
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

## Files
- `server.js`: web server, rooms over Socket.IO, Google token check, progress
- `store.js`: Postgres or file storage
- `public/js/room.js`: room and timer rules, shared by the server and the offline demo
- `public/js/progression.js`: levels, XP, cosmetics, pets, milestones
- `public/js/world.js`: the three.js worlds, plants, landmarks, characters and pets
- `public/js/main.js`: screens and controls · `audio.js`: sounds · `net.js` / `demo.js`: connections
