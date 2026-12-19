const byId = id => document.getElementById(id);
const element = (tag, className, ...children) => {
  const node = document.createElement(tag);
  node.className = className;
  node.append(...children);
  return node;
};

const wanted = { ui: 'nl', from: 'en', to: 'nl', levels: ['a1'], offTopics: [], mode: null, articles: true, quizzes: ['de', 'het'], reveal: false };
const roundSize = 10;
let choices, queue, correct, allCards, roundNumber, roundTotal, answered, firstTry, learned, resetArmed;
let progress = {};
try { progress = JSON.parse(localStorage.getItem('flashcards-progress')) || {}; } catch {}
const saveProgress = () => { try { localStorage.setItem('flashcards-progress', JSON.stringify(progress)); } catch {} };
// De laatste keuzes blijven bewaard; zonder opslag (bv. privémodus) start de app met de standaard.
try { Object.assign(wanted, JSON.parse(localStorage.getItem('flashcards-settings'))); } catch {}
if (!languageNames[wanted.ui]) wanted.ui = 'nl';
wanted.quizzes = wanted.quizzes.filter(id => quizzes.some(quiz => quiz.id === id));   // oude opslag had 'article', 'near', 'far'

const t = text => translateText(wanted.ui, text);
const fill = (text, values) => Object.entries(values).reduce((result, [key, value]) => result.replace(`{${key}}`, value), text);
const hints = { radio: 'Kies één', checkbox: 'Meerdere mogelijk' };

function setAppLanguageMenu(open) {
  byId('app-language-menu').hidden = !open;
  byId('app-language-button').setAttribute('aria-expanded', open);
}

function openScreen(name) {
  for (const id of ['setup-screen', 'practice-screen', 'summary-screen']) byId(id).hidden = id !== name;
  byId('app-header').hidden = name !== 'setup-screen';   // de taal van de app kies je bij het instellen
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
  else progress = {};
  saveProgress();
}

const toggle = (list, value, on) => on ? [...list, value] : list.filter(item => item !== value);

function renderSetup() {
  choices = choicesFor(decks, languageNames, wanted, t);
  document.documentElement.lang = wanted.ui;
  byId('app-language-button').textContent = languageFlags[wanted.ui];
  byId('app-language-button').setAttribute('aria-label', t('Taal van de app'));
  byId('app-language-menu').replaceChildren(...Object.entries(languageNames).map(([code, name]) => {
    const button = element('button', `app-language-choice ${code}`, `${languageFlags[code]} ${t(name)}`);
    button.onclick = () => { wanted.ui = code; setAppLanguageMenu(false); renderSetup(); };
    return button;
  }));
  for (const [id, text] of [['setup-title', 'Wat wil je leren?'], ['start-button', 'Starten'], ['practice-back-button', 'Terug'],
    ['flip-button', 'Draai om'], ['wrong-button', 'Wist ik niet'], ['right-button', 'Wist ik'], ['next-button', 'Volgende'],
    ['stop-button', 'Stoppen'], ['next-round-button', 'Volgende ronde'], ['restart-button', 'Opnieuw beginnen']]) byId(id).textContent = t(text);
  wanted.mode = choices.mode;
  try { localStorage.setItem('flashcards-settings', JSON.stringify(wanted)); } catch {}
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

async function start() {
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
    return;
  } finally {
    byId('setup-options').inert = false;
    byId('start-button').disabled = false;
  }
  allCards = makeCards(words, wanted);
  if (!allCards.length) {
    byId('start-message').textContent = t('Voor deze keuze zijn er nog geen woorden.');
    return;
  }
  byId('start-message').textContent = '';
  roundNumber = roundTotal = firstTry = learned = 0;
  answered = new Set();
  startRound();
}

// Een ronde: een paar kaarten die je nog niet had. Daarna een scherm met wat je hebt bereikt.
function startRound() {
  const round = nextRound(allCards, progress, wanted, roundSize);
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
  const known = allCards.filter(card => isKnown(progress, cardId(card, wanted))).length;
  const done = known === allCards.length;
  byId('summary-title').textContent = done ? t('Alles geleerd! 🏆') : fill(t('Ronde {round} klaar! 🎉'), { round: roundNumber });
  byId('summary-score').textContent = roundTotal ? fill(t('{count} van {total} meteen goed'), { count: firstTry, total: roundTotal }) : '';
  byId('summary-learned').textContent = learned ? fill(t('{count} nieuw geleerd'), { count: learned }) : '';
  byId('total-progress-fill').style.width = `${known / allCards.length * 100}%`;
  byId('summary-total').textContent = fill(t('Geleerd: {known} van {total}'), { known, total: allCards.length });
  byId('next-round-button').hidden = done;
  byId('restart-button').hidden = !done;
  openScreen('summary-screen');
  byId(done ? 'restart-button' : 'next-round-button').focus({ preventScroll: true });
}

function show(...bars) {
  for (const id of ['flip-bar', 'rating-bar', 'article-bar', 'next-bar']) byId(id).hidden = !bars.includes(id);
  // de knop met focus kan net verdwenen zijn
  (bars[0] ? byId(bars[0]).querySelector('button') : byId('practice-back-button')).focus({ preventScroll: true });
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
  else if (card.answer) show('flip-bar');
  else show(card.shown ? 'next-bar' : 'rating-bar');
}

function advance(wasCorrect) {
  const card = queue[0], id = cardId(card, wanted);
  if (!answered.has(id)) {   // alleen de eerste poging in een ronde telt
    answered.add(id);
    if (wasCorrect) firstTry++;
    if (!card.shown) {   // een kaart waarbij het antwoord er al bij staat en je alleen op Volgende drukt, telt niet
      const wasKnown = isKnown(progress, id);
      record(progress, id, wasCorrect);
      if (!wasKnown && isKnown(progress, id)) learned++;
      saveProgress();
    }
  }
  queue = nextQueue(queue, wasCorrect);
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
}

// Met een vertaling: die verschijnt pas na 'Draai om', daarna de beoordeling; anders gewoon volgende.
function afterArticle(card) {
  show(card.translation ? 'flip-bar' : wanted.reveal ? 'rating-bar' : 'next-bar');   // ingevuld lidwoord: zeg zelf of je het wist
}

document.addEventListener('keydown', event => { if (event.key === 'Escape') setAppLanguageMenu(false); });
document.addEventListener('click', event => { if (!event.target.closest?.('.app-header')) setAppLanguageMenu(false); });
byId('app-language-button').onclick = () => setAppLanguageMenu(byId('app-language-menu').hidden);
byId('start-button').onclick = start;
byId('practice-back-button').onclick = showSetup;
byId('stop-button').onclick = showSetup;
byId('next-round-button').onclick = startRound;
byId('restart-button').onclick = () => { resetProgress(allCards.map(card => cardId(card, wanted))); roundNumber = 0; startRound(); };
byId('reset-button').onclick = () => {
  if (resetArmed) { resetProgress(); resetArmed = false; } else resetArmed = true;
  renderProgress();
};
byId('flip-button').onclick = () => { byId('card-answer').textContent = queue[0].translation ?? queue[0].answer; show('rating-bar'); };
byId('wrong-button').onclick = () => advance(false);
byId('right-button').onclick = () => advance(queue[0].choices ? correct : true);
byId('next-button').onclick = () => advance(queue[0].choices ? correct : true);
renderSetup();
