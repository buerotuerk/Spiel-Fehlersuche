(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const canvas = $('game');
  const ctx = canvas.getContext('2d', {alpha: false});
  const W = 960;
  const H = 640;
  const duration = 30000;
  const minX = 143;
  const maxX = 817;
  const rows = [
    {base: 258, speed: 178, type: 'plate', width: 39, height: 39, points: 10, phase: .21},
    {base: 351, speed: -202, type: 'duck', width: 52, height: 40, points: 20, phase: .42},
    {base: 438, speed: 243, type: 'boar', width: 62, height: 37, points: 30, phase: .66}
  ];
  const backdrop = new Image();
  const aim = {x: W / 2, y: H * .55};
  const keys = new Set();
  let audio, active = false, shots = 0, hits = 0, score = 0;
  let startAt = 0, lastAt = 0, lastShot = -Infinity, frame = 0;
  let now = 0;
  let offsets = [];
  let targets = [];
  let flight = [];
  let labels = [];
  let flash = 0;
  let aimingPointer = null;
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

  function path(points) {
    ctx.beginPath();
    ctx.moveTo(...points[0]);
    for (const point of points.slice(1)) ctx.lineTo(...point);
    ctx.closePath();
  }

  function oval(x, y, rx, ry, fill) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
  }

  function rounded(x, y, w, h, radius, fill) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, radius);
    ctx.fillStyle = fill;
    ctx.fill();
  }

  function fallback() {
    const wall = ctx.createLinearGradient(0, 0, 0, H);
    wall.addColorStop(0, '#263d4a');
    wall.addColorStop(1, '#112026');
    ctx.fillStyle = wall;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#523029';
    ctx.fillRect(0, 0, W, 77);
    ctx.fillRect(0, 0, 105, H);
    ctx.fillRect(W - 105, 0, 105, H);
    for (let x = 43; x < W - 20; x += 51) {
      ctx.shadowColor = '#ffad45';
      ctx.shadowBlur = 23;
      oval(x, 46, 6, 6, '#ffe5a8');
    }
    ctx.shadowBlur = 0;
    for (const row of rows) {
      ctx.fillStyle = '#58352a';
      ctx.fillRect(109, row.base, W - 218, 12);
      ctx.fillStyle = '#b47852';
      ctx.fillRect(109, row.base, W - 218, 4);
    }
    ctx.fillStyle = '#523029';
    ctx.fillRect(0, H - 70, W, 70);
  }

  function makeTargets() {
    return rows.flatMap((row, index) => [0, .54].map((extra, slot) => ({
      row, phase: row.phase + extra + (offsets[index] || 0),
      slot, cycle: -1, hitAt: -Infinity, x: 0, y: 0
    })));
  }

  function placeTargets() {
    const elapsed = now / 1000;
    const span = maxX - minX + 155;
    for (const target of targets) {
      const {row} = target;
      const travel = target.phase + elapsed * Math.abs(row.speed) / span;
      const cycle = Math.floor(travel);
      if (target.cycle !== cycle) {
        target.cycle = cycle;
        target.hitAt = -Infinity;
      }
      const run = (travel - cycle) * span - 77;
      target.x = row.speed > 0 ? minX + run : maxX - run;
      target.y = row.base - row.height - 1;
    }
  }

  function paintTarget(target) {
    const {row, x, y, hitAt} = target;
    const fall = clamp((now - hitAt) / 260, 0, 1);
    if ((hitAt !== -Infinity && fall >= 1) || x < minX - 62 || x > maxX + 62) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(minX - 3, row.base - 118, maxX - minX + 6, 125);
    ctx.clip();
    ctx.translate(x, row.base);
    if (hitAt !== -Infinity) {
      ctx.rotate(fall * (row.speed > 0 ? 1.48 : -1.48));
      ctx.globalAlpha = 1 - fall;
    }
    oval(4, 1, row.width * .60, 4, '#0a1013a7');
    rounded(-5, -27, 10, 28, 2, '#63696a');
    ctx.translate(0, y - row.base);
    ctx.lineJoin = 'round';
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#24252a';
    if (row.type === 'plate') {
      const red = target.slot ? '#e58347' : '#bd4841';
      oval(0, 0, 35, 35, '#e9d9b7');
      oval(0, 0, 29, 29, red);
      oval(0, 0, 20, 20, '#f7e2b7');
      oval(0, 0, 11, 11, red);
      oval(-12, -17, 8, 3, '#ffffff62');
    } else if (row.type === 'duck') {
      ctx.scale(row.speed < 0 ? -1 : 1, 1);
      ctx.beginPath();
      ctx.moveTo(-47, -4);
      ctx.quadraticCurveTo(-30, 5, -24, -6);
      ctx.quadraticCurveTo(-14, -10, -8, -23);
      ctx.quadraticCurveTo(4, -48, 23, -37);
      ctx.quadraticCurveTo(37, -32, 32, -13);
      ctx.lineTo(51, -12);
      ctx.lineTo(49, 0);
      ctx.lineTo(31, 3);
      ctx.quadraticCurveTo(35, 26, 14, 33);
      ctx.quadraticCurveTo(-29, 38, -39, 18);
      ctx.closePath();
      const gold = ctx.createLinearGradient(0, -42, 0, 39);
      gold.addColorStop(0, '#fff2a5');
      gold.addColorStop(.55, '#ecc44f');
      gold.addColorStop(1, '#b97828');
      ctx.fillStyle = gold;
      ctx.fill();
      ctx.stroke();
      oval(-9, 15, 18, 8, '#ce942d');
      oval(21, -24, 4, 4, '#22242a');
      path([[33,-12],[48,-11],[49,-4],[33,1]]);
      ctx.fillStyle = '#f19b4e';
      ctx.fill();
    } else {
      path([[-60,6],[-53,-14],[-43,-17],[-34,-26],[-10,-32],[21,-29],[29,-35],
        [32,-23],[41,-22],[44,-8],[60,-1],[59,12],[45,17],[39,30],[28,31],
        [25,19],[-8,21],[-21,31],[-33,31],[-34,21],[-49,20]]);
      const rust = ctx.createLinearGradient(0, -35, 0, 32);
      rust.addColorStop(0, '#c79779');
      rust.addColorStop(.5, '#91604d');
      rust.addColorStop(1, '#5b3b37');
      ctx.fillStyle = rust;
      ctx.fill();
      ctx.stroke();
      oval(33, -8, 4, 4, '#272128');
      oval(54, 7, 3, 3, '#432d2b');
      oval(-21, -19, 19, 3, '#e9ba963b');
    }
    ctx.restore();
  }

  function propPosition() {
    const x = W * .58;
    const y = H + 55;
    return {x, y, angle: Math.atan2(aim.x - x, y - aim.y) * .88};
  }

  function corkProp() {
    const {x, y, angle} = propPosition();
    ctx.save();
    ctx.translate(x, y + flash * 11);
    ctx.rotate(angle);
    ctx.shadowColor = '#0c0d12a0';
    ctx.shadowBlur = 17;
    rounded(-48, -102, 96, 120, 17, '#663c2b');
    ctx.shadowBlur = 0;
    const body = ctx.createLinearGradient(-47, 0, 47, 0);
    body.addColorStop(0, '#8c492b');
    body.addColorStop(.43, '#ce8c51');
    body.addColorStop(1, '#6e3928');
    rounded(-42, -103, 84, 121, 16, body);
    const orange = ctx.createLinearGradient(-21, 0, 21, 0);
    orange.addColorStop(0, '#a94525');
    orange.addColorStop(.28, '#ff9b46');
    orange.addColorStop(.65, '#f37237');
    orange.addColorStop(1, '#9e3421');
    rounded(-22, -173, 44, 105, 9, orange);
    oval(0, -173, 22, 8, '#9b412b');
    oval(0, -175, 15, 5, '#58382c');
    if (flash < .25) oval(0, -179, 11, 7, '#dbac71');
    rounded(-30, -91, 59, 12, 5, '#ed99634d');
    ctx.restore();
  }

  function paint() {
    ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
    if (backdrop.complete && backdrop.naturalWidth) ctx.drawImage(backdrop, 0, 0, W, H);
    else fallback();
    for (const target of targets) paintTarget(target);
    for (const cork of flight) {
      const p = clamp((now - cork.at) / 150, 0, 1);
      if (p < 1) {
        const x = cork.fromX + (cork.x - cork.fromX) * p;
        const y = cork.fromY + (cork.y - cork.fromY) * p;
        oval(x, y, 9 - 6 * p, 6 - 3 * p, '#e5b17e');
      }
    }
    corkProp();
    for (const label of labels) {
      const age = (now - label.at) / 680;
      if (age >= 1) continue;
      ctx.save();
      ctx.globalAlpha = 1 - age;
      ctx.fillStyle = '#fff0ac';
      ctx.strokeStyle = '#342014';
      ctx.lineWidth = 5;
      ctx.font = 'bold 31px system-ui';
      ctx.textAlign = 'center';
      ctx.strokeText('+' + label.points, label.x, label.y - age * 30);
      ctx.fillText('+' + label.points, label.x, label.y - age * 30);
      ctx.restore();
    }
    if (active) {
      ctx.save();
      ctx.translate(aim.x, aim.y);
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#fff3bd';
      ctx.shadowColor = '#1c130e';
      ctx.shadowBlur = 5;
      ctx.beginPath();
      ctx.arc(0, 0, 13, 0, 2 * Math.PI);
      ctx.moveTo(-20, 0);
      ctx.lineTo(-11, 0);
      ctx.moveTo(11, 0);
      ctx.lineTo(20, 0);
      ctx.moveTo(0, -20);
      ctx.lineTo(0, -11);
      ctx.moveTo(0, 11);
      ctx.lineTo(0, 20);
      ctx.stroke();
      oval(0, 0, 2.6, 2.6, '#fff3bd');
      ctx.restore();
    }
  }

  function sound(hit) {
    if (!audio || audio.state !== 'running') return;
    const time = audio.currentTime;
    const note = audio.createOscillator();
    const volume = audio.createGain();
    note.type = 'triangle';
    note.frequency.setValueAtTime(hit ? 890 : 145, time);
    note.frequency.exponentialRampToValueAtTime(hit ? 440 : 73, time + .085);
    volume.gain.setValueAtTime(.055, time);
    volume.gain.exponentialRampToValueAtTime(.001, time + .11);
    note.connect(volume).connect(audio.destination);
    note.start();
    note.stop(time + .12);
  }

  function shoot() {
    if (!active || now - lastShot < 250) return;
    lastShot = now;
    shots++;
    flash = 1;
    const prop = propPosition();
    flight.push({
      x: aim.x, y: aim.y, at: now,
      fromX: prop.x + Math.sin(prop.angle) * 179,
      fromY: prop.y - Math.cos(prop.angle) * 179
    });
    const match = targets.find(target => {
      if (target.x < minX || target.x > maxX || target.hitAt !== -Infinity) return false;
      return ((aim.x - target.x) / target.row.width) ** 2 +
        ((aim.y - target.y) / target.row.height) ** 2 <= 1;
    });
    if (match) {
      match.hitAt = now;
      score += match.row.points;
      hits++;
      $('points').textContent = score;
      labels.push({x: match.x, y: match.y, at: now, points: match.row.points});
    }
    sound(Boolean(match));
    paint();
  }

  function tick(t) {
    if (!active) return;
    now = t - startAt;
    const dt = Math.min(.06, (t - lastAt) / 1000);
    lastAt = t;
    if (now >= duration) {
      finish();
      return;
    }
    $('time').textContent = Math.ceil((duration - now) / 1000) + ' s';
    aim.x = clamp(aim.x + (Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft'))) * 435 * dt, minX, maxX);
    aim.y = clamp(aim.y + (Number(keys.has('ArrowDown')) - Number(keys.has('ArrowUp'))) * 415 * dt, 128, 490);
    flash = Math.max(0, flash - dt * 7);
    labels = labels.filter(label => now - label.at < 680);
    flight = flight.filter(cork => now - cork.at < 150);
    placeTargets();
    paint();
    frame = requestAnimationFrame(tick);
  }

  function start() {
    cancelAnimationFrame(frame);
    keys.clear();
    aimingPointer = null;
    shots = hits = score = now = flash = 0;
    lastShot = -Infinity;
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (Audio) {
      try {
        audio ??= new Audio();
        audio.resume().catch(() => {});
      } catch {}
    }
    offsets = rows.map(() => Math.random() * .32);
    targets = makeTargets();
    flight = [];
    labels = [];
    aim.x = W / 2;
    aim.y = H * .55;
    placeTargets();
    $('points').textContent = '0';
    $('time').textContent = '30 s';
    $('cover').hidden = true;
    $('reset').hidden = false;
    $('fire').hidden = false;
    active = true;
    startAt = lastAt = performance.now();
    canvas.focus({preventScroll: true});
    frame = requestAnimationFrame(tick);
  }

  function finish() {
    active = false;
    keys.clear();
    $('time').textContent = '0 s';
    $('round-title').textContent = score + ' Punkte';
    $('round-text').textContent = hits + ' Treffer bei ' + shots + ' Versuchen.';
    $('start').textContent = 'Noch eine Runde';
    $('cover').hidden = false;
    $('fire').hidden = true;
    $('start').focus({preventScroll: true});
    paint();
  }

  function pointerAim(event) {
    const rect = canvas.getBoundingClientRect();
    aim.x = clamp((event.clientX - rect.left) * W / rect.width, 0, W);
    aim.y = clamp((event.clientY - rect.top) * H / rect.height, 0, H);
  }

  canvas.addEventListener('pointermove', event => {
    if (active && (event.pointerType === 'mouse' || event.pointerId === aimingPointer)) pointerAim(event);
  });
  canvas.addEventListener('pointerdown', event => {
    if (!active || event.button !== 0) return;
    pointerAim(event);
    if (event.pointerType === 'mouse') {
      canvas.focus({preventScroll: true});
      shoot();
    } else {
      aimingPointer = event.pointerId;
      canvas.setPointerCapture(event.pointerId);
      paint();
    }
  });
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(name, event => {
      if (event.pointerId === aimingPointer) aimingPointer = null;
    });
  }
  canvas.addEventListener('keydown', event => {
    if (!active) return;
    if (event.key === ' ') {
      event.preventDefault();
      if (!event.repeat) shoot();
    } else if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
      event.preventDefault();
      keys.add(event.key);
    }
  });
  window.addEventListener('keyup', event => keys.delete(event.key));
  canvas.addEventListener('blur', () => keys.clear());
  $('fire').addEventListener('click', shoot);
  $('start').addEventListener('click', start);
  $('reset').addEventListener('click', start);
  backdrop.onload = paint;
  backdrop.src = 'grafik/kirmes-bude.webp';
  targets = makeTargets();
  placeTargets();
  paint();
})();
