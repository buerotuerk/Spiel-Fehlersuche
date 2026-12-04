(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const canvas = $('canvas');
  const ctx = canvas.getContext('2d', {alpha: false});
  const field = $('field');
  const duration = 60;
  const speeds = {normal: 20, sport: 23};
  let speed = speeds.normal;
  let length = duration * speed;
  const halfWidth = 83;
  const cameraDepth = 43;
  const viewDistance = 540;
  const sections = [
    {name: 'Hochalpin', start: 0, image: 'ski-hochalpin', snow: '#dfeaf5', bank: '#b7c8de'},
    {name: 'Waldpassage', start: .30, image: 'ski-wald', snow: '#d6e4ea', bank: '#a9bfca'},
    {name: 'Talabfahrt', start: .64, image: 'ski-tal', snow: '#f1e6df', bank: '#c4c4d3'}
  ];
  const photos = {};
  let W = 0;
  let H = 0;
  let horizon = 0;
  let skierY = 0;
  let distance = 0;
  let playerX = 0;
  let cameraX = 0;
  let lateralSpeed = 0;
  let lean = 0;
  let score = 0;
  let lives = 3;
  let invulnerable = 0;
  let flash = 0;
  let active = false;
  let last = 0;
  let frame = 0;
  let course = [];
  let particles = [];
  let skiTracks = [];
  const pointers = new Map();
  const keys = new Set();
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

  function centerAt(z) {
    return 52 * Math.sin(z / 71) + 24 * Math.sin(z / 33 + .7) + 34 * Math.sin(z / 135);
  }

  function makeCourse() {
    let seed = 659413;
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const objects = [];
    let lastOffset = -28;
    for (let z = 28, row = 0; z < length - 12; z += 17 + random() * 11, row++) {
      const offset = clamp(lastOffset + (random() - .5) * 143, -64, 64);
      lastOffset = offset;
      objects.push({z, offset, type: row % 5 === 4 ? 'star' : random() < .54 ? 'tree' : 'rock'});
      if (row % 3 === 0 || row === 1) {
        const side = offset < 0 ? 1 : -1;
        objects.push({z: z + 4, offset: side * (23 + random() * 31), type: 'star'});
      } else if (z > 400 && row % 5 === 1) {
        const side = offset < 0 ? 1 : -1;
        objects.push({z: z + 3, offset: side * (43 + random() * 23), type: 'rock'});
      }
    }
    for (let z = 25; z < length + viewDistance; z += 31) {
      const side = random() < .5 ? -1 : 1;
      objects.push({z, offset: side * (96 + random() * 32), type: 'bankTree', size: .88 + random() * .58});
      if (z > 300 && z < 730 && random() > .25) {
        objects.push({z: z + 9, offset: -side * (100 + random() * 37), type: 'bankTree', size: 1 + random() * .5});
      }
    }
    return objects.sort((a, b) => b.z - a.z);
  }

  function sectionAt(z) {
    const progress = z / length;
    return progress >= sections[2].start ? 2 : progress >= sections[1].start ? 1 : 0;
  }

  function project(z, offset) {
    const scale = cameraDepth / (cameraDepth + z - distance);
    const bend = centerAt(z) - centerAt(distance);
    const lookAhead = (centerAt(distance + 41) - centerAt(distance)) * .26;
    const x = W * .5 + (offset + bend - cameraX - lookAhead * (1 - scale)) * W * .455 / halfWidth * scale;
    return {x, y: horizon + (skierY - horizon) * scale, scale};
  }

  function depthAt(y) {
    return cameraDepth * ((skierY - horizon) / (y - horizon) - 1);
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    W = Math.max(1, rect.width);
    H = Math.max(1, rect.height);
    horizon = H * .26;
    skierY = H * .805;
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * scale);
    canvas.height = Math.round(H * scale);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    if (!active) draw();
  }

  function readyImage(name) {
    return photos[name]?.complete && photos[name].naturalWidth > 0;
  }

  function blendColor(from, to, progress) {
    const colors = [from, to].map(hex => parseInt(hex.slice(1), 16));
    const channels = [16, 8, 0].map(shift => {
      const first = (colors[0] >> shift) & 255;
      const second = (colors[1] >> shift) & 255;
      return Math.round(first + (second - first) * progress).toString(16).padStart(2, '0');
    });
    return '#' + channels.join('');
  }

  function landscape(name, alpha, fallback) {
    const image = photos[name];
    ctx.save();
    ctx.globalAlpha = alpha;
    const h = horizon + 24;
    if (readyImage(name)) {
      const sw = Math.min(image.naturalWidth, W / h * image.naturalHeight);
      const sh = Math.min(image.naturalHeight, h / W * image.naturalWidth);
      const pan = clamp((centerAt(distance + 41) - centerAt(distance)) / 75, -.45, .45);
      const left = (image.naturalWidth - sw) * (.5 + pan);
      ctx.drawImage(image, left, (image.naturalHeight - sh) * .71, sw, sh, 0, 0, W, h);
    } else if (readyImage('piste')) {
      const photo = photos.piste;
      ctx.drawImage(photo, 0, 0, photo.naturalWidth, photo.naturalHeight * .27, 0, 0, W, h);
    } else {
      ctx.fillStyle = fallback;
      ctx.fillRect(0, 0, W, h);
    }
    ctx.restore();
  }

  function pistePoints(farY) {
    const points = [];
    for (let y = farY; y < H + 7; y += 4) {
      const z = distance + depthAt(y);
      points.push({z, y, left: project(z, -halfWidth), right: project(z, halfWidth)});
    }
    return points;
  }

  function pistePath(points) {
    ctx.beginPath();
    ctx.moveTo(points[0].left.x, points[0].y);
    for (const p of points) ctx.lineTo(p.left.x, p.y);
    for (let i = points.length - 1; i >= 0; i--) ctx.lineTo(points[i].right.x, points[i].y);
    ctx.closePath();
  }

  function lineOnSnow(points, offset, color, width) {
    ctx.beginPath();
    ctx.moveTo(project(points[0].z, offset).x, points[0].y);
    for (const p of points) ctx.lineTo(project(p.z, offset).x, p.y);
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke();
  }

  function drawTerrain(section) {
    const farY = project(distance + viewDistance, 0).y;
    const haze = ctx.createLinearGradient(0, horizon, 0, H);
    haze.addColorStop(0, '#f5fbff00');
    haze.addColorStop(.10, section.bank);
    haze.addColorStop(1, '#d6e0eb');
    ctx.fillStyle = haze;
    ctx.fillRect(0, horizon, W, H - horizon);
    if (H < 32) return;
    const points = pistePoints(farY);
    ctx.save();
    pistePath(points);
    ctx.clip();
    ctx.fillStyle = section.snow;
    ctx.fillRect(0, farY, W, H - farY);
    if (readyImage('piste')) {
      const photo = photos.piste;
      const textureStart = photo.naturalHeight * .56;
      const textureHeight = photo.naturalHeight * .41 - 4;
      ctx.globalAlpha = .75;
      for (const p of points) {
        const phase = ((p.z * 6) % (textureHeight * 2) + textureHeight * 2) % (textureHeight * 2);
        const row = textureStart + (phase >= textureHeight ? 2 * textureHeight - phase : phase);
        ctx.drawImage(photo, photo.naturalWidth * .13, row, photo.naturalWidth * .74, 3,
          p.left.x - 7, p.y, p.right.x - p.left.x + 14, 4.25);
      }
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = section.snow + '37';
    ctx.fillRect(0, farY, W, H - farY);
    lineOnSnow(points, -halfWidth + 3, '#a1b7ce95', 2);
    lineOnSnow(points, halfWidth - 3, '#a1b7ce95', 2);
    ctx.restore();
    lineOnSnow(points, -halfWidth, '#edf6ffb7', 1.5);
    lineOnSnow(points, halfWidth, '#edf6ffb7', 1.5);
    const mist = ctx.createLinearGradient(0, farY, 0, farY + Math.max(11, H * .11));
    mist.addColorStop(0, '#e2edf3a8');
    mist.addColorStop(1, '#e2edf300');
    ctx.fillStyle = mist;
    ctx.fillRect(0, farY, W, Math.max(11, H * .11));
  }

  function shadow(point, size, strength) {
    ctx.save();
    ctx.translate(point.x + size * .19, point.y + size * .04);
    ctx.scale(size, size * .22);
    const fill = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    fill.addColorStop(0, 'rgba(43,75,103,' + strength + ')');
    fill.addColorStop(1, '#2b4b6700');
    ctx.fillStyle = fill;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }

  function sprite(name, point, maxWidth, maxHeight, anchor) {
    if (!readyImage(name)) return false;
    const image = photos[name];
    const scale = Math.min(maxWidth / image.naturalWidth, maxHeight / image.naturalHeight);
    const width = image.naturalWidth * scale;
    const height = image.naturalHeight * scale;
    ctx.drawImage(image, point.x - width / 2, point.y - height * anchor, width, height);
    return true;
  }

  function drawObject(object, point) {
    const scale = point.scale * clamp(W / 470, .79, 1.17);
    if (object.type === 'star') {
      const width = 37 * scale;
      const bounce = Math.sin(distance * .23 + object.z) * 2.6 * scale;
      shadow(point, 17 * scale, .26);
      if (!sprite('skistern', {x: point.x, y: point.y - 7 * scale + bounce}, width, width, .81)) {
        ctx.fillStyle = '#c48114';
        ctx.font = width + 'px system-ui';
        ctx.textAlign = 'center';
        ctx.fillText('★', point.x, point.y);
      }
      return;
    }
    const tree = object.type !== 'rock';
    const size = scale * (object.size ?? 1);
    shadow(point, 35 * size, .36);
    if (!sprite(tree ? 'tanne' : 'fels', point, (tree ? 73 : 62) * size, (tree ? 107 : 47) * size, .94)) {
      ctx.font = 48 * size + 'px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText(tree ? '🌲' : '🪨', point.x, point.y);
    }
  }

  function drawTracks() {
    if (skiTracks.length < 2) return;
    for (const ski of [-3.2, 3.2]) {
      ctx.beginPath();
      for (const track of skiTracks) {
        if (track.z < distance - 14) continue;
        const p = project(track.z, track.x + ski);
        ctx.lineTo(p.x, p.y + 1);
      }
      ctx.strokeStyle = '#8daac385';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
  }

  function drawSkier() {
    const point = project(distance, playerX);
    const size = clamp(W / 485, .78, 1.18) * clamp(H / 475, .76, 1.08);
    shadow(point, 32 * size, .39);
    for (const particle of particles) {
      const position = project(particle.z, particle.x);
      ctx.beginPath();
      ctx.arc(position.x, position.y - particle.height, particle.size, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,' + (1 - particle.age / .42) * .85 + ')';
      ctx.fill();
    }
    ctx.save();
    if (invulnerable > 0 && Math.floor(invulnerable * 10) % 2 === 0) ctx.globalAlpha = .35;
    ctx.translate(point.x, point.y);
    ctx.rotate(lean * .12);
    const pose = Math.abs(lean) < .30 ? 'skifahrer' : lean < 0 ? 'ski-links' : 'ski-rechts';
    const foot = {x: 0, y: Math.sin(distance * .18) * 1.2};
    if (!sprite(pose, foot, 89 * size, 104 * size, .90) &&
        !sprite('skifahrer', foot, 89 * size, 104 * size, .90)) {
      ctx.font = 54 * size + 'px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText('⛷️', 0, 0);
    }
    ctx.restore();
  }

  function draw() {
    if (W < 1 || H < 32) return;
    const id = sectionAt(distance);
    const section = sections[id];
    const transition = id ? clamp((distance - section.start * length) / 45, 0, 1) : 1;
    ctx.fillStyle = section.snow;
    ctx.fillRect(0, 0, W, H);
    const previous = sections[id - 1];
    if (transition < 1) landscape(previous.image, 1, previous.snow);
    landscape(section.image, transition, section.snow);
    drawTerrain(transition < 1 ? {
      snow: blendColor(previous.snow, section.snow, transition),
      bank: blendColor(previous.bank, section.bank, transition)
    } : section);
    drawTracks();
    for (const object of course) {
      const depth = object.z - distance;
      if (object.hit || depth > viewDistance || depth < 0) continue;
      drawObject(object, project(object.z, object.offset));
    }
    drawSkier();
    for (const object of course) {
      const depth = object.z - distance;
      if (object.hit || depth >= 0 || depth < -12) continue;
      drawObject(object, project(object.z, object.offset));
    }
    if (flash > 0) {
      ctx.strokeStyle = 'rgba(185,43,36,' + flash * .7 + ')';
      ctx.lineWidth = 11;
      ctx.strokeRect(0, 0, W, H);
    }
  }

  function steering() {
    let direction = Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft'));
    for (const move of pointers.values()) direction += move;
    return clamp(direction, -1, 1);
  }

  function physics(dt) {
    const before = distance;
    const prevX = playerX;
    distance = Math.min(length, distance + speed * dt);
    invulnerable = Math.max(0, invulnerable - dt);
    flash = Math.max(0, flash - dt * 1.9);
    const direction = steering();
    const curve = centerAt(distance + 1) - centerAt(distance - 1);
    const target = direction * 113 - curve * speed * .31;
    lateralSpeed += (target - lateralSpeed) * Math.min(1, dt * 8.5);
    playerX = clamp(playerX + lateralSpeed * dt, -halfWidth + 8, halfWidth - 8);
    cameraX += (playerX * .42 - cameraX) * Math.min(1, dt * 6);
    lean += (clamp(lateralSpeed / 87, -1, 1) - lean) * Math.min(1, dt * 9);
    for (const object of course) {
      if (object.hit || object.type === 'bankTree' || object.z <= before || object.z > distance) continue;
      const crossing = prevX + (playerX - prevX) * (object.z - before) / (distance - before);
      const radius = object.type === 'star' ? 11 : 13.5;
      if (Math.abs(object.offset - crossing) > radius) continue;
      if (object.type === 'star') {
        object.hit = true;
        score += 10;
      } else if (!invulnerable) {
        lives--;
        invulnerable = 1.4;
        flash = .58;
      }
    }
    if (!skiTracks.length || distance - skiTracks.at(-1).z > .5) skiTracks.push({z: distance, x: playerX});
    while (skiTracks.length && skiTracks[0].z < distance - 14) skiTracks.shift();
    if (Math.abs(lean) > .22 && particles.length < 16) {
      particles.push({z: distance - .45, x: playerX - lean * 4, height: 2, size: 1.3, age: 0});
    }
    particles = particles.filter(p => {
      p.age += dt;
      p.x -= lean * dt * 18;
      p.height += dt * 24;
      p.size += dt * 4;
      return p.age < .42 && distance - p.z < 11;
    });
  }

  function metrics() {
    $('score').textContent = '⭐ ' + score + ' Punkte';
    $('lives').textContent = '❤️'.repeat(lives) + '🖤'.repeat(3 - lives);
    $('lives').setAttribute('aria-label', lives + ' Leben');
    $('time').textContent = '⏱ ' + Math.ceil((length - distance) / speed) + ' s';
    $('section').textContent = sections[sectionAt(distance)].name;
  }

  function clearControls() {
    pointers.clear();
    keys.clear();
  }

  function tick(time) {
    if (!active) return;
    const dt = last ? clamp((time - last) / 1000, 0, .09) : 1 / 60;
    last = time;
    physics(dt);
    metrics();
    draw();
    if (lives <= 0 || distance >= length) end();
    else frame = requestAnimationFrame(tick);
  }

  function start() {
    cancelAnimationFrame(frame);
    clearControls();
    speed = $('tempo').value === 'sport' ? speeds.sport : speeds.normal;
    length = duration * speed;
    distance = playerX = cameraX = lateralSpeed = lean = invulnerable = flash = score = last = 0;
    lives = 3;
    course = makeCourse();
    particles = [];
    skiTracks = [];
    active = true;
    $('cover').hidden = true;
    $('participate').hidden = true;
    document.body.classList.add('playing');
    resize();
    metrics();
    frame = requestAnimationFrame(tick);
  }

  function end(manual = false) {
    active = false;
    clearControls();
    cancelAnimationFrame(frame);
    document.body.classList.remove('playing');
    resize();
    $('cover').hidden = false;
    $('coverTitle').textContent = manual ? 'Spiel beendet' : lives > 0 ? 'Im Ziel!' : 'Abfahrt beendet';
    $('coverText').textContent = 'Du hast ' + score + ' Punkte gesammelt.';
    $('start').textContent = 'Noch einmal fahren';
    $('resultScore').textContent = score + ' Punkte';
    $('participate').hidden = false;
    $('participateText').textContent = 'Die Punkte bleiben in dieser Testrunde auf deinem Gerät.';
    field.dispatchEvent(new CustomEvent('ski:ended', {detail: {score}}));
  }

  for (const [id, direction] of [['left', -1], ['right', 1]]) {
    const button = $(id);
    button.addEventListener('pointerdown', event => {
      if (!active || event.button !== 0) return;
      event.preventDefault();
      pointers.set(event.pointerId, direction);
      button.setPointerCapture(event.pointerId);
    });
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      button.addEventListener(name, event => pointers.delete(event.pointerId));
    }
    button.addEventListener('contextmenu', event => event.preventDefault());
  }
  window.addEventListener('keydown', event => {
    if (!active || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return;
    event.preventDefault();
    keys.add(event.key);
  });
  window.addEventListener('keyup', event => keys.delete(event.key));
  window.addEventListener('blur', clearControls);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      clearControls();
      last = 0;
    }
  });
  $('start').addEventListener('click', start);
  $('stop').addEventListener('click', () => {
    if (active) end(true);
    else location.href = 'index.html';
  });
  for (const name of ['piste', 'skifahrer', 'tanne', 'fels', 'skistern', 'ski-links', 'ski-rechts',
      ...sections.map(section => section.image)]) {
    const image = new Image();
    photos[name] = image;
    image.onload = () => { if (!active) draw(); };
    image.src = 'grafik/' + name + '.webp';
  }
  course = makeCourse();
  resize();
  new ResizeObserver(resize).observe(field);
})();
