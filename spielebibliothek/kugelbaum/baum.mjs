import * as THREE from 'three';
import {OrbitControls} from './vendor/OrbitControls.js';
import {RoomEnvironment} from './vendor/RoomEnvironment.js';
import {boughs,ornaments,treeHeight} from './baumdaten.mjs';

const $=id=>document.getElementById(id);
const view=$('view');
const status=$('load-status');
const branches=boughs();
const balls=ornaments();
const displayHeight=4;
const scale=displayHeight/treeHeight;

async function build() {
  const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1,1.65));
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.13;
  renderer.domElement.tabIndex=0;
  renderer.domElement.hidden=true;
  renderer.domElement.setAttribute('aria-label','Drehbarer Weihnachtsbaum. Pfeiltasten ändern die Blickrichtung.');
  view.append(renderer.domElement);
  const scene=new THREE.Scene();
  const tree=new THREE.Group();
  tree.scale.setScalar(scale);
  scene.add(tree);
  scene.add(new THREE.HemisphereLight('#e5edff','#58667a',2.15));
  const key=new THREE.DirectionalLight('#ffe2b1',1.8);
  key.position.set(2.5,4.4,3);
  scene.add(key);
  const fill=new THREE.DirectionalLight('#cbd8ff',1.24);
  fill.position.set(-2.2,2,-3);
  scene.add(fill);
  const generator=new THREE.PMREMGenerator(renderer);
  const room=new RoomEnvironment();
  const environment=generator.fromScene(room,.06);
  scene.environment=environment.texture;
  scene.environmentIntensity=1.45;
  room.dispose();
  generator.dispose();

  const camera=new THREE.PerspectiveCamera(36,1,.025*scale,22*scale);
  const target=new THREE.Vector3(0,displayHeight*.50,0);
  const side=new THREE.Vector3(.21,0,1).normalize();
  function positionFromSide() {
    camera.position.copy(target).addScaledVector(side,frameDistance());
    camera.lookAt(target);
  }
  positionFromSide();
  const controls=new OrbitControls(camera,renderer.domElement);
  controls.enablePan=false;
  controls.minDistance=1.45*scale;
  controls.maxDistance=8*scale;
  controls.minPolarAngle=.045;
  controls.maxPolarAngle=Math.PI-.045;
  controls.rotateSpeed=.64;
  controls.zoomSpeed=.8;
  controls.target.copy(target);
  controls.update();

  const foliage=await new THREE.TextureLoader().loadAsync('tannenzweig.webp');
  foliage.colorSpace=THREE.SRGBColorSpace;
  foliage.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
  const branchGeometry=new THREE.PlaneGeometry(1,1,7,4);
  branchGeometry.rotateX(-Math.PI/2);
  branchGeometry.translate(.47,0,0);
  const blade=branchGeometry.getAttribute('position');
  for(let i=0;i<blade.count;i++){
    const x=blade.getX(i),z=blade.getZ(i);
    blade.setY(i,.09*Math.sin(x*Math.PI)-.08*z*z);
  }
  branchGeometry.computeVertexNormals();
  const branchMaterial=new THREE.MeshStandardMaterial({
    map:foliage,alphaTest:.42,alphaToCoverage:true,
    side:THREE.DoubleSide,roughness:.93,metalness:0
  });
  const cards=new THREE.InstancedMesh(branchGeometry,branchMaterial,branches.length);
  const dummy=new THREE.Object3D();
  const xAxis=new THREE.Vector3(1,0,0);
  const vec=new THREE.Vector3();
  const greens=['#fcffed','#e0eac9','#bfc9ad','#e3eedb','#c4d5b9'];
  branches.forEach(({angle,y,length,width,base,rise,roll},index)=>{
    const x=Math.cos(angle),z=Math.sin(angle);
    dummy.position.set(x*base,y,z*base);
    vec.set(x,rise,z).normalize();
    dummy.quaternion.setFromUnitVectors(xAxis,vec);
    dummy.rotateX(roll);
    dummy.scale.set(length,1,width);
    dummy.updateMatrix();
    cards.setMatrixAt(index,dummy.matrix);
    cards.setColorAt(index,new THREE.Color(greens[index%greens.length]));
  });
  tree.add(cards);

  const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.013,.052,1.95,12),
    new THREE.MeshStandardMaterial({color:'#695044',roughness:1}));
  trunk.position.y=1.02;
  tree.add(trunk);
  const stand=new THREE.Group();
  const metal=new THREE.MeshStandardMaterial({color:'#6e4b2f',metalness:.65,roughness:.34});
  const foot=new THREE.Mesh(new THREE.CylinderGeometry(.205,.235,.05,44),metal);
  foot.position.y=.025;
  stand.add(foot);
  const socket=new THREE.Mesh(new THREE.CylinderGeometry(.082,.104,.11,24),metal);
  socket.position.y=.095;
  stand.add(socket);
  tree.add(stand);

  const glass=new THREE.MeshPhysicalMaterial({
    roughness:.23,metalness:.66,clearcoat:1,clearcoatRoughness:.16,envMapIntensity:1.55
  });
  const palette=['#ba2339','#da334e','#cc972e','#ffe3a2','#bd311f','#f3c35f'];
  const baubles=new THREE.InstancedMesh(new THREE.SphereGeometry(1,16,12),glass,balls.length);
  const caps=new THREE.InstancedMesh(new THREE.CylinderGeometry(1,1,1,7),
    new THREE.MeshStandardMaterial({color:'#e4bb69',metalness:.7,roughness:.31}),balls.length);
  balls.forEach(({x,y,z,size,tint},index)=>{
    dummy.position.set(x,y,z);
    dummy.quaternion.identity();
    dummy.scale.setScalar(size);
    dummy.updateMatrix();
    baubles.setMatrixAt(index,dummy.matrix);
    baubles.setColorAt(index,new THREE.Color(palette[tint]));
    dummy.position.y+=size;
    dummy.scale.set(size*.30,size*.24,size*.30);
    dummy.updateMatrix();
    caps.setMatrixAt(index,dummy.matrix);
  });
  tree.add(baubles,caps);

  const apex=new THREE.Mesh(new THREE.ConeGeometry(.035,.21,10),
    new THREE.MeshStandardMaterial({map:foliage,alphaTest:.38,color:'#5a7853',roughness:.94}));
  apex.position.y=treeHeight-.105;
  tree.add(apex);

  const shadowCanvas=document.createElement('canvas');
  shadowCanvas.width=shadowCanvas.height=128;
  const shadowCtx=shadowCanvas.getContext('2d');
  const shade=shadowCtx.createRadialGradient(64,64,3,64,64,64);
  shade.addColorStop(0,'rgba(9,13,9,.58)');
  shade.addColorStop(.4,'rgba(9,13,9,.27)');
  shade.addColorStop(1,'rgba(9,13,9,0)');
  shadowCtx.fillStyle=shade;
  shadowCtx.fillRect(0,0,128,128);
  const shadow=new THREE.Mesh(new THREE.PlaneGeometry(2.25,2.25),
    new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(shadowCanvas),transparent:true,depthWrite:false}));
  shadow.rotation.x=-Math.PI/2;
  tree.add(shadow);

  function render() { renderer.render(scene,camera); }
  function frameDistance() {
    const aspect=view.clientWidth/Math.max(1,view.clientHeight);
    const half=Math.tan(THREE.MathUtils.degToRad(camera.fov*.5));
    return scale*Math.max(3.47,1.35/(2*half*Math.max(.2,aspect))+.48);
  }
  function front() {
    controls.target.copy(target);
    positionFromSide();
    controls.update();
    render();
  }
  function angleView(sign) {
    camera.position.set(.13*scale,target.y+sign*3.5*scale,.18*scale);
    controls.update();
    render();
  }
  function sizeRenderer() {
    const width=Math.max(1,view.clientWidth),height=Math.max(1,view.clientHeight);
    camera.aspect=width/height;
    camera.updateProjectionMatrix();
    renderer.setSize(width,height,false);
  }
  controls.addEventListener('change',render);
  $('top').addEventListener('click',()=>angleView(1));
  $('bottom').addEventListener('click',()=>angleView(-1));
  $('front').addEventListener('click',front);
  renderer.domElement.addEventListener('keydown',event=>{
    if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    const spherical=new THREE.Spherical().setFromVector3(camera.position.clone().sub(target));
    if(event.key==='ArrowLeft')spherical.theta-=.16;
    if(event.key==='ArrowRight')spherical.theta+=.16;
    if(event.key==='ArrowUp')spherical.phi=Math.max(controls.minPolarAngle,spherical.phi-.16);
    if(event.key==='ArrowDown')spherical.phi=Math.min(controls.maxPolarAngle,spherical.phi+.16);
    camera.position.setFromSpherical(spherical).add(target);
    controls.update();
    render();
  });
  sizeRenderer();
  front();
  renderer.domElement.hidden=false;
  new ResizeObserver(()=>{sizeRenderer();render();}).observe(view);
  window.addEventListener('pageshow',event=>{if(event.persisted)front();});
  $('view-controls').hidden=false;
  status.hidden=true;
}

build().catch(async()=>{
  view.querySelector('canvas')?.remove();
  try {
    const {showCanvasTree}=await import('./baum-canvas.mjs?v=2');
    await showCanvasTree(view);
  } catch {
    status.textContent='Der drehbare Baum konnte nicht geladen werden. Lade die Seite einmal neu.';
  }
});
