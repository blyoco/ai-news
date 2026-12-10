# Werkafspraken voor Claude: Ainevia (voorheen Creative AI News)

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
- De bronnenlijst is van Rodney en blijft geheim: hij staat versleuteld in `feeds.enc`. Aanpassen: `node feeds.mjs open`, dan `feeds.open.mjs` bewerken, dan `node feeds.mjs close` en `feeds.enc` committen. Nooit een lijst met bronnen in een ander bestand, een commitbericht of een logregel zetten. De sleutel staat op GitHub als secret `FEEDS_KEY` en op de computer in `.ainevia/feeds.key` in de persoonlijke map. Ontbreekt dat bestand (bijvoorbeeld op de Mac), dan zet Rodney het er zelf neer.
- In december 2026 is de geschiedenis op GitHub opnieuw begonnen met één commit. Lukt `git pull --ff-only` daardoor niet op een oudere kopie van de map, push of merge die kopie dan nooit: haal hem opnieuw binnen met `git fetch` en `git reset --hard origin/main` (eerst kijken of er nog werk in staat).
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
- `feeds.mjs`: opent en sluit de versleutelde bronnenlijst (`feeds.enc`, in de code `FEEDS`).
- `server.mjs`: labels (`KINDS`, `CRAFTS`, `TOPICS`, `TOOLS`), build, CSP en headers. Titels worden ontdubbeld: laat de naam van een changelog-feed eindigen op " releases". Makers die om een plek vragen: muziek met `{ music: true }` (voorbeeld: MaiSequence Music), ander eigen werk met `{ kind: "Showcases", craft: ... }`. Vraagt iemand om verwijdering, haal dan de regel uit `FEEDS`.
- `index.html`: de hele pagina; Engelse teksten in `EN`. Nieuwe tekst = sleutel in `EN` én in alle 18 bestanden `public/ui-<taal>.json` (zelfde sleutels). Op een telefoon moet de bovenste balk (Creative / All AI news / My feed / ♥) blijven passen. Alles wat over de pagina heen opent (videospeler, bronnenlijst) roept `pushLayer()` en `popLayer()` aan, zodat de terugknop het sluit en je op de site blijft.
- `worker.js`: API (`/api/sync`, `/api/push`, `/api/translate`, `/api/find`, `/api/briefing`, `/api/submit`, `/api/approved`, `/api/review`), cron en de Durable Object `Translations`. `wrangler.jsonc`: live instellingen; `wrangler.dev.jsonc`: alleen voor lokaal testen.

## Eigen werk insturen (8 december 2026)
- Rodney wil van Ainevia een open platform maken waar mensen hun AI-werk laten zien. Makers sturen op `/submit/` één YouTube-link in (`public/submit.js`, tekst in `seo.mjs`), Rodney keurt goed op https://ainevia.com/api/review, de build zet het in Showcases (`SUBMITTED` in `server.mjs`).
- Rodney let hier extra op hackrisico. Houd het dus zo: alleen YouTube-links over AI, alleen de videocode bewaren, geen vrije tekst, geen uploads, niets online zonder goedkeuring en geen scripts op de goedkeurpagina. Inloggen gaat met GitHub (geen eigen wachtwoord), alleen voor account `OWNER_GH` in `wrangler.jsonc` en alleen op ainevia.com. Nodig: een GitHub OAuth-app (callback `https://ainevia.com/api/review/back`) met Worker-secrets `GH_LOGIN_ID` en `GH_LOGIN_SECRET`, die Rodney zelf plakt; zonder die twee blijft de pagina dicht. Cloudflare Access is niet gekozen: dat vraagt ook gratis om een betaalkaart.
- Eén kanaal, één plek (10 december 2026, Rodneys wens): goedkeuren van een ingestuurde video zet het hele kanaal op de site. De build haalt de YouTube-feed van het kanaal op (`channels` in `server.mjs`, kanaalcode via de @naam-pagina, onthouden in `cache.json` als `chans`). Een tweede inzending van een kanaal dat al staat of wacht, krijgt een melding (`listed`/`waiting` in `subAdd`). Insturen mag met een kanaallink (`chanOf`, ook `@Naam`), een afspeellijst (`plOf`, 10 december 2026: voor makers met ook ander werk dan AI op hun kanaal; kolom `pl`, de bouw haalt dan alleen die lijst op) of een video-link; bij een kanaal zoekt de Worker de nieuwste video op (`newestOf`), die staat dan op de goedkeurpagina. Weghalen gaat per kanaal: haal alle goedgekeurde video's van dat kanaal weg. Weghalen is voor altijd (`ban`, 10 december 2026, Rodneys wens: kanalen die zich aanmelden en daarna ander werk dan AI plaatsen); zo'n kanaal krijgt bij insturen `banned`. Afwijzen in de wachtrij (`no`) wordt na 90 dagen vergeten. De aanmeldpagina noemt de regel. Tijdens het typen toont het formulier een voorbeeld van de video's die op de site komen (`/api/preview`, telt per bezoeker per dag, bewaart niets), met de tip voor afspeellijsten ("Add new videos to top of playlist": de feed van een afspeellijst geeft alleen de bovenste 15).
- Makerpagina's (10 december 2026): de deelkaart heeft bij Website kopieerbare code voor de badge mét link (`public/featured-on-ainevia-light.svg` en `-dark.svg`, met het lettertype erin; ze mogen op andere sites staan, dat geeft backlinks). Deelplaatje (og:image) = het plaatje van hun nieuwste video. Videogegevens voor Google (VideoObject in JSON-LD, `headBlock` in `seo.mjs`) op makerpagina's, Community en Showcases. Showcases wisselt makers af (`mixMakers` in `index.html`: niemand twee keer binnen vier kaarten).
- Makers die zelf om een plek vroegen (`music: true` of ingestuurd) hebben een eigen korte link om te delen, met dezelfde naam als op YouTube: `ainevia.com/@Naam` (hoofdletters maken niet uit). De @naam komt van YouTube (`handleOf` in `worker.js`; bij een vast kanaal `handle` in `FEEDS`), nooit van de bezoeker. Het bestand is `dist/maker/<naam>/`, de Worker toont het op `/@Naam`: een map met een @ stuurt Cloudflare door naar `/%40...`. Daarom staat `/@*` in `run_worker_first`. Showcases is alleen voor video's, nieuwsartikelen horen daar niet.
- `run_worker_first: ["/api/*"]` is nodig: anders geeft Cloudflare een browser die /api/review opent de 404-pagina.
- Mailtje bij een nieuwe inzending (`mailNew` in `worker.js`): loopt mee met de cron van elke 15 minuten, hooguit 12 per dag, met alleen een aantal en de link. Nodig: ainevia.com aangemeld bij Cloudflare Email Service, Rodneys adres daar bevestigd als destination address, en de Worker-secret `MAIL_TO` (plakt Rodney zelf, nooit in de code). Lokaal testen: `--var MAIL_TO:test@example.com` en dan http://localhost:8787/cdn-cgi/handler/scheduled openen.
- Community (`/community/`, eerste tabblad na Alles, op Rodneys wens: op een telefoon meteen in beeld) toont al het werk van makers die zelf om een plek vroegen (berichten met `m`). Hun werk staat ook gewoon in Showcases of Tutorials. Bovenaan Community staat alleen "N makers · See all makers →"; alle makers staan in een raster op `/makers/` (`MAKERS_PAGE` in `seo.mjs`, nieuwste werk eerst, ook in de kop en de footer van de tekstpagina's).
- Waarderen (10 december 2026, Rodneys wens): onder elk werk van een maker staat "✦ Great work" (geen hartje: het gaat om kwaliteit). Pas na het afspelen of openen te geven. Bovenaan Community staat uitleg met de keuze Best this week / Best ever / Newest (`rateBox`, `comSort`; standaard deze week). Tegen misbruik (`/api/rate` en `/api/top` in `worker.js`): één stem per browser per video (willekeurige code `rk`, alleen de hash bewaard), één per internetaansluiting per video per dag (onherkenbare dagcode), hooguit 40 per aansluiting per dag, en wie binnenkwam via de pagina van die maker telt half. De getallen staan niet op de site, alleen de volgorde. Op de goedkeurpagina zie je de video's met de meeste stemmen van de laatste 24 uur, met "Stemmen op nul".
- Beginners (`/beginners/`, tabblad na Community, gekozen ontwerp "A: startpagina" op 10 december 2026): tegels per vak, per vak vijf vaste stappen (`BEG_STEPS` in `index.html`, Engels, vertaald via `/api/translate`; nu nog voorbeeldtekst van Claude, Rodney levert zijn eigen route), daarna alle creatieve tutorials en tips ooit (`isBeg`, dezelfde regel in `seo.mjs`) met labeltjes per tool en techniek (`TECHS`, trefwoorden in de titel). Afgevinkte stappen (`begDone`) en wat je opende (`seen`: alleen korte hash-codes van links, hooguit 1000, lichter getoond, op Beginners te verbergen) gaan mee met de synccode. Onder tutorials, tips en lanceringen staat een linkje "New to X? Start here" (`begLink`). Later mogelijk een betaald deel met Rodneys eigen route; de gratis plek is de etalage.
- AI-video leren (`/learn-ai-video/`, tabblad na Alles): tutorials en tips over AI-video en animatie, alleen van videokanalen en bronnen met `kind: "Tutorials"` (`learn` in `server.mjs`). Bovenaan staat gratis officiële uitleg per tool uit `guides.json` (met de hand gecontroleerd).
- Lokaal testen van de goedkeurpagina: `wrangler dev` met `--var GH_WEB:... --var GH_API:...` naar een eigen nep-GitHub, plus `GH_LOGIN_ID`, `GH_LOGIN_SECRET` en `OWNER_GH`. Nooit een achterdeur in de code.

## SEO
- Kop van `index.html`: titel, beschrijving, canonical (altijd https://ainevia.com/), Open Graph/Twitter met `public/og-image.png` en JSON-LD (WebSite + Organization, `<script type="application/ld+json">`, wordt niet uitgevoerd en dus niet gehasht). `public/robots.txt` gaat mee in de build.
- De site toont bij elk bericht de naam en de link van de maker, maar geen lijst met alle bronnen. De build haalt `status` en `feed` (behalve `Submitted`) uit wat online komt. Fouten per feed zie je in `cache.json` na een lokale build, niet in `news.json`. Gratis gidsen per tool op `/learn-ai-video/` staan in `guides.json`.
- Pagina per tool, vak, soort en onderwerp (`/kling/`, `/video/`, `/tutorials/`, `/code/`): `seo.mjs` maakt ze bij de build (bij minder dan 5 berichten blijft de pagina bestaan, maar met noindex en buiten sitemap en footer, zodat een adres nooit kapotgaat), met eigen kop, intro, koppenlijst in HTML, footerlinks en de sitemap (`public/sitemap.xml` is alleen reserve). Google negeert alles na `#`, daarom echte paden. De script-blokken moeten op elke pagina gelijk blijven (CSP); de build controleert dat. Testen zonder Node: `jsc -m` met een klein testscript dat `buildSeo` aanroept op `index.html` en de live `news.json`.
- Titels hooguit 60 tekens, beschrijvingen hooguit 158. Een pagina opent op deze week, of op deze maand/alles als er weinig nieuws is (`data-w` op `#pd`): Google bekijkt de pagina ná het script, dus die mag nooit leeg zijn.
- `/about/`, `/privacy/` en de 404-pagina staan als tekst in `seo.mjs` (contactadres niet voluit). Wijzig je wat de site bewaart, pas dan de privacytekst aan in `/privacy/`, in `EN` en in alle `ui-*.json`.
- IndexNow (`worker.js`): de cron geeft één keer per dag de sitemap door aan Bing en andere zoekmachines. De sleutel is openbaar (`public/ainevia-indexnow-k7m2x9.txt`).
- Regeleindes staan vast op LF (`.gitattributes`): met CRLF kloppen de script-vingerafdrukken van de CSP niet.
- Wijzig je de titel, pas hem dan ook aan in `document.title` (render) en in og:title/twitter:title.
- Controle: https://pagespeed.web.dev (SEO moet 100 blijven).

## Domein
- ainevia.com: gekocht bij Hostnet (4 december 2026), nameservers bij Cloudflare (alina/carlos.ns.cloudflare.com). DNS en de koppeling met de Worker staan in het Cloudflare-dashboard, niet in `wrangler.jsonc`.
- Sinds 6 december 2026 in het Cloudflare-dashboard: "Always Use HTTPS" staat aan (SSL/TLS > Edge Certificates) en een Redirect Rule stuurt `https://www.*` met een 301 naar ainevia.com (Rules > Redirect Rules). De www-regel in `worker.js` alleen was niet genoeg: gewone pagina's uit `dist/` komen niet langs de Worker.
- In de DNS staan alleen nog de e-mailbeveiligingsrecords (SPF en DMARC "p=reject"): er wordt geen mail verstuurd of ontvangen op @ainevia.com.

## Nog open
- Favorieten en meldingen bewaart de browser per adres. Wie ze op het oude workers.dev-adres heeft zonder synccode, ziet ze niet vanzelf op ainevia.com. Het oude adres stuurt daarom (nog) niet door.
- Cloudflare Web Analytics: wacht op de script-regel van Rodney. Daarna de privacytekst aanpassen (nu staat er "no analytics") en de CSP uitbreiden: `static.cloudflareinsights.com` in script-src, `cloudflareinsights.com` in connect-src.
- Het GitHub-secret `CLOUDFLARE_API_TOKEN` verloopt in november 2027. Op tijd vernieuwen, anders wordt de site niet meer bijgewerkt.
- Advies: Wranglers afhankelijkheden vastzetten met `package.json` + lockfile (`npm ci`); tweestapsverificatie aan op GitHub en Cloudflare.
