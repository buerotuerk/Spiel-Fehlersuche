'use strict';

const form = document.getElementById('guess-form');
const input = document.getElementById('guess');
const feedback = document.getElementById('feedback');
const recipient = 'Info@tuerk-sarstedt.de';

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
  const subject = 'Mein Tipp fürs Türk-Bonusspiel';
  feedback.textContent = 'Tippe in deiner E-Mail-App auf „Senden“. Falls sich keine App öffnet, kannst du deinen Tipp an '+recipient+' mailen.';
  window.location.href = 'mailto:'+recipient+'?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(message);
});
input.addEventListener('input',()=>input.setCustomValidity(''));
