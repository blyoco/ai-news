# Creative AI News

Creative AI first: new video, image, music and 3D models the moment they come out, plus tutorials, workflows, tips and reviews from about 90 AI creators on YouTube, tool changelogs, trade press and news searches. The switch **All AI news** shows everything else too: Claude, ChatGPT, coding, agents, business, research, chips, policy and Dutch AI news.

Every story gets these labels, all set in `server.mjs`:
- **Creative or not** (`cr`): the home page (Creative) only shows creative stories; All AI news shows all of them.
- **Kind** (`KINDS`): New models, Tutorials, Tips & prompts, Reviews, Showcases, Industry or News.
- **Craft** (`CRAFTS`): Video, Animation, Image, Audio & Music, 3D & VFX, Design.
- **Topics** (`TOPICS`, All AI news only): Code, Models & Chatbots, Agents & Automation, Business & Funding, Research, Hardware & Chips, Policy & Safety, Robotics, Prompts, plus YouTube, Social, Newsletters and Dutch.
- **Tools** (`TOOLS`): Kling, Seedance, Veo, MAGI, ComfyUI, Suno, Claude, ChatGPT and so on.

Sources are in `FEEDS`. Sources without a flag are creative sources: all their stories count as creative. General sources carry the `CR` flag: a story only counts as creative when it is about creating (a craft, a creative tool, artists). `T` means only the title is checked (general YouTube channels, whose descriptions are full of sponsors). A feed whose name ends in ` releases` is a changelog: its stories always count as New models, with the tool name in front of the title.

**My feed**: pick kinds, crafts, topics and tools (localStorage `mine`, e.g. `k:new-models`, `c:animation`, `t:claude`); My feed shows every story about any of them, and can be the page the site opens on. "Add to My feed" appears for whatever filter you are looking at. Tools you followed in the previous version are taken over.

**Favorites**: the heart on every story saves a copy in the browser (localStorage `favs`). In Favorites you can create a sync code (10 characters) or enter one, to share the list and My feed between devices without an account. The Worker (`worker.js`, `/api/sync`) keeps each list in Workers KV (binding `FAVS`, created by Wrangler on the first deploy) under its code: only the stories and the My feed choices, no name, e-mail or IP address. Per story the newest action wins (saved or removed); a list that is not used for a year is deleted automatically. Test locally with `npx wrangler dev` (after `node server.mjs --build`).

Filters live in the address, e.g. `#all-ai-news,new-models,claude` or `#tutorials,kling,this-month`. A refresh always comes back to the same filters (also in browsers that drop the `#` part when reloading).

Live: https://ainews.rodneybalai.workers.dev

- Local: double-click `start.bat` (or `node server.mjs`) and open http://localhost:3333
- Build the static site: `node server.mjs --build` -> `dist/`
- Deploy by hand: `npx wrangler deploy`
- Every 15 minutes a Cloudflare cron trigger (`worker.js`) starts the GitHub Action (`.github/workflows/update.yml`), which rebuilds and deploys. Nothing has to run on your own computer.
  - The Worker needs the secret `GITHUB_TOKEN`: a fine-grained GitHub token for this repository only, with the permission "Actions: Read and write".
  - The Action needs the repository secret `CLOUDFLARE_API_TOKEN` (Cloudflare token with the template "Edit Cloudflare Workers").
  - GitHub's own schedule runs hourly as a backup only; on its own it skips runs for hours.
