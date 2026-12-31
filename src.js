import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const STEP=1/120, R=0.34, REST=0.38;

const smooth=THREE.MathUtils.smoothstep;
const roadX=z=>Math.sin(z*.045)*12+Math.sin(z*.019)*9;
function base(x,z){
  return (Math.sin(x*.028)*4.5+Math.cos(z*.031)*5.5-5.5+Math.sin((x+z)*.018)*3.5+Math.max(0,-z*.22))*smooth(Math.hypot(x,z),8,40);
}
function height(x,z){
  const off=smooth(Math.abs(x-roadX(z)),4,13);
  const rough=Math.sin(x*.11+z*.07)*1.2+Math.cos(x*.09-z*.13)+Math.max(0,Math.abs(x)-30)*.12;
  return THREE.MathUtils.lerp(base(roadX(z),z),base(x,z)+rough,off);
}
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
async function main(){
await RAPIER.init();
const scene=new THREE.Scene();
scene.background=new THREE.Color(0xa9c6d4);
scene.fog=new THREE.Fog(0xa9c6d4,50,230);
const camera=new THREE.PerspectiveCamera(70,innerWidth/innerHeight,.1,600);
const renderer=new THREE.WebGLRenderer({antialias:true});
renderer.setSize(innerWidth,innerHeight);
renderer.shadowMap.enabled=true;
document.body.appendChild(renderer.domElement);
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);});

const sun=new THREE.DirectionalLight(0xfff2d0,2.6);
sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);
Object.assign(sun.shadow.camera,{left:-40,right:40,top:40,bottom:-40,far:260});
scene.add(sun,sun.target,new THREE.HemisphereLight(0xbfe3ff,0x4a3f2f,1.1));

const geo=new THREE.PlaneGeometry(400,400,266,266);
geo.rotateX(-Math.PI/2);
const p=geo.attributes.position, col=new Float32Array(p.count*3);
for(let i=0;i<p.count;i++){
  const h=height(p.getX(i),p.getZ(i));p.setY(i,h);
  const x=p.getX(i),z=p.getZ(i),d=Math.abs(x-roadX(z));
  const c=new THREE.Color(0x2f4a22).lerp(new THREE.Color(0x56702f),rnd())
    .lerp(new THREE.Color(0x8a6642).multiplyScalar(.85+rnd()*.3),1-smooth(d,3,6));
  if(Math.abs(d-1.4)<.7)c.multiplyScalar(.78);
  c.toArray(col,i*3);
}
geo.setAttribute('color',new THREE.BufferAttribute(col,3));geo.computeVertexNormals();
const ground=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.95}));
ground.receiveShadow=true;scene.add(ground);

const world=new RAPIER.World({x:0,y:-14,z:0});world.timestep=STEP;
world.createCollider(RAPIER.ColliderDesc.trimesh(new Float32Array(p.array),new Uint32Array(geo.index.array)));
const SPAWN={x:0,y:.68,z:0};
const body=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(SPAWN.x,SPAWN.y,SPAWN.z)
  .setLinearDamping(.04).setAngularDamping(.85).setCcdEnabled(true));
const hull=world.createCollider(RAPIER.ColliderDesc.cuboid(.2,.16,.68).setMass(130).setFriction(.4),body);

const mats={};
const mat=(c,m=0,r=.7)=>mats[c+'_'+m]||=new THREE.MeshStandardMaterial({color:c,metalness:m,roughness:r,flatShading:false});

// forest, rocks, finish arch
function scatter(geom,color,count,place){
  const im=new THREE.InstancedMesh(geom,mat(color,0,.95),count),o=new THREE.Object3D();
  im.castShadow=true;scene.add(im);
  for(let i=0;i<count;i++){place(o,i);o.updateMatrix();im.setMatrixAt(i,o.matrix);}
}
const trees=[];
while(trees.length<1400){
  const z=rnd()*390-195, near=trees.length<600;
  const x=near?roadX(z)+(rnd()<.5?-1:1)*(8+rnd()*22):rnd()*390-195;
  if(Math.abs(x-roadX(z))<8)continue;
  const t={x,z,y:height(x,z)-.2,s:.7+rnd()*.9};trees.push(t);
  if(Math.abs(x-roadX(z))<20)world.createCollider(RAPIER.ColliderDesc.cylinder(2*t.s,.3*t.s).setTranslation(x,t.y+2*t.s,z));
}
const tree=(geom,color,lift)=>scatter(geom,color,trees.length,(o,i)=>{const t=trees[i];o.position.set(t.x,t.y+lift*t.s,t.z);o.scale.setScalar(t.s);});
tree(new THREE.CylinderGeometry(.18,.32,3,7),0x4a3524,1.5);
tree(new THREE.ConeGeometry(2,3.2,9),0x1f3d1c,3.2);
tree(new THREE.ConeGeometry(1.5,2.8,9),0x285024,4.6);
tree(new THREE.ConeGeometry(1,2.4,9),0x33602a,5.9);
const around=(o,off,lift)=>{const z=rnd()*380-190,x=roadX(z)+(rnd()<.5?-1:1)*(off+rnd()*9);o.position.set(x,height(x,z)+lift,z);o.rotation.set(rnd(),rnd()*6,rnd());o.scale.setScalar(.4+rnd());};
scatter(new THREE.DodecahedronGeometry(.6),0x77746c,250,o=>around(o,5.5,.1));
scatter(new THREE.IcosahedronGeometry(.45),0x3f6a28,900,o=>around(o,5,.15));

const bike=new THREE.Group();scene.add(bike);
function part(g,color,x,y,z,parent=bike,metal=0){
  const m=new THREE.Mesh(g,mat(color,metal,metal?.35:.6));m.position.set(x,y,z);m.castShadow=true;parent.add(m);return m;
}
const box=(a,b,c)=>new THREE.BoxGeometry(a,b,c);
const V3=a=>V(a[0],a[1],a[2]);
function tube(a,b,r,color,metal=0,parent=bike){
  const A=V3(a),B=V3(b),d=B.clone().sub(A);
  const m=part(new THREE.CapsuleGeometry(r,d.length(),4,10),color,0,0,0,parent,metal);
  m.position.copy(A).add(B).multiplyScalar(.5);m.quaternion.setFromUnitVectors(V(0,1,0),d.normalize());return m;
}
const fz=-.72;for(let i=-80;i<=80;i+=160)part(box(.5,5,.5),0xdddddd,roadX(-180)+i/16,height(roadX(-180),-180)+2.5,-180,scene);
part(box(11,1,.3),0xd81f26,roadX(-180),height(roadX(-180),-180)+5,-180,scene);

const red=0xd81f26,black=0x151515,steel=0xb8bec4,gold=0xc9a227;
for(const x of [-.11,.11]){
  tube([x,-.3,fz],[x,.1,-.57],.028,steel,.9);   // lower fork
  tube([x,.1,-.57],[x,.46,-.45],.04,gold,.8);    // upper fork
  tube([x,-.3,.72],[x,-.08,.12],.035,steel,.8);  // swingarm
  tube([x,.34,-.42],[x,-.14,-.15],.03,black,.5); // frame
  tube([x,-.14,-.15],[x,.0,.2],.03,black,.5);
  part(box(.04,.26,.42),red,x*1.45,.17,-.25).rotation.x=.3; // shrouds
  part(box(.03,.2,.34),0xf4f4f4,x*1.3,.16,.38).rotation.x=-.2; // number plates
}
part(box(.22,.24,.3),0x555a60,0,-.1,-.05,bike,.8);
for(let i=0;i<5;i++)part(box(.27,.02,.22),steel,0,-.04+i*.045,-.1,bike,.8);
tube([0,.3,-.38],[0,.34,-.05],.11,red,.2);
tube([0,.33,-.05],[0,.33,.55],.075,black);
tube([.1,-.12,-.22],[.16,-.06,.22],.035,steel,.9);
tube([.16,-.06,.22],[.16,.16,.66],.06,steel,.9);
tube([0,.04,.14],[0,.24,.35],.035,0xe8c020);       // shock
part(box(.2,.035,.55),red,0,.3,.66).rotation.x=.18;  // rear fender
part(box(.18,.035,.5),red,0,.14,-.76).rotation.x=-.12; // front fender
part(box(.22,.22,.05),0xf4f4f4,0,.34,-.57).rotation.x=-.2;
tube([-.34,.52,-.42],[.34,.52,-.42],.018,steel,.9);
for(const x of [-.31,.31])tube([x-.05,.52,-.42],[x+.05,.52,-.42],.03,black);

// rider
const jersey=0x1456c8,pants=0x23262b,skin=0xc68a62;
tube([0,.52,.22],[0,.92,-.02],.13,jersey);
tube([0,.62,.17],[0,.84,.02],.14,0xf4f4f4);
part(new THREE.SphereGeometry(.155,20,16),0xf4f4f4,0,1.16,-.1);
part(box(.22,.08,.08),black,0,1.17,-.24,bike,.6);
part(box(.2,.03,.18),red,0,1.29,-.24).rotation.x=-.2;
part(box(.16,.08,.14),red,0,1.07,-.22);
for(const s of [-1,1]){
  tube([s*.18,.9,0],[s*.3,.7,-.18],.055,jersey);
  tube([s*.3,.7,-.18],[s*.3,.54,-.4],.045,jersey);
  part(new THREE.SphereGeometry(.05,10,8),black,s*.3,.53,-.42);
  tube([s*.1,.47,.24],[s*.22,.33,-.18],.085,pants);
  tube([s*.22,.33,-.18],[s*.2,-.08,-.04],.065,pants);
  tube([s*.2,0,-.04],[s*.2,-.16,-.03],.075,black);
  part(box(.12,.08,.24),black,s*.2,-.19,-.09);
}

const wheels=[-.72,.72].map((z,i)=>{
  const g=new THREE.Group();g.rotation.order='YXZ';bike.add(g);
  part(new THREE.TorusGeometry(R-.065,.065,12,32),black,0,0,0,g).rotation.y=Math.PI/2;
  part(new THREE.TorusGeometry(R-.135,.015,8,32),steel,0,0,0,g,.9).rotation.y=Math.PI/2;
  for(let k=0;k<22;k++){const a=k/22*Math.PI*2;part(box(.13,.03,.045),black,0,Math.cos(a)*R,Math.sin(a)*R,g).rotation.x=a;}
  for(let k=0;k<8;k++)part(box(.012,(R-.13)*2,.012),steel,0,0,0,g,.9).rotation.x=k*Math.PI/8;
  part(new THREE.CylinderGeometry(.06,.06,.2,12),steel,0,0,0,g,.9).rotation.z=Math.PI/2;
  return {mount:V(0,0,z),drive:i===1,comp:0,spin:0,mesh:g};
});

// two computer rivals that follow the road
const rivals=[{color:0x1456c8,lane:-2.4,speed:14},{color:0x2e9e44,lane:2.4,speed:16}].map(r=>{
  const g=bike.clone(true);
  g.traverse(o=>{
    if(!o.isMesh)return;
    if(o.material===mat(0xd81f26,.2,.35)||o.material===mat(0xd81f26,0,.6)||o.material===mat(0x1456c8,0,.6))o.material=mat(r.color,0,.6);
  });
  scene.add(g);
  const rb=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(r.lane,.7,0));
  world.createCollider(RAPIER.ColliderDesc.cuboid(.25,.4,.8),rb);
  return {...r,g,rb,wheels:g.children.filter(c=>c.isGroup),z:0,v:0,spin:0};
});
let racing=false, finished=0, place=0;
function moveRivals(){
  for(const r of rivals){
    if(racing){
      const goal=r.z>-180?r.speed*(1+.12*Math.sin(r.z*.07+r.lane)):0;
      r.v+=THREE.MathUtils.clamp(goal-r.v,-9*STEP,5*STEP);
      const before=r.z;
      r.z=Math.max(-188,r.z-r.v*STEP);
      if(before>-180&&r.z<=-180)finished++;
    }
    const at=z=>V(roadX(z)+r.lane,height(roadX(z)+r.lane,z)+.66,z);
    const pos=at(r.z), rot=new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(pos,at(r.z-1),V(0,1,0)));
    r.rb.setNextKinematicTranslation(pos);r.rb.setNextKinematicRotation(rot);
    r.g.position.copy(pos);r.g.quaternion.copy(rot);
    r.spin-=r.v*STEP/R;
    for(const w of r.wheels){w.position.y=-.3;w.rotation.x=r.spin;}
  }
}
const keys={};
const map={arrowup:'w',arrowdown:'s',arrowleft:'q',arrowright:'e',a:'q',d:'e',q:'a',e:'d'};
const code=e=>{const k=e.key.toLowerCase();return map[k]||k;};
addEventListener('keydown',e=>{keys[code(e)]=true;if(code(e)==='r')respawn();e.preventDefault();});
addEventListener('keyup',e=>{keys[code(e)]=false;});
addEventListener('blur',()=>{for(const k in keys)keys[k]=false;});
function respawn(){
  if(place){ // restart the race after finishing
    place=0;finished=0;racing=false;
    for(const r of rivals){r.z=0;r.v=0;}
  }
  body.setTranslation(SPAWN,true);body.setRotation({x:0,y:0,z:0,w:1},true);
  body.setLinvel({x:0,y:0,z:0},true);body.setAngvel({x:0,y:0,z:0},true);
}

const q=new THREE.Quaternion();
const read=()=>q.copy(body.rotation());

function wheel(w){
  read();
  const pos=V().copy(body.translation()), up=V(0,1,0).applyQuaternion(q);
  const down=up.clone().negate(), mount=w.mount.clone().applyQuaternion(q).add(pos);
  const max=REST+R;
  const hit=world.castRayAndGetNormal(new RAPIER.Ray(mount,down),max,false,undefined,undefined,hull,body);
  if(!hit){w.comp=0;return;}
  const d=hit.timeOfImpact??hit.toi;w.comp=max-d;
  const c=mount.clone().addScaledVector(down,d), n=V().copy(hit.normal).normalize();
  const r=c.clone().sub(pos);
  const vel=V().copy(body.angvel()).cross(r).add(V().copy(body.linvel()));
  const load=THREE.MathUtils.clamp(11000*w.comp-1300*vel.dot(n),0,5200);
  body.addForceAtPoint(n.clone().multiplyScalar(load),c,true);

  const fwd=V(0,0,-1).applyQuaternion(q);
  if(!w.drive)fwd.applyAxisAngle(up,((keys.q?1:0)-(keys.e?1:0))*.12);
  fwd.addScaledVector(n,-fwd.dot(n)).normalize();
  const side=V().crossVectors(fwd,n).normalize();
  const vf=vel.dot(fwd), grip=1.35*load;
  let long=(w.drive&&keys.w?1400:0)-THREE.MathUtils.clamp(vf,-1,1)*((keys.s?(w.drive?1170:2600):0)+.035*load);
  long=THREE.MathUtils.clamp(long,-grip,grip);
  body.addForceAtPoint(fwd.multiplyScalar(long),c,true);
  // side grip acts at centre-of-mass height so it can't tip the bike over
  const lat=THREE.MathUtils.clamp(-vel.dot(side)*1600,-grip,grip);
  const high=c.clone().addScaledVector(up,-r.dot(up));
  body.addForceAtPoint(side.multiplyScalar(lat),high,true);
  w.spin-=vf/R*STEP;
}

function step(){
  body.resetForces(true);body.resetTorques(true);
  read();
  const right=V(1,0,0).applyQuaternion(q), fwd=V(0,0,-1).applyQuaternion(q), up=V(0,1,0).applyQuaternion(q);
  const lean=(keys.a?1:0)-(keys.d?1:0);
  let pitch=550*lean;
  const a=Math.asin(THREE.MathUtils.clamp(fwd.y,-1,1));
  if(!lean&&Math.abs(a)>.6)pitch-=(a-Math.sign(a)*.6)*1500;
  body.addTorque(right.multiplyScalar(pitch),true);
  const err=up.cross(V(0,1,0)).dot(fwd), rate=fwd.dot(V().copy(body.angvel()));
  body.addTorque(fwd.multiplyScalar(err*3000-rate*180),true);
  if(keys.w)racing=true;
  moveRivals();
  wheels.forEach(wheel);
  world.step();
}

let yaw=0,tilt=.36,dist=7.5;
const el=renderer.domElement;
el.addEventListener('click',()=>el.requestPointerLock());
addEventListener('mousemove',e=>{
  if(document.pointerLockElement!==el)return;
  yaw-=e.movementX*.003;
  tilt=THREE.MathUtils.clamp(tilt+e.movementY*.003,-.1,1.3);
});
addEventListener('wheel',e=>{dist=THREE.MathUtils.clamp(dist+e.deltaY*.01,3.5,20);});
addEventListener('keydown',e=>{if(e.key.toLowerCase()==='c'){yaw=0;tilt=.36;dist=7.5;}});
const hud=document.getElementById('hud'), cam=V(0,3.5,7.5);
let last=performance.now(), acc=0;
function frame(now){
  const dt=Math.min(.05,(now-last)/1000);last=now;acc+=dt;
  while(acc>=STEP){step();acc-=STEP;}
  const pos=V().copy(body.translation());
  bike.position.copy(pos);bike.quaternion.copy(read());
  for(const w of wheels){w.mesh.position.set(0,-(REST-w.comp),w.mount.z);w.mesh.rotation.x=w.spin;w.mesh.rotation.y=w.drive?0:((keys.q?1:0)-(keys.e?1:0))*.25;}
  sun.position.copy(pos).add(V(50,90,40));sun.target.position.copy(pos);
  const fwd=V(0,0,-1).applyQuaternion(q).setY(0).normalize();
  const back=fwd.clone().negate().applyAxisAngle(V(0,1,0),yaw);
  const want=pos.clone().addScaledVector(back,Math.cos(tilt)*dist).add(V(0,.3+Math.sin(tilt)*dist,0));
  want.y=Math.max(want.y,height(want.x,want.z)+.8);
  camera.position.copy(cam.lerp(want,1-Math.exp(-14*dt)));
  camera.lookAt(pos.clone().add(V(0,.9,0)));
  if(pos.y<height(pos.x,pos.z)-10||Math.abs(pos.x)>195||Math.abs(pos.z)>195)respawn();
  const v=body.linvel();
  if(!place&&pos.z<=-180)place=finished+1;
  hud.innerHTML=`${(Math.hypot(v.x,v.y,v.z)*3.6).toFixed(0)} km/h · ${place?"FINISHED, place "+place+" of 3 (R to race again)":"Finish in "+(pos.z+180).toFixed(0)+" m"}<br>W throttle · S brake · A/D steer · Q/E lean · click for mouse look (Esc frees) · wheel zoom · C reset view · R respawn · F11 fullscreen`;
  renderer.render(scene,camera);requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
}
main().catch(e=>{document.getElementById('hud').textContent='Error: '+e.message;});