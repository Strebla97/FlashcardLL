const assert = require('node:assert');
const fs = require('node:fs');
const { languageNames, decks, deckFile } = require('./decks.js');
const { parseLines, joinWords, choicesFor, makeCards, nextQueue, cardId, isKnown, record, nextRound } = require('./cards.js');

assert.deepStrictEqual(parseLines('# x\nhet huis = house\nlopen\n'), [['het huis', 'house'], ['lopen']]);
assert.deepStrictEqual(nextQueue([1, 2, 3, 4, 5], false), [2, 3, 4, 1, 5]);
assert.deepStrictEqual(nextQueue([1, 2], true), [2]);

const dutch = 'de hond\nlopen\nde aap';
const english = 'de hond = dog\nlopen = to walk';
const spanish = 'de hond = el perro\nde aap = el mono';
assert.deepStrictEqual(joinWords(dutch, { from: 'en', to: 'es' }, english, spanish), [{ article: 'de', word: 'hond', from: 'dog', to: 'el perro' }]);
assert.strictEqual(joinWords(dutch, { from: 'nl', to: 'nl' }).length, 3);

const wanted = { from: 'en', to: 'nl', levels: ['c2'], offTopics: [], mode: null, articles: true, quizzes: ['die'] };
const choose = changes => choicesFor(decks, languageNames, { ...wanted, ...changes });
assert.deepStrictEqual(choose().topics, ['Zelfstandige naamwoorden']); // C2 heeft geen werkwoorden
assert.deepStrictEqual(choose().modes.map(([id]) => id), ['flip', 'both', 'word', 'quiz']);
assert.deepStrictEqual(choose({ from: 'nl' }).modes.map(([id]) => id), ['word', 'quiz']);
assert.strictEqual(choose({ to: 'es', mode: 'quiz' }).mode, 'flip');
assert.strictEqual(choose({ levels: [] }).ready, false);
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
    assert.ok(key && !rest.length, `${deck.level} ${key}`);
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
const ids = {};
const node = () => ({ children: [], style: {}, setAttribute() {}, append(...c) { this.children.push(...c); }, replaceChildren(...c) { this.children = c; }, focus() {},
  get firstChild() { return this.children[0]; }, querySelector() { return node(); }, classList: { add() {}, toggle() {} }, set id(value) { ids[value] = this; } });
const stored = { 'flashcards-settings': '{"from":"es","levels":["a1"]}' };
const page = {
  localStorage: { getItem: key => stored[key], setItem: (key, value) => { stored[key] = value; } },
  document: { addEventListener() {}, documentElement: {}, getElementById: id => ids[id] ??= node(), createElement: node }, window: { scrollTo() {} },
  fetch: async file => ({ ok: true, text: async () => fs.readFileSync(file, 'utf8') }),
};
vm.createContext(page);
vm.runInContext(['decks.js', 'texts.js', 'cards.js', 'app.js'].map(file => fs.readFileSync(file, 'utf8')).join('\n').replace(/^if \(typeof module.*$/gm, ''), page);
vm.runInContext(`(async () => {
  if (wanted.from !== 'es') throw new Error('de laatste keuzes moeten terugkomen');
  wanted.from = 'en'; renderSetup(); if (translateText(wanted.ui, 'Starten') !== 'Starten') throw new Error('de taal van de app volgt Vanuit niet');
  const box = byId('levels-a1');
  box.checked = false;
  box.onchange();
  if (wanted.levels.join() !== 'a1') throw new Error('het laatste niveau moet aan blijven');
  wanted.mode = 'flip'; renderSetup();
  byId('modes-quiz').checked = true; byId('modes-quiz').onchange();
  if (wanted.offTopics.join() !== 'Werkwoorden,Bijvoeglijke naamwoorden') throw new Error('lidwoorden: andere onderwerpen horen uit');
  byId('modes-flip').checked = true; byId('modes-flip').onchange(); wanted.offTopics = [];
  await start();
  if (byId('practice-screen').hidden || !queue.length) throw new Error('oefenen start niet');
  while (!byId('practice-screen').hidden) { byId('flip-button').onclick(); byId('right-button').onclick(); }   // een hele ronde
  if (byId('summary-screen').hidden) throw new Error('na een ronde hoort het winscherm');
  if (Object.keys(JSON.parse(localStorage.getItem('flashcards-progress'))).length !== 10) throw new Error('voortgang wordt niet bewaard');
  byId('next-round-button').onclick();
  if (byId('practice-screen').hidden) throw new Error('volgende ronde start niet');
  byId('reset-button').onclick();
  byId('reset-button').onclick();
  if (Object.keys(progress).length) throw new Error('wissen werkt niet');
  wanted.mode = 'both'; renderSetup(); await start();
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
  // Voortgang en rondes
  const cards = [{ question: 'a', answer: 'x' }, { question: 'b', answer: 'y' }, { question: 'c', answer: 'z' }];
  const progress = {};
  const id = card => cardId(card, { from: 'en', to: 'nl' });
  record(progress, id(cards[0]), true);
  assert.ok(isKnown(progress, id(cards[0])));
  assert.deepStrictEqual(nextRound(cards, progress, { from: 'en', to: 'nl' }, 10).map(card => card.question).sort(), ['b', 'c']);
  assert.strictEqual(nextRound(cards, progress, { from: 'en', to: 'nl' }, 1).length, 1);
  assert.notStrictEqual(cardId(cards[0], { from: 'en', to: 'nl', articles: true }), cardId(cards[0], { from: 'en', to: 'nl', articles: false }));
  record(progress, id(cards[0]), false);
  assert.ok(!isKnown(progress, id(cards[0])));
}
