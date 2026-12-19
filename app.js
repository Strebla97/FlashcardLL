const byId = id => document.getElementById(id);
const element = (tag, className, ...children) => {
  const node = document.createElement(tag);
  node.className = className;
  node.append(...children);
  return node;
};

const roundSizes = [10, 20, 30], blockSizes = [50, 100, 200, 500, 0];   // 0 = alles in één blok
const wanted = { roundSize: 10, blockSize: 0, accent: null, ui: 'nl', from: 'en', to: 'nl', levels: ['a1'], offTopics: [], mode: null, articles: true, quizzes: ['de', 'het'], reveal: false };
let blocks, blockIndex, blockCards, choices, queue, correct, allCards, roundNumber, roundTotal, answered, firstTry, learned, resetArmed;
let progress = {};
try { progress = loadProgress(JSON.parse(localStorage.getItem('flashcards-progress'))); } catch {}
let assignments = {};   // per bundel welke kaarten in welk blok zitten, zodat blokken niet verschuiven als er woorden bijkomen
try { assignments = JSON.parse(localStorage.getItem('flashcards-assignments')) || {}; } catch {}
const saveAssignments = () => { try { localStorage.setItem('flashcards-assignments', JSON.stringify(assignments)); } catch {} };
let history = {};   // per blok de keuzes en de laatste scores, zodat je ze in Voortgang weer kunt openen
try { history = JSON.parse(localStorage.getItem('flashcards-blocks')) || {}; } catch {}
const saveHistory = () => { try { localStorage.setItem('flashcards-blocks', JSON.stringify(history)); } catch {} };
let pinned = [];   // vastgezette bundels in Voortgang staan altijd bovenaan
try { pinned = JSON.parse(localStorage.getItem('flashcards-pinned')) || []; } catch {}
const saveProgress = () => { try { localStorage.setItem('flashcards-progress', JSON.stringify(progress)); } catch {} };
// De laatste keuzes blijven bewaard; zonder opslag (bv. privémodus) start de app met de standaard.
try { Object.assign(wanted, JSON.parse(localStorage.getItem('flashcards-settings'))); } catch {}
// Opgeslagen keuzes (en die van een blok in Voortgang) kunnen ouder of beschadigd zijn.
function validateSettings() {
  if (!languageNames[wanted.ui]) wanted.ui = 'nl';
  if (!languageNames[wanted.from]) wanted.from = 'en';
  if (!languageNames[wanted.to]) wanted.to = 'nl';
  if (!/^#[0-9a-f]{6}$/i.test(wanted.accent)) wanted.accent = null;
  if (!roundSizes.includes(wanted.roundSize)) wanted.roundSize = 10;
  if (!blockSizes.includes(wanted.blockSize)) wanted.blockSize = 0;
  wanted.quizzes = wanted.quizzes.filter(id => quizzes.some(quiz => quiz.id === id));   // oude opslag had 'article', 'near', 'far'
}
validateSettings();

const saveSettings = () => { try { localStorage.setItem('flashcards-settings', JSON.stringify(wanted)); } catch {} };

// Eigen themakleur; de tekst op die kleur wordt donker of licht, naar hoe licht de kleur is.
function applyAccent() {
  if (!wanted.accent) return;
  const [red, green, blue] = [1, 3, 5].map(start => parseInt(wanted.accent.slice(start, start + 2), 16));
  document.documentElement.style.setProperty('--accent', wanted.accent);
  document.documentElement.style.setProperty('--on-accent', (red * 299 + green * 587 + blue * 114) / 1000 > 150 ? '#1b1b1f' : '#fff');
}
applyAccent();

const t = text => translateText(wanted.ui, text);
const fill = (text, values) => Object.entries(values).reduce((result, [key, value]) => result.replace(`{${key}}`, value), text);
const hints = { radio: 'Kies één', checkbox: 'Meerdere mogelijk' };

function setAppLanguageMenu(open) {
  byId('app-language-menu').hidden = !open;
  byId('app-language-button').setAttribute('aria-expanded', open);
}

let currentScreen;
function openScreen(name) {
  for (const id of ['setup-screen', 'practice-screen', 'summary-screen', 'blocks-screen', 'history-screen']) byId(id).hidden = id !== name;
  currentScreen = name;
  byId('app-header').hidden = !['setup-screen', 'history-screen'].includes(name);   // tabs, taal en kleur van de app
  byId('practice-tab').classList.toggle('active', name === 'setup-screen');
  byId('history-tab').classList.toggle('active', name === 'history-screen');
  window.scrollTo(0, 0);
}

function optionGroup(name, title, type, options, isChecked, onChange) {
  return element('fieldset', `option-group ${name}`,
    element('legend', 'option-group-title', t(title), ...options.length > 1 ? [element('span', 'option-group-hint', t(hints[type]))] : []),
    element('div', 'option-list', ...options.map(([value, text]) => {
      const input = element('input', 'option-input');
      input.type = type;
      input.name = name;
      input.id = `${name}-${value}`;
      input.checked = isChecked(value);
      input.onchange = () => {
        const scrolled = window.scrollY;   // opnieuw opbouwen mag de pagina niet verschuiven
        onChange(value, input.checked);
        renderSetup();
        byId(input.id)?.focus({ preventScroll: true });
        window.scrollTo(0, scrolled);
      };
      return element('label', `option ${name}-option`, input, element('span', 'option-label', t(text)));
    })));
}

const setupSection = (name, title, ...children) => element('section', `setup-section ${name}`, element('h2', 'setup-section-title', t(title)), ...children);

function showSetup() {
  openScreen('setup-screen');
  renderSetup();
}

const learnedCount = () => Object.keys(progress).filter(id => isKnown(progress, id)).length;

function renderProgress() {
  const count = learnedCount();
  byId('progress-summary').hidden = !count;
  byId('progress-summary-text').textContent = fill(t('Geleerde kaarten: {count}'), { count });
  byId('reset-button').textContent = t(resetArmed ? 'Weet je het zeker?' : 'Voortgang wissen');
  byId('reset-button').classList.toggle('armed', !!resetArmed);
}

function resetProgress(ids) {
  if (ids) ids.forEach(id => delete progress[id]);
  else { progress = {}; history = {}; assignments = {}; saveHistory(); saveAssignments(); }
  saveProgress();
}

const toggle = (list, value, on) => on ? [...list, value] : list.filter(item => item !== value);

function renderSetup() {
  choices = choicesFor(decks, languageNames, wanted, t);
  document.documentElement.lang = wanted.ui;
  byId('theme-color-input').value = wanted.accent ?? '#4353d9';
  byId('theme-color-input').setAttribute('aria-label', t('Themakleur'));
  byId('app-language-button').textContent = languageFlags[wanted.ui];
  byId('app-language-button').setAttribute('aria-label', t('Taal van de app'));
  byId('app-language-menu').replaceChildren(...Object.entries(languageNames).map(([code, name]) => {
    const button = element('button', `app-language-choice ${code}`, `${languageFlags[code]} ${t(name)}`);
    button.onclick = () => { wanted.ui = code; setAppLanguageMenu(false); renderSetup(); if (currentScreen === 'history-screen') renderHistory(); };
    return button;
  }));
  for (const [id, text] of [['setup-title', 'Wat wil je leren?'], ['start-button', 'Starten'], ['practice-back-button', 'Terug'],
    ['wrong-button', 'Wist ik niet'], ['almost-button', 'Wist ik bijna'], ['right-button', 'Wist ik'], ['next-button', 'Volgende'],
    ['stop-button', 'Stoppen'], ['next-round-button', 'Volgende ronde'], ['restart-button', 'Opnieuw beginnen'],
    ['blocks-button', 'Blokken'], ['next-block-button', 'Volgend blok'], ['blocks-back-button', 'Terug'], ['blocks-title', 'Kies een blok'],
    ['practice-tab', 'Oefenen'], ['history-tab', 'Voortgang']]) byId(id).textContent = t(text);
  wanted.mode = choices.mode;
  saveSettings();
  resetArmed = false;
  renderProgress();
  const [fromGroup, toGroup] = [['from', 'Vanuit'], ['to', 'Naar']].map(([side, title]) => optionGroup(side, title, 'radio',
    Object.entries(languageNames), id => id === wanted[side], id => wanted[side] = id));
  const swap = element('button', 'swap-button', '⇄');
  swap.setAttribute('aria-label', t('Talen omwisselen'));
  swap.onclick = () => { [wanted.from, wanted.to] = [wanted.to, wanted.from]; renderSetup(); };
  const languages = setupSection('languages', 'Talen', element('div', 'language-pair', fromGroup, swap, toGroup));
  const wordGroups = [];
  wordGroups.push(optionGroup('levels', 'Niveau', 'checkbox',
    choices.levels.map(level => [level, level.toUpperCase()]),
    level => wanted.levels.includes(level), (level, on) => {
      const next = toggle(wanted.levels, level, on);
      if (next.length) wanted.levels = next;   // het laatste niveau blijft aan
    }));
  wordGroups.push(optionGroup('topics', 'Onderwerpen', 'checkbox',
    choices.topics.map(topic => [topic, topic]),
    topic => !wanted.offTopics.includes(topic), (topic, on) => wanted.offTopics = toggle(wanted.offTopics, topic, !on)));
  const words = setupSection('words', 'Woorden', ...wordGroups);
  const groups = [optionGroup('modes', 'Hoe wil je oefenen?', 'radio', choices.modes, id => id === choices.mode, id => {
    wanted.mode = id;
    if (id === 'quiz') wanted.offTopics = unique(decks.map(deck => deck.topic)).filter(topic => topic !== nounTopic);   // lidwoorden bestaan alleen bij zelfstandige naamwoorden
  })];
  const extras = [];
  if (choices.mode === 'quiz') extras.push(optionGroup('quizzes', 'Welke lidwoorden?', 'checkbox',
    quizzes.map(quiz => [quiz.id, quiz.id]),
    id => wanted.quizzes.includes(id), (id, on) => wanted.quizzes = toggle(wanted.quizzes, id, on)));
  if (choices.mode === 'quiz') extras.push(optionGroup('reveal', 'Antwoord', 'checkbox',
    [['show', 'Lidwoord al invullen']], () => wanted.reveal, (value, on) => wanted.reveal = on));
  if (choices.canHideArticles) extras.push(optionGroup('articles', 'Lidwoorden', 'checkbox',
    [['show', 'Lidwoord ervoor tonen']], () => wanted.articles, (value, on) => wanted.articles = on));
  groups.push(optionGroup('roundsize', 'Woorden per ronde', 'radio', roundSizes.map(size => [size, String(size)]), size => size === wanted.roundSize, size => wanted.roundSize = size));
  groups.push(optionGroup('blocksize', 'Woorden per blok', 'radio', blockSizes.map(size => [size, size ? String(size) : 'Alles']), size => size === wanted.blockSize, size => wanted.blockSize = size));
  if (extras.length) groups.push(element('div', 'mode-options', ...extras));
  byId('setup-options').replaceChildren(languages, words, setupSection('practice', 'Oefenen', ...groups));
  byId('start-button').disabled = !choices.ready;
  byId('start-message').textContent = choices.ready ? '' : t('Kies minstens één onderwerp en lidwoord.');
}

const cache = new Map();
// Een taal hoeft niet elke lijst te hebben: een ontbrekend bestand (404) telt als leeg.
async function load(language, deck) {
  const file = deckFile(language, deck);
  if (!cache.has(file)) {
    const response = await fetch(file, { cache: 'no-cache' });
    if (!response.ok && (response.status !== 404 || language === 'nl')) throw new Error(response.status);
    cache.set(file, response.ok ? await response.text() : '');
  }
  return cache.get(file);
}

async function start(resumeIndex) {   // resumeIndex: meteen dat blok openen (vanuit Voortgang)
  byId('start-button').disabled = true;
  byId('setup-options').inert = true;
  let words;
  try {
    words = (await Promise.all(choices.chosenDecks.map(async deck => {
      const [dutch, from, to] = await Promise.all(['nl', wanted.from, wanted.to].map(language => load(language, deck)));
      return joinWords(dutch, wanted, from, to);
    }))).flat();
  } catch {
    byId('start-message').textContent = t('De woordenlijst laden lukt niet. Controleer je internet en probeer opnieuw.');
    openScreen('setup-screen');
    return;
  } finally {
    byId('setup-options').inert = false;
    byId('start-button').disabled = false;
  }
  allCards = makeCards(words, wanted);
  if (!allCards.length) {
    byId('start-message').textContent = t('Voor deze keuze zijn er nog geen woorden.');
    openScreen('setup-screen');
    return;
  }
  byId('start-message').textContent = '';
  const layout = assignBlocks(allCards, assignments[groupOf({ settings: wanted })], wanted.blockSize, wanted);
  blocks = layout.blocks;
  assignments[groupOf({ settings: wanted })] = layout.ids;
  saveAssignments();
  if (resumeIndex < blocks.length) selectBlock(resumeIndex);
  else if (blocks.length === 1) selectBlock(0);
  else showBlocks();
}

// Een blok is een grote ronde: je blijft rondes doen tot alles erin 'wist ik' is. De scores komen uit de bakjes.
function selectBlock(index) {
  blockIndex = index;
  blockCards = blocks[index];
  roundNumber = roundTotal = firstTry = learned = 0;
  answered = new Set();
  startRound();
}

// Eén blok met balk en scores; gebruikt door het blokkenscherm en door Voortgang.
const modeNames = { flip: 'Klik voor de vertaling', both: 'Vertaling staat erbij', word: 'Alleen het woord', quiz: 'Lidwoord kiezen' };
const cardLabel = card => card.choices ? card.word : card.question;
// Wat je leert: niveaus, onderwerpen en oefenvorm van de keuze.
const blockInfo = ({ levels, offTopics, mode }) => [levels.map(level => level.toUpperCase()).join(', '),
  unique(decks.map(deck => deck.topic)).filter(topic => !offTopics.includes(topic)).map(topic => t(topic)).join(', '), t(modeNames[mode] ?? '')].filter(Boolean).join(' · ');

function blockItem({ number, total, counts, suggested, examples = [], onclick, onremove }) {
  const bar = element('div', 'block-bar', ...['known', 'almost', 'unknown'].map(box => {
    const part = element('div', `block-bar-part ${box}`);
    part.style.width = `${counts[box] / total * 100}%`;
    return part;
  }));
  const legend = element('div', 'block-legend', ...[['known', 'Wist ik'], ['almost', 'Bijna'], ['unknown', 'Niet'], ['fresh', 'Nieuw']].map(([box, name]) =>
    element('span', `block-legend-item ${box}`, element('span', 'block-legend-dot'), `${t(name)} ${counts[box]}`)));
  const item = element('button', `block-item${suggested ? ' suggested' : ''}`,
    element('span', 'block-name', fill(t('Blok {block}'), { block: number })),
    ...examples.length ? [element('span', 'block-examples', fill(t('Bijvoorbeeld: {words}'), { words: examples.join(', ') }))] : [],
    element('span', 'block-progress', bar, element('span', 'block-percentage', `${Math.round(counts.known / total * 100)}%`)), legend);
  item.onclick = onclick;
  return onremove ? element('div', 'block-row', item, moreMenu([{ label: t('Verwijderen'), confirm: true, run: onremove }])) : item;
}

function showBlocks() {
  const suggested = blocks.findIndex(block => boxCounts(block, progress, wanted).known < block.length);
  byId('block-list').replaceChildren(...blocks.map((block, index) => blockItem({
    number: index + 1, total: block.length, counts: boxCounts(block, progress, wanted),
    suggested: index === suggested, examples: block.slice(0, 3).map(cardLabel), onclick: () => selectBlock(index),
  })));
  byId('blocks-info').textContent = `${pairTitle(wanted)} · ${blockInfo(wanted)}`;
  openScreen('blocks-screen');
}

// Voortgang: de blokken die je hebt gespeeld, per taalrichting. Een klik opent het blok en start meteen een ronde.
const pairOf = record => `${record.settings.from}>${record.settings.to}`;
const pairTitle = ({ from, to }) => `${languageFlags[from]} ${t(languageNames[from])} → ${languageFlags[to]} ${t(languageNames[to])}`;
// Blokken van dezelfde keuze (taal, niveaus, onderwerpen, oefenvorm, blokgrootte) horen bij elkaar.
const groupOf = ({ settings: s }) => JSON.stringify([s.from, s.to, s.mode, s.articles, [...s.levels].sort(), [...s.offTopics].sort(), s.blockSize]);
// Menu met drie puntjes. Een item met `confirm` vraagt eerst "Weet je het zeker?". Verwijderen haalt alleen het overzicht weg:
// wat je hebt geleerd blijft in de bakjes staan.
let openMenu;
const closeMoreMenu = () => { if (openMenu) openMenu.hidden = true; openMenu = null; };
function moreMenu(items) {
  const menu = element('div', 'more-menu');
  menu.hidden = true;
  menu.append(...items.map(({ label, confirm, run }) => {
    const choice = element('button', 'more-choice', label);
    choice.onclick = () => {
      if (confirm && choice.textContent !== t('Weet je het zeker?')) { choice.textContent = t('Weet je het zeker?'); choice.classList.toggle('armed', true); return; }
      closeMoreMenu();
      return run();
    };
    return choice;
  }));
  const button = element('button', 'more-button', '⋯');
  button.setAttribute('aria-label', t('Meer opties'));
  button.onclick = () => { const wasOpen = openMenu === menu; closeMoreMenu(); if (!wasOpen) { menu.hidden = false; openMenu = menu; } };
  return element('div', 'more', button, menu);
}

function bundleMenu(group) {
  const key = groupOf(group[0]), on = pinned.includes(key);
  const count = assignments[key]?.length;
  return moreMenu([
    // alleen bij een bundel met meerdere blokken (of een onbekend aantal): kies een ander blok uit de hele bundel
    ...group[0].settings.blockSize && count !== 1 ? [{ label: count ? fill(t('Alle blokken ({count})'), { count }) : t('Alle blokken'), run: () => openBundle(group[0].settings) }] : [],
    { label: t(on ? 'Losmaken' : 'Bovenaan vastzetten'), run: () => {
      pinned = on ? pinned.filter(item => item !== key) : [...pinned, key];
      try { localStorage.setItem('flashcards-pinned', JSON.stringify(pinned)); } catch {}
      renderHistory();
    } },
    { label: t('Verwijderen'), confirm: true, run: () => removeGroup(group) },
  ]);
}

function removeGroup(group) {
  group.forEach(record => delete history[blockKey(record.settings, record.index)]);
  saveHistory();
  delete assignments[groupOf(group[0])];
  saveAssignments();
  pinned = pinned.filter(key => key !== groupOf(group[0]));
  try { localStorage.setItem('flashcards-pinned', JSON.stringify(pinned)); } catch {}
  renderHistory();
}

// Zet de keuzes van een bundel terug en opent een blok (index) of, zonder index, de lijst met alle blokken.
let fromHistory = false;
async function openBundle(settings, index) {
  Object.assign(wanted, settings);
  validateSettings();
  renderSetup();
  fromHistory = true;
  await start(index);
}
const resumeBlock = record => openBundle(record.settings, record.index);

function renderHistory() {
  openMenu = null;
  const records = Object.values(history).filter(record => languageNames[record.settings?.from] && languageNames[record.settings?.to] && record.counts)
    .sort((a, b) => b.updated - a.updated);
  byId('history-title').textContent = t('Voortgang');
  byId('history-empty').textContent = t('Nog geen blokken. Start een ronde en je blok komt hier te staan.');
  byId('history-empty').hidden = records.length > 0;
  const groups = unique(records.map(groupOf)).map(key => records.filter(record => groupOf(record) === key).sort((a, b) => a.index - b.index))
    .sort((a, b) => pinned.includes(groupOf(b[0])) - pinned.includes(groupOf(a[0])) || pairOf(a[0]).localeCompare(pairOf(b[0])) || Math.max(...b.map(r => r.updated)) - Math.max(...a.map(r => r.updated)));   // zelfde taalrichting bij elkaar
  byId('history-list').replaceChildren(...groups.map(group => element('section', 'history-group',
    element('div', 'history-group-header', element('h2', 'history-group-title', `${pinned.includes(groupOf(group[0])) ? '📌 ' : ''}${pairTitle(group[0].settings)}`), bundleMenu(group)),
    element('p', 'history-group-info', blockInfo(group[0].settings)),
    ...group.map(record => blockItem({
      number: record.index + 1, total: record.total, counts: record.counts,
      examples: record.examples, onclick: () => resumeBlock(record),
      onremove: () => { delete history[blockKey(record.settings, record.index)]; saveHistory(); renderHistory(); },
    })))));
}

function showHistory() {
  openScreen('history-screen');
  renderHistory();
}

const blockKey = (s, index) => JSON.stringify([s.from, s.to, s.mode, s.articles, [...s.levels].sort(), [...s.offTopics].sort(), s.blockSize, index]);

// Onthoudt het blok met de keuzes en de scores van nu, voor Voortgang.
function saveBlock(index = blockIndex) {
  const keys = ['from', 'to', 'mode', 'levels', 'offTopics', 'articles', 'quizzes', 'reveal', 'blockSize', 'roundSize'];
  history[blockKey(wanted, index)] = {
    settings: Object.fromEntries(keys.map(name => [name, wanted[name]])), index,
    total: blocks[index].length,
    counts: boxCounts(blocks[index], progress, wanted), examples: blocks[index].slice(0, 3).map(cardLabel), updated: Date.now(),
  };
  saveHistory();
}

// Een ronde: een paar kaarten die je nog niet had. Daarna een scherm met wat je hebt bereikt.
function startRound() {
  const round = nextRound(blockCards, progress, wanted, wanted.roundSize);
  round.forEach(card => card.repeats = 0);
  saveBlock();
  if (!round.length) return showSummary();
  queue = round;
  roundNumber++;
  roundTotal = round.length;
  answered = new Set();
  firstTry = learned = 0;
  openScreen('practice-screen');
  renderCard();
}

function showSummary() {
  const counts = boxCounts(blockCards, progress, wanted);
  const done = counts.known === blockCards.length;
  const doneTitle = blocks.length > 1 ? fill(t('Blok {block} klaar! 🏆'), { block: blockIndex + 1 }) : t('Alles geleerd! 🏆');
  byId('summary-title').textContent = done ? doneTitle : fill(t('Ronde {round} klaar! 🎉'), { round: roundNumber });
  byId('summary-score').textContent = roundTotal ? fill(t('{count} van {total} meteen goed'), { count: firstTry, total: roundTotal }) : '';
  byId('summary-learned').textContent = learned ? fill(t('{count} nieuw geleerd'), { count: learned }) : '';
  byId('total-progress-fill').style.width = `${counts.known / blockCards.length * 100}%`;
  byId('summary-total').textContent = fill(t('Geleerd: {known} van {total}'), { known: counts.known, total: blockCards.length });
  byId('summary-boxes').textContent = fill(t('Wist ik: {known} · Bijna: {almost} · Niet: {unknown} · Nieuw: {fresh}'), counts);
  byId('blocks-button').hidden = blocks.length < 2;
  byId('next-block-button').hidden = !done || blockIndex + 1 >= blocks.length;
  byId('restart-button').hidden = !done;   // je kunt het blok nog herhalen of helemaal opnieuw beginnen
  openScreen('summary-screen');
  byId('next-round-button').focus({ preventScroll: true });
}

// Omdraaien doe je door op de kaart te klikken; die is dan bedienbaar met toetsenbord en muis.
let flippable = false;
function show(...bars) {
  flippable = false;
  byId('card-hint').hidden = true;
  byId('flashcard').removeAttribute('tabindex');
  for (const id of ['rating-bar', 'article-bar', 'next-bar']) byId(id).hidden = !bars.includes(id);
  // de knop met focus kan net verdwenen zijn
  (bars[0] ? byId(bars[0]).querySelector('button') : byId('practice-back-button')).focus({ preventScroll: true });
}

// Lange woorden worden kleiner tot ze op één regel passen; pas onder de 14px mag een zin breken bij spaties.
function fitCard() {
  for (const id of ['card-question', 'card-answer', 'card-explanation']) {
    const node = byId(id);
    node.style.fontSize = node.style.whiteSpace = '';
    let size = parseFloat(getComputedStyle(node).fontSize);
    while (node.scrollWidth > node.clientWidth && size > 14) node.style.fontSize = `${--size}px`;
    if (node.scrollWidth > node.clientWidth) node.style.whiteSpace = 'normal';
  }
}

function waitForFlip() {
  show();
  flippable = true;
  byId('card-hint').textContent = t('Tik op de kaart om om te draaien');
  byId('card-hint').hidden = false;
  byId('flashcard').setAttribute('tabindex', '0');
  byId('flashcard').focus({ preventScroll: true });
}

function flip() {
  if (!flippable) return;
  byId('card-answer').textContent = queue[0].translation ?? queue[0].answer;
  show('rating-bar');
  fitCard();
}

function renderCard() {
  const card = queue[0];
  byId('remaining-count').textContent = fill(t('Ronde {round} · nog {count}'), { round: roundNumber, count: queue.length });
  byId('round-progress-fill').style.width = `${(roundTotal - queue.length) / roundTotal * 100}%`;
  byId('card-question').replaceChildren(...card.choices ? [element('span', 'card-blank', '___'), ` ${card.word}`]
    : [card.question]);
  byId('card-answer').textContent = card.shown ?? '';
  byId('card-explanation').textContent = '';
  byId('article-bar').replaceChildren(...(card.choices ?? []).map(choice => {
    const button = element('button', `article-button ${choice}`, choice);
    button.onclick = () => chooseArticle(choice);
    return button;
  }));
  if (card.choices && wanted.reveal) { correct = true; showAnswer(card.answer); afterArticle(card); }
  else if (card.choices) show('article-bar');
  else if (card.answer) waitForFlip();
  else show(card.shown ? 'next-bar' : 'rating-bar');
  fitCard();
}

function advance(grade) {
  const card = queue[0], id = cardId(card, wanted);
  if (!answered.has(id)) {   // alleen de eerste poging in een ronde telt
    answered.add(id);
    if (grade === 'known') firstTry++;
    if (!card.shown) {   // een kaart waarbij het antwoord er al bij staat en je alleen op Volgende drukt, telt niet
      const wasKnown = isKnown(progress, id);
      record(progress, id, grade);
      if (!wasKnown && isKnown(progress, id)) learned++;
      saveProgress();
      saveBlock();
    }
  }
  queue = nextQueue(queue, grade);
  if (queue.length) renderCard();
  else showSummary();
}

function showAnswer(choice) {
  const blank = byId('card-question').firstChild;
  blank.textContent = choice;
  blank.classList.add(choice === queue[0].answer ? 'answer-correct' : 'answer-wrong');
}

function chooseArticle(choice) {
  const card = queue[0];
  correct = choice === card.answer;
  showAnswer(choice);
  if (!correct) byId('card-explanation').textContent = `${card.answer} ${card.word}`;
  afterArticle(card);
  fitCard();
}

// Met een vertaling: die verschijnt pas na 'Draai om', daarna de beoordeling; anders gewoon volgende.
function afterArticle(card) {
  if (card.translation) waitForFlip();
  else show(wanted.reveal ? 'rating-bar' : 'next-bar');   // ingevuld lidwoord: zeg zelf of je het wist
}

document.addEventListener('keydown', event => { if (event.key === 'Escape') { setAppLanguageMenu(false); closeMoreMenu(); } });
document.addEventListener('click', event => {
  if (!event.target.closest?.('.app-header')) setAppLanguageMenu(false);
  if (!event.target.closest?.('.more')) closeMoreMenu();
});
byId('practice-tab').onclick = showSetup;
byId('history-tab').onclick = showHistory;
byId('app-language-button').onclick = () => setAppLanguageMenu(byId('app-language-menu').hidden);
byId('start-button').onclick = () => { fromHistory = false; start(); };
byId('practice-back-button').onclick = showSetup;
byId('stop-button').onclick = showSetup;
byId('blocks-back-button').onclick = () => fromHistory ? showHistory() : showSetup();
byId('blocks-button').onclick = showBlocks;
byId('next-block-button').onclick = () => selectBlock(blockIndex + 1);
byId('next-round-button').onclick = startRound;
byId('restart-button').onclick = () => { resetProgress(blockCards.map(card => cardId(card, wanted))); roundNumber = 0; startRound(); };
byId('reset-button').onclick = () => {
  if (resetArmed) { resetProgress(); resetArmed = false; } else resetArmed = true;
  renderProgress();
};
byId('flashcard').onclick = flip;
byId('flashcard').onkeydown = event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); flip(); } };
byId('theme-color-input').oninput = event => { wanted.accent = event.target.value; applyAccent(); saveSettings(); };
const articleWrong = () => queue[0].choices && !correct;   // fout lidwoord telt nooit als 'wist ik'
byId('wrong-button').onclick = () => advance('unknown');
byId('almost-button').onclick = () => advance('almost');
byId('right-button').onclick = () => advance(articleWrong() ? 'unknown' : 'known');
byId('next-button').onclick = () => advance(articleWrong() ? 'unknown' : 'known');
renderSetup();
