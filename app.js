const byId = id => document.getElementById(id);
const element = (tag, className, ...children) => {
  const node = document.createElement(tag);
  node.className = className;
  node.append(...children);
  return node;
};

const wanted = { from: 'en', to: 'nl', levels: ['a1'], offTopics: [], mode: null, articles: true, quizzes: ['de', 'het'], reveal: false };
let choices, queue, correct;
// De laatste keuzes blijven bewaard; zonder opslag (bv. privémodus) start de app met de standaard.
try { Object.assign(wanted, JSON.parse(localStorage.getItem('flashcards-settings'))); } catch {}
wanted.quizzes = wanted.quizzes.filter(id => quizzes.some(quiz => quiz.id === id));   // oude opslag had 'article', 'near', 'far'

const t = text => translateText(wanted.from, text);

function openScreen(name) {
  for (const id of ['setup-screen', 'practice-screen']) byId(id).hidden = id !== name;
  window.scrollTo(0, 0);
}

function optionGroup(name, title, type, options, isChecked, onChange) {
  return element('fieldset', `option-group ${name}`,
    element('legend', 'option-group-title', t(title)),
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

const toggle = (list, value, on) => on ? [...list, value] : list.filter(item => item !== value);

function renderSetup() {
  choices = choicesFor(decks, languageNames, wanted, t);
  document.documentElement.lang = wanted.from;
  for (const [id, text] of [['setup-title', 'Wat wil je leren?'], ['start-button', 'Starten'], ['practice-back-button', 'Terug'],
    ['flip-button', 'Draai om'], ['wrong-button', 'Wist ik niet'], ['right-button', 'Wist ik'], ['next-button', 'Volgende']]) byId(id).textContent = t(text);
  wanted.mode = choices.mode;
  try { localStorage.setItem('flashcards-settings', JSON.stringify(wanted)); } catch {}
  const groups = [['from', 'Vanuit'], ['to', 'Naar']].map(([side, title]) => optionGroup(side, title, 'radio',
    Object.entries(languageNames), id => id === wanted[side], id => wanted[side] = id));
  groups.push(optionGroup('levels', 'Niveau', 'checkbox',
    choices.levels.map(level => [level, level.toUpperCase()]),
    level => wanted.levels.includes(level), (level, on) => {
      const next = toggle(wanted.levels, level, on);
      if (next.length) wanted.levels = next;   // het laatste niveau blijft aan
    }));
  groups.push(optionGroup('topics', 'Onderwerpen', 'checkbox',
    choices.topics.map(topic => [topic, topic]),
    topic => !wanted.offTopics.includes(topic), (topic, on) => wanted.offTopics = toggle(wanted.offTopics, topic, !on)));
  groups.push(optionGroup('modes', 'Hoe wil je oefenen?', 'radio', choices.modes, id => id === choices.mode, id => wanted.mode = id));
  if (choices.mode === 'quiz') groups.push(optionGroup('quizzes', 'Welke lidwoorden?', 'checkbox',
    quizzes.map(quiz => [quiz.id, quiz.id]),
    id => wanted.quizzes.includes(id), (id, on) => wanted.quizzes = toggle(wanted.quizzes, id, on)));
  if (choices.mode === 'quiz') groups.push(optionGroup('reveal', 'Antwoord', 'checkbox',
    [['show', 'Lidwoord al invullen']], () => wanted.reveal, (value, on) => wanted.reveal = on));
  if (choices.canHideArticles) groups.push(optionGroup('articles', 'Lidwoorden', 'checkbox',
    [['show', 'Lidwoord ervoor tonen']], () => wanted.articles, (value, on) => wanted.articles = on));
  byId('setup-options').replaceChildren(...groups);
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
  queue = shuffle(makeCards(words, wanted));
  if (!queue.length) {
    byId('start-message').textContent = t('Voor deze keuze zijn er nog geen woorden.');
    return;
  }
  byId('start-message').textContent = '';
  openScreen('practice-screen');
  renderCard();
}

function show(...bars) {
  for (const id of ['flip-bar', 'rating-bar', 'article-bar', 'next-bar']) byId(id).hidden = !bars.includes(id);
  // de knop met focus kan net verdwenen zijn
  (bars[0] ? byId(bars[0]).querySelector('button') : byId('practice-back-button')).focus({ preventScroll: true });
}

function renderCard() {
  const card = queue[0];
  byId('remaining-count').textContent = card ? t('Nog {count}').replace('{count}', queue.length) : '';
  byId('card-question').replaceChildren(...!card ? [t('Klaar! 🎉')]
    : card.choices ? [element('span', 'card-blank', '___'), ` ${card.word}`]
    : [card.question]);
  byId('card-answer').textContent = card?.shown ?? '';
  byId('card-explanation').textContent = '';
  byId('article-bar').replaceChildren(...(card?.choices ?? []).map(choice => {
    const button = element('button', `article-button ${choice}`, choice);
    button.onclick = () => chooseArticle(choice);
    return button;
  }));
  if (!card) show();
  else if (card.choices && wanted.reveal) { correct = true; showAnswer(card.answer); show('next-bar'); }
  else if (card.choices) show('article-bar');
  else if (card.answer) show('flip-bar');
  else show(card.shown ? 'next-bar' : 'rating-bar');
}

function advance(wasCorrect) {
  queue = nextQueue(queue, wasCorrect);
  renderCard();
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
  show('next-bar');
}

byId('start-button').onclick = start;
byId('practice-back-button').onclick = () => openScreen('setup-screen');
byId('flip-button').onclick = () => { byId('card-answer').textContent = queue[0].answer; show('rating-bar'); };
byId('wrong-button').onclick = () => advance(false);
byId('right-button').onclick = () => advance(true);
byId('next-button').onclick = () => advance(queue[0].choices ? correct : true);
renderSetup();
