// Logica zonder scherm, zodat test.js alles kan controleren.

// Regel: 'Nederlands woord' of, in een andere taal, 'Nederlands woord = vertaling'.
// Bij zinnen staan in de Nederlandse lijst achter '=' de onderdelen om te ontleden: 'De hond eet. = ow: De hond | pv: eet'.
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
  return parseLines(dutchText).flatMap(([key, notes]) => {
    const [, article = '', word = key] = (notes === undefined && key.match(/^(de|het) (.+)$/i)) || [];   // een zin begint niet met een lidwoord van een woord
    const entry = { article: article.toLowerCase(), word, from: fromWord(key), to: toWord(key), ...notes !== undefined && { notes } };
    return entry.from && entry.to ? [entry] : [];
  });
};

// Ontleden: de benamingen waaruit je kiest. Een zin heeft in de lijst de korte code (pv, ow, zn...).
const partLabels = {
  redekundig: [['pv', 'Persoonsvorm', 'Onderwerp en gezegde'], ['wg', 'Werkwoordelijk gezegde', 'Onderwerp en gezegde'], ['ng', 'Naamwoordelijk gezegde', 'Onderwerp en gezegde'], ['ow', 'Onderwerp', 'Onderwerp en gezegde'],
    ['lv', 'Lijdend voorwerp', 'Voorwerpen'], ['mwv', 'Meewerkend voorwerp', 'Voorwerpen'], ['vv', 'Voorzetselvoorwerp', 'Voorwerpen'],
    ['bwb', 'Bijwoordelijke bepaling', 'Bepalingen'], ['bijst', 'Bijstelling', 'Bepalingen'], ['bvg', 'Bepaling van gesteldheid', 'Bepalingen']],
  taalkundig: [['zww', 'Zelfstandig werkwoord', 'Werkwoorden'], ['hww', 'Hulpwerkwoord', 'Werkwoorden'], ['kww', 'Koppelwerkwoord', 'Werkwoorden'],
    ['zn', 'Zelfstandig naamwoord', 'Naamwoorden'], ['bn', 'Bijvoeglijk naamwoord', 'Naamwoorden'], ['lw', 'Lidwoord', 'Naamwoorden'],
    ['pvnw', 'Persoonlijk voornaamwoord', 'Voornaamwoorden'], ['bzvnw', 'Bezittelijk voornaamwoord', 'Voornaamwoorden'], ['aanwvnw', 'Aanwijzend voornaamwoord', 'Voornaamwoorden'],
    ['vrvnw', 'Vragend voornaamwoord', 'Voornaamwoorden'], ['btrvnw', 'Betrekkelijk voornaamwoord', 'Voornaamwoorden'],
    ['vz', 'Voorzetsel', 'Overige woorden'], ['vw', 'Voegwoord', 'Overige woorden'], ['tw', 'Telwoord', 'Overige woorden'], ['bw', 'Bijwoord', 'Overige woorden'], ['tsw', 'Tussenwerpsel', 'Overige woorden']],
};

// Zoals op school geschreven; een spatie is een regelafbreking: 'aanw. vnw.' staat onder elkaar.
const abbreviations = { zww: 'zelfst. ww.', hww: 'hulp ww.', kww: 'kopp. ww.', zn: 'zelfst. nw.', bn: 'bijv. nw.', lw: 'lw.', pvnw: 'pers. vnw.', bzvnw: 'bez. vnw.',
  aanwvnw: 'aanw. vnw.', vrvnw: 'vrag. vnw.', btrvnw: 'betr. vnw.', vz: 'vz.', vw: 'vw.', tw: 'tw.', bw: 'bw.', tsw: 'tsw.', bijst: 'bijst.' };

const parseNotes = notes => notes.split('|').map(note => note.trim()).filter(Boolean).map(note => [note.slice(0, note.indexOf(':')).trim(), note.slice(note.indexOf(':') + 1).trim()]);

// Zoekt een onderdeel in de zin: hele woorden, 'de#2' is de tweede 'de', 'wil+kopen' zijn twee losse stukken. Geeft [[begin, eind], ...] of null.
const isLetter = character => character !== undefined && /\p{L}/u.test(character);
const locate = (sentence, spec) => {
  const ranges = [];
  for (const segment of spec.split('+')) {
    const [, text, nth = '1'] = segment.match(/^(.*?)(?:#(\d+))?$/);
    let count = 0, found = null;
    for (let at = sentence.indexOf(text); at !== -1 && !found; at = sentence.indexOf(text, at + 1)) {
      if (!isLetter(sentence[at - 1]) && !isLetter(sentence[at + text.length]) && ++count === Number(nth)) found = [at, at + text.length];
    }
    if (!found) return null;
    ranges.push(found);
  }
  return ranges.sort((a, b) => a[0] - b[0]);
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
  // Woorden en zinnen zijn niet te combineren; kies je beide, dan is het niet klaar om te starten.
  const kinds = unique(chosenDecks.map(deck => deck.kind));
  const mixed = kinds.length > 1, sentences = kinds[0] === 'sentences' && !mixed;
  const modes = wanted.from === wanted.to
    ? [['word', 'Alleen het woord']]
    : [['flip', 'Klik voor de vertaling'], ['both', 'Vertaling staat erbij'], ['word', t('Alleen het woord in het {language}').replace('{language}', t(names[wanted.to]))]];
  if ((wanted.to === 'nl' || wanted.from === 'nl') && hasNouns && !sentences) modes.push(['quiz', 'Lidwoord kiezen']);
  if (sentences && wanted.from === 'nl') modes.unshift(['parse', 'Woord in de zin ontleden']);
  const mode = modes.some(([id]) => id === wanted.mode) ? wanted.mode : modes[0][0];

  return {
    levels, topics, chosenDecks, modes, mode,
    canHideArticles: mode !== 'quiz' && hasNouns && !sentences,
    canTranslateParse: mode === 'parse' && wanted.to !== 'nl',
    sentences, mixed,
    ready: chosenDecks.length > 0 && !mixed && (mode !== 'quiz' || wanted.quizzes.length > 0),
  };
};

// Maakt van gekoppelde woorden de kaarten voor deze manier van oefenen.
const makeCards = (entries, { from, to, mode, articles, quizzes: chosen, parseTranslate }) => {
  if (mode === 'parse') {
    return entries.flatMap(entry => parseNotes(entry.notes ?? '').flatMap(([code, spec]) => {
      const options = Object.values(partLabels).find(labels => labels.some(([id]) => id === code));
      const ranges = locate(entry.from, spec);
      if (!options || !ranges) return [];
      return [{ question: entry.from, sentence: true, parse: { spec, ranges }, options: options.map(([id]) => id), answer: code, ...parseTranslate && to !== 'nl' && { translation: entry.to } }];
    }));
  }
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
  const show = (language, text, sentence) => {
    if (articles || sentence) return text;
    const pattern = { nl: /^(de|het) /i, es: /^(el|la|los|las) /i }[language];
    return pattern ? text.replace(pattern, '') : text;
  };
  // Zelfde vraag voor meer woorden: een kaart met alle goede antwoorden.
  const answers = new Map(), sentenceCards = new Set();
  for (const entry of entries) {
    const sentence = entry.notes !== undefined;
    const question = show(from, entry.from, sentence), answer = show(to, entry.to, sentence);
    if (sentence) sentenceCards.add(mode === 'word' ? answer : question);
    if (mode === 'word') answers.set(answer);
    else answers.set(question, (answers.get(question) ?? new Set()).add(answer));
  }
  return [...answers].map(([question, found]) => {
    const card = !found ? { question } : mode === 'both' ? { question, shown: [...found].join(' / ') } : { question, answer: [...found].join(' / ') };
    return sentenceCards.has(question) ? { ...card, sentence: true } : card;
  });
};

const shuffle = list => {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
};

// Een kaart die je niet (helemaal) wist komt in dezelfde ronde nog max 2 keer terug, op een willekeurige plek maar niet direct.
const nextQueue = (queue, grade) => {
  const [card, ...rest] = queue;
  if (grade !== 'known' && (card.repeats ?? 0) < 2) {
    card.repeats = (card.repeats ?? 0) + 1;
    const first = Math.min(1, rest.length);
    rest.splice(first + Math.floor(Math.random() * (rest.length - first + 1)), 0, card);
  }
  return rest;
};

// Voortgang: elke kaart zit in een bakje: 'unknown' (wist ik niet), 'almost' (wist ik bijna) of 'known' (wist ik).
// Alleen het eerste antwoord op een kaart in een ronde bepaalt het bakje. Een kaart zonder bakje is nieuw.
// Met en zonder lidwoord is een andere vraag, dus ook een andere kaart.
const cardId = (card, { from, to, articles }) => card.parse ? `parse|${card.answer}|${card.parse.spec}|${card.question}`
  : card.choices ? `quiz|${card.word}` : `${from}>${to}${articles ? '' : '|zonder lidwoord'}|${card.question}`;
const boxes = ['unknown', 'almost', 'known'];
const isKnown = (progress, id) => progress[id]?.box === 'known';
const record = (progress, id, box) => { progress[id] = { box, seen: Date.now() }; };
// Oude opslag had per kaart een getal (keer goed); dat telt als 'wist ik'.
const loadProgress = raw => Object.fromEntries(Object.entries(raw ?? {}).flatMap(([id, value]) =>
  typeof value === 'number' ? [[id, { box: 'known', seen: 0 }]] : boxes.includes(value?.box) ? [[id, { box: value.box, seen: Number(value.seen) || 0 }]] : []));

// Een ronde: ongeveer 50% nieuw, 30% wist ik bijna en 20% wist ik niet (de langst niet geziene eerst).
// Is een groep te klein, dan vullen nieuw, bijna, niet en tot slot wist ik de rest aan.
const roundMix = [0.5, 0.3];
const nextRound = (cards, progress, wanted, size) => {
  const stored = card => progress[cardId(card, wanted)];
  const inBox = box => cards.filter(card => stored(card)?.box === box).sort((a, b) => stored(a).seen - stored(b).seen);
  const groups = [shuffle(cards.filter(card => !stored(card))), inBox('almost'), inBox('unknown'), shuffle(inBox('known'))];
  const wants = roundMix.map(share => Math.round(share * size));
  wants.push(size - wants[0] - wants[1]);
  const round = wants.flatMap((want, index) => groups[index].splice(0, want));
  return shuffle([...round, ...groups.flat().slice(0, size - round.length)]);
};

// Grote rondes ('blokken'): de kaarten van een keuze in vaste volgorde, in stukken van `size` (0 = alles in één blok).
const chunk = (list, size) => size ? Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size)) : [list];
// Blokken blijven zoals ze zijn als er woorden bijkomen: de opgeslagen indeling (lijsten met kaart-id's) blijft staan.
// Nieuwe woorden vullen eerst het laatste blok aan tot `size`, de rest begint nieuwe blokken. Verdwenen woorden vallen uit hun blok.
const assignBlocks = (cards, saved, size, wanted) => {
  if (!size) return { blocks: [cards], ids: [cards.map(card => cardId(card, wanted))] };   // 'Alles': één blok, met id's zodat het te resetten is
  const byId = new Map(cards.map(card => [cardId(card, wanted), card]));
  const kept = (Array.isArray(saved) ? saved : []).filter(Array.isArray).map(ids => ids.filter(id => byId.has(id))).filter(ids => ids.length);
  const placed = new Set(kept.flat());
  const added = cards.map(card => cardId(card, wanted)).filter(id => !placed.has(id));
  if (kept.length) kept.at(-1).push(...added.splice(0, Math.max(0, size - kept.at(-1).length)));
  const ids = [...kept, ...chunk(added, size)].filter(list => list.length);
  return { blocks: ids.map(list => list.map(id => byId.get(id))), ids };
};
const boxCounts = (cards, progress, wanted) => {
  const counts = { known: 0, almost: 0, unknown: 0, fresh: 0 };
  for (const card of cards) counts[progress[cardId(card, wanted)]?.box ?? 'fresh']++;
  return counts;
};

if (typeof module !== 'undefined') module.exports = { parseLines, joinWords, quizzes, choicesFor, makeCards, shuffle, nextQueue, cardId, isKnown, record, loadProgress, nextRound, chunk, assignBlocks, boxCounts, partLabels, abbreviations, parseNotes, locate };
