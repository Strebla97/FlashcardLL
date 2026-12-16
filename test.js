const assert = require('node:assert');
const fs = require('node:fs');
const { spanishCards, dutchCards, nextQueue } = require('./cards.js');

assert.deepStrictEqual(spanishCards('# x\nja = sí\nkapot\n'), [{ question: 'ja', answer: 'sí', group: 'Overig' }]);
assert.deepStrictEqual(dutchCards('Het huis\nauto').map(c => c.answer), ['het', 'dit', 'dat']);
assert.deepStrictEqual(nextQueue([1, 2, 3, 4, 5], false), [2, 3, 4, 1, 5]);
assert.deepStrictEqual(nextQueue([1, 2], false), [2, 1]);
assert.deepStrictEqual(nextQueue([1, 2], true), [2]);
assert.strictEqual(spanishCards('## Eten\nbrood = pan')[0].group, 'Eten');
// Geen regels in de woordenlijsten die stil worden overgeslagen
const lines = file => fs.readFileSync(file, 'utf8').split('\n').filter(l => l.trim() && !l.startsWith('#')).length;
assert.strictEqual(spanishCards(fs.readFileSync('words/spaans.txt', 'utf8')).length, lines('words/spaans.txt'));
assert.strictEqual(dutchCards(fs.readFileSync('words/nederlands.txt', 'utf8')).length, 3 * lines('words/nederlands.txt'));
console.log('ok');
