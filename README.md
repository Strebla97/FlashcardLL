# FlashcardLL

## Woorden aanpassen of toevoegen

Lijsten staan in `words/<taal>/<niveau>/<soort>.txt`.

- `words/nl/` is de basis, één woord per regel: `de hond`.
- Andere talen koppelen aan precies diezelfde regel: `de hond = dog` (en), `de hond = el perro` (es).
- Twee betekenissen? Maak twee regels: `de bank (meubel)` en `de bank (geld)`.

## Zinnen om te ontleden

`redekundig-ontleden.txt` (zinsdelen) en `taalkundig-ontleden.txt` (woordsoorten) staan per niveau in dezelfde mappen. Elke zin gebruikt alleen woorden uit de lijsten van dat niveau (of lager); het niveau is dat van het moeilijkste woord.

- In `words/nl/` staat achter `=` wat je kunt ontleden: `De hond eet het brood. = ow: De hond | pv: eet | lv: het brood`. Elk onderdeel wordt een kaart.
- Een onderdeel moet als heel woord in de zin staan. Staat het er twee keer in, schrijf dan `de#2` voor de tweede. Een gezegde dat uit stukken bestaat schrijf je als `wil+kopen`.
- Codes voor redekundig: `pv` `wg` `ng` `ow` `lv` `mwv` `vv` `bwb` `bijst` `bvg`. Voor taalkundig: `zww` `hww` `kww` `zn` `bn` `lw` `pvnw` `bzvnw` `aanwvnw` `vrvnw` `btrvnw` `vz` `vw` `tw` `bw` `tsw` (zie `partLabels` in `cards.js`).
- In `words/en/` en `words/es/` staat alleen de vertaling: `De hond eet het brood. = The dog eats the bread.`
- Woorden en zinnen kun je niet samen oefenen. Ontleden kan alleen vanuit het Nederlands; de vertaling erna is een keuze.

Een nieuwe taal: map `words/<code>/` maken en de code in `decks.js` bij `languageNames` zetten. Een nieuwe soort lijst zet je ook in `decks.js`.

## Opbouw

`index.html` (schermen), `style.css`, `app.js` (bediening), `cards.js` (logica), `texts.js` (menuteksten per taal), `decks.js` (lijst met woordbestanden).

Lokaal proberen: `python3 -m http.server 8000` en open http://localhost:8000. Test: `node test.js`.

## Bronnen van de woordenlijsten

Niet-commercieel gebruik; de lijsten in `words/` vallen onder CC BY-NC-SA 4.0.

- Niveaus en woordsoorten: [NT2Lex](https://cental.uclouvain.be/cefrlex/nt2lex) (Tack, François, Desmet & Fairon, 2018), CC BY-NC-SA 4.0
- Lidwoorden en Engelse en Spaanse vertalingen (automatisch overgenomen, daarna nagekeken): [Wiktionary](https://en.wiktionary.org) via [kaikki.org](https://kaikki.org), CC BY-SA
- Frequentie (B2–C2, aanvulling, en keuze van het Spaanse woord): [FrequencyWords](https://github.com/hermitdave/FrequencyWords), CC BY-SA 4.0
