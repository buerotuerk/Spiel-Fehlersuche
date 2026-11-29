'use strict';

const canvas = document.getElementById('lane');
const ctx = canvas.getContext('2d');
const width = 540;
const height = 800;
const start = {x: 270, y: 646};
const playingEdge = {left: 69, right: 471, back: 69};
const backdrop = new Image();
backdrop.src = 'bowling/bahn.webp';
const total = document.getElementById('total');
const rack = document.getElementById('rack');
const turn = document.getElementById('turn');
const round = document.getElementById('round');
const roundPins = document.getElementById('round-pins');
const status = document.getElementById('status');
const next = document.getElementById('next');

const pinSpacing = 62;
const ballRadius = 25;
const pinRadius = 14;
const roundCount = 3;
const pinsPerRound = 10;
let roundNumber, throwsTaken, roundScore, partyScore;
let pins, ball, aim, drag, state, elapsed, lastTime, accumulator = 0;
let sound;
let lastImpact = 0;

function newRack() {
  pins = [];
  rack.replaceChildren();
  for (let row = 0; row < 4; row++) {
    const dots = document.createElement('div');
    rack.prepend(dots);
    for (let col = 0; col <= row; col++) {
      const dot = document.createElement('i');
      dots.append(dot);
      pins.push({
        x: width / 2 + (col - row / 2) * pinSpacing, y: 272 - row * 53,
        vx: 0, vy: 0, spin: 0, angle: 0, tilt: 0, falling: false,
        dot, removed: false, invMass: 1, invInertia: 1 / 540
      });
    }
  }
}

function restartGame() {
  roundNumber = 1;
  partyScore = 0;
  total.textContent = '0';
  startRound();
}

function startRound() {
  throwsTaken = roundScore = 0;
  round.textContent = roundNumber + ' / ' + roundCount;
  roundPins.textContent = '0 / ' + pinsPerRound;
  next.hidden = true;
  newRack();
  ready('Bereit für den ersten Wurf.');
}

function ready(message) {
  ball = {...start, vx: 0, vy: 0, invMass: .28, invInertia: 0,
    rotation: 0, gutter: 0, removed: false};
  aim = {slope: 0, power: .66, show: false};
  drag = null;
  canvas.classList.remove('dragging');
  state = 'ready';
  turn.textContent = (throwsTaken + 1) + ' / 2';
  status.textContent = message;
}

function throwBall() {
  if (state !== 'ready') return;
  initSound();
  const strength = 460 + aim.power * 800;
  const norm = Math.hypot(aim.slope, 1);
  ball.vx = aim.slope * strength / norm;
  ball.vy = -strength / norm;
  if (drag) {
    ball.y = start.y + aim.power * 60;
  }
  drag = null;
  canvas.classList.remove('dragging');
  elapsed = 0;
  state = 'rolling';
  status.textContent = 'Die Kugel rollt …';
}

function initSound() {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  try {
    sound ??= new Audio();
    if (sound.state === 'suspended') sound.resume().catch(() => {});
  } catch {}
}

function impact(strength, onBall) {
  if (!sound || sound.state !== 'running' || strength < 50 ||
      sound.currentTime - lastImpact < .025) return;
  lastImpact = sound.currentTime;
  const t = sound.currentTime;
  const note = sound.createOscillator();
  const gain = sound.createGain();
  note.type = 'triangle';
  note.frequency.setValueAtTime(onBall ? 170 : 390, t);
  note.frequency.exponentialRampToValueAtTime(onBall ? 72 : 115, t + .055);
  gain.gain.setValueAtTime(Math.min(.09, strength / 4800), t);
  gain.gain.exponentialRampToValueAtTime(.001, t + .095);
  note.connect(gain).connect(sound.destination);
  note.start(t);
  note.stop(t + .1);
}

function shapes(body) {
  if (body === ball) return [{x: 0, y: 0, radius: ballRadius}];
  if (body.tilt < .26) return [{x: 0, y: 0, radius: pinRadius}];
  // The base and head occupy more of the lane as the pin falls.
  const x = Math.cos(body.angle) * body.tilt;
  const y = Math.sin(body.angle) * body.tilt;
  return [{x: -15 * x, y: -15 * y, radius: pinRadius},
    {x: 15 * x, y: 15 * y, radius: 10},
    {x: 33 * x, y: 33 * y, radius: 8}];
}

function collision(a, b) {
  let contact;
  for (const s of shapes(a)) {
    for (const t of shapes(b)) {
      const dx = b.x + t.x - a.x - s.x;
      const dy = b.y + t.y - a.y - s.y;
      const dist = Math.hypot(dx, dy);
      const depth = s.radius + t.radius - dist;
      if (depth > 0 && (!contact || depth > contact.depth)) {
        contact = {s, t, depth, nx: dist > .001 ? dx / dist : 1,
          ny: dist > .001 ? dy / dist : 0};
      }
    }
  }
  if (!contact) return;
  const {s, t, depth, nx, ny} = contact;
  const aTurn = s.x * ny - s.y * nx;
  const bTurn = t.x * ny - t.y * nx;
  const mass = a.invMass + b.invMass;
  const separation = Math.max(0, depth - .25) * .75 / mass;
  a.x -= nx * separation * a.invMass;
  a.y -= ny * separation * a.invMass;
  b.x += nx * separation * b.invMass;
  b.y += ny * separation * b.invMass;
  const relative = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny
    + (b.spin || 0) * bTurn - (a.spin || 0) * aTurn;
  if (relative >= 0) return;
  const divisor = mass + aTurn ** 2 * a.invInertia + bTurn ** 2 * b.invInertia;
  const push = -relative * (a === ball ? 1.25 : 1.40) / divisor;
  applyImpact(a, -nx * push, -ny * push, -aTurn * push);
  applyImpact(b, nx * push, ny * push, bTurn * push);
  if (push > 55) impact(push, a === ball);
}

function applyImpact(body, x, y, torque) {
  body.vx += x * body.invMass;
  body.vy += y * body.invMass;
  if (body === ball) return;
  body.spin += torque * body.invInertia;
  if (!body.falling && Math.hypot(x, y) > 31) {
    body.falling = true;
    body.angle = Math.atan2(y, x);
    body.spin += (body.x < width / 2 ? -.65 : .65) * Math.min(3, Math.hypot(x, y) / 190);
  }
}

function physics(dt) {
  elapsed += dt;
  if (!ball.removed) {
    if (ball.gutter) {
      ball.x += ((ball.gutter < 0 ? 33 : 507) - ball.x) * Math.min(1, dt * 10);
      ball.vx = 0;
      ball.vy = Math.min(ball.vy, -150);
    }
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    ball.rotation += Math.hypot(ball.vx, ball.vy) * dt / ballRadius;
    ball.vx *= Math.exp(-.18 * dt);
    ball.vy *= Math.exp(-.18 * dt);
    if (ball.y < playingEdge.back || ball.y > height + ballRadius) ball.removed = true;
    if (!ball.gutter && (ball.x < playingEdge.left || ball.x > playingEdge.right)) {
      ball.gutter = ball.x < playingEdge.left ? -1 : 1;
    }
  }
  const bodies = pins.filter(pin => !pin.removed);
  for (const pin of bodies) {
    pin.x += pin.vx * dt;
    pin.y += pin.vy * dt;
    pin.angle += pin.spin * dt;
    if (pin.falling) pin.tilt = Math.min(1, pin.tilt + dt * 4.4);
    const friction = Math.exp(-(pin.falling ? 2.9 : 7.5) * dt);
    pin.vx *= friction;
    pin.vy *= friction;
    pin.spin *= Math.exp(-3.4 * dt);
    if (pin.y < playingEdge.back + 3) {
      pin.y = playingEdge.back + 3;
      pin.vy = Math.abs(pin.vy) * .25;
      pin.vx *= .66;
    }
    if (pin.x < 53 || pin.x > 487) {
      pin.x = Math.max(53, Math.min(487, pin.x));
      pin.vx *= -.25;
      pin.vy *= .68;
    }
    if (!ball.removed && !ball.gutter) collision(ball, pin);
  }
  for (let i = 0; i < bodies.length; i++) {
    for (let j = i + 1; j < bodies.length; j++) collision(bodies[i], bodies[j]);
  }
  const pinsQuiet = bodies.every(pin =>
    Math.hypot(pin.vx, pin.vy) < 8 && (!pin.falling || pin.tilt >= 1));
  if (elapsed > 5.8 || (elapsed > .8 && (ball.removed ||
      Math.hypot(ball.vx, ball.vy) < 35) && pinsQuiet)) finishThrow();
}

function finishThrow() {
  const hits = pins.filter(pin => pin.falling && !pin.removed);
  throwsTaken++;
  roundScore += hits.length;
  partyScore += hits.length;
  total.textContent = partyScore;
  roundPins.textContent = roundScore + ' / ' + pinsPerRound;
  for (const pin of hits) pin.dot.classList.add('down');
  ball.removed = true;

  if (throwsTaken === 1 && roundScore < pinsPerRound) {
    state = 'between-throws';
    elapsed = 0;
    const remaining = pinsPerRound - roundScore;
    status.textContent = remaining === 1 ? 'Ein Kegel steht noch.' : remaining + ' Kegel stehen noch.';
    return;
  }

  const result = roundScore === pinsPerRound
    ? (throwsTaken === 1 ? 'Strike! Alle zehn im ersten Wurf.' : 'Spare! Alle zehn in zwei Würfen.')
    : roundScore + ' von ' + pinsPerRound + ' Kegeln abgeräumt.';
  const gameOver = roundNumber === roundCount;
  state = gameOver ? 'game-end' : 'round-end';
  status.textContent = gameOver
    ? result + ' Endstand · ' + partyScore + ' von ' + roundCount * pinsPerRound + ' Punkten.'
    : result;
  next.textContent = gameOver ? 'Neue Partie' : 'Nächster Durchgang';
  next.hidden = false;
}

function pointerPosition(event) {
  const rect = canvas.getBoundingClientRect();
  return {x: (event.clientX - rect.left) * width / rect.width,
    y: (event.clientY - rect.top) * height / rect.height};
}

function updateAim(event) {
  const point = pointerPosition(event);
  const dy = point.y - drag.y;
  const dx = point.x - drag.x;
  aim.power = Math.max(0, Math.min(1, (dy - 5) / 95));
  aim.slope = Math.max(-.51, Math.min(.51, dx / Math.max(100, dy * 1.35)));
  aim.show = dy > 6;
}

canvas.addEventListener('pointerdown', event => {
  if (state !== 'ready' || drag || event.button !== 0) return;
  const point = pointerPosition(event);
  if (Math.hypot(point.x - start.x, point.y - start.y) > 53) return;
  canvas.focus({preventScroll: true});
  drag = {...point, id: event.pointerId};
  canvas.setPointerCapture(event.pointerId);
  canvas.classList.add('dragging');
  aim = {power: 0, slope: 0, show: false};
  initSound();
});
canvas.addEventListener('pointermove', event => {
  if (drag?.id === event.pointerId) updateAim(event);
});
canvas.addEventListener('pointerup', event => {
  if (drag?.id !== event.pointerId) return;
  updateAim(event);
  if (aim.power >= .075) throwBall();
  else ready('Zieh die Kugel ein Stück zurück.');
});
function cancelDrag(event) {
  if (drag?.id === event.pointerId) ready('Bereit zum Werfen.');
}
canvas.addEventListener('pointercancel', cancelDrag);
canvas.addEventListener('lostpointercapture', cancelDrag);
canvas.addEventListener('keydown', event => {
  if (state !== 'ready' || drag || !['ArrowLeft','ArrowRight','ArrowUp','ArrowDown',' '].includes(event.key)) return;
  event.preventDefault();
  if (event.key === ' ') {
    if (!event.repeat) throwBall();
    return;
  }
  if (event.key === 'ArrowLeft') aim.slope -= .018;
  if (event.key === 'ArrowRight') aim.slope += .018;
  if (event.key === 'ArrowUp') aim.power += .07;
  if (event.key === 'ArrowDown') aim.power -= .07;
  aim.slope = Math.max(-.51, Math.min(.51, aim.slope));
  aim.power = Math.max(.08, Math.min(1, aim.power));
  aim.show = true;
});
document.getElementById('reset').addEventListener('click', restartGame);
next.addEventListener('click', () => {
  if (state === 'round-end') {
    roundNumber++;
    startRound();
  } else if (state === 'game-end') {
    restartGame();
  }
  canvas.focus({preventScroll: true});
});

function ellipse(x, y, rx, ry, color, angle = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, angle, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}

function shadow(x, y, a, b, angle = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(a, b);
  const shade = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  shade.addColorStop(0, '#1e130acf');
  shade.addColorStop(.54, '#2416078a');
  shade.addColorStop(1, '#24160700');
  ellipse(0, 0, 1, 1, shade);
  ctx.restore();
}

function drawPin(pin) {
  const tilt = pin.tilt;
  const rotation = pin.angle + Math.PI / 2;
  const drawAngle = Math.atan2(Math.sin(rotation), Math.cos(rotation)) * Math.min(1, tilt * 2);
  const scale = .77 + tilt * .22 - Math.sin(Math.PI * tilt) * .23;
  shadow(pin.x + 5 + tilt * Math.cos(pin.angle) * 10, pin.y + 4 +
    tilt * Math.sin(pin.angle) * 10, 19 + tilt * 19, 13, pin.angle);
  ctx.save();
  ctx.translate(pin.x, pin.y);
  ctx.rotate(drawAngle);
  ctx.translate(0, tilt * 14);
  ctx.scale(1.12, scale * 1.12);
  ctx.beginPath();
  ctx.moveTo(-9, 9);
  ctx.bezierCurveTo(-17, 5, -16, -10, -12, -19);
  ctx.bezierCurveTo(-9, -26, -6, -30, -7, -38);
  ctx.bezierCurveTo(-8, -44, -9, -51, -4, -55);
  ctx.quadraticCurveTo(0, -58, 5, -55);
  ctx.bezierCurveTo(10, -52, 9, -45, 8, -38);
  ctx.bezierCurveTo(7, -31, 10, -26, 13, -18);
  ctx.bezierCurveTo(17, -8, 17, 5, 9, 9);
  ctx.quadraticCurveTo(0, 13, -9, 9);
  ctx.closePath();
  ctx.clip();
  const porcelain = ctx.createLinearGradient(-16, 0, 16, 0);
  porcelain.addColorStop(0, '#a9a3a0');
  porcelain.addColorStop(.19, '#f1ebe3');
  porcelain.addColorStop(.42, '#fffdf8');
  porcelain.addColorStop(.66, '#f6f1e8');
  porcelain.addColorStop(.86, '#c2c1bc');
  porcelain.addColorStop(1, '#807f7f');
  ctx.fillStyle = porcelain;
  ctx.fillRect(-18, -61, 36, 76);
  const glaze = ctx.createLinearGradient(0, -8, 0, 14);
  glaze.addColorStop(0, '#5b403000');
  glaze.addColorStop(.8, '#5b403045');
  glaze.addColorStop(1, '#5b403089');
  ctx.fillStyle = glaze;
  ctx.fillRect(-18, -8, 36, 22);
  const stripe = ctx.createLinearGradient(-9, 0, 9, 0);
  stripe.addColorStop(0, '#80191b');
  stripe.addColorStop(.42, '#fb4e43');
  stripe.addColorStop(.61, '#d3292f');
  stripe.addColorStop(1, '#8a191f');
  ctx.fillStyle = stripe;
  for (const y of [-42, -34]) {
    ctx.beginPath();
    ctx.moveTo(-11, y);
    ctx.quadraticCurveTo(0, y + 5, 11, y);
    ctx.lineTo(11, y + 4.5);
    ctx.quadraticCurveTo(0, y + 9.5, -11, y + 4.5);
    ctx.fill();
  }
  ellipse(-5, -48, 2.9, 6, '#fff9', .13);
  ellipse(-6, -11, 3.7, 10, '#fffb', .18);
  ctx.restore();
}

function drawBall(x, y) {
  const r = ballRadius * (ball.gutter ? .81 : 1);
  shadow(x + 5, y + 11, r + 8, r * .69);
  ctx.save();
  ctx.translate(x, y);
  const shell = ctx.createRadialGradient(-r * .38, -r * .46, 0, 2, 2, r * 1.12);
  shell.addColorStop(0, '#418b99');
  shell.addColorStop(.34, '#165164');
  shell.addColorStop(.72, '#102b36');
  shell.addColorStop(.91, '#091f2a');
  shell.addColorStop(1, '#060d14');
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = shell;
  ctx.fillRect(-r, -r, 2*r, 2*r);
  ctx.save();
  ctx.rotate(ball.rotation);
  for (let i = 0; i < 5; i++) {
    ctx.strokeStyle = i % 2 ? '#309f9c38' : '#a4d7d128';
    ctx.lineWidth = i % 2 ? 2.5 : 1.5;
    ctx.beginPath();
    ctx.moveTo(-r, 9 + i * 4);
    ctx.bezierCurveTo(-r * .13, 1 + i * 3, r * .05, -24 + i * 5, r, -9 + i * 4);
    ctx.stroke();
  }
  const phase = Math.cos(ball.rotation);
  if (phase > -.65) {
    const offset = Math.sin(ball.rotation) * r * .53;
    for (const [hx, hy, size] of [[-7,-7,3.7],[3,-10,3.6],[2,1,4.1]]) {
      ellipse(hx, (hy + offset) * r / 25, size, size * (.68 + Math.abs(phase) * .28), '#93c7c581');
      ellipse(hx + .23, (hy + offset) * r / 25 - .64, size * .85, size * .77, '#071116');
    }
  }
  ctx.restore();
  const glint = ctx.createRadialGradient(-9, -12, 0, -9, -12, 10);
  glint.addColorStop(0, '#e6fffdbb');
  glint.addColorStop(1, '#e6fffd00');
  ellipse(-8, -12, 11, 7, glint, -.32);
  ctx.restore();
}

function drawAim(x, y) {
  if (!aim.show || state !== 'ready') return;
  const side = aim.slope < 0 ? playingEdge.left : playingEdge.right;
  const gutterDistance = aim.slope === 0 ? Infinity : (side - x) / aim.slope;
  const guideLength = Math.min(y - playingEdge.back, gutterDistance);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.setLineDash([3, 10]);
  for (const [color, weight] of [['#19434294', 6], ['#defff1', 2.5]]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = weight;
    ctx.beginPath();
    ctx.moveTo(x + aim.slope * 35, y - 35);
    ctx.lineTo(x + aim.slope * guideLength, y - guideLength);
    ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = '#0c1c1ada';
  ctx.beginPath();
  ctx.roundRect(x - 37, y + 36, 74, 7, 3);
  ctx.fill();
  ctx.fillStyle = '#d9f4d9';
  ctx.beginPath();
  ctx.roundRect(x - 35, y + 38, Math.max(2, aim.power * 70), 3, 1);
  ctx.fill();
}

function draw() {
  ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
  if (backdrop.complete && backdrop.naturalWidth) {
    ctx.drawImage(backdrop, 0, 0, width, height);
  } else {
    ctx.fillStyle = '#19211e';
    ctx.fillRect(0, 0, width, height);
    const wood = ctx.createLinearGradient(70, 0, 470, 0);
    wood.addColorStop(0, '#854b29');
    wood.addColorStop(.4, '#dca164');
    wood.addColorStop(1, '#a3673a');
    ctx.fillStyle = wood;
    ctx.fillRect(70, 67, 400, height - 67);
    ctx.fillStyle = '#341d1133';
    for (let x = 77; x < 470; x += 13) ctx.fillRect(x, 67, 1, height - 67);
  }
  for (const pin of [...pins].sort((a, b) => a.y - b.y)) {
    if (!pin.removed) drawPin(pin);
  }
  if (!ball.removed) {
    const x = ball.x;
    const y = drag ? start.y + aim.power * 60 : ball.y;
    drawAim(x, y);
    drawBall(x, y);
  }
}

function loop(time) {
  const dt = Math.min(.04, (time - (lastTime ?? time)) / 1000);
  lastTime = time;
  const step = 1 / 180;
  if (state === 'rolling') {
    accumulator += dt;
    while (accumulator >= step && state === 'rolling') {
      accumulator -= step;
      physics(step);
    }
  } else {
    accumulator = 0;
    if (state === 'between-throws') {
      elapsed += dt;
      if (elapsed >= 1.45) {
        for (const pin of pins) {
          if (pin.falling) pin.removed = true;
          pin.vx = pin.vy = pin.spin = 0;
        }
        ready(status.textContent + ' Bereit für Wurf 2.');
      }
    }
  }
  draw();
  requestAnimationFrame(loop);
}

function resize() {
  const target = Math.min(2, window.devicePixelRatio || 1) * canvas.clientWidth;
  canvas.width = Math.max(width, Math.round(target));
  canvas.height = Math.round(canvas.width * height / width);
}
new ResizeObserver(resize).observe(canvas);
restartGame();
requestAnimationFrame(loop);
