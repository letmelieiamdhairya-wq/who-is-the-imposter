# Who's the Imposter?

A no-sign-up multiplayer party game. Everyone knows the secret word except one player. Each player gives a clue, then everyone votes.

## Run it locally

```bash
npm install
npm run dev
```

With no `.env` file, the game runs in **local test mode**. Open several tabs of the same browser to play against yourself.

## Go live (about 10 minutes)

### 1. Supabase (free, handles the realtime rooms)
1. Go to https://supabase.com, create a free account, and click **New project**. Pick any name, set a database password, and choose the region closest to your players, like Mumbai.
2. When the project is ready, open **Project Settings → API Keys** (on older dashboards it's just **API**). Copy:
   - the **Project URL** (`https://xxxx.supabase.co`)
   - the **anon / publishable** key (this key is meant to be public in front-end code)
3. That's all. The game uses Realtime *Broadcast* only, so you don't need any tables. If you ever turn on "private channels only" in Realtime settings, turn it back off.

### 2. Netlify
**Option A: GitHub (recommended, auto-deploys on every push)**
1. Push this folder to a GitHub repo.
2. In Netlify, click **Add new site → Import an existing project** and pick the repo. The build settings come from `netlify.toml`.
3. Under **Site configuration → Environment variables**, add:
   - `VITE_SUPABASE_URL` = your Project URL
   - `VITE_SUPABASE_ANON_KEY` = your anon/publishable key
4. Click **Deploys → Trigger deploy**.

**Option B: Drag and drop**
1. Copy `.env.example` to `.env` and fill in the two values.
2. Run `npm install && npm run build`.
3. Drag the `dist` folder onto https://app.netlify.com/drop.

## How it works
- **No server code.** The room creator's browser is the "host". It runs the rules in `src/game.js` and broadcasts the game state over a Supabase channel named after the room code.
- **Host migration.** If the host closes their tab, the next player takes over within about 10 seconds and the game continues.
- **Refresh-safe.** If a player reloads the page, they rejoin automatically.
- **Words** live in `src/words.js`. Add categories freely.

## Files
| File | What it does |
|---|---|
| `src/game.js` | All rules: rounds, turns, voting, scoring |
| `src/useRoom.js` | Networking, host logic, reconnects |
| `src/net.js` | Supabase / local transport |
| `src/App.jsx` | Every screen |
| `src/Avatar.jsx` | Generated mugshot avatars |
| `src/styles.css` | The whole look |

## Known limits (fine for launch, fix later)
- A determined player could open dev tools and read the secret word from the network traffic. Fixing that needs a small server, such as a Supabase Edge Function or a Cloudflare Durable Object, that sends each player only their own role.
- Supabase's free tier caps concurrent connections and messages per month. Check the current limits on their pricing page and upgrade when traffic grows.
- Free Supabase projects can be paused after a period of inactivity. Restore them from the dashboard.

## Scoring
- Imposter escapes, or gets caught but guesses the word: **imposter +3**
- Imposter caught and guesses wrong: **everyone else +2**
- Each player who voted for the imposter: **+1**
