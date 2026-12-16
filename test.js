const assert = require('node:assert');
const fs = require('node:fs');
const { languageNames, decks, deckFile } = require('./decks.js');
const { parseLines, joinWords, choicesFor, makeCards, nextQueue } = require('./cards.js');

assert.deepStrictEqual(parseLines('# x\nhet huis = house\nlopen\n'), [['het huis', 'house'], ['lopen']]);
assert.deepStrictEqual(nextQueue([1, 2, 3, 4, 5], false), [2, 3, 4, 1, 5]);
assert.deepStrictEqual(nextQueue([1, 2], true), [2]);

const dutch = 'de hond\nlopen\nde aap';
const english = 'de hond = dog\nlopen = to walk';
const spanish = 'de hond = el perro\nde aap = el mono';
assert.deepStrictEqual(joinWords(dutch, { from: 'en', to: 'es' }, english, spanish), [{ article: 'de', word: 'hond', from: 'dog', to: 'el perro' }]);
assert.strictEqual(joinWords(dutch, { from: 'nl', to: 'nl' }).length, 3);

const wanted = { from: 'en', to: 'nl', levels: ['c2'], offTopics: [], mode: null, articles: true, quizzes: ['far'] };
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
const { quizzes } = require('./cards.js');
const source = fs.readFileSync('app.js', 'utf8') + fs.readFileSync('cards.js', 'utf8');
const used = [...source.matchAll(/(?:\bt\(|optionGroup\('\w+', |\['[\w-]+', )'([^']*[A-Z !?][^']*|de of het)'/g)].map(match => match[1])
  .concat(Object.values(languageNames), decks.map(deck => deck.topic), quizzes.map(quiz => quiz.label));
for (const language of ['en', 'es']) {
  assert.deepStrictEqual(used.filter(text => !texts[language][text]), [], language);
  assert.deepStrictEqual(Object.keys(texts[language]), Object.keys(texts.en));
}

// De bediening, met een nagebootste pagina
const vm = require('node:vm');
const ids = {};
const node = () => ({ children: [], append(...c) { this.children.push(...c); }, replaceChildren(...c) { this.children = c; }, focus() {},
  get firstChild() { return this.children[0]; }, querySelector() { return node(); }, classList: { add() {} }, set id(value) { ids[value] = this; } });
const stored = { 'flashcards-settings': '{"from":"es","levels":["a1"]}' };
const page = {
  localStorage: { getItem: key => stored[key], setItem: (key, value) => { stored[key] = value; } },
  document: { documentElement: {}, getElementById: id => ids[id] ??= node(), createElement: node }, window: { scrollTo() {} },
  fetch: async file => ({ ok: true, text: async () => fs.readFileSync(file, 'utf8') }),
};
vm.createContext(page);
vm.runInContext(['decks.js', 'texts.js', 'cards.js', 'app.js'].map(file => fs.readFileSync(file, 'utf8')).join('\n').replace(/^if \(typeof module.*$/gm, ''), page);
vm.runInContext(`(async () => {
  if (wanted.from !== 'es') throw new Error('de laatste keuzes moeten terugkomen');
  const box = byId('levels-a1');
  box.checked = false;
  box.onchange();
  if (wanted.levels.join() !== 'a1') throw new Error('het laatste niveau moet aan blijven');
  await start();
  if (byId('practice-screen').hidden || !queue.length) throw new Error('oefenen start niet');
  byId('flip-button').onclick();
  byId('right-button').onclick();
})()`, page).then(() => console.log('ok'), error => { console.error(error); process.exit(1); });
