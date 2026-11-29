"use strict";

const basketButtons = [...document.querySelectorAll(".bucket")];
const baskets = [
  { x: 50, y: 44, points: 50, power: 0.83, tolerance: 0.048 },
  { x: 27, y: 57, points: 30, power: 0.63, tolerance: 0.075 },
  { x: 73, y: 57, points: 30, power: 0.63, tolerance: 0.075 },
  { x: 34, y: 74, points: 10, power: 0.38, tolerance: 0.11 },
  { x: 66, y: 74, points: 10, power: 0.38, tolerance: 0.11 },
];
const order = [1, 3, 0, 4, 2];
const defaultBasket = 3;
const roundSize = 10;
const recordKey = "tuerk-kirmes-ballwurf-rekord";
const get = (id) => document.getElementById(id);
const scoreDisplay = get("score");
const ballsDisplay = get("left");
const recordDisplay = get("best");
const startButton = get("start");
const throwButton = get("throw");
const cover = get("cover");
const status = get("status");
const zone = get("zone");
const needle = get("needle");
const ball = get("ball");

let selected = defaultBasket;
let score = 0;
let remaining = roundSize;
let record = 0;
let active = false;
let lastTime = 0;
let meterStart = 0;
let power = 0;
let flight = null;

try {
  record = Math.max(0, Number(localStorage.getItem(recordKey)) || 0);
} catch {
  // The round also works when the browser blocks local storage.
}
recordDisplay.textContent = record;

function selectBasket(index) {
  selected = index;
  const target = baskets[index];
  basketButtons.forEach((button, position) => {
    button.setAttribute("aria-pressed", String(position === index));
  });
  zone.style.left = (target.power - target.tolerance) * 100 + "%";
  zone.style.width = target.tolerance * 200 + "%";
  get("target-label").textContent = target.points + "-Punkte-Korb";
}

function placeBall(x, y, scale) {
  ball.style.left = x + "%";
  ball.style.top = y + "%";
  ball.style.setProperty("--scale", scale);
}

function startRound() {
  score = 0;
  remaining = roundSize;
  active = true;
  flight = null;
  power = 0;
  meterStart = lastTime;
  scoreDisplay.textContent = score;
  ballsDisplay.textContent = remaining;
  cover.hidden = true;
  throwButton.disabled = false;
  basketButtons.forEach((button) => { button.disabled = false; });
  status.textContent = "Wirf, sobald der weiße Zeiger im goldenen Bereich ist.";
  selectBasket(defaultBasket);
  placeBall(50, 92, 1);
  basketButtons[selected].focus({ preventScroll: true });
}

function throwBall() {
  if (!active || flight || remaining === 0) return;

  const target = baskets[selected];
  const difference = power - target.power;
  const hit = Math.abs(difference) <= target.tolerance;
  remaining -= 1;
  ballsDisplay.textContent = remaining;
  throwButton.setAttribute("aria-disabled", "true");
  flight = {
    target,
    basket: basketButtons[selected],
    hit,
    difference,
    started: lastTime,
  };
}

function finishFlight(shot, time) {
  if (shot.hit) {
    score += shot.target.points;
    scoreDisplay.textContent = score;
    status.textContent = "Treffer! +" + shot.target.points + " Punkte";
    shot.basket.animate([{ filter: "brightness(1.8)" }, { filter: "brightness(1)" }], 520);
    if (score > record) {
      record = score;
      recordDisplay.textContent = record;
      try {
        localStorage.setItem(recordKey, String(record));
      } catch {
        // Keep the record for this session if it cannot be saved.
      }
    }
  } else {
    status.textContent = shot.difference < 0 ? "Zu kurz. Wirf beim nächsten Mal mit mehr Kraft." : "Zu weit. Wirf beim nächsten Mal mit weniger Kraft.";
  }
  flight = null;
  if (remaining === 0) {
    active = false;
    throwButton.disabled = true;
    basketButtons.forEach((button) => { button.disabled = true; });
    get("round-title").textContent = score + " Punkte!";
    get("round-text").textContent = "Dein Rekord liegt bei " + record + " Punkten.";
    startButton.textContent = "Noch eine Runde";
    cover.hidden = false;
    startButton.focus({ preventScroll: true });
  } else {
    placeBall(50, 92, 1);
    meterStart = time;
  }
  throwButton.removeAttribute("aria-disabled");
}

function drawFrame(time) {
  lastTime = time;
  if (flight) {
    const progress = Math.min(1, (time - flight.started) / 760);
    const { target, hit, difference } = flight;
    const landingY = hit ? target.y + 1 : Math.max(18, Math.min(90, target.y - difference * 115));
    const x = 50 + (target.x - 50) * progress;
    const y = 92 + (landingY - 92) * progress - 28 * Math.sin(Math.PI * progress);
    placeBall(x, y, 1 - progress * (hit ? 0.8 : 0.57));
    if (progress === 1) finishFlight(flight, time);
  }
  if (active && !flight) {
    const cycle = ((time - meterStart) % 2800) / 1400;
    power = cycle <= 1 ? cycle : 2 - cycle;
    needle.style.left = power * 100 + "%";
  }
  requestAnimationFrame(drawFrame);
}

basketButtons.forEach((button, index) => {
  button.disabled = true;
  button.addEventListener("click", () => selectBasket(index));
});
startButton.addEventListener("click", startRound);
throwButton.addEventListener("click", throwBall);
document.addEventListener("keydown", (event) => {
  if (!active || event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
    event.preventDefault();
    const offset = event.key === "ArrowLeft" ? -1 : 1;
    const index = order[(order.indexOf(selected) + offset + order.length) % order.length];
    selectBasket(index);
    basketButtons[index].focus({ preventScroll: true });
  }
  if (event.code === "Space") {
    event.preventDefault();
    if (!event.repeat) throwBall();
  }
});
selectBasket(defaultBasket);
needle.style.left = "0%";
requestAnimationFrame(drawFrame);
