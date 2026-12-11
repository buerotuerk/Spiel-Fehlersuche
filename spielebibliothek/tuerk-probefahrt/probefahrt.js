'use strict';

const $ = id => document.getElementById(id);
const canvas = $('road');
const ctx = canvas.getContext('2d');
const road = new Image();
const cyclist = new Image();
const branch = new Image();
const gift = new Image();
const start = $('start');
const next = $('to-quiz');
const steering = $('steering');
const throttle = $('speed');
const duration = 60;
const pointsPerGift = 10;
const horizontalRange = 350;
const roadHalfWidth = 250;
const questions = [
  ['Wie viele Zentimeter sind ein Meter?', ['100 cm','10 cm','1.000 cm'], 0],
  ['Wo findest du normalerweise die genaue Modellbezeichnung eines Geräts?', ['Auf der Türklingel','Auf dem Typenschild','Auf dem Werkzeugkoffer'], 1],
  ['Was machst du, wenn du den Kundentermin voraussichtlich nicht pünktlich schaffst?', ['Warten, bis jemand anruft','Den Termin stillschweigend verschieben','Früh Bescheid geben'], 2],
  ['Was gehört zu einer sauberen Arbeitsstelle nach dem Einsatz?', ['Werkzeug und Verpackungsreste mitnehmen','Verpackung hinter dem Gerät lassen','Werkzeug beim Kunden liegen lassen'], 0],
  ['Welcher dieser Monate hat immer 30 Tage?', ['März','Juli','September'], 2],
  ['Welche Nutzung verbraucht genau eine Kilowattstunde (1 kWh)?', ['Ein Gerät mit 2 kW läuft eine halbe Stunde','Ein Gerät mit 1 kW läuft eine halbe Stunde','Ein Gerät mit 2 kW läuft zwei Stunden'], 0],
  ['Der Zug fährt um 14:48 Uhr ab und kommt um 15:23 Uhr an. Wie lange dauert die Fahrt?', ['25 Minuten','35 Minuten','45 Minuten'], 1]
];
const segment = [
  {at:22,side:-1,kind:'gift'}, {at:45,side:1,kind:'cyclist'},
  {at:62,side:1,kind:'gift'}, {at:80,side:-1,kind:'branch'},
  {at:98,side:-1,kind:'gift'}, {at:113,side:1,kind:'cyclist'},
  {at:134,side:-1,kind:'gift'}, {at:148,side:1,kind:'branch'},
  {at:177,side:1,kind:'gift'}, {at:193,side:-1,kind:'branch'},
  {at:210,side:1,kind:'cyclist'}, {at:227,side:1,kind:'gift'},
  {at:243,side:-1,kind:'branch'}, {at:269,side:1,kind:'cyclist'},
  {at:285,side:-1,kind:'gift'}, {at:298,side:1,kind:'branch'},
  {at:320,side:-1,kind:'branch'}, {at:336,side:1,kind:'gift'}
];
const segmentLength = 350;
const maxSpeed = Number(throttle.getAttribute('max'));
const segmentCount = Math.ceil((maxSpeed/3.6)*duration/segmentLength);
const course = Array.from({length:segmentCount},(_,section)=>
  segment.map((item,index)=>({
    ...item,
    at:item.at+section*segmentLength+(section ? ((index*7+section*3)%9)-4 : 0),
    side:item.kind==='cyclist' || section%2===0 ? item.side : -item.side
  }))
).flat();
const assets = {cyclist,branch,gift};
const heights = {cyclist:128,branch:49,gift:65};
const widths = {cyclist:55,branch:78,gift:63};
const horizon = 253;
const viewDepth = 250;


let driver = 0;
let running = false;
let progress = 0;
let elapsed = 0;
let collected = 0;
let pickupAt = -10;
let lastAt;
let processed = 0;
let avoided = 0;
let hits = 0;
let flashAt = -10;
let offRoadSince;
let questionIndex = 0;
let correct = 0;

function routeCenter(distance) {
  return 142*Math.sin(distance*.36/14) + 32*Math.sin(distance*.91/14);
}
function steeringPosition() {
  return Number(steering.value)*horizontalRange/100;
}
window.addEventListener('keydown',event=>{
  if (!running || event.target===throttle || !['ArrowLeft','ArrowRight'].includes(event.key)) return;
  event.preventDefault();
  const step = event.key==='ArrowLeft'?-7:7;
  steering.value = Math.max(-100,Math.min(100,Number(steering.value)+step));
});

function roadSection(depth,position) {
  const distance=7*(1/depth-1);
  const ahead=Math.min(98,distance);
  const origin=470-24*depth;
  const center=Math.max(100,Math.min(860,origin+(34+routeCenter(position+ahead)-driver)*depth));
  return {
    y:horizon+viewDepth*depth, distance, origin, center,
    left:center*(1-(380*depth)/origin),
    right:center+(960-center)*(404*depth)/(960-origin)
  };
}
function project(distance,position) {
  return roadSection(7/(7+distance),position);
}
function windshield() {
  ctx.beginPath();
  ctx.moveTo(15,251);
  ctx.lineTo(943,251);
  ctx.lineTo(903,425);
  ctx.lineTo(879,500);
  ctx.lineTo(863,512);
  ctx.lineTo(121,512);
  ctx.lineTo(103,505);
  ctx.lineTo(65,400);
  ctx.closePath();
  ctx.clip();
}
function ribbon(far,near,edge,width,color) {
  const farWidth=width*(far.y-horizon)/viewDepth;
  const nearWidth=width*(near.y-horizon)/viewDepth;
  ctx.fillStyle=color;
  ctx.beginPath();
  ctx.moveTo(far[edge]-farWidth,far.y);
  ctx.lineTo(far[edge]+farWidth,far.y);
  ctx.lineTo(near[edge]+nearWidth,near.y);
  ctx.lineTo(near[edge]-nearWidth,near.y);
  ctx.closePath();
  ctx.fill();
}
function paintLandscape(position) {
  const sourceX=road.naturalWidth/960;
  const sourceY=road.naturalHeight/640;
  const sections=[];
  // Reproject the existing photograph through the glass. The cockpit is painted once per frame.
  for (let y=horizon+3;y<horizon+viewDepth;y+=4) {
    const depth=(y-horizon)/viewDepth;
    const section=roadSection(depth,position);
    sections.push(section);
    const {distance,origin,center,left,right}=section;
    ctx.drawImage(road,0,y*sourceY,origin*sourceX,4*sourceY,0,y,center,4);
    ctx.drawImage(road,origin*sourceX,y*sourceY,(960-origin)*sourceX,4*sourceY,center,y,960-center,4);
    // Asphalt comes from a clear patch of the photograph and flows toward the van.
    const textureY=471+18*Math.cos((distance+position)*.65);
    ctx.drawImage(road,501*sourceX,textureY*sourceY,224*sourceX,2*sourceY,left,y,right-left,4);
    ctx.fillStyle='rgba(179,197,208,'+(.3*(1-depth)).toFixed(3)+')';
    ctx.fillRect(left,y,right-left,4);
  }
  ctx.fillStyle='#e7e8e0b0';
  for (const edge of ['left','right']) {
    ctx.beginPath();
    ctx.moveTo(sections[0][edge],sections[0].y);
    for (const point of sections) ctx.lineTo(point[edge]-1.8*(point.y-horizon)/viewDepth,point.y);
    for (const point of [...sections].reverse()) ctx.lineTo(point[edge]+1.8*(point.y-horizon)/viewDepth,point.y);
    ctx.closePath();
    ctx.fill();
  }
  const moving=position%11;
  for (let distance=88-moving;distance>-3.1;distance-=11) {
    const far=project(distance+3.1,position);
    const near=project(Math.max(0,distance),position);
    ribbon(far,near,'center',3.6,'#e8e9df');
  }
  // Leitpfosten grow and move outward as they pass the van.
  const posts=position%20;
  for (let distance=100-posts;distance>=0;distance-=20) {
    const point=project(distance,position);
    const scale=(point.y-horizon)/viewDepth;
    for (const [edge,direction] of [['left',-1],['right',1]]) {
      const x=point[edge]+direction*24*scale;
      ctx.fillStyle='#dedfd8';
      ctx.fillRect(x-4*scale,point.y-38*scale,8*scale,38*scale);
      ctx.fillStyle='#2d3433';
      ctx.fillRect(x-4*scale,point.y-33*scale,8*scale,11*scale);
      ctx.fillStyle='#f0eee3';
      ctx.fillRect(x-scale,point.y-30*scale,2*scale,4*scale);
    }
  }
}

function obstacleOffset(obstacle) {
  return obstacle.side*(obstacle.kind==='cyclist'?162:105);
}
function obstaclePosition(obstacle) {
  return routeCenter(obstacle.at)+obstacleOffset(obstacle);
}
function draw(position) {
  ctx.clearRect(0,0,960,640);
  if (!road.complete || !road.naturalWidth) return;
  ctx.drawImage(road,0,0,960,640);
  ctx.save();
  windshield();
  paintLandscape(position);
  for (const obstacle of course.slice(processed).reverse()) {
    const distance=obstacle.at-position;
    if (distance<0 || distance>85) continue;
    const point=project(distance,position);
    const depth=(point.y-horizon)/viewDepth;
    const x=point.center+obstacleOffset(obstacle)*depth;
    const asset=assets[obstacle.kind];
    const size=heights[obstacle.kind]*depth;
    const width=size*asset.naturalWidth/asset.naturalHeight;
    if (!asset.complete || !Number.isFinite(width) || width<=0) continue;
    ctx.fillStyle='#1f2c3060';
    ctx.beginPath();
    ctx.ellipse(x,point.y-2,width*.44,Math.max(1,size*.08),0,0,Math.PI*2);
    ctx.fill();
    ctx.drawImage(asset,x-width/2,point.y-size,width,size);
  }
  ctx.restore();
  if (running) {
    ctx.fillStyle=offRoadSince===undefined?'#fff7debf':'#ffb08d';
    ctx.beginPath();
    ctx.moveTo(480,496);
    ctx.lineTo(472,507);
    ctx.lineTo(488,507);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#e2e8e5';
  ctx.fillRect(706,569,159,35);
  ctx.fillStyle = '#1e4c50';
  ctx.font = '800 18px system-ui';
  ctx.fillText('TÜRK',715,592);
  ctx.font = '600 11px system-ui';
  ctx.fillText('KUNDENDIENST',769,591);
  if (elapsed-pickupAt<1) {
    ctx.save();
    ctx.textAlign='center';
    ctx.font='800 35px system-ui';
    ctx.strokeStyle='#20190e';
    ctx.lineWidth=5;
    ctx.strokeText('+10',480,433);
    ctx.fillStyle='#ffda89';
    ctx.fillText('+10',480,433);
    ctx.restore();
  }
  if (elapsed-flashAt<.32) {
    ctx.strokeStyle='#ff805bbe';
    ctx.lineWidth=15;
    ctx.strokeRect(0,0,960,640);
  }
}

function stats() {
  $('time').textContent = Math.ceil(duration-elapsed)+' s';
  $('points').textContent = collected*pointsPerGift;
  $('hits').textContent = hits+' / 3';
}
function announceSpeed() {
  $('speed-output').textContent = throttle.value+' km/h';
  throttle.setAttribute('aria-valuetext',throttle.value+' Kilometer pro Stunde');
}
throttle.addEventListener('input',announceSpeed);
function resultText() {
  const gifts = collected===1?' Geschenk':' Geschenke';
  const barriers = avoided===1?' Hindernis':' Hindernisse';
  return collected*pointsPerGift+' Punkte · '+collected+gifts+' gesammelt · '+
    avoided+barriers+' umfahren · '+Math.round(progress)+' m gefahren.';
}
function frame(timestamp) {
  const step = Math.min(.09,duration-elapsed,(timestamp-(lastAt??timestamp))/1000);
  lastAt=timestamp;
  elapsed+=step;
  progress+=Number(throttle.value)*step/3.6;
  const response = matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : Math.min(1,step*10);
  driver += (steeringPosition()-driver)*response;
  if (Math.abs(driver-routeCenter(progress))>roadHalfWidth) {
    offRoadSince ??=elapsed;
    if (elapsed-offRoadSince>=.85) {
      hits++;
      flashAt=offRoadSince=elapsed;
    }
  } else {
    offRoadSince=undefined;
  }
  while (processed<course.length && course[processed].at<=progress && hits<3) {
    const obstacle=course[processed++];
    const reached=Math.abs(obstaclePosition(obstacle)-driver)<widths[obstacle.kind];
    if (obstacle.kind==='gift') {
      if (reached) {
        collected++;
        pickupAt=elapsed;
        $('pickup').textContent='Geschenk eingesammelt. '+collected*pointsPerGift+' Punkte.';
      }
    } else if (reached) {
      hits++;
      flashAt=elapsed;
    } else {
      avoided++;
    }
  }
  stats();
  draw(progress);
  if (elapsed<duration && hits<3) {
    requestAnimationFrame(frame);
    return;
  }
  running=false;
  steering.disabled=throttle.disabled=true;
  $('drive-title').textContent = hits===3?'Fahrt beendet':'Minute geschafft!';
  $('drive-status').textContent = resultText();
  start.textContent='Noch einmal fahren';
  next.hidden=false;
  $('cover').hidden=false;
  next.focus({preventScroll:true});
}
start.addEventListener('click',()=>{
  if (running) return;
  steering.value=22;
  throttle.value=50;
  announceSpeed();
  driver=steeringPosition();
  offRoadSince=undefined;
  progress=elapsed=processed=avoided=hits=collected=0;
  flashAt=pickupAt=-10;
  lastAt=undefined;
  $('pickup').textContent='';
  stats();
  running=true;
  steering.disabled=throttle.disabled=false;
  next.hidden=true;
  $('cover').hidden=true;
  steering.focus({preventScroll:true});
  requestAnimationFrame(frame);
});

const form = $('quiz-form');
const submit = $('submit');
function showQuestion() {
  const [prompt,answers]=questions[questionIndex];
  $('quiz-progress').textContent='Frage '+(questionIndex+1)+' von '+questions.length;
  $('question').textContent=prompt;
  $('options').replaceChildren(...answers.map((answer,index)=>{
    const label=document.createElement('label');
    const radio=document.createElement('input');
    radio.type='radio';
    radio.name='answer';
    radio.value=index;
    label.append(radio,answer);
    return label;
  }));
  submit.disabled=true;
  submit.textContent=questionIndex===questions.length-1?'Ergebnis anzeigen':'Nächste Frage';
}
function resetQuiz() {
  questionIndex=correct=0;
  form.hidden=false;
  $('summary').hidden=true;
  showQuestion();
}
next.addEventListener('click',()=>{
  $('drive').hidden=true;
  $('quiz').hidden=false;
  resetQuiz();
  $('quiz-title').focus();
});
form.addEventListener('change',()=>{ submit.disabled=false; });
form.addEventListener('submit',event=>{
  event.preventDefault();
  const answer=new FormData(form).get('answer');
  if (answer===null || questionIndex>=questions.length) return;
  if (Number(answer)===questions[questionIndex][2]) correct++;
  questionIndex++;
  if (questionIndex<questions.length) {
    showQuestion();
    $('question').focus();
    return;
  }
  form.hidden=true;
  $('summary').hidden=false;
  $('drive-score').textContent='Probefahrt · '+resultText();
  $('quiz-score').textContent='Wissenscheck · '+correct+' von '+questions.length+' richtig';
  $('summary').focus();
});
$('quiz-retry').addEventListener('click',()=>{
  resetQuiz();
  $('question').focus();
});
$('restart').addEventListener('click',()=>location.reload());

function loadImage(image, path) {
  return new Promise((resolve,reject)=>{
    image.onload=resolve;
    image.onerror=reject;
    image.src=path;
  });
}
Promise.all([
  loadImage(road,'windschutzscheibe.webp'),
  loadImage(cyclist,'radfahrer.webp'),
  loadImage(branch,'ast.webp'),
  loadImage(gift,'geschenk.webp')
]).then(()=>{
  draw(0);
  start.disabled=false;
}).catch(()=>{
  $('drive-status').textContent='Ein Spielbild konnte nicht geladen werden. Lade die Seite neu.';
});
