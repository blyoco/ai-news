# Werkafspraken voor Claude: Creative AI News

Live: https://ainevia.com (oud adres, werkt nog: https://ainews.rodneybalai.workers.dev) · repo: github.com/blyoco/ai-news (openbaar). Wat de site doet staat in `README.md`.

## Samenwerken met Rodney
- Praat altijd Nederlands met Rodney, ook in de korte berichtjes tussendoor. De site zelf is Engels, met vertalingen.
- Leg dingen uit in gewone taal. Bij stappen op GitHub of Cloudflare: directe links en één stap tegelijk.
- Smaakkeuzes (letter, logo, kleuren, opmaak): maak 2 of 3 voorbeelden op de echte site en laat hem kiezen. Vermijd de standaard "AI-look" (systeemletters, labels in gespatieerde hoofdletters).
- De site blijft gratis en niet-commercieel, voor mensen die AI niet zelf bijhouden. Stel geen verdienmodel voor. De Bing-RSS-voorwaarden staan ook alleen niet-commercieel gebruik toe.

## Live zetten
- Vaste toestemming van Rodney: "je hoeft niet te vragen van zet maar live. Zet het altijd gelijk live." Dus na het testen meteen committen en pushen naar `main`. De push start de GitHub Action, die bouwt en deployt (1 tot 3 minuten).
- Altijd eerst de privacycheck hieronder.
- Daarna de live site controleren: wacht tot `v` in `https://ainevia.com/news.json` de nieuwe PAGE_V is (sha1 van `index.html` + `public/ui-*.json` + `public/tools.json`, eerste 10 tekens; na een lokale build staat hij ook als `v` in `dist/news.json`). Poll niet de GitHub-API (zonder login maar 60 vragen per uur).
- Elke 15 minuten geeft de Cloudflare-cron (`worker.js`) de GitHub Action het startsein. Er draait niets op Rodneys computer.

## Privacy: openbare repo, altijd extra controleren
- Commits alleen met het adres `268465102+blyoco@users.noreply.github.com`. Na een nieuwe clone eerst in de map: `git config user.email "268465102+blyoco@users.noreply.github.com"` en `git config user.name "Rodney Balai"`. Controleer vóór elke commit `git config user.email`.
- Controleer elke diff: Rodneys privé-mailadres mag nergens staan (bestanden, commits, berichten), net als een Cloudflare-account-ID of een ander mailadres. Wel openbaar: het zakelijke contactadres in de footer, maar alleen in delen in de code (tegen spambots), nooit voluit.
- Sleutels en tokens plakt Rodney zelf. Claude typt ze nooit in.
- De oude privé-repo `blyoco/ainews` nooit openbaar maken of dearchiveren.

## Veilig bouwen
- Strikte CSP met sha256-hashes van de inline scripts (berekend in `server.mjs` bij de build). Dus nooit inline event handlers (`onclick=`, `onerror=`) of losse inline scripts toevoegen.
- Alles van buiten gaat door `esc()`; alleen `http(s)`-links; in vertalingen alleen `<b>` (via `H()`).
- Gegevens in de pagina zetten altijd met een functie: `.replace(x, () => data)`, nooit met een string (een `$` in een nieuwskop kopieert anders stukken van de pagina). De build stopt als het aantal script-blokken verandert.
- Wrangler staat vast op 4.170.0, de GitHub-acties op een commit-SHA.
- Eerlijke user-agent, nooit een browser nadoen: worker `Mozilla/5.0 (ai-news-reader/1.0)`, controles na een deploy `ainews-deploy-check/1.0 (curl)`, lokale tests `ainews-local-test/1.0 (curl)`.

## Lokaal werken
- Alleen de pagina: `node server.mjs`, dan http://localhost:3333 (op Windows kan ook `start.bat`).
- Bouwen: `node server.mjs --build` schrijft `dist/` (haalt alle feeds op, duurt even).
- Met de Worker erbij (sync, meldingen, vertalen, online zoeken): na de build `npx --yes wrangler@4.170.0 dev --config wrangler.dev.jsonc --port 8787 --ip 127.0.0.1`, dan http://localhost:8787. Daar staat `FAKE_AI=1`: vertalingen geven "[nl] ..." terug en er is geen AI-samenvatting. localhost en 127.0.0.1 gedragen zich als twee apparaten (handig voor de sync).
- Op Windows in PowerShell `npx.cmd` gebruiken (`npx.ps1` is geblokkeerd).
- Test je in een browser: sluit de videospeler meteen. De kijkmodus speelt anders geluid af op Rodneys computer.
- Telefoon-screenshots met headless Chrome kloppen niet (het venster is minstens ~500px breed). Gebruik een echte mobiele viewport.

## Waar zit wat
- `server.mjs`: bronnen (`FEEDS`), labels (`KINDS`, `CRAFTS`, `TOPICS`, `TOOLS`), build, CSP en headers. Titels worden ontdubbeld: laat de naam van een changelog-feed eindigen op " releases".
- `index.html`: de hele pagina; Engelse teksten in `EN`. Nieuwe tekst = sleutel in `EN` én in alle 14 bestanden `public/ui-<taal>.json` (zelfde sleutels). Op een telefoon moet de bovenste balk (Creative / All AI news / My feed / ♥) blijven passen.
- `worker.js`: API (`/api/sync`, `/api/push`, `/api/translate`, `/api/find`, `/api/briefing`), cron en de Durable Object `Translations`. `wrangler.jsonc`: live instellingen; `wrangler.dev.jsonc`: alleen voor lokaal testen.

## Domein
- ainevia.com: gekocht bij Hostnet (4 december 2026), nameservers bij Cloudflare (alina/carlos.ns.cloudflare.com). DNS en de koppeling met de Worker staan in het Cloudflare-dashboard, niet in `wrangler.jsonc`.
- In de DNS staan alleen nog de e-mailbeveiligingsrecords (SPF en DMARC "p=reject"): er wordt geen mail verstuurd of ontvangen op @ainevia.com.

## Nog open
- Favorieten en meldingen bewaart de browser per adres. Wie ze op het oude workers.dev-adres heeft zonder synccode, ziet ze niet vanzelf op ainevia.com. Het oude adres stuurt daarom (nog) niet door.
- Cloudflare Web Analytics: wacht op de script-regel van Rodney. Daarna de privacytekst aanpassen (nu staat er "no analytics") en de CSP uitbreiden: `static.cloudflareinsights.com` in script-src, `cloudflareinsights.com` in connect-src.
- Het GitHub-secret `CLOUDFLARE_API_TOKEN` verloopt in november 2027. Op tijd vernieuwen, anders wordt de site niet meer bijgewerkt.
- Advies: Wranglers afhankelijkheden vastzetten met `package.json` + lockfile (`npm ci`); tweestapsverificatie aan op GitHub en Cloudflare.
