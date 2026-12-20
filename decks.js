// Welke talen en woordenlijsten er zijn. words/<taal>/<niveau>/<soort>.txt
// words/nl is de basis; elke andere taal koppelt daaraan met 'Nederlands woord = vertaling'.
const languageNames = { nl: 'Nederlands', en: 'Engels', es: 'Spaans' };

const languageFlags = { nl: '🇳🇱', en: '🇬🇧', es: '🇪🇸' };

// kind: 'words' (woorden vertalen) of 'sentences' (zinnen: vertalen of ontleden). Die twee soorten zijn niet te combineren.
const allLevels = ['a1', 'a2', 'b1', 'b2', 'c1', 'c2'];
const decks = [
  ['zelfstandige-naamwoorden', 'Zelfstandige naamwoorden', allLevels, 'words'],
  ['werkwoorden', 'Werkwoorden', allLevels.slice(0, 5), 'words'],
  ['bijvoeglijke-naamwoorden', 'Bijvoeglijke naamwoorden', allLevels.slice(0, 5), 'words'],
  ['redekundig-ontleden', 'Redekundig ontleden', allLevels, 'sentences'],
  ['taalkundig-ontleden', 'Taalkundig ontleden', allLevels, 'sentences'],
].flatMap(([name, topic, levels, kind]) => levels.map(level => ({ name, topic, level, kind })));

const deckFile = (language, { name, level }) => `words/${language}/${level}/${name}.txt`;

if (typeof module !== 'undefined') module.exports = { languageNames, decks, deckFile };
