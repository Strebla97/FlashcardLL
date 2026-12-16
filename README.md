# FlashcardLL

## Woorden aanpassen of toevoegen

Lijsten staan in `words/<taal>/<niveau>/<soort>.txt`.

- `words/nl/` is de basis, één woord per regel: `de hond`.
- Andere talen koppelen aan precies diezelfde regel: `de hond = dog` (en), `de hond = el perro` (es).
- Twee betekenissen? Maak twee regels: `de bank (meubel)` en `de bank (geld)`.

Een nieuwe taal: map `words/<code>/` maken en de code in `decks.js` bij `languageNames` zetten. Een nieuwe soort lijst zet je ook in `decks.js`.

## Opbouw

`index.html` (schermen), `style.css`, `app.js` (bediening), `cards.js` (logica), `texts.js` (menuteksten per taal), `decks.js` (lijst met woordbestanden).

Lokaal proberen: `python3 -m http.server 8000` en open http://localhost:8000. Test: `node test.js`.

## Bronnen van de woordenlijsten

Niet-commercieel gebruik; de lijsten in `words/` vallen onder CC BY-NC-SA 4.0.

- Niveaus en woordsoorten: [NT2Lex](https://cental.uclouvain.be/cefrlex/nt2lex) (Tack, François, Desmet & Fairon, 2018), CC BY-NC-SA 4.0
- Lidwoorden en Engelse en Spaanse vertalingen (automatisch overgenomen, daarna nagekeken): [Wiktionary](https://en.wiktionary.org) via [kaikki.org](https://kaikki.org), CC BY-SA
- Frequentie (B2–C2, aanvulling, en keuze van het Spaanse woord): [FrequencyWords](https://github.com/hermitdave/FrequencyWords), CC BY-SA 4.0
