// Menuteksten. Het Nederlands is de sleutel; het menu volgt de taal bij 'Vanuit'.
const texts = {
  en: {
    'Wat wil je leren?': 'What do you want to learn?',
    'Vanuit': 'From', 'Naar': 'To', 'Niveau': 'Level', 'Onderwerpen': 'Topics',
    'Nederlands': 'Dutch', 'Engels': 'English', 'Spaans': 'Spanish',
    'Zelfstandige naamwoorden': 'Nouns', 'Werkwoorden': 'Verbs', 'Bijvoeglijke naamwoorden': 'Adjectives',
    'Hoe wil je oefenen?': 'How do you want to practise?',
    'Alleen het woord': 'Word only', 'Klik voor de vertaling': 'Tap for the translation', 'Vertaling staat erbij': 'Translation shown',
    'Alleen het woord in het {language}': 'Only the {language} word', 'Lidwoord kiezen': 'Choose the article',
    'Welke lidwoorden?': 'Which articles?', 'de of het': 'de or het', 'deze of dit': 'deze or dit', 'die of dat': 'die or dat',
    'Lidwoorden': 'Articles', 'Lidwoord ervoor tonen': 'Show the article',
    'Starten': 'Start', 'Terug': 'Back', 'Draai om': 'Flip', 'Wist ik niet': 'I didn’t know', 'Wist ik': 'I knew it', 'Volgende': 'Next',
    'Nog {count}': '{count} left', 'Klaar! 🎉': 'Done! 🎉',
    'Kies minstens één onderwerp en lidwoord.': 'Choose at least one topic and article.',
    'De woordenlijst laden lukt niet. Controleer je internet en probeer opnieuw.': 'Could not load the word list. Check your internet and try again.',
    'Voor deze keuze zijn er nog geen woorden.': 'There are no words for this choice yet.',
  },
  es: {
    'Wat wil je leren?': '¿Qué quieres aprender?',
    'Vanuit': 'De', 'Naar': 'A', 'Niveau': 'Nivel', 'Onderwerpen': 'Temas',
    'Nederlands': 'Neerlandés', 'Engels': 'Inglés', 'Spaans': 'Español',
    'Zelfstandige naamwoorden': 'Sustantivos', 'Werkwoorden': 'Verbos', 'Bijvoeglijke naamwoorden': 'Adjetivos',
    'Hoe wil je oefenen?': '¿Cómo quieres practicar?',
    'Alleen het woord': 'Solo la palabra', 'Klik voor de vertaling': 'Toca para ver la traducción', 'Vertaling staat erbij': 'Con la traducción',
    'Alleen het woord in het {language}': 'Solo la palabra: {language}', 'Lidwoord kiezen': 'Elegir el artículo',
    'Welke lidwoorden?': '¿Qué artículos?', 'de of het': 'de o het', 'deze of dit': 'deze o dit', 'die of dat': 'die o dat',
    'Lidwoorden': 'Artículos', 'Lidwoord ervoor tonen': 'Mostrar el artículo',
    'Starten': 'Empezar', 'Terug': 'Atrás', 'Draai om': 'Dar la vuelta', 'Wist ik niet': 'No lo sabía', 'Wist ik': 'Lo sabía', 'Volgende': 'Siguiente',
    'Nog {count}': 'Quedan {count}', 'Klaar! 🎉': '¡Listo! 🎉',
    'Kies minstens één onderwerp en lidwoord.': 'Elige al menos un tema y un artículo.',
    'De woordenlijst laden lukt niet. Controleer je internet en probeer opnieuw.': 'No se pudo cargar la lista de palabras. Comprueba tu conexión e inténtalo de nuevo.',
    'Voor deze keuze zijn er nog geen woorden.': 'Todavía no hay palabras para esta selección.',
  },
};

const translateText = (language, text) => texts[language]?.[text] ?? text;

if (typeof module !== 'undefined') module.exports = { texts, translateText };
