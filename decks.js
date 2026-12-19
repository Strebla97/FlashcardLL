// Welke talen en woordenlijsten er zijn. words/<taal>/<niveau>/<soort>.txt
// words/nl is de basis; elke andere taal koppelt daaraan met 'Nederlands woord = vertaling'.
const languageNames = { nl: 'Nederlands', en: 'Engels', es: 'Spaans' };

const languageFlags = { nl: '🇳🇱', en: '🇬🇧', es: '🇪🇸' };

const decks = [
  ['zelfstandige-naamwoorden', 'Zelfstandige naamwoorden', ['a1', 'a2', 'b1', 'b2', 'c1', 'c2']],
  ['werkwoorden', 'Werkwoorden', ['a1', 'a2', 'b1', 'b2', 'c1']],
  ['bijvoeglijke-naamwoorden', 'Bijvoeglijke naamwoorden', ['a1', 'a2', 'b1', 'b2', 'c1']],
].flatMap(([name, topic, levels]) => levels.map(level => ({ name, topic, level })));

const deckFile = (language, { name, level }) => `words/${language}/${level}/${name}.txt`;

if (typeof module !== 'undefined') module.exports = { languageNames, decks, deckFile };
