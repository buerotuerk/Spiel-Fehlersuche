import {PerspectiveCamera, Spherical, Vector3} from 'three';
import {boughs,ornaments,treeHeight} from './baumdaten.mjs';

const $=id=>document.getElementById(id);
const colors=['#ba2339','#da334e','#cc972e','#ffe3a2','#bd311f','#f3c35f'];
const direction=new Vector3();
const horizontal=new Vector3();
const offset=new Vector3();

function photograph(source) {
  return new Promise((resolve,reject)=>{
    const image=new Image();
    image.onload=()=>resolve(image);
    image.onerror=reject;
    image.src=source;
  });
}
function sprite(color) {
  const image=document.createElement('canvas');
  image.width=image.height=64;
  const ctx=image.getContext('2d');
  ctx.fillStyle='#987a45';
  ctx.fillRect(27,4,10,9);
  const glaze=ctx.createRadialGradient(23,25,2,34,36,26);
  glaze.addColorStop(0,'#fff8dc');
  glaze.addColorStop(.21,color);
  glaze.addColorStop(.65,color);
  glaze.addColorStop(.91,'#432420');
  glaze.addColorStop(1,'#291c13');
  ctx.fillStyle=glaze;
  ctx.beginPath();
  ctx.arc(32,34,24,0,Math.PI*2);
  ctx.fill();
  return image;
}
function branchCorners({angle,y,length,width,base,rise,roll}) {
  const x=Math.cos(angle),z=Math.sin(angle);
  const foot=new Vector3(x*base,y,z*base);
  direction.set(x,rise,z).normalize();
  horizontal.set(-z,0,x).applyAxisAngle(direction,roll);
  offset.copy(horizontal).multiplyScalar(width/2);
  return [
    foot.clone().sub(offset),
    foot.clone().addScaledVector(direction,length).sub(offset),
    foot.clone().add(offset)
  ];
}

export async function showCanvasTree(view) {
  const photo=await photograph('tannenzweig.webp');
  const texture=document.createElement('canvas');
  texture.width=300;
  texture.height=Math.round(300*photo.height/photo.width);
  texture.getContext('2d').drawImage(photo,0,0,texture.width,texture.height);
  const canvas=document.createElement('canvas');
  const ctx=canvas.getContext('2d');
  if(!ctx) throw new Error('Canvas 2D unavailable');
  canvas.tabIndex=0;
  canvas.setAttribute('aria-label','Drehbarer Weihnachtsbaum. Pfeiltasten ändern die Blickrichtung.');
  view.append(canvas);

  const camera=new PerspectiveCamera(36,1,.025,22);
  const target=new Vector3(0,treeHeight*.5,0);
  const orbit=new Spherical();
  const sprites=colors.map(sprite);
  const needles=boughs().map(branchCorners);
  const balls=ornaments().map(({x,y,z,size,tint})=>({position:new Vector3(x,y,z),size,tint}));
  const projected=new Vector3();
  const pointers=new Map();
  let width=1,height=1,dpr=1,pending=false;

  function project(vector) {
    projected.copy(vector).project(camera);
    return {x:(1+projected.x)*width/2,y:(1-projected.y)*height/2,z:projected.z};
  }
  function draw() {
    pending=false;
    camera.position.setFromSpherical(orbit).add(target);
    camera.lookAt(target);
    camera.updateMatrixWorld();
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.clearRect(0,0,width,height);
    const floor=project(new Vector3(0,0,0));
    const stem=project(new Vector3(0,1.98,0));
    ctx.lineWidth=Math.max(2,width*.019);
    ctx.lineCap='round';
    ctx.strokeStyle='#503727';
    ctx.beginPath();
    ctx.moveTo(floor.x,floor.y);
    ctx.lineTo(stem.x,stem.y);
    ctx.stroke();
    ctx.fillStyle='#72503a';
    ctx.beginPath();
    ctx.ellipse(floor.x,floor.y,width*.046,Math.max(3,width*.014),0,0,Math.PI*2);
    ctx.fill();

    const layers=needles.map(corners=>{
      const [a,b,c]=corners.map(project);
      return {a,b,c,depth:(a.z+b.z)*.5};
    });
    const focuses=2*orbit.radius*Math.tan(Math.PI/10);
    for(const ball of balls){
      const point=project(ball.position);
      const distance=ball.position.distanceTo(camera.position);
      const diameter=2*ball.size*height/focuses*orbit.radius/distance;
      layers.push({point,diameter,tint:ball.tint,depth:point.z});
    }
    layers.sort((a,b)=>b.depth-a.depth);
    for(const layer of layers){
      if(layer.point){
        const {point,diameter,tint}=layer;
        const size=diameter*1.34;
        ctx.drawImage(sprites[tint],point.x-size/2,point.y-size*.54,size,size);
      } else {
        const {a,b,c}=layer;
        ctx.setTransform((b.x-a.x)*dpr,(b.y-a.y)*dpr,(c.x-a.x)*dpr,(c.y-a.y)*dpr,a.x*dpr,a.y*dpr);
        ctx.drawImage(texture,0,0,1,1);
        ctx.setTransform(dpr,0,0,dpr,0,0);
      }
    }
  }
  function refresh() {
    if(pending)return;
    pending=true;
    requestAnimationFrame(draw);
  }
  function measure() {
    width=Math.max(1,view.clientWidth);
    height=Math.max(1,view.clientHeight);
    dpr=Math.min(window.devicePixelRatio || 1,1.5);
    canvas.width=Math.round(width*dpr);
    canvas.height=Math.round(height*dpr);
    camera.aspect=width/height;
    camera.updateProjectionMatrix();
  }
  function front() {
    orbit.theta=.21;
    orbit.phi=Math.PI/2;
    orbit.radius=Math.max(3.47,1.35/(2*Math.tan(Math.PI/10)*Math.max(.2,camera.aspect))+.48);
    refresh();
  }
  function rotate(dx,dy) {
    orbit.theta-=dx*.009;
    orbit.phi=Math.max(.045,Math.min(Math.PI-.045,orbit.phi+dy*.009));
    refresh();
  }
  function zoom(multiplier) {
    orbit.radius=Math.max(1.45,Math.min(8,orbit.radius*multiplier));
    refresh();
  }
  $('top').addEventListener('click',()=>{orbit.phi=.045;refresh();});
  $('bottom').addEventListener('click',()=>{orbit.phi=Math.PI-.045;refresh();});
  $('front').addEventListener('click',front);
  canvas.addEventListener('pointerdown',event=>{
    if(event.button!==0) return;
    pointers.set(event.pointerId,{x:event.clientX,y:event.clientY});
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove',event=>{
    const previous=pointers.get(event.pointerId);
    if(!previous) return;
    const point={x:event.clientX,y:event.clientY};
    if(pointers.size===2){
      const other=[...pointers.entries()].find(([id])=>id!==event.pointerId)[1];
      const old=Math.hypot(previous.x-other.x,previous.y-other.y);
      const next=Math.hypot(point.x-other.x,point.y-other.y);
      if(old>3&&next>3)zoom(old/next);
    } else if(pointers.size===1){
      rotate(point.x-previous.x,point.y-previous.y);
    }
    pointers.set(event.pointerId,point);
  });
  for(const name of ['pointerup','pointercancel','lostpointercapture']){
    canvas.addEventListener(name,event=>pointers.delete(event.pointerId));
  }
  canvas.addEventListener('wheel',event=>{
    event.preventDefault();
    zoom(Math.exp(event.deltaY*.001));
  },{passive:false});
  canvas.addEventListener('keydown',event=>{
    const moves={ArrowLeft:[-18,0],ArrowRight:[18,0],ArrowUp:[0,-18],ArrowDown:[0,18]};
    if(!Object.hasOwn(moves,event.key))return;
    event.preventDefault();
    rotate(...moves[event.key]);
  });
  measure();
  front();
  new ResizeObserver(()=>{measure();refresh();}).observe(view);
  window.addEventListener('pageshow',event=>{if(event.persisted)front();});
  $('view-controls').hidden=false;
  $('load-status').hidden=true;
}
