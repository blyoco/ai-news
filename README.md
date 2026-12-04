# Creative AI News

Creative AI first: new video, image, music and 3D models the moment they come out, plus tutorials, workflows, tips and reviews from about 90 AI creators on YouTube, tool changelogs, trade press and news searches. The switch **All AI news** shows everything else too: Claude, ChatGPT, coding, agents, business, research, chips, policy and Dutch AI news.

Every story gets these labels, all set in `server.mjs`:
- **Creative or not** (`cr`): the home page (Creative) only shows creative stories; All AI news shows all of them.
- **Kind** (`KINDS`): New models, Tutorials, Tips & prompts, Reviews, Showcases, Industry or News.
- **Craft** (`CRAFTS`): Video, Animation, Image, Audio & Music, 3D & VFX, Design.
- **Topics** (`TOPICS`, All AI news only): Code, Models & Chatbots, Agents & Automation, Business & Funding, Research, Hardware & Chips, Policy & Safety, Robotics, Prompts, plus YouTube, Social, Newsletters and Dutch.
- **Tools** (`TOOLS`): Kling, Seedance, Veo, MAGI, ComfyUI, Suno, Claude, ChatGPT and so on.

Sources are in `FEEDS`. Sources without a flag are creative sources: all their stories count as creative. General sources carry the `CR` flag: a story only counts as creative when it is about creating (a craft, a creative tool, artists). `T` means only the title is checked (general YouTube channels, whose descriptions are full of sponsors). A feed whose name ends in ` releases` is a changelog: its stories always count as New models, with the tool name in front of the title.

**Premium extras** (all free, no account):
- **Today**: the biggest stories of the last 24 hours (`today.json`, made at build time) with a short summary written by Cloudflare Workers AI (`/api/briefing`, binding `AI`, free daily allowance; one new summary per hour at most, kept in KV). The switch **💡 Simply explained** gives the same news in plain words for people who do not follow AI (`/api/briefing?style=simple`); the AI also gets the site's own description of each tool in those stories (`public/tools.json`, which is also put into the page at build time as `TOOL_INFO`). Visitors cannot give the AI anything: it only gets the site's own headlines, and a summary is only shown when it is plain sentences (no links, markup or code).
- **🔥 Trending**: the same story at several sources is grouped at build time (`cluster` in `server.mjs`: `c` = story, `n` = number of sources); the feed shows one card per story, the 🔥 button lists all sources. "Rising this week" and the tool pages compare this week with last week.
- **Tool pages**: choose one tool and you get what it is, its official site, stories this week, a 14-day graph and the latest launch (`TOOL_INFO` in `index.html`).
- **Watch mode**: YouTube videos play inside the site (privacy-enhanced mode), one after the other.
- **New since your last visit**: a red dot on stories that came out since you were last here (kept in the browser).
- **Read in your language** (setting under Filters): the headlines, intros and the Today summary are shown in the chosen language, and articles open through Google Translate (videos stay on YouTube). The Worker translates with Cloudflare's translation model `@cf/meta/m2m100-1.2b` (`/api/translate`), only titles and intros whose fingerprint is in `tk.txt` (written by the build), so nobody can get their own text onto the site this way. Each translation is made once and kept for everybody in a Durable Object (`Translations`, SQLite, free plan), at most 1500 new ones a day; Dutch sources stay Dutch for Dutch readers. The browser also keeps the last 600 (localStorage `tr2:<language>`). The menus, buttons and messages are translated by hand, not by AI on the fly: English is the `EN` list in `index.html`, every other language has `public/ui-<language>.json` with the same keys (plural forms per language, only `<b>` as markup). The browser keeps that file (localStorage `ui:<language>`) and fetches it again when the site version changes; a word that is missing stays English.
- **Search online** (your own topics): when the site has little about what you search for, "Search online" asks the Worker (`/api/find`), which looks it up at Bing News (Google News when Bing gives nothing), English news only, at most 30 stories. They show with a "Web" badge, only for that visitor; "Follow" keeps the topic in My feed (`z:<words>`, in the browser and with the sync code) and the site looks it up again when the result is older than an hour. Three limits keep it small, whatever the number of visitors: a result is kept an hour for everybody (a topic 1000 people follow is looked up at most 24 times a day), one internet address may start 25 new look-ups a day (400 requests in all), and the whole site does at most 1500 new look-ups a day; after that the kept results are shown until the next day. Addresses are only counted as a scrambled code (sha256 with a random value of that day) and the counts are deleted the next day. Results are kept 3 days (Durable Object `Translations`, tables `find`, `ffp`, `fday`, `fwho`); stories found this way can be translated like the site's own (their fingerprints are in `ffp`).
- **Alerts**: browser notifications (Web Push) for new launches that fit My feed. `public/sw.js` shows them; the Worker sends an empty push every 15 minutes when `launches.json` has something new for a subscriber (VAPID keys made by the Worker itself and kept in KV). On iPhone this works after "Add to Home Screen".
- **App**: `public/manifest.webmanifest` and icons, so the site can be installed.

**Security**:
- Everything from outside (feed titles and texts, synced lists, the AI summary) is shown as plain text, never as HTML; only `http(s)` links are kept and clickable.
- Filters in the address are letters, digits and dashes only; a broken address never stops the page; a sync link asks before it connects.
- `_headers` (written by the build) sets a strict Content-Security-Policy: the browser only runs the site's own scripts, recognised by their sha256 fingerprint, plus YouTube's player script. No inline event handlers in the page (`onerror` etc.), or the fingerprints would not be enough. Also no framing, nosniff, referrer and permissions policy.
- The Worker only accepts known fields, reads at most a set number of bytes per request, keeps a stored list under 1 MB and only sends alerts to real push services.
- Limits on writing (shared storage, free plan): at most 30 writes a minute per visitor (rate limit binding `LIMIT` in `wrangler.jsonc`), and per day 5 new sync codes, 200 sync updates and 5 alert sign-ups per visitor, with a maximum for the whole site (`WRITES` in `worker.js`; counted in the Durable Object with a scrambled address, deleted the next day; IPv6 counts per /64 block). The AI summary is tried at most once per 10 minutes per version for the whole site, also when it fails.
- The build fills the news into the page with a replace function (never as a replacement string, where `$` signs in a headline would copy parts of the page) and stops when the number of script blocks changes.
- Videos only play from real YouTube addresses with a real video id.
- The build has read-only permissions, the GitHub actions are pinned to an exact commit, and the Wrangler version is pinned. Secrets live only in Cloudflare (`GITHUB_TOKEN`) and GitHub (`CLOUDFLARE_API_TOKEN`), never in the code.

**My feed**: pick kinds, crafts, topics and tools (localStorage `mine`, e.g. `k:new-models`, `c:animation`, `t:claude`); My feed shows every story about any of them, and can be the page the site opens on. "Add to My feed" appears for whatever filter you are looking at. Tools you followed in the previous version are taken over.

**Favorites**: the heart on every story saves a copy in the browser (localStorage `favs`). In Favorites you can create a sync code (10 characters) or enter one, to share the list and My feed between devices without an account. The Worker (`worker.js`, `/api/sync`) keeps each list in Workers KV (binding `FAVS`, created by Wrangler on the first deploy) under its code: only the stories and the My feed choices, no name, e-mail or IP address. Per story the newest action wins (saved or removed); a list that is not used for a year is deleted automatically. Test locally with the Worker, see below.

**Letter**: Familjen Grotesk (SIL Open Font License, see `public/font-familjen-license.txt`), hosted on the site itself (`public/font-familjen-*.woff2`, Latin and Latin Extended), so the page never asks Google for anything; other scripts (Cyrillic, Arabic, Japanese ...) use the system font. Small labels are written normally, not in capitals.

**Logo**: the app icon (red play sign and a sparkle on a dark tile, an SVG in the page) with the word CreAItive News, AI in red. The I gets small bars at the top and bottom (CSS `.logo .I`), because in this letter a plain capital I looks like a small l. Screen readers read "Creative AI News"; the page title and the app name stay Creative AI News.

Filters live in the address, e.g. `#all-ai-news,new-models,claude` or `#tutorials,kling,this-month`. A refresh always comes back to the same filters (also in browsers that drop the `#` part when reloading).

Live: https://ainevia.com (the old address https://ainews.rodneybalai.workers.dev keeps working)

- Local: `node server.mjs` (on Windows also `start.bat`) and open http://localhost:3333
- Build the static site: `node server.mjs --build` -> `dist/`
- Local with the Worker (sync, alerts, translations, search online): after the build, `npx --yes wrangler@4.170.0 dev --config wrangler.dev.jsonc --port 8787 --ip 127.0.0.1` and open http://localhost:8787 (no AI there: translations come back as "[nl] ...")
- Working rules for Claude Code (privacy checks, how to put changes live): `CLAUDE.md`
- Deploy by hand: `npx wrangler deploy`
- Every 15 minutes a Cloudflare cron trigger (`worker.js`) starts the GitHub Action (`.github/workflows/update.yml`), which rebuilds and deploys. Nothing has to run on your own computer.
  - The Worker needs the secret `GITHUB_TOKEN`: a fine-grained GitHub token for this repository only, with the permission "Actions: Read and write".
  - The Action needs the repository secret `CLOUDFLARE_API_TOKEN` (Cloudflare token with the template "Edit Cloudflare Workers").
  - GitHub's own schedule runs hourly as a backup only; on its own it skips runs for hours.
