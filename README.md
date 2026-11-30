# Creative AI News

Creative AI only: new video, image, music and 3D models the moment they come out, plus tutorials, workflows, tips and reviews from about 90 AI creators on YouTube, tool changelogs, trade press and news searches.

Every story gets three labels, all set in `server.mjs`:
- **Kind** (`KINDS`): New models, Tutorials, Tips & prompts, Reviews, Showcases, Industry or News.
- **Craft** (`CRAFTS`): Video, Animation, Image, Audio & Music, 3D & VFX, Design.
- **Tools** (`TOOLS`): Kling, Seedance, Veo, MAGI, ComfyUI, Suno and so on.

Sources are in `FEEDS`. General sources carry the `CR` flag, so only their creative stories are kept. A feed whose name ends in ` releases` is a changelog: its stories always count as New models, with the tool name in front of the title.

Live: https://ainews.rodneybalai.workers.dev

- Local: double-click `start.bat` (or `node server.mjs`) and open http://localhost:3333
- Build the static site: `node server.mjs --build` -> `dist/`
- Deploy by hand: `npx wrangler deploy`
- Every 15 minutes a Cloudflare cron trigger (`worker.js`) starts the GitHub Action (`.github/workflows/update.yml`), which rebuilds and deploys. Nothing has to run on your own computer.
  - The Worker needs the secret `GITHUB_TOKEN`: a fine-grained GitHub token for this repository only, with the permission "Actions: Read and write".
  - The Action needs the repository secret `CLOUDFLARE_API_TOKEN` (Cloudflare token with the template "Edit Cloudflare Workers").
  - GitHub's own schedule runs hourly as a backup only; on its own it skips runs for hours.
