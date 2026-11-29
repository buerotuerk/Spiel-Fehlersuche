'use strict';

const $ = id => document.getElementById(id);
const stage = $('stage');
const games = [
  {id:'enten', title:'Enten angeln auf der Kirmes', intro:'Tipp auf „Angeln“, wenn eine Ente unter dem Haken schwimmt. Rosa Enten schenken dir Zeit. Die schnelle goldene Ente zählt am meisten.', run: ducks},
  {id:'pakete', title:'Paket-Chaos', intro:'Sortiere immer das vorderste Paket nach seinem Symbol. Mit jeder richtigen Serie wird das Förderband schneller.', run: parcels},
  {id:'pinguin', title:'Der Pinguin auf der Eisscholle', intro:'Warte, bis die nächste Scholle nah genug ist, und tippe auf „Springen“. Rissige Schollen halten nur kurz.', run: penguin},
  {id:'kugelbahn', title:'Kugelbahn-Werkstatt', intro:'Tippe auf die grünen Felder, um die Schienen zu drehen. Führe die Kugel vom Start bis zur Glocke.', run: marbleRun},
  {id:'torte', title:'Der Fall der verschwundenen Torte', intro:'Die Geburtstagstorte ist weg. Untersuche Küche, Flur und Garten. Markiere anschließend zwei Spuren, die erklären, welchen Weg die Torte genommen hat.', run: detective}
];

function node(tag, content = '', className = '') {
  const element = document.createElement(tag);
  element.textContent = content;
  element.className = className;
  return element;
}
function button(text, action, primary = false) {
  const result = node('button', text, primary ? 'action' : '');
  result.type = 'button';
  result.addEventListener('click', action);
  return result;
}
function statusLine(parent) {
  const line = node('p', '', 'status');
  line.setAttribute('role','status');
  parent.append(line);
  return line;
}

const selected = games.find(game => game.id === new URLSearchParams(location.search).get('spiel'));
if (selected) {
  $('overview').hidden = true;
  $('game').hidden = $('all').hidden = false;
  $('title').textContent = selected.title;
  $('intro').textContent = selected.intro;
  document.title = selected.title + ' · Türk-Spielebibliothek';
  selected.run();
} else {
  for (const game of games) {
    const card = node('article','','card');
    const link = node('a','Spielen','action');
    link.href = '?spiel=' + game.id;
    link.setAttribute('aria-label', game.title + ' spielen');
    card.append(node('h2',game.title), node('p', game.intro), link);
    $('cards').append(card);
  }
}

function arcade(fieldName, {reset, draw, stats, action, result}, actions) {
  const hud = node('div','','hud');
  const counters = Array.from({length:3}, () => node('span'));
  hud.append(...counters);
  const surface = node('div','','surface');
  const canvas = node('canvas');
  canvas.width = 720;
  canvas.height = 390;
  canvas.setAttribute('role','img');
  canvas.setAttribute('aria-label',fieldName);
  const ctx = canvas.getContext('2d');
  const screen = node('div','','screen');
  const dialog = node('div');
  const title = node('h2','Bereit?');
  const description = node('p');
  description.hidden = true;
  const start = button('Runde starten',startRound,true);
  dialog.append(title,description,start);
  screen.append(dialog);
  surface.append(canvas,screen);
  const controls = node('div','','controls');
  const buttons = actions.map((text,index) => button(text, () => {
    if (running) action(index, elapsed);
  }, actions.length === 1));
  controls.append(...buttons);
  stage.append(hud,surface,controls);
  const feedback = statusLine(stage);
  let running = false;
  let startAt = 0;
  let elapsed = 0;

  function paint() {
    draw(ctx,elapsed);
    stats(elapsed).forEach((value,index) => { counters[index].textContent = value; });
  }
  function finish() {
    running = false;
    buttons.forEach(item => { item.disabled = true; });
    title.textContent = 'Runde beendet';
    description.textContent = result();
    description.hidden = false;
    screen.hidden = false;
    start.textContent = 'Noch eine Runde';
    start.focus({preventScroll:true});
  }
  function frame(time) {
    if (!running) return;
    elapsed = Math.max(0,(time-startAt)/1000);
    paint();
    if (running) requestAnimationFrame(frame);
  }
  function startRound() {
    elapsed = 0;
    running = true;
    startAt = performance.now();
    feedback.textContent = '';
    reset();
    screen.hidden = true;
    buttons.forEach(item => { item.disabled = false; });
    buttons[0].focus({preventScroll:true});
    requestAnimationFrame(frame);
  }
  buttons.forEach(item => { item.disabled = true; });
  return {
    message(text) { feedback.textContent = text; },
    finish,
    show() { reset(); paint(); },
    get running() { return running; }
  };
}

function oval(ctx,x,y,rx,ry,color) {
  ctx.beginPath();
  ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);
  ctx.fillStyle = color;
  ctx.fill();
}
function text(ctx,value,x,y,size=38) {
  ctx.textAlign = 'center';
  ctx.font = '750 ' + size + 'px system-ui';
  ctx.fillStyle = '#fff7df';
  ctx.fillText(value,x,y);
}
function ducks() {
  let flock, score, caught, end, lastTry;
  const game = arcade('Kirmesbecken mit Enten und Angelhaken', {
    reset() {
      score = caught = 0;
      end = 30;
      lastTry = -1;
      flock = [
        {phase:3, speed:.83, type:'normal'}, {phase:2.33, speed:.83, type:'normal'},
        {phase:1.4, speed:.83, type:'extra'}, {phase:.28, speed:.83, type:'normal'},
        {phase:4.25, speed:.83, type:'normal'}, {phase:3.85, speed:1.28, type:'gold'}
      ];
    },
    stats(time) { return ['Punkte ' + score, 'Gefangen ' + caught, Math.max(0,Math.ceil(end-time)) + ' s']; },
    result() { return caught + ' Enten gefangen · ' + score + ' Punkte'; },
    draw(ctx,time) {
      ctx.fillStyle = '#271f47'; ctx.fillRect(0,0,720,390);
      for (let x=0;x<720;x+=60) {
        ctx.fillStyle = x%120 ? '#913c58' : '#f1b46a';
        ctx.fillRect(x,0,60,47);
        oval(ctx,x+30,49,6,6,'#fff0a5');
      }
      oval(ctx,360,219,316,142,'#40636e');
      oval(ctx,360,211,304,135,'#21677c');
      ctx.strokeStyle = '#7dd8d5a0';
      ctx.lineWidth = 3;
      for (const r of [98,114,133]) {
        ctx.beginPath(); ctx.ellipse(360,211,276,r,0,0,Math.PI*2); ctx.stroke();
      }
      oval(ctx,360,307,34,27,'#ffdf7270');
      const visible = flock.filter(duck=>time >= (duck.back || 0)).map(duck=>({...duck,...position(duck,time)}));
      visible.sort((a,b)=>a.y-b.y);
      for (const duck of visible) {
        const color = {normal:'#ffe38b',extra:'#ff9fb4',gold:'#ffac32'}[duck.type];
        ctx.save();
        ctx.translate(duck.x,duck.y);
        ctx.scale(duck.direction,1);
        oval(ctx,0,11,25,6,'#184b65');
        oval(ctx,-7,0,23,14,color);
        oval(ctx,-9,-1,12,7,'#b957343e');
        oval(ctx,23,-10,10,5,'#f37d3e');
        oval(ctx,12,-15,13,13,color);
        oval(ctx,16,-17,2.6,2.6,'#291e31');
        if (duck.type === 'gold') text(ctx,'★',-9,6,17);
        ctx.restore();
      }
      const drop = Math.max(0,1-(time-lastTry)*5)*28;
      ctx.strokeStyle = '#fff2c8'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(360,47); ctx.lineTo(360,271+drop);
      ctx.quadraticCurveTo(361,285+drop,373,278+drop); ctx.stroke();
      if (time >= end && game.running) game.finish();
    },
    action(_,time) {
      if (time-lastTry < .3) return;
      lastTry = time;
      const hit = flock.find(duck => {
        const {x,y} = position(duck,time);
        return time >= (duck.back || 0) && Math.abs(x-360)<33 && Math.abs(y-307)<29;
      });
      if (!hit) { game.message('Daneben. Warte, bis die Ente im goldenen Kreis ist.'); return; }
      caught++;
      score += hit.type === 'gold' ? 5 : 1;
      hit.back = time+1.2;
      if (hit.type === 'extra') end += 3;
      game.message(hit.type === 'extra' ? 'Rosa Ente · 3 Sekunden zusätzlich!' :
        hit.type === 'gold' ? 'Goldene Ente · 5 Punkte!' : 'Gefangen · 1 Punkt!');
    }
  },['Angeln']);
  function position(duck,time) {
    const angle = duck.phase+time*duck.speed;
    return {x:360+244*Math.cos(angle),y:209+98*Math.sin(angle),direction:Math.sin(angle)>0?-1:1};
  }
  game.show();
}

function parcels() {
  const symbols = ['●','▲','■'];
  const labels = ['Kreis','Dreieck','Quadrat'];
  const colors = ['#b86d51','#a179b7','#498f82'];
  let queue, score, streak, errors, began, limit;
  const game = arcade('Förderband mit Paketen und drei Sortierzeichen', {
    reset() {
      queue = makeQueue();
      score = streak = errors = began = 0;
      limit = 3.2;
    },
    stats(time) { return ['Sortiert ' + score, 'Fehler ' + errors + ' / 4', Math.max(0,Math.ceil(35-time))+' s']; },
    result() { return score + ' Pakete richtig sortiert'; },
    draw(ctx,time) {
      if (game.running && time < 35 && time - began >= limit) advance(time,false,'Paket verpasst.');
      ctx.fillStyle = '#182b3a'; ctx.fillRect(0,0,720,390);
      ctx.fillStyle = '#385763'; ctx.fillRect(28,142,664,140);
      ctx.fillStyle = '#30434a'; ctx.fillRect(28,153,664,91);
      for(let x=28;x<701;x+=41) oval(ctx,x-(time*44)%41,261,9,9,'#93a3a3');
      ctx.strokeStyle='#f9d075'; ctx.lineWidth=6; ctx.strokeRect(496,119,146,142);
      queue.forEach((kind,index) => {
        const shift = Math.min(1,(time-began)/.26);
        const x = 568-index*172-(score+errors ? (1-shift)*172 : 0);
        ctx.fillStyle = colors[kind]; ctx.fillRect(x-42,141,84,84);
        ctx.fillStyle = '#ffe3a073'; ctx.fillRect(x-9,141,18,84);
        text(ctx,symbols[kind],x,201,50);
      });
      ctx.fillStyle = '#395966'; ctx.fillRect(496,287,146,10);
      ctx.fillStyle = '#ffcf75';
      ctx.fillRect(496,287,146*Math.max(0,1-(time-began)/limit),10);
      text(ctx,'Dieses Paket sortieren',569,321,16);
      if (game.running && time >= 35) game.finish();
    },
    action(index,time) {
      if (score+errors && time-began < .26) return;
      const good = index === queue[0];
      advance(time,good,good ? 'Richtig sortiert.' : 'Das war das falsche Fach.');
    }
  },symbols.map((symbol,index)=>symbol+' '+labels[index]));
  function randomKind() { return Math.floor(Math.random()*symbols.length); }
  function makeQueue() { return [0,1,2,3].map(randomKind); }
  function advance(time,good,message) {
    if (!game.running) return;
    if (good) { score++; streak++; }
    else { errors++; streak = 0; }
    queue.shift();
    queue.push(randomKind());
    began = time;
    limit = Math.max(.85,3.2-streak*.21);
    game.message(message);
    if (errors >= 4) game.finish();
  }
  game.show();
}

function penguin() {
  let jumps, current, next, landing, crackDeadline, splash;
  const game = arcade('Pinguin und bewegliche Eisschollen', {
    reset() {
      jumps = 0; landing = splash = null; crackDeadline = Infinity;
      current = {phase:0, speed:0, center:280, amplitude:0, cracked:false};
      next = makeFloe(0);
    },
    stats(time) { return ['Sprünge ' + jumps, current.cracked ? 'Eis bricht in ' + Math.max(0,Math.ceil(crackDeadline-time)) + ' s' : '']; },
    result() { return jumps + (jumps === 1 ? ' Scholle erreicht' : ' Schollen erreicht'); },
    draw(ctx,time) {
      if (landing && time-landing.at >= .38) {
        current = next;
        next = makeFloe(jumps+1);
        jumps++;
        crackDeadline = current.cracked ? time+2.3 : Infinity;
        landing = null;
        game.message(current.cracked ? 'Das Eis knackt. Spring bald weiter!' : 'Gut gelandet!');
      }
      if (!splash && !landing && time >= crackDeadline) fall(time,'Die Scholle ist gebrochen.');
      const x1 = floeX(current,time);
      const x2 = floeX(next,time);
      ctx.fillStyle = '#164968'; ctx.fillRect(0,0,720,390);
      for (let y=45;y<390;y+=30) {
        ctx.strokeStyle='#93cbd12c'; ctx.lineWidth=2; ctx.beginPath();
        for(let x=0;x<=720;x+=8) ctx.lineTo(x,y+Math.sin(x*.028+time*2)*5);
        ctx.stroke();
      }
      drawFloe(ctx,x2,120,next.cracked);
      if (!splash) drawFloe(ctx,x1,270,current.cracked);
      let x = x1;
      let y = 257;
      if (landing) {
        const progress = Math.min(1,(time-landing.at)/.38);
        x = x1 + (x2-x1)*progress;
        y -= 150*progress + Math.sin(progress*Math.PI)*53;
      }
      if (splash) {
        oval(ctx,x,y+11,36,11,'#b7ecff');
        if (game.running && time-splash.at>.5) game.finish();
      } else paintPenguin(ctx,x,y);
      const ready = !landing && !splash && Math.abs(x1-x2)<=86;
      oval(ctx,x2,120,25,8,ready?'#ffe38b':'#9edfe5');
    },
    action(_,time) {
      if (landing || splash) return;
      if (Math.abs(floeX(current,time)-floeX(next,time)) <= 86) landing = {at:time};
      else fall(time,'Zu weit gesprungen. Warte auf den goldenen Landepunkt.');
    }
  },['Springen']);
  function makeFloe(number) {
    return {phase:number*2.45+.95,speed:1.45+Math.min(.7,number*.07),center:360,amplitude:190,cracked:number%3===2};
  }
  function floeX(floe,time) { return floe.center+floe.amplitude*Math.sin(time*floe.speed+floe.phase); }
  function drawFloe(ctx,x,y,cracked) {
    ctx.save(); ctx.translate(x,y);
    ctx.fillStyle='#629bac'; ctx.beginPath(); ctx.moveTo(-58,-6); ctx.lineTo(63,-6);
    ctx.lineTo(45,26); ctx.lineTo(-31,32); ctx.lineTo(-55,18); ctx.fill();
    ctx.fillStyle='#daeff1'; ctx.beginPath(); ctx.moveTo(-58,-6); ctx.lineTo(-37,-23);
    ctx.lineTo(21,-26); ctx.lineTo(63,-6); ctx.lineTo(37,13); ctx.lineTo(-20,16); ctx.fill();
    if (cracked) {
      ctx.strokeStyle='#51788c'; ctx.lineWidth=3; ctx.beginPath(); ctx.moveTo(-34,-22);
      ctx.lineTo(-15,-4); ctx.lineTo(1,-8); ctx.lineTo(10,13); ctx.stroke();
    }
    ctx.restore();
  }
  function paintPenguin(ctx,x,y) {
    oval(ctx,x-12,y+7,11,5,'#e79b45'); oval(ctx,x+12,y+7,11,5,'#e79b45');
    oval(ctx,x,y-21,21,28,'#1b253e'); oval(ctx,x,y-13,15,19,'#fff9de');
    oval(ctx,x,y-24,8,4,'#f5a24f');
    oval(ctx,x-7,y-32,3,3,'#fff9de'); oval(ctx,x+7,y-32,3,3,'#fff9de');
  }
  function fall(time,message) { splash = {at:time}; game.message(message); }
  game.show();
}

function marbleRun() {
  const directions = ['n','e','s','w'];
  const names = ['oben','rechts','unten','links'];
  const levels = [
    {route:[12,13,9,10,6,7,3], turns:[0,1,2,1,3,2,0]},
    {route:[8,4,5,9,10,14,15], turns:[0,3,1,2,3,1,0]},
    {route:[12,13,9,8,4,5,1,2,6,7,3], turns:[0,2,1,2,1,3,2,2,3,1,0]}
  ];
  const panel = node('div','','puzzle');
  const levelsBar = node('div','','levels');
  const choices = levels.map((_,index)=>button('Bahn '+(index+1),()=>load(index)));
  levelsBar.append(...choices);
  const board = node('div','','board');
  const controls = node('div','','controls');
  const launch = button('Kugel loslassen',roll,true);
  const reset = button('Bahn zurücksetzen',()=>load(level));
  controls.append(launch,reset);
  panel.append(levelsBar,board,controls);
  const feedback = statusLine(panel);
  stage.append(panel);
  let level, tiles, marble, start, goal;

  function center(index) { return {x:12.5+(index%4)*25,y:12.5+Math.floor(index/4)*25}; }
  function direction(from,to) {
    return [-4,1,4,-1].indexOf(to-from);
  }
  function load(index) {
    level = index;
    choices.forEach((choice,i)=>choice.setAttribute('aria-pressed',String(i===index)));
    const {route,turns} = levels[index];
    start = route[0];
    goal = route.at(-1);
    tiles = Array.from({length:16},(_,position)=>({
      exits:[position%4,(position%4+1)%4],
      fixed: position === start || position === goal
    }));
    route.forEach((position,i)=>{
      const adjacent = [route[i-1],route[i+1]].filter(value=>value!==undefined);
      tiles[position].exits = adjacent.map(other=>(direction(position,other)+turns[i])%4);
    });
    tiles.forEach((tile,position)=>{
      tile.button = button('',()=>{
        tile.exits = tile.exits.map(exit=>(exit+1)%4);
        marble.hidden = true;
        update(tile,position);
        feedback.textContent = '';
      });
      tile.button.disabled = tile.fixed;
      tile.button.classList.toggle('fixed',tile.fixed);
      update(tile,position);
    });
    marble = node('div','','marble');
    marble.setAttribute('aria-hidden','true');
    marble.hidden = true;
    board.replaceChildren(...tiles.map(tile=>tile.button),marble);
    feedback.textContent = 'Grüne Felder drehen, dann die Kugel loslassen.';
  }
  function update(tile,position) {
    const rails = tile.exits.map(exit=>node('i','','rail '+directions[exit]));
    tile.button.replaceChildren(...rails,node('i','','hub'));
    const mark = position===start?'Start':position===goal?'Glocke':'';
    if (mark) tile.button.append(node('strong',mark,'point'));
    const row = Math.floor(position/4)+1;
    const col = position%4+1;
    tile.button.setAttribute('aria-label',(mark || 'Feld '+row+', '+col)+
      ' · Schiene nach '+tile.exits.map(exit=>names[exit]).join(' und '));
  }
  function trace() {
    const path = [center(start)];
    const visited = new Set();
    let position=start;
    let entry=-1;
    while (position !== goal && !visited.has(position)) {
      visited.add(position);
      const exit=tiles[position].exits.find(value=>value!==entry);
      const [x,y]=[[0,-1],[1,0],[0,1],[-1,0]][exit];
      const point=center(position);
      path.push({x:point.x+x*12.5,y:point.y+y*12.5});
      if ((x===-1 && position%4===0) || (x===1 && position%4===3)) break;
      const target=position+x+4*y;
      entry=(exit+2)%4;
      if (!tiles[target]?.exits.includes(entry)) break;
      position=target;
      path.push(center(position));
    }
    return {path, success:position===goal};
  }
  async function roll() {
    const {path,success}=trace();
    controls.querySelectorAll('button').forEach(item=>{item.disabled=true;});
    tiles.forEach(tile=>{tile.button.disabled=true;});
    choices.forEach(choice=>{choice.disabled=true;});
    feedback.textContent = '';
    const delay=matchMedia('(prefers-reduced-motion: reduce)').matches?0:205;
    for (const point of path) {
      marble.hidden=false;
      marble.style.left=point.x+'%';
      marble.style.top=point.y+'%';
      if (delay) await new Promise(resolve=>setTimeout(resolve,delay));
    }
    controls.querySelectorAll('button').forEach(item=>{item.disabled=false;});
    tiles.forEach(tile=>{tile.button.disabled=tile.fixed;});
    choices.forEach(choice=>{choice.disabled=false;});
    feedback.textContent = success?'Kling! Die Kugel hat die Glocke erreicht.':'Die Schiene endet hier. Dreh ein Feld und versuch es nochmal.';
    launch.focus({preventScroll:true});
  }
  load(0);
}

function detective() {
  const rooms = [
    {id:'kueche', title:'Küche', clues:[
      {id:'mehl', icon:'👣', x:69, y:78, name:'Mehlspur', detail:'Kleine Pfotenabdrücke im Mehl führen vom Tortentisch zur offenen Terrassentür.'},
      {id:'teller', icon:'🍽️', x:35, y:61, name:'Leere Tortenplatte', detail:'Auf der Platte liegen Krümel, aber kein Messer.'}
    ]},
    {id:'flur', title:'Flur', clues:[
      {id:'schuhe', icon:'🥾', x:65, y:75, name:'Stiefel', detail:'Die schweren Stiefel stehen trocken neben der geschlossenen Haustür.'},
      {id:'zettel', icon:'✉️', x:41, y:37, name:'Geburtstagskarte', detail:'Die Karte ist unterschrieben. Auf der Rückseite steht, dass die Torte mit einer roten Schleife verziert war.'}
    ]},
    {id:'garten', title:'Garten', clues:[
      {id:'band', icon:'🎀', x:72, y:48, name:'Rotes Tortenband', detail:'Am niedrigen Hundezaun hängt ein Stück der roten Tortenschleife. Frische Krümel liegen darunter.'},
      {id:'ball', icon:'🎾', x:34, y:76, name:'Alter Tennisball', detail:'Der Ball liegt im Gras. Er ist mit Erde bedeckt.'}
    ]}
  ];
  const panel = node('div','','case');
  const controls = node('div','','rooms');
  const scene = node('div');
  const clueText = node('p','Tippe auf einen Gegenstand, um ihn zu untersuchen.','status');
  clueText.setAttribute('role','status');
  const heading = node('h2','Dein Notizbuch');
  const empty = node('p','Untersuche zuerst die Räume. Gesehene Spuren erscheinen hier.','status');
  const notes = node('div','','notes');
  const verdict = node('div','','win');
  const check = button('Zwei Spuren prüfen',checkClues,true);
  const retry = button('Fall neu starten',restart);
  const feedback = statusLine(verdict);
  const answer = node('p');
  const buttons = rooms.map((room,index)=>button(room.title,()=>openRoom(index)));
  const seen = new Map();
  const picked = new Set();
  controls.append(...buttons);
  verdict.append(answer,retry);
  panel.append(controls, scene, clueText,heading,empty,notes,check,verdict);
  stage.append(panel);

  function openRoom(index, announce=true) {
    const room = rooms[index];
    buttons.forEach((item,i)=>{item.setAttribute('aria-pressed',String(i===index));});
    scene.className = 'scene '+room.id;
    scene.setAttribute('aria-label',room.title+' untersuchen');
    const hotspots = room.clues.map(clue=>{
      const spot = button(clue.icon,()=>{
        spot.classList.add('checked');
        inspect(clue);
      });
      spot.className = seen.has(clue.id) ? 'hotspot checked' : 'hotspot';
      spot.setAttribute('aria-label',clue.name+' untersuchen');
      spot.style.left=clue.x+'%';
      spot.style.top=clue.y+'%';
      return spot;
    });
    scene.replaceChildren(...hotspots);
    if (announce) clueText.textContent = room.title+' · Tippe auf einen Gegenstand.';
  }
  function inspect(clue) {
    clueText.textContent = clue.name+' · '+clue.detail;
    if (seen.has(clue.id)) return;
    seen.set(clue.id,clue);
    empty.hidden = true;
    const input = node('input');
    input.type = 'checkbox';
    input.addEventListener('change',()=>{
      if (input.checked) picked.add(clue.id);
      else picked.delete(clue.id);
      check.disabled = picked.size !== 2;
      feedback.textContent = '';
    });
    const label = node('label');
    label.append(input,node('span',clue.name+' · '+clue.detail));
    notes.append(label);
  }
  function checkClues() {
    if (picked.size !== 2) return;
    verdict.hidden = false;
    if (!picked.has('mehl') || !picked.has('band')) {
      feedback.textContent = 'Überlege, welche Spur die Torte nach draußen führt und welche Spur sie am Zaun hinterlassen hat.';
      return;
    }
    feedback.textContent = 'Fall gelöst!';
    answer.textContent = '🐾 → 🚪 → 🎀  Der Hund hat die Torte vom niedrigen Tisch gezogen. Seine Pfoten hinterließen Mehl auf dem Weg zur Terrassentür. Draußen blieb das rote Band der Torte am Zaun hängen.';
    answer.hidden = false;
    retry.hidden = false;
    check.disabled = true;
    notes.querySelectorAll('input').forEach(input=>{input.disabled=true;});
    feedback.tabIndex = -1;
    feedback.focus();
  }
  function restart() {
    seen.clear();
    picked.clear();
    notes.replaceChildren();
    empty.hidden = false;
    answer.hidden = retry.hidden = verdict.hidden = true;
    check.disabled = true;
    feedback.textContent='';
    openRoom(0);
    buttons[0].focus({preventScroll:true});
  }
  restart();
}
