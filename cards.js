// Logica zonder scherm, zodat test.js alles kan controleren.

// Regel: 'Nederlands woord' of, in een andere taal, 'Nederlands woord = vertaling'.
const parseLines = text => text.split('\n').map(line => line.trim()).filter(line => line && !line.startsWith('#'))
  .map(line => line.split('=').map(part => part.trim()));

// Koppelt de lijsten van twee talen via het Nederlandse woord; alleen woorden die in beide bestaan.
const joinWords = (dutchText, { from, to }, fromText, toText) => {
  const lookup = (language, text) => {
    if (language === 'nl') return key => key;
    const translations = new Map(parseLines(text));
    return key => translations.get(key);
  };
  const fromWord = lookup(from, fromText), toWord = lookup(to, toText);
  return parseLines(dutchText).flatMap(([key]) => {
    const [, article = '', word = key] = key.match(/^(de|het) (.+)$/i) ?? [];
    const entry = { article: article.toLowerCase(), word, from: fromWord(key), to: toWord(key) };
    return entry.from && entry.to ? [entry] : [];
  });
};

// Elk lidwoord is los te kiezen; `article` is het lidwoord dat het woord zelf heeft (de of het).
const quizzes = [['de', 'het'], ['deze', 'dit'], ['die', 'dat']].flatMap(choices => choices.map((id, index) =>
  ({ id, choices, article: ['de', 'het'][index] })));

const unique = list => [...new Set(list)];
const nounTopic = 'Zelfstandige naamwoorden';

// Past de keuzes op elkaar aan: geeft per stap wat er kan, en de keuze die daarbij geldig is.
const choicesFor = (decks, names, wanted, t = text => text) => {
  const levels = unique(decks.map(deck => deck.level));
  const chosenLevels = levels.filter(level => wanted.levels.includes(level));
  const inLevels = decks.filter(deck => chosenLevels.includes(deck.level));

  const topics = unique(inLevels.map(deck => deck.topic));
  const chosenTopics = topics.filter(topic => !wanted.offTopics.includes(topic));
  const chosenDecks = inLevels.filter(deck => chosenTopics.includes(deck.topic));

  const hasNouns = chosenTopics.includes(nounTopic);
  const modes = wanted.from === wanted.to
    ? [['word', 'Alleen het woord']]
    : [['flip', 'Klik voor de vertaling'], ['both', 'Vertaling staat erbij'], ['word', t('Alleen het woord in het {language}').replace('{language}', t(names[wanted.to]))]];
  if ((wanted.to === 'nl' || wanted.from === 'nl') && hasNouns) modes.push(['quiz', 'Lidwoord kiezen']);
  const mode = modes.some(([id]) => id === wanted.mode) ? wanted.mode : modes[0][0];

  return {
    levels, topics, chosenDecks, modes, mode,
    canHideArticles: mode !== 'quiz' && hasNouns,
    ready: chosenDecks.length > 0 && (mode !== 'quiz' || wanted.quizzes.length > 0),
  };
};

// Maakt van gekoppelde woorden de kaarten voor deze manier van oefenen.
const makeCards = (entries, { from, to, mode, articles, quizzes: chosen }) => {
  if (mode === 'quiz') {
    const active = quizzes.filter(quiz => chosen.includes(quiz.id));
    return entries.flatMap(({ article, word, to: translation }) => {
      const fits = active.filter(quiz => quiz.article === article);
      if (!fits.length) return [];
      const quiz = fits[Math.floor(Math.random() * fits.length)];
      // Oefenen van Nederlands naar een andere taal: na het lidwoord volgt de vertaling.
      return [{ question: `___ ${word}`, word, choices: quiz.choices, answer: quiz.id, ...(from === 'nl' && to !== 'nl' && { translation }) }];
    });
  }
  const show = (language, text) => {
    if (articles) return text;
    const pattern = { nl: /^(de|het) /i, es: /^(el|la|los|las) /i }[language];
    return pattern ? text.replace(pattern, '') : text;
  };
  // Zelfde vraag voor meer woorden: een kaart met alle goede antwoorden.
  const answers = new Map();
  for (const entry of entries) {
    const question = show(from, entry.from), answer = show(to, entry.to);
    if (mode === 'word') answers.set(answer);
    else answers.set(question, (answers.get(question) ?? new Set()).add(answer));
  }
  return [...answers].map(([question, found]) => {
    if (!found) return { question };
    const answer = [...found].join(' / ');
    return mode === 'both' ? { question, shown: answer } : { question, answer };
  });
};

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

// Voortgang: per kaart het aantal keer achter elkaar goed (bij de eerste poging in een ronde).
// Een kaart telt als geleerd na `knownAfter` keer goed; hij komt dan niet meer in nieuwe rondes.
const knownAfter = 1;
// Met en zonder lidwoord is een andere vraag, dus ook een andere kaart.
const cardId = (card, { from, to, articles }) => card.choices ? `quiz|${card.word}` : `${from}>${to}${articles ? '' : '|zonder lidwoord'}|${card.question}`;
const isKnown = (progress, id) => (progress[id] ?? 0) >= knownAfter;
const record = (progress, id, correct) => { if (correct) progress[id] = (progress[id] ?? 0) + 1; else delete progress[id]; };
const nextRound = (cards, progress, wanted, size) => shuffle(cards.filter(card => !isKnown(progress, cardId(card, wanted)))).slice(0, size);

if (typeof module !== 'undefined') module.exports = { parseLines, joinWords, quizzes, choicesFor, makeCards, shuffle, nextQueue, cardId, isKnown, record, nextRound };
