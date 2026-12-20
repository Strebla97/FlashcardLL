const assert = require('node:assert');
const fs = require('node:fs');
const { languageNames, decks, deckFile } = require('./decks.js');
const { parseLines, joinWords, choicesFor, makeCards, nextQueue, cardId, isKnown, record, loadProgress, nextRound, chunk, assignBlocks, boxCounts, partLabels, parseNotes, locate } = require('./cards.js');

assert.deepStrictEqual(parseLines('# x\nhet huis = house\nlopen\n'), [['het huis', 'house'], ['lopen']]);
assert.deepStrictEqual(nextQueue([{ n: 1 }, { n: 2 }], 'known').map(card => card.n), [2]);
{
  // Niet geweten: max 2 keer terug in de ronde, nooit direct achter zichzelf, daarna klaar
  const card = { n: 1 }, others = [{ n: 2 }, { n: 3 }, { n: 4 }];
  let queue = [card, ...others], shown = 0;
  while (queue.length) { const was = queue[0]; if (was === card) shown++; queue = nextQueue(queue, 'unknown'); if (was === card && queue[0] === card && queue.length > 1) assert.fail('direct achter zichzelf'); }
  assert.strictEqual(shown, 3);
}

const dutch = 'de hond\nlopen\nde aap';
const english = 'de hond = dog\nlopen = to walk';
const spanish = 'de hond = el perro\nde aap = el mono';
assert.deepStrictEqual(joinWords(dutch, { from: 'en', to: 'es' }, english, spanish), [{ article: 'de', word: 'hond', from: 'dog', to: 'el perro' }]);
assert.strictEqual(joinWords(dutch, { from: 'nl', to: 'nl' }).length, 3);

const wanted = { from: 'en', to: 'nl', levels: ['c2'], offTopics: ['Redekundig ontleden', 'Taalkundig ontleden'], mode: null, articles: true, quizzes: ['die'] };
const choose = changes => choicesFor(decks, languageNames, { ...wanted, ...changes });
assert.deepStrictEqual(choose().topics, ['Zelfstandige naamwoorden', 'Redekundig ontleden', 'Taalkundig ontleden']); // C2 heeft geen werkwoorden
assert.deepStrictEqual(choose().modes.map(([id]) => id), ['flip', 'both', 'word', 'quiz']);
assert.deepStrictEqual(choose({ from: 'nl' }).modes.map(([id]) => id), ['word', 'quiz']);
assert.strictEqual(choose({ to: 'es', mode: 'quiz' }).mode, 'flip');
assert.strictEqual(choose({ levels: [] }).ready, false);
// Woorden en zinnen zijn niet te combineren; zinnen ontleed je alleen vanuit het Nederlands
assert.strictEqual(choose({ offTopics: [] }).mixed, true);
assert.strictEqual(choose({ offTopics: [] }).ready, false);
const sentenceChoice = changes => choose({ offTopics: ['Zelfstandige naamwoorden'], from: 'nl', to: 'en', ...changes });
assert.deepStrictEqual(sentenceChoice().modes.map(([id]) => id), ['parse', 'flip', 'both', 'word']);
assert.strictEqual(sentenceChoice().mode, 'parse');
assert.strictEqual(sentenceChoice().canTranslateParse, true);
assert.strictEqual(sentenceChoice({ to: 'nl' }).canTranslateParse, false);
assert.ok(!sentenceChoice({ from: 'en', to: 'nl' }).modes.some(([id]) => id === 'parse' || id === 'quiz'));
assert.strictEqual(sentenceChoice().canHideArticles, false);
assert.strictEqual(choose({ mode: 'quiz', quizzes: [] }).ready, false);

const entries = joinWords(dutch, wanted, english);
const make = changes => makeCards(entries, { ...wanted, ...changes });
assert.deepStrictEqual(make({ mode: 'flip' }), [{ question: 'dog', answer: 'de hond' }, { question: 'to walk', answer: 'lopen' }]);
assert.deepStrictEqual(make({ mode: 'flip', articles: false })[0], { question: 'dog', answer: 'hond' });
assert.deepStrictEqual(make({ mode: 'both' })[0], { question: 'dog', shown: 'de hond' });
assert.deepStrictEqual(make({ mode: 'quiz' }).map(card => card.answer), ['die']);
assert.deepStrictEqual(makeCards([{ article: 'de', word: 'hond', from: 'dog', to: 'el perro' }], { from: 'en', to: 'es', mode: 'flip', articles: false }), [{ question: 'dog', answer: 'perro' }]);

// Twee woorden met dezelfde vertaling worden een kaart
assert.deepStrictEqual(makeCards([{ from: 'matter', to: 'de zaak' }, { from: 'matter', to: 'de affaire' }], { from: 'en', to: 'nl', mode: 'flip', articles: true }),
  [{ question: 'matter', answer: 'de zaak / de affaire' }]);

// Elk bestand hoort bij een taal en lijst uit decks.js, en elke vertaling koppelt aan een Nederlandse regel
const expected = Object.keys(languageNames).flatMap(language => decks.map(deck => deckFile(language, deck)));
const onDisk = fs.readdirSync('words', { recursive: true }).filter(file => file.endsWith('.txt')).map(file => `words/${file}`);
assert.deepStrictEqual(onDisk.filter(file => !expected.includes(file)), []);
const seen = new Set();
for (const deck of decks) {
  const keys = new Set();
  for (const [key, ...rest] of parseLines(fs.readFileSync(deckFile('nl', deck), 'utf8'))) {
    if (deck.kind === 'sentences') {   // 'zin = ow: De hond | pv: eet'; elk onderdeel komt in de zin voor en hoort bij dit onderwerp
      assert.strictEqual(rest.length, 1, `${deck.level} ${key}`);
      const labels = partLabels[deck.name.split('-')[0]].map(([id]) => id);
      const notes = parseNotes(rest[0]);
      assert.ok(notes.length >= 3, `te weinig onderdelen: ${key}`);
      for (const [code, spec] of notes) assert.ok(labels.includes(code) && locate(key, spec), `${deck.level} ${key}: ${code}: ${spec}`);
    } else assert.ok(key && !rest.length, `${deck.level} ${key}`);
    if (deck.name === 'zelfstandige-naamwoorden') assert.match(key, /^(de|het) /);
    const unique = `${deck.name} ${key.toLowerCase()}`;
    assert.ok(!seen.has(unique), `dubbel: ${unique}`);
    seen.add(unique);
    keys.add(key);
  }
  for (const language of Object.keys(languageNames).filter(code => code !== 'nl')) {
    const file = deckFile(language, deck);
    const rows = parseLines(fs.readFileSync(file, 'utf8'));   // een ontbrekend bestand laat de test hier vallen
    assert.strictEqual(new Set(rows.map(([key]) => key)).size, rows.length, `dubbele sleutel: ${file}`);
    for (const [key, translation] of rows) assert.ok(keys.has(key) && translation, `${file}: ${key}`);
  }
}
// Elke menutekst heeft een Engelse en Spaanse vertaling
const { texts } = require('./texts.js');
const source = fs.readFileSync('app.js', 'utf8') + fs.readFileSync('cards.js', 'utf8');
const used = [...source.matchAll(/(?:\bt\(|optionGroup\('\w+', |\['[\w-]+', )'([^']*[A-Z !?][^']*)'/g)].map(match => match[1])
  .concat(Object.values(languageNames), decks.map(deck => deck.topic));
for (const language of ['en', 'es']) {
  assert.deepStrictEqual(used.filter(text => !texts[language][text]), [], language);
  assert.deepStrictEqual(Object.keys(texts[language]), Object.keys(texts.en));
}

// De bediening, met een nagebootste pagina
const vm = require('node:vm');
// Een nagebootste pagina met de gegeven opslag; geeft de pagina terug.
const bootPage = initial => {
  const ids = {};
  const node = () => ({ children: [], style: {}, setAttribute() {}, removeAttribute() {}, append(...c) { this.children.push(...c); }, replaceChildren(...c) { this.children = c; }, focus() {},
    get firstChild() { return this.children[0]; }, querySelector() { return node(); }, classList: { add() {}, toggle() {} }, set id(value) { ids[value] = this; } });
  const stored = { ...initial };
  const page = {
    localStorage: { getItem: key => stored[key], setItem: (key, value) => { stored[key] = value; } },
    document: { addEventListener() {}, documentElement: { style: { setProperty() {} } }, getElementById: id => ids[id] ??= node(), createElement: node }, window: { scrollTo() {} },
    getComputedStyle: () => ({ fontSize: '36px' }),
    setTimeout: () => 0, clearTimeout() {},
    fetch: async file => ({ ok: true, text: async () => fs.readFileSync(file, 'utf8') }),
  };
  vm.createContext(page);
  vm.runInContext(['decks.js', 'texts.js', 'cards.js', 'app.js'].map(file => fs.readFileSync(file, 'utf8')).join('\n').replace(/^if \(typeof module.*$/gm, ''), page);
  return page;
};
const page = bootPage({ 'flashcards-settings': '{"from":"es","levels":["a1"]}' });
vm.runInContext(`(async () => {
  if (wanted.from !== 'es') throw new Error('de laatste keuzes moeten terugkomen');
  wanted.from = 'en'; renderSetup(); if (translateText(wanted.ui, 'Starten') !== 'Starten') throw new Error('de taal van de app volgt Vanuit niet');
  const box = byId('levels-a1');
  box.checked = false;
  box.onchange();
  if (wanted.levels.join() !== 'a1') throw new Error('het laatste niveau moet aan blijven');
  wanted.mode = 'flip'; renderSetup();
  byId('modes-quiz').checked = true; byId('modes-quiz').onchange();
  if (wanted.offTopics.join() !== 'Werkwoorden,Bijvoeglijke naamwoorden,Redekundig ontleden,Taalkundig ontleden') throw new Error('lidwoorden: andere onderwerpen horen uit');
  byId('modes-flip').checked = true; byId('modes-flip').onchange(); wanted.offTopics = [...sentenceTopics];
  wanted.blockSize = 0;   // één groot blok, zodat de ronde meteen start
  await start();
  if (byId('practice-screen').hidden || !queue.length) throw new Error('oefenen start niet');
  while (!byId('practice-screen').hidden) { byId('flashcard').onclick(); byId('right-button').onclick(); }   // een hele ronde
  if (byId('summary-screen').hidden) throw new Error('na een ronde hoort het winscherm');
  if (Object.keys(JSON.parse(localStorage.getItem('flashcards-progress'))).length !== 10) throw new Error('voortgang wordt niet bewaard');
  byId('next-round-button').onclick();
  if (byId('practice-screen').hidden) throw new Error('volgende ronde start niet');
  byId('reset-button').onclick();
  byId('reset-button').onclick();
  if (Object.keys(progress).length) throw new Error('wissen werkt niet');
  resetProgress(); wanted.mode = 'flip'; renderSetup(); await start();
  let clicks = 0;
  while (!byId('practice-screen').hidden) { byId('flashcard').onclick(); byId('wrong-button').onclick(); clicks++; }
  if (clicks !== 30) throw new Error('elke kaart max 3 keer in een ronde, nu ' + clicks);
  if (Object.values(progress).some(entry => entry.box !== 'unknown') || Object.keys(progress).length !== 10) throw new Error('niet geweten hoort in het bakje');
  wanted.blockSize = 50; resetProgress(); await start();
  if (byId('blocks-screen').hidden || blocks.length < 2) throw new Error('bij een blokgrootte hoort een blokkenscherm');
  byId('block-list').children[1].onclick();
  if (byId('practice-screen').hidden || !queue.every(card => blockCards.includes(card))) throw new Error('een ronde hoort bij het gekozen blok');
  byId('history-tab').onclick();
  if (byId('history-screen').hidden !== false || byId('history-list').children.length !== 1) throw new Error('Voortgang toont de gespeelde blokken per taal');
  const menu = () => byId('history-list').children[0].children[0].children[1];   // drie puntjes van de bundel
  menu().children[0].onclick(); menu().children[1].children[1].onclick();   // menu open, vastzetten (na 'Alle blokken')
  if (!JSON.parse(localStorage.getItem('flashcards-pinned')).length) throw new Error('vastzetten wordt niet bewaard');
  // Een blok in een bundel kun je niet verwijderen, alleen terugzetten
  const blockRecord = Object.values(history)[0], blockIds = assignments[groupOf(blockRecord)][blockRecord.index];
  record(progress, blockIds[0], 'known');
  const row = byId('history-list').children[0].children[2];
  row.children[1].children[0].onclick();   // menu open
  if (row.children[1].children[1].children.length !== 1) throw new Error('een blok heeft alleen Opnieuw beginnen in het menu');
  row.children[1].children[1].children[0].onclick();
  row.children[1].children[1].children[0].onclick();
  if (progress[blockIds[0]] || blockRecord.counts.fresh !== blockIds.length || !Object.keys(history).length) throw new Error('blok terugzetten');
  menu().children[0].onclick();
  await menu().children[1].children[0].onclick();   // 'Alle blokken' van de bundel
  if (byId('blocks-screen').hidden !== false) throw new Error('Alle blokken opent het blokkenscherm van de bundel');
  byId('blocks-back-button').onclick();
  if (byId('history-screen').hidden !== false) throw new Error('terug gaat naar Voortgang');
  await byId('history-list').children[0].children[2].children[0].onclick();   // eerste blok in de lijst: meteen verder
  if (byId('practice-screen').hidden || blockIndex !== 1) throw new Error('een blok in Voortgang start meteen een ronde');
  byId('history-tab').onclick();
  record(progress, blockIds[0], 'known');
  menu().children[0].onclick();   // menu open
  const remove = () => menu().children[1].children[2];
  remove().onclick();
  if (!Object.keys(history).length) throw new Error('eerste tik verwijdert nog niet');
  remove().onclick();
  if (Object.keys(history).length || byId('history-list').children.length) throw new Error('bundel verwijderen');
  if (progress[blockIds[0]]) throw new Error('een verwijderde bundel telt niet meer mee als geleerd');
  wanted.blockSize = 0; renderSetup();
  const loading = start(); byId('practice-tab').onclick(); await loading;   // tijdens het laden naar een andere tab: de ronde start niet
  if (byId('practice-screen').hidden !== true) throw new Error('start mag je niet wegtrekken van je tab');
  wanted.blockSize = 0;
  wanted.mode = 'both'; renderSetup(); resetProgress(); await start();
  byId('next-button').onclick();
  if (Object.keys(progress).length) throw new Error('alleen kijken telt niet als geleerd');
  wanted.mode = 'quiz'; wanted.reveal = true; renderSetup(); await start();
  byId('right-button').onclick();
  if (Object.keys(progress).length !== 1) throw new Error('ingevuld lidwoord: eigen beoordeling telt wel');
})()`, page).then(() => console.log('ok'), error => { console.error(error); process.exit(1); });
{
  const w = { from: 'nl', to: 'en', mode: 'quiz', articles: true, quizzes: ['het'] };
  const [card] = makeCards(joinWords('het huis\n', w, '', 'het huis = house\n'), w);
  assert.strictEqual(card.translation, 'house');
  assert.ok(choicesFor(decks, languageNames, { ...w, levels: ['a1'], offTopics: [] }).modes.some(([id]) => id === 'quiz'));
}
{
  // Bakjes en rondes
  const cards = Array.from({ length: 12 }, (_, i) => ({ question: `q${i}`, answer: 'x' }));
  const wanted = { from: 'en', to: 'nl' }, id = card => cardId(card, wanted), progress = {};
  record(progress, id(cards[0]), 'known');
  record(progress, id(cards[1]), 'unknown');
  record(progress, id(cards[2]), 'almost');
  const round = nextRound(cards, progress, wanted, 10);
  assert.strictEqual(round.length, 10);
  assert.ok(round.includes(cards[1]) && round.includes(cards[2]), 'bijna en niet doen mee');
  assert.ok(!round.includes(cards[0]), 'wist ik alleen als aanvulling');
  assert.strictEqual(nextRound(cards.slice(0, 3), progress, wanted, 10).length, 3);   // te weinig kaarten: alles wat er is
  assert.strictEqual(nextRound(cards.slice(0, 1), progress, wanted, 10)[0], cards[0]);   // alles geleerd: herhalen
  assert.deepStrictEqual(chunk([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
  assert.deepStrictEqual(chunk([1, 2], 0), [[1, 2]]);
  const layout = assignBlocks(cards.slice(0, 5), null, 2, wanted);
  assert.deepStrictEqual(layout.blocks.map(block => block.length), [2, 2, 1]);
  // Er komen woorden bij (ook vooraan) en er verdwijnt er één: bestaande blokken blijven, het laatste blok wordt aangevuld, de rest begint een nieuw blok
  const later = assignBlocks([cards[11], cards[10], ...cards.slice(1, 5), cards[9]], layout.ids, 2, wanted);
  assert.deepStrictEqual(later.blocks.map(block => block.map(card => card.question)), [['q1'], ['q2', 'q3'], ['q4', 'q11'], ['q10', 'q9']]);
  assert.strictEqual(assignBlocks(cards, layout.ids, 0, wanted).blocks[0].length, 12);   // 'Alles': één blok
  assert.deepStrictEqual(boxCounts(cards, progress, wanted), { known: 1, almost: 1, unknown: 1, fresh: 9 });
  assert.ok(isKnown(progress, id(cards[0])) && !isKnown(progress, id(cards[1])));
  assert.notStrictEqual(cardId(cards[0], { ...wanted, articles: true }), cardId(cards[0], { ...wanted, articles: false }));
  assert.deepStrictEqual(loadProgress({ a: 1, b: { box: 'almost', seen: 5 }, c: 'x', d: { box: 'nope' } }), { a: { box: 'known', seen: 0 }, b: { box: 'almost', seen: 5 } });
}

// Kapotte of oude opslag mag de app niet laten vastlopen
for (const [key, value] of [
  ['flashcards-settings', '{"levels":null,"offTopics":null,"quizzes":"de","articles":"x","from":5}'],
  ['flashcards-settings', '[1,2]'], ['flashcards-settings', 'geen json'],
  ['flashcards-progress', '{"a":1,"b":{"box":"nope"},"c":null}'], ['flashcards-progress', '5'],
  ['flashcards-assignments', '{"x":"kapot"}'], ['flashcards-assignments', '[]'],
  ['flashcards-pinned', '5'], ['flashcards-pinned', '{"a":1}'],
  ['flashcards-blocks', '{"a":null,"b":{"settings":{}},"c":{"settings":{"from":"en","to":"nl","levels":"a1","offTopics":[]},"index":0,"total":0,"counts":{}}}'],
  ['flashcards-blocks', '"tekst"'],
]) {
  const broken = bootPage({ [key]: value });
  vm.runInContext("renderSetup(); showHistory(); if (byId('history-list').children.length) throw new Error('kapot record hoort overgeslagen te worden: ' + " + JSON.stringify(key) + ");", broken);
}

// Knoppen die verborgen zijn (of nog geen ronde hebben) mogen niets breken
vm.runInContext("for (const id of ['wrong-button', 'almost-button', 'right-button', 'next-button', 'next-block-button', 'restart-button', 'blocks-button', 'next-round-button', 'flashcard']) byId(id).onclick();", bootPage({}));

// Ontleden: een kaart per onderdeel, met de zin, het gemarkeerde deel en alle benamingen van dat soort
{
  const sentenceDutch = 'De hond eet het brood. = ow: De hond | pv: eet | wg: eet+brood | lv: het brood\nHij is blij. = pvnw: Hij | kww: is | bn: blij';
  const sentenceEnglish = 'De hond eet het brood. = The dog eats the bread.\nHij is blij. = He is happy.';
  const parseWanted = { from: 'nl', to: 'en', mode: 'parse', parseTranslate: true };
  const entries = joinWords(sentenceDutch, parseWanted, '', sentenceEnglish);
  assert.deepStrictEqual(entries[0], { article: '', word: 'De hond eet het brood.', from: 'De hond eet het brood.', to: 'The dog eats the bread.', notes: 'ow: De hond | pv: eet | wg: eet+brood | lv: het brood' });
  const cards = makeCards(entries, parseWanted);
  assert.strictEqual(cards.length, 7);
  assert.deepStrictEqual(cards[0], { question: 'De hond eet het brood.', sentence: true, parse: { spec: 'De hond', ranges: [[0, 7]] }, options: partLabels.redekundig.map(([id]) => id), answer: 'ow', translation: 'The dog eats the bread.' });
  assert.deepStrictEqual(cards[2].parse.ranges, [[8, 11], [16, 21]]);   // twee losse stukken van het gezegde
  assert.strictEqual(cards[4].options.length, 16);
  assert.strictEqual(makeCards(entries, { ...parseWanted, parseTranslate: false })[0].translation, undefined);
  assert.strictEqual(new Set(cards.map(card => cardId(card, parseWanted))).size, cards.length);
  assert.deepStrictEqual(locate('de man en de vrouw', 'de#2'), [[10, 12]]);
  assert.strictEqual(locate('de man', 'ma'), null);   // alleen hele woorden
  // Zinnen vertalen werkt zoals woorden vertalen, zonder lidwoorden weg te halen
  const flip = makeCards(joinWords(sentenceDutch, { from: 'nl', to: 'en' }, '', sentenceEnglish), { from: 'nl', to: 'en', mode: 'flip', articles: false });
  assert.deepStrictEqual(flip[0], { question: 'De hond eet het brood.', answer: 'The dog eats the bread.', sentence: true });
}

// Ontleden in de app: alleen zinnen kiezen, benamingen kiezen, zelf beoordelen, en eventueel de vertaling erna
vm.runInContext(`(async () => {
  renderSetup();
  byId('topics-Zelfstandige naamwoorden').checked = true; byId('topics-Zelfstandige naamwoorden').onchange();
  if (!wanted.offTopics.includes('Redekundig ontleden') || !wanted.offTopics.includes('Taalkundig ontleden')) throw new Error('woorden aanzetten zet zinnen uit');
  byId('topics-Redekundig ontleden').checked = true; byId('topics-Redekundig ontleden').onchange();
  if (wanted.offTopics.includes('Redekundig ontleden') || !wanted.offTopics.includes('Zelfstandige naamwoorden')) throw new Error('zinnen aanzetten zet woorden uit');
  wanted.blockSize = 0; wanted.parseTranslate = false; wanted.mode = 'parse'; renderSetup();
  if (choices.mode !== 'parse' || !choices.ready || !choices.sentences) throw new Error('zinnen vanuit het Nederlands starten met ontleden');
  await start();
  let card = queue[0];
  if (!card.parse || card.options.length !== 10 || byId('practice-article-bar').hidden) throw new Error('een ontleedkaart toont de benamingen');
  chooseLabel(card.answer);
  if (byId('card-explanation').textContent !== 'Goed!' || byId('practice-rating-bar').hidden) throw new Error('goed antwoord: uitleg en beoordeling');
  byId('right-button').onclick();
  if (progress[cardId(card, wanted)].box !== 'known') throw new Error('goed ontleed en geweten telt als wist ik');
  card = queue[0];
  chooseLabel(card.options.find(code => code !== card.answer));
  if (byId('card-explanation').textContent !== labelName(card.answer)) throw new Error('fout antwoord toont de goede benaming');
  byId('right-button').onclick();   // fout benoemd: Wist ik telt niet
  if (progress[cardId(card, wanted)].box !== 'unknown') throw new Error('fout benoemd is nooit wist ik');
  wanted.parseTranslate = true; wanted.to = 'en'; renderSetup(); await start();
  card = queue[0];
  chooseLabel(card.answer);
  if (!byId('card-hint') || !flippable) throw new Error('met vertaling: eerst omdraaien');
  byId('flashcard').onclick();
  if (byId('card-answer').textContent !== card.translation || !card.translation) throw new Error('de vertaling staat na het omdraaien op de kaart');
  wanted.offTopics = ['Zelfstandige naamwoorden', 'Werkwoorden', 'Bijvoeglijke naamwoorden', 'Redekundig ontleden']; wanted.mode = 'parse'; renderSetup(); await start();   // taalkundig: woordsoorten in groepen
  if (queue[0].options.length !== 16 || !byId('practice-article-bar').children.some(child => child.className === 'label-group-title')) throw new Error('woordsoorten met kopjes');
  const buttons = () => byId('practice-article-bar').children.filter(child => child.className === 'label-button').length;
  if (buttons() !== 16) throw new Error('standaard alle benamingen');
  wanted.parseGroup = true; renderCard();
  if (buttons() >= 16 || buttons() < 3 || byId('practice-article-bar').children.filter(child => child.className === 'label-group-title').length !== 1) throw new Error('alleen de groep van het antwoord');
})()`, bootPage({ 'flashcards-settings': JSON.stringify({ from: 'nl', to: 'nl', levels: ['a1'], blockSize: 0 }) })).catch(error => { console.error(error); process.exit(1); });
