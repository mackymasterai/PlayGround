import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

const $ = (id) => document.getElementById(id);
const viewport = $('viewport');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x70c6d4);
scene.fog = new THREE.FogExp2(0x6db9c8, 0.0019);
const camera = new THREE.PerspectiveCamera(57, innerWidth / innerHeight, 0.1, 260);
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.7));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.04;
viewport.appendChild(renderer.domElement);

const hemi = new THREE.HemisphereLight(0xd9fbff, 0x345360, 2.05); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffe7bd, 3.1); sun.position.set(-25, 38, -15); sun.castShadow = true; sun.shadow.mapSize.set(1024,1024); scene.add(sun);
const fill = new THREE.DirectionalLight(0x43c2d8, 1.1); fill.position.set(20, 8, 28); scene.add(fill);
const mats = {};
const mat = (color, roughness=0.75, extra={}) => new THREE.MeshStandardMaterial({color,roughness,...extra});
mats.rock = [mat(0x675f4f),mat(0x77715c),mat(0x514f45),mat(0x898069)];
mats.sand = mat(0xcbbd94,1); mats.seaweed = [mat(0x315f4d),mat(0x477355),mat(0x62805a)];
mats.diverSuit=mat(0x243c43,.52); mats.orange=mat(0xe9864e,.58); mats.mask=mat(0x152e39,.32,{metalness:.12});
mats.glass=mat(0x71cbd1,.18,{transparent:true,opacity:.42,metalness:.25}); mats.rubber=mat(0x172a31,.55); mats.boat=mat(0xe8e6d8,.62); mats.boatAccent=mat(0xe87d47,.5);
mats.rig=mat(0x625a4f,.8); mats.reefCoral=mat(0xd5795c,.85); mats.dark=mat(0x263f42,.6);
const mesh = (geo, material, parent=scene, x=0,y=0,z=0) => { const m=new THREE.Mesh(geo,material); m.position.set(x,y,z); m.castShadow=true; m.receiveShadow=true; parent.add(m); return m; };
const group = (parent=scene,x=0,y=0,z=0) => {const g=new THREE.Group();g.position.set(x,y,z);parent.add(g);return g;};
const box = (w,h,d,material,parent,x=0,y=0,z=0) => mesh(new THREE.BoxGeometry(w,h,d),material,parent,x,y,z);
const sphere = (x,y,z,sx,sy,sz,material,parent=scene) => {const m=mesh(new THREE.SphereGeometry(1,16,12),material,parent,x,y,z);m.scale.set(sx,sy,sz);return m;};

// Broad island silhouettes and sky, with a real, distance-driven swell surface.
const sky = new THREE.Mesh(new THREE.SphereGeometry(220,32,20), new THREE.MeshBasicMaterial({color:0x84d3dc,side:THREE.BackSide})); sky.position.y=5; scene.add(sky);
const waterGeo = new THREE.PlaneGeometry(320,320,72,72);
waterGeo.rotateX(-Math.PI/2);
const waterMat = new THREE.Mesh(waterGeo,new THREE.MeshStandardMaterial({color:0x168ba2,transparent:true,opacity:.66,roughness:.24,metalness:.1,side:THREE.DoubleSide}));
waterMat.position.y=0;scene.add(waterMat);
const waterBase=waterGeo.attributes.position.array.slice();
const swellDirection=new THREE.Vector2(.82,.57).normalize();
function offshoreWaveHeight(x,z,time){
 const offshore=THREE.MathUtils.smoothstep(Math.hypot(x,z),17,78);
 const amp=.035+offshore*.48;
 const along=x*swellDirection.x+z*swellDirection.y;
 const cross=-x*swellDirection.y+z*swellDirection.x;
 return amp*(Math.sin(along*.105+time*1.05)+.34*Math.sin(along*.19-cross*.07-time*.72)+.2*Math.sin(cross*.16+time*.58));
}
function updateOcean(time){
 const p=waterGeo.attributes.position;
 for(let i=0;i<p.count;i++){const x=waterBase[i*3],z=waterBase[i*3+2];p.array[i*3+1]=offshoreWaveHeight(x,z,time);}
 p.needsUpdate=true;waterGeo.computeVertexNormals();
 // Surface objects follow the local swell rather than bobbing independently.
 boat.position.y=.15+offshoreWaveHeight(boat.position.x,boat.position.z,time);
}
const sand = mesh(new THREE.PlaneGeometry(155,155,1,1),mats.sand,scene,0,-20,0);sand.rotation.x=-Math.PI/2;
function island(x,z,sx,sy,sz,color=0x526b57){const g=group(scene,x,0,z);const base=mesh(new THREE.ConeGeometry(sx,sy,7),mat(color,1),g,0,sy*.38,0);base.rotation.z=.08; sphere(0,sy*.6,0,sx*.5,sy*.16,sz*.5,mat(0x526d50),g); return g;}
island(-60,-95,28,33,25,0x566e59);island(-100,-70,15,21,18,0x63765b);island(78,-115,35,44,30,0x4b6956);island(110,-85,19,26,18,0x607557);
// Far offshore platform: leg lattice, deck, flare tower and cranes.
const rig=group(scene,37,0,-62);
for(const x of [-5,5])for(const z of [-4,4]){const leg=box(.72,17,.72,mats.rig,rig,x,-8.4,z);leg.rotation.z=(x<0?-.07:.07);}
for(let y of [-15,-9,-3]){box(11,.28,9,mats.rig,rig,0,y,0);}
box(15,1.4,12,mat(0x665c4f),rig,0,-1.6,0);box(11,1.6,8,mat(0x9b8d72),rig,0,-.2,0);box(2,5,2,mat(0xd8c6a0),rig,-2.4,3,0);box(5,.35,.35,mats.rig,rig,-2.4,5.4,0);
for(let i=0;i<4;i++){const pipe=mesh(new THREE.CylinderGeometry(.12,.12,11,8),mat(0x91794f),rig,5+i*.4,-6,0);pipe.rotation.z=.12;}
box(1,13,1,mats.rig,rig,3,6,-2);box(5,.3,.3,mats.rig,rig,4,12,-2);box(.3,4,.3,mats.rig,rig,6,10,-2);
// reef shelves, boulders, caves and scattered rock.
const rand=(a,b)=>a+Math.random()*(b-a);
for(let i=0;i<42;i++){
 const a=Math.random()*Math.PI*2,r=rand(7,34),x=Math.cos(a)*r,z=Math.sin(a)*r;
 const rock=mesh(new THREE.DodecahedronGeometry(rand(1.2,3.5),1),mats.rock[i%4],scene,x,rand(-19,-17),z);
 rock.scale.set(rand(.8,1.5),rand(.5,1.2),rand(.8,1.5));rock.rotation.set(rand(0,1),rand(0,3),rand(0,1));
}
// Ledges form a dark swim-through cave with a clear opening.
const cave=group(scene,-12,-13,-15);
const caveMat=mat(0x5e5849,1);const caveRock=mesh(new THREE.DodecahedronGeometry(7,1),caveMat,cave,0,0,0);caveRock.scale.set(1.35,.75,1.1);
const caveShade=mesh(new THREE.CircleGeometry(3.7,20),mat(0x192f36,1),cave,0,-.5,5.9);caveShade.rotation.y=Math.PI;
// Sea grass and fan corals, light beams / suspended motes.
const weedGeo=new THREE.CatmullRomCurve3([new THREE.Vector3(0,0,0),new THREE.Vector3(.3,1,0),new THREE.Vector3(-.25,2.4,.1),new THREE.Vector3(.15,3.5,0)]);
for(let i=0;i<100;i++){
 const x=rand(-42,42),z=rand(-43,42);if(Math.hypot(x,z)<7|| (x>28&&z<-50))continue;
 const root=group(scene,x,-19.6,z);
 const count=2+Math.floor(Math.random()*4);
 for(let j=0;j<count;j++){const curve=weedGeo.clone();curve.points=curve.points.map(p=>p.clone().multiplyScalar(rand(.6,1.3)));const blade=mesh(new THREE.TubeGeometry(curve,7,.065,4,false),mats.seaweed[j%3],root,rand(-.5,.5),0,rand(-.4,.4));blade.castShadow=false;}
 if(i%8===0){const fan=mesh(new THREE.ConeGeometry(.4,1.8,6),mats.reefCoral,root,0,.8,0);fan.rotation.z=.4;}
}
// Inflatable tender, moored just off the reef edge.
const boat=group(scene,0,.15,4);
const hull=mesh(new THREE.CapsuleGeometry(1.22,.5,6,16),mats.boat,boat,0,.1,0);hull.rotation.z=Math.PI/2;hull.scale.set(1,1,.72);
for(const side of [-1,1]){const tube=mesh(new THREE.CapsuleGeometry(.27,3.4,5,12),mats.boatAccent,boat,side*1.15,.43,0);tube.rotation.z=Math.PI/2;tube.scale.set(.82,1,.8);}
box(1.7,.16,1.1,mats.dark,boat,0,.56,-.55);box(.45,.55,.45,mats.boatAccent,boat,0,.48,.8);
const motor=box(.48,.9,.48,mat(0x35464b),boat,0,-.2,2);motor.rotation.x=.1;
const oarMat=mat(0x725d45);for(const side of [-1,1]){const oar=box(.08,.06,2.5,oarMat,boat,side*1.4,.7,-.2);oar.rotation.y=side*.65;}
// Realistic articulated freediver: broad shoulders, tapered torso, long limbs, and detailed face gear.
const diver=group(scene,0,-.35,4);
const suitDetail=mat(0x38545a,.62),seam=mat(0x8d9d98,.72),skin=mat(0xb97f61,.58,{roughness:.68}),finRubber=mat(0xe9864e,.46);
const pelvis=mesh(new THREE.CapsuleGeometry(.29,.34,8,16),mats.diverSuit,diver,0,-.18,.27);pelvis.rotation.x=Math.PI/2;pelvis.scale.set(1.12,.82,1);
const chest=mesh(new THREE.SphereGeometry(.46,20,14),mats.diverSuit,diver,0,.06,-.12);chest.scale.set(1.15,.68,.78);
const waist=mesh(new THREE.CylinderGeometry(.27,.34,.35,16),suitDetail,diver,0,-.12,.03);waist.scale.set(1,1,.8);
sphere(0,-.01,.42,.31,.22,.23,mats.rubber,diver);sphere(0,.16,-.4,.3,.3,.28,mats.orange,diver);
box(.018,.62,.018,seam,diver,0,-.04,-.36);box(.56,.045,.13,seam,diver,0,.18,-.38);box(.38,.025,.16,suitDetail,diver,0,-.29,.16);
for(const side of [-1,1]){box(.08,.45,.025,seam,diver,side*.2,.03,-.43);const shoulderPad=sphere(side*.38,.16,-.28,.22,.18,.22,suitDetail,diver);shoulderPad.rotation.z=side*.15;}
const neck=mesh(new THREE.CylinderGeometry(.09,.11,.16,12),skin,diver,0,.39,-.56);neck.rotation.x=.08;
const head=sphere(0,.62,-.72,.19,.24,.205,skin,diver);head.rotation.x=.08;
sphere(-.19,.61,-.71,.035,.055,.055,skin,diver);sphere(.19,.61,-.71,.035,.055,.055,skin,diver);
const nose=mesh(new THREE.ConeGeometry(.028,.06,8),skin,diver,0,.61,-.91);nose.rotation.x=-Math.PI/2;
const lips=mesh(new THREE.CapsuleGeometry(.025,.09,4,8),mat(0x915e52,.55),diver,0,.49,-.84);lips.rotation.z=Math.PI/2;lips.scale.set(.65,.65,1);
const mask=sphere(0,.64,-.94,.235,.155,.095,mats.rubber,diver);mask.rotation.x=.06;
const glass=sphere(0,.65,-1.035,.192,.098,.028,mats.glass,diver);
box(.022,.22,.035,mats.rubber,diver,-.224,.63,-.91);box(.022,.22,.035,mats.rubber,diver,.224,.63,-.91);
box(.17,.025,.028,mat(0x17333a,.35,{metalness:.15}),diver,0,.64,-1.07);
const regulator=mesh(new THREE.CylinderGeometry(.055,.055,.12,12),mat(0x293b3d,.35,{metalness:.3}),diver,0,.49,-1.02);regulator.rotation.x=Math.PI/2;
box(.08,.035,.12,mats.rubber,diver,0,.47,-.91);
const tank=mesh(new THREE.CapsuleGeometry(.16,.68,8,16),mat(0xaebdb5,.38,{metalness:.35}),diver,-.38,.02,.38);tank.rotation.x=Math.PI/2;
for(const z of [.14,.64]){const band=mesh(new THREE.CylinderGeometry(.168,.168,.045,16),mat(0x53615e,.48,{metalness:.45}),diver,-.38,.02,z);band.rotation.x=Math.PI/2;}
const valve=mesh(new THREE.CylinderGeometry(.065,.065,.18,10),mat(0xb59b63,.35,{metalness:.5}),diver,-.38,.02,-.05);valve.rotation.x=Math.PI/2;
const hose=mesh(new THREE.TorusGeometry(.22,.018,6,24,Math.PI),mats.rubber,diver,.28,.14,-.42);hose.rotation.set(Math.PI/2,0,.35);
const snorkel=mesh(new THREE.CylinderGeometry(.026,.026,.46,10),mats.orange,diver,.16,.86,-.82);snorkel.rotation.z=-.18;
const snorkelTop=mesh(new THREE.CylinderGeometry(.04,.026,.09,10),mats.orange,diver,.13,1.08,-.82);snorkelTop.rotation.z=-.18;
const arms=[],legs=[],fins=[];
const finShape=new THREE.Shape();finShape.moveTo(-.13,0);finShape.lineTo(.13,0);finShape.lineTo(.25,.92);finShape.lineTo(.15,1.34);finShape.lineTo(-.15,1.34);finShape.lineTo(-.25,.92);finShape.closePath();
for(const side of [-1,1]){
 const upper=mesh(new THREE.CapsuleGeometry(.105,.38,7,10),mats.diverSuit,diver,side*.48,-.02,-.48);upper.rotation.x=Math.PI/2;upper.rotation.z=side*.38;
 sphere(side*.38,.12,-.28,.19,.19,.21,suitDetail,diver);sphere(side*.54,-.03,-.7,.115,.115,.115,suitDetail,diver);
 const fore=mesh(new THREE.CapsuleGeometry(.082,.34,7,10),suitDetail,diver,side*.53,-.02,-.98);fore.rotation.x=Math.PI/2;fore.rotation.z=side*.12;
 sphere(side*.53,-.02,-1.23,.105,.09,.13,mats.rubber,diver);for(let n=-1;n<=1;n++)box(.018,.08,.035,mats.rubber,diver,side*.53+n*.032,-.02,-1.31);
 box(.22,.035,.12,mats.orange,diver,side*.48,-.01,-.67);arms.push({upper,fore,side});
 const thigh=mesh(new THREE.CapsuleGeometry(.145,.46,7,12),mats.diverSuit,diver,side*.19,-.14,.73);thigh.rotation.x=Math.PI/2;
 sphere(side*.19,-.13,.97,.14,.13,.15,suitDetail,diver);
 const calf=mesh(new THREE.CapsuleGeometry(.105,.44,7,10),suitDetail,diver,side*.19,-.13,1.38);calf.rotation.x=Math.PI/2;
 sphere(side*.19,-.13,1.64,.115,.105,.13,mats.rubber,diver);
 const fin=mesh(new THREE.ShapeGeometry(finShape),finRubber,diver,side*.19,-.16,1.68);fin.rotation.x=Math.PI/2;fin.scale.set(.95,1,.24);
 box(.31,.055,.2,mats.rubber,diver,side*.19,-.15,1.72);legs.push({thigh,calf,side});fins.push(fin);
}
const gun=group(diver,0,-.02,-1.38);box(.13,.13,1.38,mat(0x263b3c,.42,{metalness:.25}),gun,0,0,-.28);box(.28,.12,.22,mat(0xb78d50,.42,{metalness:.25}),gun,0,-.03,.03);const muzzle=mesh(new THREE.CylinderGeometry(.075,.075,.16,10),mats.rubber,gun,0,0,-.88);muzzle.rotation.x=Math.PI/2;const spearLine=mesh(new THREE.CylinderGeometry(.012,.012,1.12,5),mat(0xc7e3d5),gun,0,0,-.9);spearLine.rotation.x=Math.PI/2;

const species=[
 {name:'YELLOWTAIL',color:0xb9a958,belly:0xd7c99b,scale:.73,speed:1.25,value:36,depth:8,weight:1.2},
 {name:'REEF BREAM',color:0x667b68,belly:0xc5b991,scale:.9,speed:.85,value:58,depth:12,weight:2.1},
 {name:'BLUE RUNNER',color:0x4b9da6,belly:0xb9d1c3,scale:.56,speed:1.9,value:29,depth:5,weight:.8}
];
function makeFish(type,x,y,z){
 const def=species[type],g=group(scene,x,y,z);g.userData={type,phase:Math.random()*8,dir:Math.random()*6.28,seed:Math.random()*100,speed:def.speed,scared:0,hooked:false,caught:false};
 const body=sphere(0,0,0,def.scale*.8,def.scale*.37,def.scale*.34,mat(def.color,.34,{metalness:.12}),g);body.rotation.y=Math.PI/2;
 const belly=sphere(0,-def.scale*.12,0,def.scale*.65,def.scale*.2,def.scale*.24,mat(def.belly,.38),g);belly.rotation.y=Math.PI/2;
 const tail=mesh(new THREE.ConeGeometry(def.scale*.32,def.scale*.62,3),mat(def.color,.38),g,0,0,def.scale*.53);tail.rotation.x=-Math.PI/2;tail.rotation.z=Math.PI/2;
 const dorsal=mesh(new THREE.ConeGeometry(def.scale*.18,def.scale*.4,3),mat(def.color,.35),g,0,def.scale*.27,-.05);dorsal.rotation.z=Math.PI;
 for(const s of [-1,1])sphere(s*def.scale*.24,def.scale*.04,-def.scale*.27,.045,.045,.04,mat(0x101d21,.18),g);
 return g;
}
const fishes=[];
const tether=new THREE.Line(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({color:0xd5f1d9,transparent:true,opacity:.8}));tether.visible=false;scene.add(tether);
for(let i=0;i<13;i++){
 const type=i<5?0:i<9?1:2,a=Math.random()*Math.PI*2,r=rand(9,34);
 fishes.push(makeFish(type,Math.cos(a)*r, -species[type].depth+rand(-2,2),Math.sin(a)*r));
}
// Bubbles are lightweight points that drift upward from the diver.
const bubbleMat=new THREE.MeshBasicMaterial({color:0xb8f7ed,transparent:true,opacity:.52});const bubbles=[];
for(let i=0;i<26;i++){const b=mesh(new THREE.SphereGeometry(rand(.025,.065),6,5),bubbleMat,scene,rand(-4,4),rand(-18,0),rand(-5,5));b.userData={speed:rand(.35,1.1),phase:Math.random()*9};bubbles.push(b);b.visible=false;}
const state={started:false,diving:false,aiming:false,hook:null,breath:100,money:240,bag:[],yaw:0,pitch:-.08,moveX:0,moveY:0,keys:{},time:0,heading:0,toastTimer:null,slow:0,boatDrive:false};
const upgrades=[
 {id:'spear',icon:'⌁',name:'CARBON SPEARGUN',desc:'A cleaner shot · longer line',price:180},
 {id:'fins',icon:'↝',name:'CURRENT FIN',desc:'Swim farther on every breath',price:140},
 {id:'suit',icon:'◈',name:'THERMAL WETSUIT',desc:'Warm water, longer dives',price:220},
 {id:'boat',icon:'⌂',name:'BLUEFIN TENDER',desc:'A little more room on deck',price:320}
];const owned=new Set();
function notify(text){const el=$('toast');el.textContent=text;el.classList.add('show');clearTimeout(state.toastTimer);state.toastTimer=setTimeout(()=>el.classList.remove('show'),2400);}
function setWater(){ $('water-overlay').classList.toggle('submerged',state.diving);$('controls').classList.toggle('diving',state.diving);$('zone-label').textContent=`${state.diving?'UNDERWATER':'SURFACE'} · ${Math.max(0,Math.round(-diver.position.y))} M`;$('status-label').textContent=state.diving?'FREEDIVE · REEF EDGE':'INFLATABLE · READY'; }
function updateHud(){
 $('breath-number').innerHTML=`${Math.max(0,Math.ceil(state.breath))}<span>%</span>`;$('breath-fill').style.width=`${state.breath}%`;
 $('breath-fill').style.background=state.breath<25?'linear-gradient(90deg,#f18e6e,#f4ba80)':'linear-gradient(90deg,#9fe6c8,#d7edb4)';
 $('breath-note').textContent=state.breath<25?'LOW · FIND THE SURFACE':state.diving?'STEADY · BREATHE EASY':'CALM · READY TO DIVE';
 $('depth-number').textContent=String(Math.max(0,Math.round(-diver.position.y))).padStart(2,'0');
 $('money').textContent=`₡ ${state.money}`;$('shop-money').textContent=`₡ ${state.money}`;
 $('bag-count').innerHTML=`${state.bag.length?`${state.bag.length} FISH`:'EMPTY'} <span>${state.bag.length} / 5</span>`;
 $('heading').textContent=`${['N','NE','E','SE','S','SW','W','NW'][Math.round(((state.yaw%(Math.PI*2)+Math.PI*2)%(Math.PI*2))/(Math.PI/4))%8]} ${String(Math.round(((state.yaw*180/Math.PI+360)%360))).padStart(3,'0')}°`;
}
function updateShop(){
 $('shop-items').innerHTML=upgrades.map(item=>`<div class="shop-item"><div class="shop-glyph">${item.icon}</div><div><b>${item.name}${owned.has(item.id)?' · OWNED':''}</b><small>${item.desc}</small></div><button data-buy="${item.id}" ${owned.has(item.id)||state.money<item.price?'disabled':''}>${owned.has(item.id)?'READY':`₡ ${item.price}`}</button></div>`).join('');
 document.querySelectorAll('[data-buy]').forEach(b=>b.onclick=()=>{const item=upgrades.find(a=>a.id===b.dataset.buy);if(!item||owned.has(item.id)||state.money<item.price)return;state.money-=item.price;owned.add(item.id);if(item.id==='suit')state.suitBonus=1.35;if(item.id==='fins')state.finBonus=1.3;notify(`${item.name} added to your kit.`);updateHud();updateShop();});
}
function openModal(id){$(id).classList.remove('hidden');}
function closeModal(id){$(id).classList.add('hidden');}
function dive(){if(!state.started||state.diving)return;state.diving=true;state.boatDrive=false;diver.position.set(boat.position.x,-.8,boat.position.z-2);state.breath=100;setWater();notify('Easy now. Descend with the reef.');}
function surface(){if(!state.diving)return;if(state.hook){state.hook=null;$('hook-card').classList.remove('visible');notify('Line released. Your catch got away.');}
 state.diving=false;state.aiming=false;diver.position.y=-.35;setWater();$('reticle').classList.remove('active');$('target-card').classList.remove('visible');notify('At the surface. Take a full breath.');}
function nearestFish(){let best=null,bd=Infinity;const forward=new THREE.Vector3(Math.sin(state.yaw),0,-Math.cos(state.yaw));for(const f of fishes){if(f.userData.caught||f.userData.hooked)continue;const delta=f.position.clone().sub(diver.position),dist=delta.length();if(dist>24)continue;const dir=delta.clone().normalize();const dot=dir.dot(forward);if(dot>.78&&dist<bd){best=f;bd=dist;}}return best?{fish:best,distance:bd}:null;}
function updateTarget(){const t=state.diving&&state.aiming?nearestFish():null;if(!t){$('target-card').classList.remove('visible');return;}const d=species[t.fish.userData.type];$('target-card').classList.add('visible');$('target-name').textContent=d.name;$('target-distance').textContent=`${t.distance.toFixed(1)} M · ${(d.weight*rand(.82,1.2)).toFixed(1)} KG`;$('target-value').textContent=`₡ ${d.value}`;}
function shoot(){if(!state.diving){notify('Dive before taking a shot.');return;}if(!state.aiming){toggleAim(true);notify('Aim first. Watch the fish, not the water.');return;}if(state.hook){notify('You already have a fish on the line.');return;}
 const t=nearestFish();if(!t){notify('No clean shot. Try a little closer.');return;}
 const f=t.fish;f.userData.hooked=true;state.hook={fish:f,tension:25,phase:0};$('hook-card').classList.add('visible');$('target-card').classList.remove('visible');$('tension-fill').style.width='25%';$('reticle').classList.remove('active');state.aiming=false;$('aim-btn').classList.remove('active');notify(`${species[f.userData.type].name} hooked! Ease the line in.`);
 // Spear flashes toward the fish and a tether follows the catch.
 spearLine.scale.y=Math.max(1,t.distance);spearLine.position.z=-.8-t.distance*.5;setTimeout(()=>{spearLine.scale.y=1;spearLine.position.z=-.9;},500);
}
function toggleAim(force){state.aiming=force??!state.aiming;$('aim-btn').classList.toggle('active',state.aiming);$('reticle').classList.toggle('active',state.aiming);if(state.aiming)notify('Slow your kick. Find a clean angle.');}
function reel(){if(!state.hook){notify('No line out.');return;}state.hook.tension=Math.max(8,state.hook.tension-13);state.hook.reel=true;$('tension-fill').style.width=`${state.hook.tension}%`;$('tension-label').textContent='REELING';$('tension-fill').style.background=state.hook.tension>75?'#ef9c78':'#a7e5c4';}
function landFish(){const f=state.hook?.fish;if(!f)return;const def=species[f.userData.type];if(state.bag.length>=5){state.hook=null;$('hook-card').classList.remove('visible');notify('Catch bag full. Sell at the boat before diving again.');return;}const value=Math.round(def.value*(.83+Math.random()*.34));state.bag.push({name:def.name,value,weight:(def.weight*(.8+Math.random()*.4)).toFixed(1)});f.userData.caught=true;scene.remove(f);state.hook=null;$('hook-card').classList.remove('visible');$('bag-count').innerHTML=`${state.bag.length} FISH <span>${state.bag.length} / 5</span>`;notify(`${def.name} landed · ₡ ${value} in the bag.`);}
function sellCatch(){if(!state.bag.length){notify('Your catch bag is empty.');return;}const total=state.bag.reduce((sum,f)=>sum+f.value,0);state.money+=total;const count=state.bag.length;state.bag=[];$('sell-copy').textContent=`${count} ${count===1?'fish':'fish'} weighed in. A fair price for a clean day on the water.`;$('sale-total').textContent=`+ ₡ ${total}`;closeModal('pause-modal');openModal('sell-modal');updateHud();}
function drawMap(){const c=$('minimap'),ctx=c.getContext('2d'),w=c.width,h=c.height;ctx.clearRect(0,0,w,h);ctx.fillStyle='rgba(33,119,139,.85)';ctx.fillRect(0,0,w,h);
 // gentle depth contours
 for(let r=24;r<140;r+=23){ctx.beginPath();ctx.ellipse(74,80,r*1.05,r*.63,0,0,Math.PI*2);ctx.strokeStyle='rgba(190,233,216,.14)';ctx.lineWidth=1;ctx.stroke();}
 ctx.fillStyle='rgba(174,154,112,.78)';ctx.beginPath();ctx.ellipse(75,81,25,18,-.3,0,Math.PI*2);ctx.fill();ctx.fillStyle='rgba(87,107,77,.8)';ctx.beginPath();ctx.ellipse(68,78,12,8,-.3,0,Math.PI*2);ctx.fill();
 ctx.fillStyle='#aaa590';ctx.fillRect(133,31,17,12);ctx.fillRect(139,20,4,12);ctx.fillStyle='#d88956';ctx.fillRect(133,29,17,2);
 const mx=x=>w/2+x*1.47,my=z=>h/2+z*1.1;ctx.fillStyle='#ecd798';ctx.beginPath();ctx.arc(mx(boat.position.x),my(boat.position.z),4,0,Math.PI*2);ctx.fill();
 if(state.diving){ctx.save();ctx.translate(mx(diver.position.x),my(diver.position.z));ctx.rotate(state.yaw);ctx.fillStyle='#b6efd0';ctx.beginPath();ctx.moveTo(0,-6);ctx.lineTo(4,4);ctx.lineTo(-4,4);ctx.closePath();ctx.fill();ctx.restore();}else{ctx.fillStyle='#b6efd0';ctx.beginPath();ctx.arc(mx(boat.position.x),my(boat.position.z),2,0,Math.PI*2);ctx.fill();}
 }
function moveInput(dt){
 let x=state.moveX,y=state.moveY;
 if(state.keys.KeyW||state.keys.ArrowUp)y-=1;if(state.keys.KeyS||state.keys.ArrowDown)y+=1;if(state.keys.KeyA||state.keys.ArrowLeft)x-=1;if(state.keys.KeyD||state.keys.ArrowRight)x+=1;
 const len=Math.hypot(x,y);if(len>1){x/=len;y/=len;}
 const forward=new THREE.Vector3(Math.sin(state.yaw),0,-Math.cos(state.yaw));const right=new THREE.Vector3(Math.cos(state.yaw),0,Math.sin(state.yaw));
 if(state.diving){const speed=(owned.has('fins')?4.25:3.25)*(state.aiming?.42:1);diver.position.addScaledVector(forward,-y*speed*dt);diver.position.addScaledVector(right,x*speed*dt);if(state.keys.Space)diver.position.y=Math.max(-25,diver.position.y-2.5*dt);if(state.keys.ShiftLeft||state.keys.ShiftRight)diver.position.y=Math.min(-.7,diver.position.y+2.2*dt);diver.position.x=THREE.MathUtils.clamp(diver.position.x,-57,57);diver.position.z=THREE.MathUtils.clamp(diver.position.z,-55,48);
   if(len>.24){diver.rotation.y=state.yaw;diver.rotation.z=Math.sin(state.time*6)*.035;}
 }else{
   // On the surface, the tender responds to the same stick; the diver stays aboard.
   const speed=3.3;boat.position.addScaledVector(forward,-y*speed*dt);boat.position.addScaledVector(right,x*speed*dt);boat.position.x=THREE.MathUtils.clamp(boat.position.x,-54,54);boat.position.z=THREE.MathUtils.clamp(boat.position.z,-48,42);boat.rotation.y=state.yaw;boat.rotation.z=x*.035;boat.position.y=.13+Math.sin(state.time*1.6)*.055;diver.position.set(boat.position.x,-.35,boat.position.z);
 }
}
function updateHook(dt){if(!state.hook)return;const h=state.hook,f=h.fish;h.phase+=dt;h.reel=false;h.tension+=dt*(f.userData.scared?13:8);const target=diver.position.clone().add(new THREE.Vector3(Math.sin(state.yaw)*-1, -.2,Math.cos(state.yaw)));
 f.position.lerp(target,h.tension<45?.055:.022);f.position.x+=Math.sin(h.phase*3)*.018;f.rotation.y=state.yaw+Math.PI+Math.sin(h.phase*2)*.12;
 const dist=f.position.distanceTo(diver.position);if(dist<2.2){landFish();return;}if(h.tension>100){f.userData.hooked=false;state.hook=null;$('hook-card').classList.remove('visible');notify('The line snapped. Give the fish a little room.');return;}
 $('tension-fill').style.width=`${Math.min(100,h.tension)}%`;$('tension-label').textContent=h.tension>75?'TOO TIGHT':h.tension>49?'FIGHTING':'STEADY';$('tension-fill').style.background=h.tension>75?'#ef9c78':h.tension>49?'#e4ce83':'#a7e5c4';if(h.tension>75){diver.position.addScaledVector(f.position.clone().sub(diver.position).normalize(),dt*.28);}
}
// Soft volumetric sun streaks and drifting surface rings establish the water column.
const shafts=[];for(let i=0;i<7;i++){const shaft=new THREE.Mesh(new THREE.CylinderGeometry(.25,3.4,24,12,1,true),new THREE.MeshBasicMaterial({color:0xb9f7ef,transparent:true,opacity:.045,side:THREE.DoubleSide,depthWrite:false}));shaft.position.set(-28+i*10,-11,-24-i*3);shaft.rotation.z=-.22;scene.add(shaft);shafts.push(shaft);}
const ripples=[];for(let i=0;i<6;i++){const ring=mesh(new THREE.TorusGeometry(.7,.018,4,36),new THREE.MeshBasicMaterial({color:0xc5f7ed,transparent:true,opacity:.35}),scene,rand(-18,18),.04,rand(-17,20));ring.rotation.x=Math.PI/2;ring.userData={phase:Math.random()*6};ripples.push(ring);}
const clock=new THREE.Clock();let lastToastHint=0;
function animate(){requestAnimationFrame(animate);const dt=Math.min(clock.getDelta(),.04);state.time+=dt;
 if(state.started){moveInput(dt);
  if(state.diving){state.breath=Math.max(0,state.breath-dt*(owned.has('suit')?.47:.64)*(state.aiming?.76:1));if(state.breath<=0){state.diving=false;state.aiming=false;diver.position.y=-.35;setWater();notify('You surfaced just in time. Watch your breath next dive.');}else if(state.breath<22&&Math.floor(state.time*1.6)%2===0&&state.time-lastToastHint>3){lastToastHint=state.time;}
  }else state.breath=Math.min(100,state.breath+dt*13);
  fishes.forEach(f=>{if(f.userData.caught||f.userData.hooked)return;const u=f.userData;u.phase+=dt;const dx=diver.position.x-f.position.x,dz=diver.position.z-f.position.z,dist=Math.hypot(dx,dz);if(state.diving&&dist<9&&Math.hypot(state.moveX,state.moveY)>.7){u.scared=1;}u.scared=Math.max(0,u.scared-dt*.22);if(u.scared){u.dir=Math.atan2(dx,dz);}
    const pace=u.speed*(u.scared?1.8:1);f.position.x+=Math.sin(u.dir)*pace*dt+Math.sin(u.phase*.8+u.seed)*.13*dt;f.position.z+=Math.cos(u.dir)*pace*dt+Math.cos(u.phase*.6+u.seed)*.12*dt;f.position.y+=Math.sin(u.phase*1.5+u.seed)*.18*dt;f.rotation.y=Math.atan2(Math.sin(u.dir),Math.cos(u.dir))+Math.PI/2;f.rotation.z=Math.sin(u.phase*5)*.045;
    if(Math.hypot(f.position.x,f.position.z)>42)u.dir+=Math.PI+Math.random()*.2;
  });
  updateHook(dt);updateTarget();
 }
 // Follow camera with damped movement; beneath the surface the look distance tightens.
 const forward=new THREE.Vector3(Math.sin(state.yaw),0,-Math.cos(state.yaw));const focus=state.diving?diver.position:boat.position;
 let desired;if(state.diving){desired=focus.clone().addScaledVector(forward,-(state.aiming?3.5:5.2));desired.y+=state.aiming?.15:.42;desired.y+=state.pitch*2.4;desired.x+=Math.cos(state.yaw)*(state.aiming?1.2:2.4);}
 else{desired=focus.clone().add(new THREE.Vector3(Math.sin(state.yaw)*-7,3.4,Math.cos(state.yaw)*7));}
 camera.position.lerp(desired,1-Math.exp(-dt*3.4));const look=focus.clone().addScaledVector(forward,3);look.y+=state.diving?.15:1.1;camera.lookAt(look);
 const depth=Math.max(0,-diver.position.y);if(state.diving){const deep=THREE.MathUtils.clamp(depth/24,0,1);scene.fog.color.setRGB(.04+deep*.015,.34-deep*.18,.48-deep*.16);scene.fog.density=.012+deep*.018;renderer.toneMappingExposure=1.06-deep*.28;}
 else{scene.fog.color.set(0x70b9c8);scene.fog.density=.0019;renderer.toneMappingExposure=1.04;}
 shafts.forEach((s,i)=>{s.material.opacity=state.diving?.03:0;s.position.x=-28+i*10+Math.sin(state.time*.18+i)*1.5;});ripples.forEach(r=>{r.userData.phase+=dt*.23;const k=.8+((r.userData.phase)%1)*1.4;r.scale.setScalar(k);r.material.opacity=.32*(1-(k-.8)/1.4);});
 bubbles.forEach(b=>{b.visible=state.diving;if(b.visible){b.position.y+=b.userData.speed*dt;if(b.position.y>0)b.position.y=-18;b.position.x=diver.position.x+Math.sin(state.time+b.userData.phase)*.5;b.position.z=diver.position.z+Math.cos(state.time*.7+b.userData.phase)*.5;}});
 updateOcean(state.time);
 const kick=state.diving&&Math.hypot(state.moveX,state.moveY)>.18?.16:0;
 legs.forEach(({thigh,calf},i)=>{const phase=state.time*5+i*Math.PI;thigh.rotation.x=Math.PI/2+Math.sin(phase)*kick;calf.rotation.x=Math.PI/2+Math.max(0,Math.sin(phase-.6))*kick*.8;fins[i].rotation.x=Math.PI/2+Math.sin(phase-.6)*kick*1.5;});
 arms.forEach(({upper,fore},i)=>{const stroke=state.diving&&Math.hypot(state.moveX,state.moveY)>.25?.09:0;upper.rotation.x=Math.PI/2+Math.sin(state.time*3+i*Math.PI)*stroke;fore.rotation.x=Math.PI/2-Math.sin(state.time*3+i*Math.PI)*stroke*.7;});
 if(state.started){updateHud();drawMap();}
 renderer.render(scene,camera);
}
animate();

function startGame(){state.started=true;closeModal('start-screen');dive();$('hint').style.opacity='1';setTimeout(()=>$('hint').style.opacity='0',5000);}
$('start-btn').addEventListener('click',startGame);
$('dive-btn').addEventListener('click',dive);$('surface-btn').addEventListener('click',surface);
$('aim-btn').addEventListener('click',()=>toggleAim());$('shoot-btn').addEventListener('click',shoot);
$('reel-btn').addEventListener('click',reel);
$('shop-open').addEventListener('click',()=>{updateShop();openModal('shop-modal');});$('shop-close').addEventListener('click',()=>closeModal('shop-modal'));
$('pause-btn').addEventListener('click',()=>openModal('pause-modal'));$('resume-btn').addEventListener('click',()=>closeModal('pause-modal'));
$('sell-btn').addEventListener('click',()=>{const close=diver.position.distanceTo(boat.position)<7;if(close)sellCatch();else notify('Return to your tender to sell the catch.');});
$('sell-close').addEventListener('click',()=>closeModal('sell-modal'));$('sell-done').addEventListener('click',()=>closeModal('sell-modal'));
$('sound-btn').addEventListener('click',()=>notify('The sea is quiet today.'));

const joystick=$('joystick'),knob=$('joystick-knob');let joyId=null;
function joyMove(e){if(joyId!==e.pointerId)return;const r=joystick.getBoundingClientRect(),dx=e.clientX-(r.left+r.width/2),dy=e.clientY-(r.top+r.height/2),lim=r.width*.35,mag=Math.hypot(dx,dy),scale=mag>lim?lim/mag:1;const px=dx*scale,py=dy*scale;knob.style.left=`calc(50% + ${px}px)`;knob.style.top=`calc(50% + ${py}px)`;state.moveX=px/lim;state.moveY=py/lim;}
joystick.addEventListener('pointerdown',e=>{e.preventDefault();joyId=e.pointerId;joystick.setPointerCapture(joyId);joyMove(e);});joystick.addEventListener('pointermove',joyMove);function joyEnd(e){if(joyId!==e.pointerId)return;joyId=null;state.moveX=0;state.moveY=0;knob.style.left='50%';knob.style.top='50%';}joystick.addEventListener('pointerup',joyEnd);joystick.addEventListener('pointercancel',joyEnd);
let lookPointer=null,lastX=0,lastY=0;
renderer.domElement.addEventListener('pointerdown',e=>{if(!state.started||e.clientX<innerWidth*.35||e.target.closest('button'))return;lookPointer=e.pointerId;lastX=e.clientX;lastY=e.clientY;renderer.domElement.setPointerCapture(lookPointer);});
renderer.domElement.addEventListener('pointermove',e=>{if(lookPointer!==e.pointerId)return;const dx=e.clientX-lastX,dy=e.clientY-lastY;lastX=e.clientX;lastY=e.clientY;state.yaw-=dx*.0045;state.pitch=THREE.MathUtils.clamp(state.pitch+dy*.003,-.4,.5);});
renderer.domElement.addEventListener('pointerup',e=>{if(lookPointer===e.pointerId)lookPointer=null;});renderer.domElement.addEventListener('pointercancel',()=>lookPointer=null);
window.addEventListener('keydown',e=>{state.keys[e.code]=true;if(e.code==='KeyE')state.diving?surface():dive();if(e.code==='KeyF')toggleAim();if(e.code==='Space'&&state.diving)e.preventDefault();if(e.code==='Escape'){if(!$('shop-modal').classList.contains('hidden'))closeModal('shop-modal');else openModal('pause-modal');}});
window.addEventListener('keyup',e=>state.keys[e.code]=false);
let resizeTimer;window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));renderer.setSize(innerWidth,innerHeight);},80);});
updateHud();setWater();
