'use strict';

const form = document.getElementById('guess-form');
const input = document.getElementById('guess');
const feedback = document.getElementById('feedback');

form.addEventListener('submit', event => {
  event.preventDefault();
  const amount = Number(input.value);
  if (!Number.isSafeInteger(amount) || amount < 1) {
    input.setCustomValidity('Gib eine ganze Zahl größer als null ein.');
    input.reportValidity();
    return;
  }
  const message = 'Mein Tipp fürs Türk-Bonusspiel: Am Tannenbaum hängen '+
    new Intl.NumberFormat('de-DE').format(amount)+' Weihnachtskugeln.';
  feedback.textContent = 'Wähle in WhatsApp den Kontakt aus, der die Tipps sammelt.';
  window.location.href = 'https://wa.me/?text='+encodeURIComponent(message);
});
input.addEventListener('input',()=>input.setCustomValidity(''));
