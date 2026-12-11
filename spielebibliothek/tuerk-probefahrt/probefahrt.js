'use strict';

const $ = id => document.getElementById(id);
const canvas = $('road');
const ctx = canvas.getContext('2d');
const road = new Image();
const cockpit = new Image();
const backdrop = new Image();
const tree = new Image();
const house = new Image();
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
const heights = {cyclist:128,branch:80,gift:65};
const widths = {cyclist:55,branch:78,gift:63};
const horizon = 253;
const viewDepth = 250;
const focusDistance = 11;
const visibleDistance = 250;
const landmarks = [];
for (let at=35,index=0; at<maxSpeed/3.6*duration+visibleDistance; at+=19,index++) {
  const section=at%580;
  if (section<120 && index%3!==0) continue;
  const inVillage=section>=285 && section<490;
  const kind=inVillage && index%3!==1?'house':'tree';
  const side=index%2===0?1:-1;
  const offset=(kind==='house'?670:545)+(index%5)*29;
  landmarks.push({at,side,offset,kind,variant:index%4});
  if (!inVillage && section>=105 && index%4!==0) {
    landmarks.push({at:at+6,side:-side,offset:510+(index%6)*33,kind:'tree',variant:(index+2)%4});
  }
}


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
  const distance=focusDistance*(1/depth-1);
  const center=480+(routeCenter(position+Math.max(0,distance))-driver)*depth;
  return {
    y:horizon+viewDepth*depth, distance, center,
    left:center-282*depth, right:center+282*depth
  };
}
function project(distance,position) {
  return roadSection(focusDistance/(focusDistance+distance),position);
}
function windshield() {
  ctx.beginPath();
  ctx.moveTo(11,236);
  ctx.lineTo(6,72);
  ctx.lineTo(20,21);
  ctx.lineTo(47,9);
  ctx.lineTo(912,9);
  ctx.lineTo(940,23);
  ctx.lineTo(955,59);
  ctx.lineTo(954,251);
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
function roadOutline(sections) {
  ctx.beginPath();
  ctx.moveTo(sections[0].left,sections[0].y);
  for (const point of sections) ctx.lineTo(point.left,point.y);
  for (const point of [...sections].reverse()) ctx.lineTo(point.right,point.y);
  ctx.closePath();
}
function paintLandscape(position) {
  const heading=routeCenter(position+30)-routeCenter(position);
  const pan=Math.max(-48,Math.min(48,-.22*heading-.075*driver));
  ctx.drawImage(backdrop,-52+pan,-2,1064,607);
  const asphaltX=road.naturalWidth/960;
  const asphaltY=road.naturalHeight/640;
  const snowX=backdrop.naturalWidth;
  const snowY=backdrop.naturalHeight;
  const sections=[];
  ctx.save();
  for (let y=horizon+1;y<horizon+viewDepth+14;y+=4) {
    const depth=(y-horizon)/viewDepth;
    const section=roadSection(depth,position);
    sections.push(section);
    if (depth<.17) continue;
    const phase=section.distance+position;
    const snowLine=snowY*(.84+.07*Math.cos(phase*.2));
    ctx.globalAlpha=Math.min(.57,(depth-.17)*1.25);
    ctx.drawImage(backdrop,.12*snowX,snowLine,.76*snowX,7,0,y,960,4.3);
  }
  ctx.restore();
  ctx.save();
  roadOutline(sections);
  ctx.clip();
  ctx.fillStyle='#758087';
  ctx.fillRect(0,horizon,960,viewDepth+16);
  for (const {y,distance,left,right} of sections) {
    const depth=(y-horizon)/viewDepth;
    const textureY=470+19*Math.cos((distance+position)*.48);
    ctx.drawImage(road,501*asphaltX,textureY*asphaltY,224*asphaltX,5*asphaltY,left-10,y,right-left+20,4.3);
    ctx.fillStyle='rgba(195,215,226,'+(.34*Math.max(0,1-depth)).toFixed(3)+')';
    ctx.fillRect(left-10,y,right-left+20,4.3);
  }
  ctx.restore();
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
}

function drawScenery(item,position) {
  const distance=item.at-position;
  const point=project(distance,position);
  const depth=(point.y-horizon)/viewDepth;
  const x=point.center+item.side*item.offset*depth;
  const asset=item.kind==='tree'?tree:house;
  const height=(item.kind==='tree'?500+item.variant*45:335+item.variant*14)*depth;
  const width=height*asset.naturalWidth/asset.naturalHeight;
  if (x+width/2<0 || x-width/2>960) return;
  ctx.save();
  ctx.globalAlpha=Math.min(1,(visibleDistance-distance)/50);
  ctx.fillStyle='#455a6920';
  ctx.beginPath();
  ctx.ellipse(x,point.y,width*.44,Math.max(1,width*.09),0,0,Math.PI*2);
  ctx.fill();
  if (item.side<0) {
    ctx.translate(x,point.y-height);
    ctx.scale(-1,1);
    ctx.drawImage(asset,-width/2,0,width,height);
  } else {
    ctx.drawImage(asset,x-width/2,point.y-height,width,height);
  }
  ctx.restore();
}

function drawPost(item,position) {
  const point=project(item.at-position,position);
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

function drawFence(item,position) {
  const close=project(Math.max(-2,item.at-position),position);
  const far=project(item.at-position+6,position);
  const closeScale=(close.y-horizon)/viewDepth;
  const farScale=(far.y-horizon)/viewDepth;
  ctx.fillStyle='#695b49';
  for (const side of [-1,1]) {
    const nearX=close.center+side*415*closeScale;
    const farX=far.center+side*415*farScale;
    for (const height of [20,36]) {
      ctx.beginPath();
      ctx.moveTo(nearX,close.y-height*closeScale);
      ctx.lineTo(farX,far.y-height*farScale);
      ctx.lineTo(farX,far.y-(height-5)*farScale);
      ctx.lineTo(nearX,close.y-(height-5)*closeScale);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillRect(nearX-3*closeScale,close.y-42*closeScale,6*closeScale,42*closeScale);
  }
}

function obstacleOffset(obstacle) {
  return obstacle.side*(obstacle.kind==='cyclist'?162:105);
}
function obstaclePosition(obstacle) {
  return routeCenter(obstacle.at)+obstacleOffset(obstacle);
}
function drawObstacle(obstacle,position) {
  const point=project(obstacle.at-position,position);
  const depth=(point.y-horizon)/viewDepth;
  const x=point.center+obstacleOffset(obstacle)*depth;
  const asset=assets[obstacle.kind];
  const size=heights[obstacle.kind]*depth;
  const ratio=asset.naturalWidth/asset.naturalHeight;
  const width=size*(obstacle.kind==='branch'?Math.min(2.5,ratio):ratio);
  ctx.fillStyle='#1f2c3060';
  ctx.beginPath();
  ctx.ellipse(x,point.y-2,width*.44,Math.max(1,size*.08),0,0,Math.PI*2);
  ctx.fill();
  ctx.drawImage(asset,x-width/2,point.y-size,width,size);
}
function draw(position) {
  ctx.clearRect(0,0,960,640);
  if (!cockpit.complete || !cockpit.naturalWidth) return;
  ctx.drawImage(cockpit,0,0,960,640);
  ctx.save();
  windshield();
  paintLandscape(position);
  const firstPost=Math.ceil((position-3)/20)*20;
  const posts=Array.from({length:6},(_,index)=>({at:firstPost+index*20,kind:'post'}));
  const firstFence=Math.ceil((position-6)/6)*6;
  const fences=Array.from({length:18},(_,index)=>({at:firstFence+index*6,kind:'fence'}))
    .filter(({at})=>at%580>=285 && at%580<484);
  const objects=[
    ...landmarks.filter(item=>item.at>=position-3 && item.at<position+visibleDistance),
    ...course.slice(processed).filter(item=>item.at>=position && item.at<position+95),
    ...posts,
    ...fences
  ];
  objects.sort((a,b)=>b.at-a.at);
  for (const item of objects) {
    if (item.kind==='post') drawPost(item,position);
    else if (item.kind==='fence') drawFence(item,position);
    else if (item.kind==='tree' || item.kind==='house') drawScenery(item,position);
    else drawObstacle(item,position);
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
  $('drive').classList.remove('is-driving');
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
  $('drive').classList.add('is-driving');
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
  loadImage(cockpit,'armaturenbrett-feierabend.webp'),
  loadImage(backdrop,'winterlandschaft-foto.webp'),
  loadImage(tree,'fichte.webp'),
  loadImage(house,'fachwerkhaus.webp'),
  loadImage(cyclist,'radfahrer.webp'),
  loadImage(branch,'ast-deutlich.webp'),
  loadImage(gift,'geschenk.webp')
]).then(()=>{
  draw(0);
  start.disabled=false;
}).catch(()=>{
  $('drive-status').textContent='Ein Spielbild konnte nicht geladen werden. Lade die Seite neu.';
});
