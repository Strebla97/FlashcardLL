const byId = id => document.getElementById(id);
const element = (tag, className, ...children) => {
  const node = document.createElement(tag);
  node.className = className;
  node.append(...children);
  return node;
};

const topicsOfKind = kind => unique(decks.filter(deck => deck.kind === kind).map(deck => deck.topic));
const sentenceTopics = topicsOfKind('sentences');
const roundSizes = [10, 20, 30, 40, 50], blockSizes = [100, 200, 300, 400, 500];
const wanted = { roundSize: 10, blockSize: 100, accent: null, ui: 'nl', from: 'en', to: 'nl', levels: ['a1'], offTopics: [...sentenceTopics], parseTranslate: false, parseGroup: false, mode: null, articles: true, quizzes: ['de', 'het'], reveal: false };
let blocks, blockIndex, blockCards, choices, queue, correct, allCards, roundNumber, roundTotal, answered, firstTry, learned, resetArmed;
// Opslag kan ontbreken, oud of beschadigd zijn: alleen een object (of lijst) van het goede soort wordt overgenomen.
const stored = (key, fallback) => {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return value && typeof value === 'object' && Array.isArray(value) === Array.isArray(fallback) ? value : fallback;
  } catch { return fallback; }
};
const save = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} };
let progress = loadProgress(stored('flashcards-progress', {}));
let assignments = stored('flashcards-assignments', {});   // per bundel welke kaarten in welk blok zitten, zodat blokken niet verschuiven als er woorden bijkomen
let history = stored('flashcards-blocks', {});   // per blok de keuzes en de laatste scores, zodat je ze in Voortgang weer kunt openen
let pinned = stored('flashcards-pinned', []).filter(key => typeof key === 'string');   // vastgezette bundels in Voortgang staan altijd bovenaan
const saveProgress = () => save('flashcards-progress', progress);
const saveAssignments = () => save('flashcards-assignments', assignments);
const saveHistory = () => save('flashcards-blocks', history);
const savePinned = () => save('flashcards-pinned', pinned);
// De laatste keuzes blijven bewaard; zonder opslag (bv. privémodus) start de app met de standaard.
Object.assign(wanted, stored('flashcards-settings', {}));
// Opgeslagen keuzes (en die van een blok in Voortgang) kunnen ouder of beschadigd zijn.
function validateSettings() {
  if (!languageNames[wanted.ui]) wanted.ui = 'nl';
  if (!languageNames[wanted.from]) wanted.from = 'en';
  if (!languageNames[wanted.to]) wanted.to = 'nl';
  if (!/^#[0-9a-f]{6}$/i.test(wanted.accent)) wanted.accent = null;
  // ook een eerder gekozen maat (bv. 50 per blok) blijft geldig, zodat opgeslagen bundels dezelfde blokken houden
  if (!Number.isInteger(wanted.roundSize) || wanted.roundSize < 1 || wanted.roundSize > 100) wanted.roundSize = 10;
  if (!Number.isInteger(wanted.blockSize) || wanted.blockSize < 0 || wanted.blockSize > 10000) wanted.blockSize = 100;
  const list = (value, fallback) => Array.isArray(value) ? value.filter(item => typeof item === 'string') : fallback;
  wanted.levels = list(wanted.levels, ['a1']);
  if (!wanted.levels.length) wanted.levels = ['a1'];
  wanted.offTopics = list(wanted.offTopics, []);
  wanted.quizzes = list(wanted.quizzes, ['de', 'het']).filter(id => quizzes.some(quiz => quiz.id === id));   // oude opslag had 'article', 'near', 'far'
  wanted.articles = wanted.articles !== false;
  wanted.reveal = wanted.reveal === true;
  wanted.parseTranslate = wanted.parseTranslate === true;
  wanted.parseGroup = wanted.parseGroup === true;
  // woorden en zinnen zijn niet te combineren: staan beide aan (bv. nieuwe onderwerpen bij oude opslag), dan gaan de zinnen uit
  const on = topic => !wanted.offTopics.includes(topic);
  if (sentenceTopics.some(on) && topicsOfKind('words').some(on)) wanted.offTopics = unique([...wanted.offTopics, ...sentenceTopics]);
}
validateSettings();
if (!wanted.blockSize) wanted.blockSize = 100;   // 'Alles' bestaat niet meer als keuze (alleen nog in oude bundels in Voortgang)

const saveSettings = () => save('flashcards-settings', wanted);

// Eigen themakleur. De tekst op die kleur is wit of donker, wat het meeste contrast geeft; is de kleur zelf als tekst op een
// kaart slecht leesbaar (minder dan 4,5:1), dan gebruikt de antwoordtekst de gewone tekstkleur.
const luminance = hex => {
  const [red, green, blue] = [1, 3, 5].map(start => parseInt(hex.slice(start, start + 2), 16) / 255).map(channel => channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
};
const contrast = (first, second) => (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
function applyAccent() {
  if (!wanted.accent) return;
  const light = luminance(wanted.accent), style = document.documentElement.style;
  const dark = window.matchMedia?.('(prefers-color-scheme: dark)')?.matches;
  style.setProperty('--accent', wanted.accent);
  style.setProperty('--on-accent', contrast(light, 1) >= contrast(light, luminance('#1b1b1f')) ? '#fff' : '#1b1b1f');
  style.setProperty('--accent-text', contrast(light, luminance(dark ? '#1e1e22' : '#ffffff')) >= 4.5 ? wanted.accent : dark ? '#f0f0f3' : '#1b1b1f');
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
function markScreen(name) {
  currentScreen = name;
  byId('app-header').hidden = !['setup-screen', 'history-screen'].includes(name);   // tabs, taal en kleur van de app
  for (const [tab, screen] of [['practice-tab', 'setup-screen'], ['history-tab', 'history-screen']]) {
    byId(tab).classList.toggle('active', name === screen);
    byId(tab).setAttribute('aria-current', name === screen ? 'page' : 'false');
  }
}

function openScreen(name) {
  for (const id of ['setup-screen', 'practice-screen', 'summary-screen', 'blocks-screen', 'history-screen']) byId(id).hidden = id !== name;
  markScreen(name);
  byId(name).querySelector('h1')?.focus({ preventScroll: true });   // schermlezers lezen de nieuwe pagina voor; oefen- en winscherm regelen hun eigen focus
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
  byId('reset-button').classList.toggle('confirm-pending', !!resetArmed);
}

function resetProgress(ids) {
  if (ids) ids.forEach(id => delete progress[id]);
  else { progress = {}; history = {}; assignments = {}; pinned = []; saveHistory(); saveAssignments(); savePinned(); }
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
  byId('tab-bar').setAttribute('aria-label', t('Hoofdmenu'));
  byId('app-language-menu').replaceChildren(...Object.entries(languageNames).map(([code, name]) => {
    const button = element('button', 'app-language-choice', `${languageFlags[code]} ${t(name)}`);
    button.onclick = () => {
      wanted.ui = code;
      setAppLanguageMenu(false);
      renderSetup();
      if (currentScreen === 'history-screen') renderHistory();
      byId('app-language-button').focus({ preventScroll: true });
    };
    return button;
  }));
  for (const [id, text] of [['setup-title', 'Wat wil je leren?'], ['start-button', 'Starten'], ['practice-back-button', 'Terug'],
    ['wrong-button', 'Wist ik niet'], ['almost-button', 'Wist ik bijna'], ['right-button', 'Wist ik'], ['next-button', 'Volgende'],
    ['stop-button', 'Stoppen'], ['next-round-button', 'Volgende ronde'], ['restart-button', 'Opnieuw beginnen'],
    ['blocks-button', 'Blokken'], ['next-block-button', 'Volgend blok'], ['blocks-back-button', 'Terug'], ['blocks-title', 'Kies een blok'],
    ['practice-tab', 'Oefenen'], ['history-tab', 'Voortgang']]) byId(id).textContent = t(text);
  wanted.mode = choices.mode;
  saveSettings();
  const [fromGroup, toGroup] = [['from', 'Vanuit'], ['to', 'Naar']].map(([side, title]) => optionGroup(side, title, 'radio',
    Object.entries(languageNames), id => id === wanted[side], id => wanted[side] = id));
  const swap = element('button', 'swap-button symbol-swap', '⇄');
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
    topic => !wanted.offTopics.includes(topic), (topic, on) => {
      wanted.offTopics = toggle(wanted.offTopics, topic, !on);
      // woorden en zinnen zijn niet te combineren: een onderwerp aanzetten zet die van de andere soort uit
      if (on) wanted.offTopics = unique([...wanted.offTopics, ...topicsOfKind(sentenceTopics.includes(topic) ? 'words' : 'sentences')]);
    }));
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
  if (choices.mode === 'parse') extras.push(optionGroup('parsegroup', 'Antwoorden', 'checkbox',
    [['show', 'Alleen kiezen uit de groep van het antwoord']], () => wanted.parseGroup, (value, on) => wanted.parseGroup = on));
  if (choices.canTranslateParse) extras.push(optionGroup('parsetranslate', 'Vertaling', 'checkbox',
    [['show', 'Daarna ook de zin vertalen']], () => wanted.parseTranslate, (value, on) => wanted.parseTranslate = on));
  if (choices.canHideArticles) extras.push(optionGroup('articles', 'Lidwoorden', 'checkbox',
    [['show', 'Lidwoord ervoor tonen']], () => wanted.articles, (value, on) => wanted.articles = on));
  const sizeGroups = [optionGroup('roundsize', 'Woorden per ronde', 'radio', roundSizes.map(size => [size, String(size)]), size => size === wanted.roundSize, size => wanted.roundSize = size),
    optionGroup('blocksize', 'Woorden per blok', 'radio', blockSizes.map(size => [size, String(size)]), size => size === wanted.blockSize, size => wanted.blockSize = size)];
  if (extras.length) groups.push(element('div', 'mode-options', ...extras));
  byId('setup-options').replaceChildren(languages, words, setupSection('practice', 'Oefenen', ...groups), setupSection('rounds', 'Rondes', element('div', 'size-columns', ...sizeGroups)));
  byId('start-button').disabled = !choices.ready;
  byId('start-message').textContent = choices.ready ? '' : t(choices.mixed ? 'Woorden en zinnen kun je niet samen oefenen.' : 'Kies minstens één onderwerp en lidwoord.');
  fitOptions();
}

// Per keuzerij wordt de tekst kleiner tot alle opties op één regel passen, zodat een woord nooit afbreekt.
function fitOptions() {
  for (const list of byId('setup-options').querySelectorAll?.('.option-list') ?? []) {
    const options = [...list.children];
    options.forEach(option => { option.style.fontSize = ''; });
    let size = parseFloat(getComputedStyle(options[0]).fontSize);
    while (size > 10 && options.some(option => option.scrollWidth > option.clientWidth)) {
      size--;
      options.forEach(option => { option.style.fontSize = `${size}px`; });
    }
  }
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
  const origin = currentScreen;
  byId('start-button').disabled = true;
  byId('setup-options').inert = true;
  let words;
  try {
    words = (await Promise.all(choices.chosenDecks.map(async deck => {
      const [dutch, from, to] = await Promise.all(['nl', wanted.from, wanted.to].map(language => load(language, deck)));
      return joinWords(dutch, wanted, from, to);
    }))).flat();
  } catch {
    if (currentScreen === origin) {
      byId('start-message').textContent = t('De woordenlijst laden lukt niet. Controleer je internet en probeer opnieuw.');
      openScreen('setup-screen');
    }
    return;
  } finally {
    byId('setup-options').inert = false;
    byId('start-button').disabled = false;
  }
  if (currentScreen !== origin) return;   // je bent tijdens het laden naar een andere tab gegaan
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
const modeNames = { flip: 'Klik voor de vertaling', both: 'Vertaling staat erbij', word: 'Alleen het woord', quiz: 'Lidwoord kiezen', parse: 'Woord in de zin ontleden' };
const cardLabel = card => card.choices ? card.word : card.question;
// Wat je leert: niveaus, onderwerpen en oefenvorm van de keuze.
const blockInfo = ({ levels, offTopics, mode }) => [levels.map(level => level.toUpperCase()).join(', '),
  unique(decks.map(deck => deck.topic)).filter(topic => !offTopics.includes(topic)).map(topic => t(topic)).join(', '), t(modeNames[mode] ?? '')].filter(Boolean).join(' · ');

function blockItem({ number, total, counts, suggested, examples = [], onclick, menuItems = [] }) {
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
  return menuItems.length ? element('div', 'block-row', item, optionsMenu(menuItems)) : item;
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
// Menu met drie puntjes. Een item met `confirm` vraagt eerst "Weet je het zeker?"; sluit je het menu, dan is die vraag weer weg.
let openMenu;
const closeOptionsMenu = () => {
  if (!openMenu) return;
  openMenu.hidden = true;
  openMenu.opener.setAttribute('aria-expanded', false);
  openMenu.reset();
  openMenu = null;
};
function optionsMenu(items) {
  const menu = element('div', 'options-menu-list');
  menu.hidden = true;
  const choices = items.map(({ label, confirm, run }) => {
    const choice = element('button', 'options-menu-choice', label);
    choice.reset = () => { choice.textContent = label; choice.classList.toggle('confirm-pending', false); };
    choice.onclick = () => {
      if (confirm && choice.textContent !== t('Weet je het zeker?')) { choice.textContent = t('Weet je het zeker?'); choice.classList.toggle('confirm-pending', true); return; }
      closeOptionsMenu();
      return run();
    };
    return choice;
  });
  menu.append(...choices);
  menu.reset = () => choices.forEach(choice => choice.reset());
  const button = element('button', 'options-menu-button symbol-options', '⋯');
  button.setAttribute('aria-label', t('Meer opties'));
  button.setAttribute('aria-haspopup', 'true');
  button.setAttribute('aria-expanded', false);
  menu.opener = button;
  button.onclick = () => {
    const wasOpen = openMenu === menu;
    closeOptionsMenu();
    if (!wasOpen) { menu.hidden = false; button.setAttribute('aria-expanded', true); openMenu = menu; }
  };
  return element('div', 'options-menu', button, menu);
}

function bundleMenu(group) {
  const key = groupOf(group[0]), on = pinned.includes(key);
  const count = assignments[key]?.length;
  return optionsMenu([
    // alleen bij een bundel met meerdere blokken (of een onbekend aantal): kies een ander blok uit de hele bundel
    ...group[0].settings.blockSize && count !== 1 ? [{ label: count ? fill(t('Alle blokken ({count})'), { count }) : t('Alle blokken'), run: () => openBundle(group[0].settings) }] : [],
    { label: t(on ? 'Losmaken' : 'Bovenaan vastzetten'), run: () => {
      pinned = on ? pinned.filter(item => item !== key) : [...pinned, key];
      savePinned();
      renderHistory();
    } },
    { label: t('Verwijderen'), confirm: true, run: () => removeGroup(group) },
  ]);
}

function removeGroup(group) {
  resetProgress(assignments[groupOf(group[0])]?.flat() ?? []);   // de kaarten van de bundel tellen niet meer als geleerd
  group.forEach(record => delete history[blockKey(record.settings, record.index)]);
  saveHistory();
  delete assignments[groupOf(group[0])];
  saveAssignments();
  pinned = pinned.filter(key => key !== groupOf(group[0]));
  savePinned();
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

// Een blok terugzetten naar 'nieuw'; verwijderen kan alleen een hele bundel.
const countsOf = ids => {
  const counts = { known: 0, almost: 0, unknown: 0, fresh: 0 };
  ids.forEach(id => counts[progress[id]?.box ?? 'fresh']++);
  return counts;
};
function resetBlock(record, ids) {
  resetProgress(ids);
  record.counts = countsOf(ids);
  saveHistory();
  renderHistory();
}

// Opslag kan beschadigd zijn: een record dat niet klopt wordt overgeslagen.
const validRecord = record => {
  const s = record?.settings;
  return Number.isInteger(record?.index) && record.index >= 0 && Number.isFinite(record.total) && record.total > 0 && s
    && languageNames[s.from] && languageNames[s.to] && Array.isArray(s.levels) && s.levels.every(level => typeof level === 'string')
    && Array.isArray(s.offTopics) && ['known', 'almost', 'unknown', 'fresh'].every(box => Number.isFinite(record.counts?.[box]));
};

function renderHistory() {
  openMenu = null;
  renderProgress();
  const records = Object.values(history).filter(validRecord).sort((a, b) => b.updated - a.updated);
  for (const record of records) {   // scores en aantal komen uit de bakjes van nu, ook als een andere bundel dezelfde kaarten had
    const ids = blockIds(record);
    if (ids.length) { record.counts = countsOf(ids); record.total = ids.length; }
  }
  byId('history-title').textContent = t('Voortgang');
  byId('history-empty').textContent = t('Nog geen blokken. Start een ronde en je blok komt hier te staan.');
  byId('history-empty').hidden = records.length > 0;
  const groups = unique(records.map(groupOf)).map(key => records.filter(record => groupOf(record) === key).sort((a, b) => a.index - b.index))
    .sort((a, b) => pinned.includes(groupOf(b[0])) - pinned.includes(groupOf(a[0])) || pairOf(a[0]).localeCompare(pairOf(b[0])) || Math.max(...b.map(r => r.updated)) - Math.max(...a.map(r => r.updated)));   // zelfde taalrichting bij elkaar
  byId('history-list').replaceChildren(...groups.map(group => element('section', 'history-group',
    element('div', 'history-group-header', element('h2', 'history-group-title', ...pinned.includes(groupOf(group[0])) ? [pinnedMark(), ' '] : [], pairTitle(group[0].settings)), bundleMenu(group)),
    element('p', 'history-group-info', blockInfo(group[0].settings)),
    ...group.map(record => blockItem({
      number: record.index + 1, total: record.total, counts: record.counts,
      examples: Array.isArray(record.examples) ? record.examples.map(String) : [], onclick: () => resumeBlock(record),
      menuItems: blockIds(record).length ? [{ label: t('Opnieuw beginnen'), confirm: true, run: () => resetBlock(record, blockIds(record)) }] : [],
    })))));
}

const blockIds = record => assignments[groupOf(record)]?.[record.index] ?? [];

// 📌 met een tekst voor schermlezers
const pinnedMark = () => {
  const mark = element('span', 'symbol-pinned', '📌');
  mark.setAttribute('role', 'img');
  mark.setAttribute('aria-label', t('Vastgezet'));
  return mark;
};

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
  if (!blockCards?.length) return;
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
  byId('restart-button').textContent = t('Opnieuw beginnen');
  byId('next-round-button').textContent = t(done ? 'Herhalen' : 'Volgende ronde');
  openScreen('summary-screen');
  byId('next-round-button').focus({ preventScroll: true });
}

// Omdraaien doe je door op de kaart te klikken; die is dan bedienbaar met toetsenbord en muis.
let flippable = false, answerable = false;
function show(...bars) {
  flippable = false;
  answerable = bars.some(id => id !== 'practice-article-bar');   // alleen als er knoppen staan om te beoordelen of door te gaan
  byId('card-hint').hidden = true;
  byId('flashcard').removeAttribute('tabindex');
  byId('flashcard').removeAttribute('role');
  for (const id of ['practice-rating-bar', 'practice-article-bar', 'practice-next-bar']) byId(id).hidden = !bars.includes(id);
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
  byId('flashcard').setAttribute('role', 'button');
  byId('flashcard').focus({ preventScroll: true });
}

function flip() {
  if (!flippable) return;
  byId('card-answer').textContent = queue[0].translation ?? queue[0].answer;
  show('practice-rating-bar');
  fitCard();
}

// Ontleden: de zin met het te benoemen deel gemarkeerd, en een knop per benaming (met kopjes bij de woordsoorten).
let markedNodes = [];
const labelName = code => t(Object.values(partLabels).flat().find(([id]) => id === code)[1]);
function markedSentence({ question, parse }) {
  const nodes = [];
  let at = 0;
  for (const [begin, end] of parse.ranges) {
    nodes.push(question.slice(at, begin), element('mark', 'card-marked-part', question.slice(begin, end)));
    at = end;
  }
  nodes.push(question.slice(at));
  return nodes.filter(node => node !== '');
}

function labelButtons(card) {
  const set = Object.values(partLabels).find(labels => labels.some(([id]) => id === card.answer));
  const answerGroup = set.find(([id]) => id === card.answer)[2];
  const labels = wanted.parseGroup ? set.filter(label => label[2] === answerGroup) : set;   // makkelijker: een kortere lijst
  let group;
  return labels.flatMap(([code, name, heading]) => {
    const abbreviation = (abbreviations[code] ?? code).split(' ').map(line => element('span', 'label-abbreviation-line', line));
    const button = element('button', 'label-button', element('span', 'label-abbreviation', ...abbreviation), element('span', 'label-name', t(name)));
    button.onclick = () => chooseLabel(code);
    const title = heading && heading !== group ? [element('span', 'label-group-title', t(heading))] : [];
    group = heading;
    return [...title, button];
  });
}

function chooseLabel(code) {
  const card = queue[0];
  correct = code === card.answer;
  markedNodes.forEach(node => node.classList.add(correct ? 'answer-correct' : 'answer-wrong'));
  byId('card-explanation').textContent = correct ? t('Goed!') : labelName(card.answer);
  afterArticle(card);
  fitCard();
}

function renderCard() {
  const card = queue[0];
  byId('remaining-count').textContent = fill(t('Ronde {round} · nog {count}'), { round: roundNumber, count: queue.length });
  byId('round-progress-fill').style.width = `${roundTotal ? (roundTotal - queue.length) / roundTotal * 100 : 0}%`;
  const marked = card.parse ? markedSentence(card) : [];
  markedNodes = marked.filter(node => typeof node !== 'string');
  byId('card-question').replaceChildren(...card.parse ? marked : card.choices ? [element('span', 'card-blank', '___'), ` ${card.word}`] : [card.question]);
  byId('card-answer').textContent = card.shown ?? '';
  byId('card-explanation').textContent = '';
  for (const id of ['card-question', 'card-answer', 'card-explanation']) byId(id).classList.toggle('sentence', !!card.sentence);   // een zin mag over meer regels
  byId('practice-article-bar').classList.toggle('label-grid', !!card.parse);
  byId('practice-article-bar').replaceChildren(...card.parse ? labelButtons(card) : (card.choices ?? []).map(choice => {
    const button = element('button', `article-button ${choice}`, choice);
    button.onclick = () => chooseArticle(choice);
    return button;
  }));
  if (card.parse) show('practice-article-bar');
  else if (card.choices && wanted.reveal) { correct = true; showAnswer(card.answer); afterArticle(card); }
  else if (card.choices) show('practice-article-bar');
  else if (card.answer) waitForFlip();
  else show(card.shown ? 'practice-next-bar' : 'practice-rating-bar');
  fitCard();
}

function advance(grade) {
  if (!answerable || !queue?.length) return;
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
  byId('card-explanation').textContent = correct ? t('Goed!') : `${card.answer} ${card.word}`;
  afterArticle(card);
  fitCard();
}

// Met een vertaling: die verschijnt pas na 'Draai om', daarna de beoordeling; anders gewoon volgende.
function afterArticle(card) {
  if (card.translation) waitForFlip();
  else show(wanted.reveal || card.parse ? 'practice-rating-bar' : 'practice-next-bar');   // ingevuld lidwoord of ontleden: zeg zelf of je het wist
}

document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  if (!byId('app-language-menu').hidden) byId('app-language-button').focus({ preventScroll: true });
  else openMenu?.opener.focus({ preventScroll: true });
  setAppLanguageMenu(false);
  closeOptionsMenu();
});
window.addEventListener?.('resize', () => {
  if (queue?.length && !byId('practice-screen').hidden) fitCard();
  if (!byId('setup-screen').hidden) fitOptions();
});
document.addEventListener('click', event => {
  if (!event.target.closest?.('.app-header')) setAppLanguageMenu(false);
  if (!event.target.closest?.('.options-menu')) closeOptionsMenu();
});
byId('practice-tab').onclick = showSetup;
byId('history-tab').onclick = showHistory;
byId('app-language-button').onclick = () => setAppLanguageMenu(byId('app-language-menu').hidden);
byId('start-button').onclick = () => { fromHistory = false; start(); };
byId('practice-back-button').onclick = showSetup;
byId('stop-button').onclick = showSetup;
byId('blocks-back-button').onclick = () => fromHistory ? showHistory() : showSetup();
byId('blocks-button').onclick = () => { if (blocks) showBlocks(); };
byId('next-block-button').onclick = () => { if (blocks && blockIndex + 1 < blocks.length) selectBlock(blockIndex + 1); };
byId('next-round-button').onclick = startRound;
let restartTimer, resetTimer;
byId('restart-button').onclick = () => {
  if (!blockCards) return;
  const button = byId('restart-button');
  clearTimeout(restartTimer);
  if (button.textContent !== t('Weet je het zeker?')) {   // twee tikken, en de vraag vervalt na 4 seconden
    button.textContent = t('Weet je het zeker?');
    restartTimer = setTimeout(() => { button.textContent = t('Opnieuw beginnen'); }, 4000);
    return;
  }
  resetProgress(blockCards.map(card => cardId(card, wanted)));
  roundNumber = 0;
  startRound();
};
byId('reset-button').onclick = () => {
  clearTimeout(resetTimer);
  if (resetArmed) { resetProgress(); resetArmed = false; }
  else { resetArmed = true; resetTimer = setTimeout(() => { resetArmed = false; renderProgress(); }, 4000); }
  renderHistory();
};
byId('flashcard').onclick = flip;
byId('flashcard').onkeydown = event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); flip(); } };
byId('theme-color-input').oninput = event => { wanted.accent = event.target.value; applyAccent(); saveSettings(); };
const articleWrong = () => (queue?.[0]?.choices || queue?.[0]?.parse) && !correct;   // fout lidwoord telt nooit als 'wist ik'
byId('wrong-button').onclick = () => advance('unknown');
byId('almost-button').onclick = () => advance('almost');
byId('right-button').onclick = () => advance(articleWrong() ? 'unknown' : 'known');
byId('next-button').onclick = () => advance(articleWrong() ? 'unknown' : 'known');
renderSetup();
markScreen('setup-screen');
