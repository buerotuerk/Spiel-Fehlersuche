'use strict';

const quiz = document.getElementById('quiz');
const form = document.getElementById('quiz-form');
const options = document.getElementById('quiz-options');
const question = document.getElementById('quiz-question');
const next = document.getElementById('quiz-next');
const continueButton = document.getElementById('ski-next');
const progress = document.getElementById('quiz-progress');
let skiScore = 0;
let correct = 0;
let index = 0;
let questions;

const quizData = fetch('spiele.json').then(response => {
  if (!response.ok) throw new Error('Das Quiz konnte nicht geladen werden.');
  return response.json();
}).then(catalog => catalog.games.find(game => game.id === 'fq-kundendienst')?.q)
  .catch(() => null);

document.getElementById('field').addEventListener('ski:ended', event => {
  skiScore = event.detail.score;
  continueButton.hidden = false;
  continueButton.focus({preventScroll: true});
});

document.getElementById('start').addEventListener('click', () => {
  continueButton.hidden = true;
});

continueButton.addEventListener('click', async () => {
  continueButton.disabled = true;
  questions = await quizData;
  quiz.hidden = false;
  quiz.closest('main').classList.add('quiz-active');
  document.querySelector('header h1').textContent = 'Türk-Freitagsrunde';
  if (!questions?.length) {
    form.hidden = true;
    const message = document.createElement('p');
    message.textContent = 'Das Quiz konnte nicht geladen werden. Lade die Seite neu, um es erneut zu versuchen.';
    quiz.append(message);
  } else {
    renderQuestion();
  }
  document.getElementById('quiz-title').focus();
  window.scrollTo(0, 0);
});

function renderQuestion() {
  const [prompt, answers] = questions[index];
  progress.textContent = 'Frage ' + (index + 1) + ' von ' + questions.length;
  question.textContent = prompt;
  const order = answers.map((_, answer) => answer);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  options.replaceChildren(...order.map(answer => {
    const label = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = 'answer';
    input.value = answer;
    label.append(input, answers[answer]);
    return label;
  }));
  next.disabled = true;
  next.textContent = index + 1 === questions.length ? 'Ergebnisse anzeigen' : 'Nächste Frage';
}

form.addEventListener('change', () => { next.disabled = false; });
form.addEventListener('submit', event => {
  event.preventDefault();
  const answer = new FormData(form).get('answer');
  if (answer === null || index >= questions.length) return;
  if (Number(answer) === questions[index][2]) correct++;
  index++;
  if (index < questions.length) {
    renderQuestion();
    question.focus();
    return;
  }
  form.hidden = true;
  document.getElementById('final-result').hidden = false;
  document.getElementById('final-ski').textContent = 'Ski-Abfahrt · ' + skiScore + ' Punkte';
  document.getElementById('final-quiz').textContent =
    'Kundendienst-Knigge · ' + correct + ' von ' + questions.length + ' richtig';
  document.getElementById('final-title').focus();
});
document.getElementById('restart-quiz').addEventListener('click', () => {
  index = 0;
  correct = 0;
  document.getElementById('final-result').hidden = true;
  form.hidden = false;
  renderQuestion();
  question.focus();
});
document.getElementById('restart-round').addEventListener('click', () => location.reload());
