# Testplan Ainevia

Voor wie aan de site werkt, mens of model, met of zonder Node. Dit is het geheugensteuntje bij het testen: wat je nakijkt vóór iets live gaat, en vooral hoe je de site test zoals bezoekers hem echt krijgen, op een trage verbinding. De werkafspraken staan in `CLAUDE.md`; dit document gaat alleen over testen.

## Waarom dit bestaat

Op 21 december 2026 kwam de serieknop in de speler. Hij werkte, getest op een snelle verbinding. Op 22 december bleek dat de pagina bevroor als iemand een aflevering opende terwijl `archive.json` nog aan het laden was: de code wachtte op een belofte die meteen klaar was en riep zichzelf eindeloos opnieuw aan. Op een snelle verbinding was het archief altijd al binnen voordat je kon klikken, dus de gewone test zag niets. Het kwam pas boven in een nagebouwde site waarin de download 10 seconden later binnenkwam.

De les: **wat op een snelle verbinding werkt, is nog niet getest.** Alles wat op `news.json` of `archive.json` wacht, test je ook traag.

## 1. Vóór je bouwt: wat gebeurt er terwijl iets nog laadt?

Vragen bij elke wijziging die op gegevens wacht:

- Wat ziet de bezoeker zolang `news.json` of `archive.json` er nog niet is? Blijft de pagina heel en bruikbaar?
- Wat als de bezoeker in die seconden iets doet: de eerste tik op een kaart, de speler, zoeken, een taal kiezen, een hartje?
- Wacht de code op een belofte die misschien al klaar is? `.then(() => dezelfdeFunctie())` op een belofte die meteen klaar is, is een eindeloze lus. Laat één download voor iedereen gelden (`needArch` in `index.html` geeft tijdens het laden aan iedereen dezelfde belofte).
- Wat als het bestand nooit komt (fout, 404, geen netwerk)? De pagina moet dan nog steeds werken met wat er is.
- Verandert er iets onder de vinger van de bezoeker als het bestand later binnenkomt (lijst opnieuw getekend, eerste klik weg)? `goLoad` in `index.html` tekent bewust niets zelf.

## 2. Controles zonder Node

Op de Mac staat geen Node, dus de build met al zijn controles draait pas op GitHub. Dit vangt de gewone fouten in seconden:

```bash
python3 -I tools/check.py
```

| Onderdeel | Wat het nakijkt | Als het faalt |
|---|---|---|
| `syntax` | De scripts in `index.html` compileren (met `jsc`, op Windows met `node`), er staan geen inline event handlers in de HTML (de CSP blokkeert die), en `worker.js`, `server.mjs`, `seo.mjs`, `archive.mjs`, `feeds.mjs` en de scripts in `public/` compileren (als module waar het een module is; er draait niets) | De melding noemt regel en fout in het samengevoegde scriptbestand of het bestand zelf; de handler-melding toont het stukje HTML |
| `keys` | Elke sleutel van `EN` staat in alle 18 `public/ui-*.json`, elk bestand is geldige JSON, en `{n}`-achtige invulplekken kloppen met het Engels | Zet de ontbrekende sleutel in elk bestand (zelfde inspringing, na dezelfde buurman); de build stopt anders ook |
| `version` | De versie die de build publiceert (`v` in `news.json`, `data-v` op de tekstpagina's); met `--wait` wacht het tot de live site hem heeft uit een build van ná je push. Let op: alleen `index.html`, `ui-*.json`, `tools.json` en `updates.json` tellen mee in de versie. Een push die alleen `worker.js`, `server.mjs`, `seo.mjs`, `public/*.js` of `tools/` raakt, verandert hem niet; `--wait` zegt dat dan en wacht op de bouwtijd. Wil je zeker weten dat jouw wijziging er staat, zoek dan op de live pagina naar een woord dat alleen in de nieuwe versie voorkomt (een woord dat ook in de oude versie staat, zoals een deel van een bestaande naam, geeft een vals "live") | Niet live na 12 minuten: kijk in de Actions op GitHub |
| `privacy` | Het commitadres is het noreply-adres van GitHub, en in de niet-gecommitte wijzigingen (ook nieuwe bestanden) staat geen e-mailadres | Haal het adres weg; alleen het noreply-adres en dat van Claude mogen. Groen is niet de hele check: lees de diff zelf ook na op namen van makers en bronnen, account-ID's en sleutels (`CLAUDE.md`, Privacy) |

Losse onderdelen: `python3 -I tools/check.py syntax` enzovoort.

Een regel in de Worker die alleen rekent (zoals `motwChoose`, de keuze van de Maker van de week) kun je zonder Node droog testen: haal de functie met een regex uit `worker.js`, maak hem met `new Function` aan in `jsc`, en draai hem op de live `news.json`, `archive.json` en `/api/top` (download die eerst met de eerlijke user-agent naar een lege map). Zo test je de echte code, niet een kopie. De Worker zelf draait hier niet; wat met de opslag praat, controleer je na het live zetten (`/api/top` geeft nog hetzelfde antwoord, en de beheerpagina laat onder Site > Meldingen geen fout zien).

Een rekenregel apart testen (zoals `epOf`, `seriesOf`, `inSeries` of `pickWork`): kopieer de functies naar een klein testbestand met een paar vaste gevallen en draai dat met `jsc`:

```bash
/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc test.js
```

Schrijf per geval één regel met wat je verwacht, ook de randgevallen (leeg, één element, verkeerde volgorde, een gat in de nummering). Zulke testbestanden horen in de scratchmap, niet in de repo.

## 3. De site op een trage verbinding

```bash
python3 -I tools/slowsite.py
```

Dan open je http://127.0.0.1:8801/ in de browser. Alles komt van de live site, maar `news.json` en `older.json` (het archief voor de pagina) komen 10 seconden later (`--delay 4` voor 4 seconden). Er kan geen video laden, dus er speelt geen geluid. Er telt niets mee op de live site: alles wat de pagina opstuurt (stemmen, bezoek, volgen, sync, vertalen) wordt lokaal beantwoord en niet doorgestuurd, en elke aanvraag draagt de test-user-agent, die de Worker niet meetelt.

Wat je in de eerste seconden doet, vóór de bestanden binnen zijn:

1. **De eerste tik.** Laad de pagina en tik meteen op een kaart. Gaat de speler open? Blijft de pagina reageren? (`goLoad` start het archief pas bij de eerste aanraking, dus juist de eerste tik is het risicomoment.)
2. **De speler.** Open een video, ga naar de volgende en de vorige, sluit hem. Open een video die een aflevering van een serie is (Ep., Part, Deel in de titel). Komt de rij "More from makers" netjes? Met de hand lukt dat niet binnen de vertraging; doe het vanuit de console van de browser (of het JavaScript-gereedschap van de ingebouwde browser), meteen na het laden:

   ```js
   goLoad(); const it = data.items.find((i) => epOf(i)); setTimeout(() => openPlayer([it], it.link), 300);
   ```

   De variabelen en functies van de pagina (`data`, `pl`, `arch`, `archP`, `goLoad`, `openPlayer`, `playAt`, `closePlayer`, `epOf`, `seriesOf`) zijn in de console met hun kale naam te bereiken, niet als `window.x`. Komt zo'n aanroep nooit terug (het gereedschap loopt vast op een time-out), dan is dát de bevriezing.
3. **Zoeken.** Typ iets in het zoekveld terwijl het nieuws nog laadt. Komen de resultaten alsnog als het binnen is?
4. **Taal en hartje.** Kies een taal en zet een favoriet. Vertalingen komen in de nabouw niet (de aanvraag wordt niet doorgestuurd, tenzij `--forward /api/translate`); de pagina moet daar rustig op reageren.
5. **Na de vertraging.** Komt de pagina compleet, zonder dat kaarten verspringen of de eerste klik verloren gaat? Geen andere fouten in de console dan de bekende ruis hieronder?
6. **Telefoon en computer.** Allebei: een telefoonvenster van 375 bij 812 en een computer van 1024 breed. Telefoon-screenshots met headless Chrome kloppen niet; gebruik een echte mobiele viewport.

Wat de nabouw niet kan, en bekende ruis:

- **Geen CSP.** De nabouw stuurt de Content-Security-Policy van de live site niet mee (de pagina is immers aangepast). Een nieuwe externe host, een geblokkeerd plaatje of script zie je dus alleen op de live site; inline event handlers vangt `check.py syntax` wel.
- **De service worker.** In de ingebouwde browser van de app staat bij elke lading "An unknown error occurred when fetching the script": dat is `sw.js` (alleen voor meldingen), die deze browser niet toelaat. Dezelfde fout staat daar ook op de live site, dus hij zegt niets over je wijziging. Gewone browsers hebben hem niet.
- **Vertalingen en al het andere van `/api/`.** Alles naar `/api/` wordt lokaal met een leeg antwoord afgedaan, behalve `/api/top` en `/api/visits` (alleen lezen, de Worker telt ze nergens). Vertalingen komen dus niet, stemmen en volgen doen niets, de synccode werkt niet. Wil je dat toch testen, zet dan `--forward /api/translate` (of een andere route) erbij; met de test-user-agent telt het niet mee in de cijfers, maar vertalingen kosten wel van het dagbudget.

Een fix aan `index.html` testen zonder build, op de Mac:

```bash
python3 -I tools/slowsite.py --patch
```

Dan ligt je niet-gecommitte wijziging aan `index.html` over de live pagina heen. Elke wijziging moet precies één keer in de live pagina passen; het script zegt welke niet pasten (bijvoorbeeld een regel die de build zelf verandert). Zo is de bevriezing van 22 december bevestigd én de fix bewezen, in dezelfde nabouw.

Regels bij elke browsertest, ook in de ingebouwde browser van de app:

- Geen geluid: laat de video standaard niet laden (`--media` alleen als het echt moet, en dan de speler meteen weer sluiten). De speler speelt anders op de computer van Rodney.
- Sluit de speler na elke test en controleer dat (`#player` verborgen, geen iframe meer). Zet de viewport terug op computer. Sluit het tabblad of laat het op een lege pagina staan.
- Test nooit in een lus tegen de live `/api/`-routes met daglimieten (`/api/preview` bijvoorbeeld): die tellen per internetaansluiting.

## 4. Live zetten en nakijken

1. `python3 -I tools/check.py` is groen, ook `privacy`.
2. Commit en push naar `main`. De GitHub Action bouwt en zet live (3 tot 6 minuten).
3. `python3 -I tools/check.py version --wait` tot de nieuwe versie live staat. Vraag niet de GitHub-API af (60 per uur zonder login).
4. Kijk op de live site naar precies de wijziging, op computer en telefoon. Speler daarna dicht, tabblad dicht.
5. Nieuwe functie? Zet een regel bovenaan in `public/updates.json` en pas `CLAUDE.md` aan.

## Checklist

Kopieer dit in je antwoord en vink af wat je echt gedaan hebt; schrijf erbij wat je niet kon nakijken.

- [ ] Vóór het bouwen bedacht wat er gebeurt terwijl `news.json` en `archive.json` nog laden
- [ ] `python3 -I tools/check.py` groen (syntax, keys, version, privacy)
- [ ] Rekenregels apart getest met `jsc` (als er rekenregels bij zijn)
- [ ] Traag getest met `tools/slowsite.py`: eerste tik, speler, zoeken, taal, hartje, na de vertraging
- [ ] Telefoon (375 breed) én computer (1024 breed)
- [ ] Speler gesloten, viewport terug, tabblad dicht, geen geluid gespeeld
- [ ] Gepusht, `check.py version --wait` zag de nieuwe versie, en de wijziging op de live site bekeken
