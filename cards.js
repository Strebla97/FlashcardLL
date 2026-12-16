const parseLines = text => text.split('\n').map(line => line.trim()).filter(line => line && !line.startsWith('#'));

// Een regel '## Naam' zet alle kaarten eronder in die groep.
const spanishCards = text => {
  let group = 'Overig';
  return text.split('\n').map(line => line.trim()).flatMap(line => {
    if (line.startsWith('##')) group = line.slice(2).trim();
    if (!line || line.startsWith('#')) return [];
    const [question, answer] = line.split('=').map(part => part?.trim());
    return question && answer ? [{ question, answer, group }] : [];
  });
};

// Per soort vraag: het antwoord voor een de-woord en voor een het-woord.
const wordGroups = [
  { hint: 'Lidwoord', choices: ['de', 'het'] },
  { hint: 'Dichtbij', choices: ['deze', 'dit'] },
  { hint: 'Ver weg', choices: ['die', 'dat'] },
];

const dutchCards = text => parseLines(text).flatMap(line => {
  const match = line.match(/^(de|het)\s+(.+)$/i);
  if (!match) return [];
  const index = match[1].toLowerCase() === 'de' ? 0 : 1;
  return wordGroups.map(({ hint, choices }) => ({ word: match[2], hint, choices, answer: choices[index], group: choices[index] }));
});

const shuffle = list => {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
};

// Fout beantwoorde kaart komt na een paar andere terug.
const nextQueue = (queue, correct) => {
  const [card, ...rest] = queue;
  if (!correct) rest.splice(3, 0, card);
  return rest;
};

if (typeof module !== 'undefined') module.exports = { spanishCards, dutchCards, shuffle, nextQueue };
