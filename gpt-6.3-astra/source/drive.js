'use strict';
const paths={
 sound:'M3 9h4l5-4v14l-5-4H3z M16 8q4 4 0 8 M19 5q7 7 0 14',
 mute:'M3 9h4l5-4v14l-5-4H3z M16 9l6 6m0-6-6 6',
 help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M9 9a3 3 0 1 1 4 2.8q-1 .5-1 2.2 M12 17h.01',
 full:'M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5',pause:'M8 5v14 M16 5v14',play:'M6 4l13 8L6 20z',
 cam:'M3 7h4l2-3h6l2 3h4q1 0 1 1v10q0 2-2 2H4q-2 0-2-2V8q0-1 1-1 M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
 up:'M6 15l6-6 6 6',bolt:'M14 2 4 14h7l-1 8 10-12h-7z',
 wheelie:'M10 16a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M22 9a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M6 16l6-2-6-6v8m1-7 7-3 4 3m-4-3-2-2h-2 M3 8h4',
 fly:'M21 4Q14 4 9 9L5 15Q4 18 7 20L13 18l3-3h-5l7-3 2-3h-5l5-2z M3 21l6-6',
 coast:'M2 9h11a3 3 0 1 0-3-3 M2 13h17a2.5 2.5 0 1 0-2.5-2.5 M5 17h8a2.5 2.5 0 1 1-2.5 2.5',
 car:'M3 11l2.5-6h13l2.5 6 M3 11h18v7H3z M3 11 1.5 9m19.5 2 1.5-2 M5 18v2m14-2v2M6 14h2m8 0h2',
 bike:'M10 16a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M22 16a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M6 16l4-7 3 7H6m7 0 3-7H9m9 7-3-11h-3M7 6h3',
 hand:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0 M2 11h8m4 0h8M12 14v8',
 auto:'M5 4 2 20M19 4l3 16M12 4v3m0 4v3m0 4v3',
 brake:'M18 12a6 6 0 1 1-12 0 6 6 0 1 1 12 0M4 5q-6 7 0 14m16-14q6 7 0 14M12 9v3m0 3h.01',
 eye:'M2 12Q12-3 22 12Q12 27 2 12M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 drone:'M3 10V4h6m6 0h6v6M3 14v6h6m6 0h6v-6M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0'
};
function icon(name,w=22){return '<svg width="'+w+'" height="'+w+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="'+(name==='pause'?3:1.9)+'" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[name]+'"/></svg>'}
function button(root,name,label,fn,show=true){
const node=document.createElement('button');node.title=label;node.setAttribute('aria-label',label);node.innerHTML=icon(name,show?25:21)+(show?label:'');node.onclick=()=>{fn();node.blur()};$(root).append(node);return node}
let timer;
function notify(s){$('notice').textContent=s;$('notice').classList.add('show');clearTimeout(timer);timer=setTimeout(()=>$('notice').classList.remove('show'),1950)}
function hideHint(){$('hint').style.opacity=0}
if(matchMedia('(pointer:coarse)').matches)$('hint').textContent='拖动旋转视角 · 双指缩放';
setTimeout(hideHint,6000);
let t=0,distance=0,speed=24,paused=false,carMode=false,manual=false,action=0,transition=null;
let steeringInput=0,lane=-.54,heading=0,phase=0,spin=0,tilt=0,sprint=0,wings=0,glide=0,reverse=false;
const down=new Set(),acts=['正常骑行','全速冲刺','抬起前轮','展翅骑行','自由滑行'];
let orbitStart=0;
const orbit=['自动环绕','drone'],chase=['车尾跟拍','car'],sideView=['电影跟拍','cam'],topView=['航拍视角','drone'],lowView=['贴地视角','coast'],first=['驾驶座','hand'],passenger=['副驾驶','eye'],frontView=['正面跟拍','eye'];

let view=sideView,yaw=0,pitch=0,zoom=1,hardCut=true;
const views=()=>carMode?[sideView,chase,first,passenger,frontView,topView,lowView,orbit]:[sideView,chase,frontView,topView,lowView,orbit];
function closeViews(){$('views').hidden=true;$('lens').setAttribute('aria-expanded','false')}
function changeView(v){
view=v;orbitStart=t;yaw=pitch=0;zoom=1;hardCut=true;closeViews();hideHint();refreshLens()}
function refreshLens(){
$('lens').innerHTML=icon('cam',21)+view[0]+icon('up',16);
$('views').replaceChildren();
views().forEach(v=>button('views',v[1],v[0],()=>changeView(v)).classList.toggle('on',v===view))}
$('lens').onclick=()=>{if(transition)return;$('views').hidden=!$('views').hidden;$('lens').setAttribute('aria-expanded',String(!$('views').hidden))};
document.addEventListener('pointerdown',e=>{if(!e.target.closest('.lenses'))closeViews()});
let audio,playing=false;
function toggleSound(){
if(!audio){
let ctx=new AudioContext(),gain=ctx.createGain(),filter=ctx.createBiquadFilter(),wind=ctx.createBufferSource(),engine=ctx.createOscillator(),motor=ctx.createGain();
gain.gain.value=0;gain.connect(ctx.destination);
let buf=ctx.createBuffer(1,ctx.sampleRate*4,ctx.sampleRate),arr=buf.getChannelData(0);
for(let i=0;i<arr.length;i++)arr[i]=Math.random()*2-1;
wind.buffer=buf;wind.loop=true;wind.connect(filter);filter.type='lowpass';filter.connect(gain);wind.start();
engine.type='triangle';engine.connect(motor);motor.gain.value=0;motor.connect(gain);engine.start();
audio={ctx,gain,filter,engine,motor}}
playing=!playing;audio.ctx.resume();audioUpdate();
soundBtn.innerHTML=icon(playing?'sound':'mute',21);soundBtn.title=playing?'关闭声音':'开启声音';soundBtn.setAttribute('aria-label',soundBtn.title)}
function audioUpdate(){if(!audio)return;let {ctx,gain,filter,engine,motor}=audio,now=ctx.currentTime;
gain.gain.setTargetAtTime(playing&&!paused&&!$('guide').open?.21:0,now,.075);
filter.frequency.setTargetAtTime(285+abs(speed)*12+46*sin(t),now,.11);
motor.gain.setTargetAtTime(carMode?.18:0,now,.12);engine.frequency.setTargetAtTime(43+abs(speed)*1.08+1.4*sin(t*23),now,.05)}
function pause(){
paused=!paused;pauseBtn.innerHTML=icon(paused?'play':'pause',21);pauseBtn.title=paused?'继续':'暂停';pauseBtn.setAttribute('aria-label',pauseBtn.title);
audioUpdate();if(paused)notify('已暂停，可拖动画面查看细节')}
const pauseBtn=button('utilities','pause','暂停',pause,false);
const soundBtn=button('utilities','mute','开启声音',toggleSound,false);
button('utilities','help','驾驶指南',()=>{$('guide').showModal();down.clear();audioUpdate()},false);
button('utilities','full','切换全屏',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{notify('当前浏览器不支持全屏')}},false);
$('close').onclick=()=>$('guide').close();$('guide').onclose=audioUpdate;
function control(auto){
if(!carMode||transition)return;manual=!auto;down.clear();reverse=false;action=0;renderDock();notify(auto?'已恢复自动驾驶':'已接管 · 用 WASD 或方向键驾驶')}
function setAction(k){
if(transition)return;if(paused)pause();
if(carMode&&(k===1||k===2)){control(k===1);return}
action=k===action?0:k;
if(!carMode)notify(acts[action]);else if(action===4){manual=true;down.clear()}
renderDock()}
function renderDock(){
$('dock').replaceChildren();
const list=carMode?[['auto','自动'],['hand','手动'],['bolt','加速'],['brake','刹车']]:[['bolt','冲刺'],['wheelie','抬轮'],['fly','展翅'],['coast','滑行']];
list.forEach(([pic,label],i)=>{
let el=button('dock',pic,label,()=>setAction(i+1));
let on=carMode&&i<2?(i===1?manual:!manual):action===i+1;
el.classList.toggle('on',on);el.setAttribute('aria-pressed',on);el.disabled=!!transition});
$('dock').append(document.createElement('hr'));
const swap=button('dock',carMode?'bike':'car',transition?'换乘中':carMode?'骑行':'骑车',switchVehicle);
swap.className='primary';swap.title=carMode?'下车，换回自行车 (E)':'从自行车下来，换乘跑车 (E)';swap.disabled=!!transition;
$('touch').hidden=!carMode||!!transition;$('lens').disabled=!!transition}
function switchVehicle(){
if(transition)return;if(paused)pause();closeViews();hideHint();down.clear();
transition={elapsed:0,returning:carMode,fromSpeed:speed,fromLane:lane};
action=0;manual=false;yaw=pitch=0;zoom=1;
if(carMode){camera.position.x+=3.86;focus.x+=3.86}
if(view!==sideView)changeView(sideView);
renderDock();notify(carMode?'靠边停车，换回自行车':'前方停车，换乘敞篷跑车')}
function steerKey(k){
if(!carMode||transition)return;
if(!manual)control(false);if(action){action=0;renderDock()}
if(k==='s'&&!down.has(k))reverse=abs(speed)<.5;
down.add(k)}
const arrows={arrowleft:'a',arrowright:'d',arrowup:'w',arrowdown:'s'};
function key(e){let k=e.key.toLowerCase();return arrows[k]||k}
window.addEventListener('keydown',e=>{
if($('guide').open||e.ctrlKey||e.metaKey||e.altKey)return;
const k=key(e);if(k===' '&&e.target.tagName==='BUTTON')return;
if(['w','s','a','d',' '].includes(k))e.preventDefault();
if(e.repeat)return;
if(k===' ')pause();else if(k==='m')toggleSound();else if(k==='e')switchVehicle();
else if(k==='c'&&!transition){let arr=views();changeView(arr[(arr.indexOf(view)+1)%arr.length])}
else if(k==='r')control(true);else if(k==='h')document.body.classList.toggle('clean');else if('1234'.includes(k)&&k.length===1)setAction(+k);
else if(k==='escape')closeViews();else if(['w','s','a','d'].includes(k))steerKey(k)});
window.addEventListener('keyup',e=>down.delete(key(e)));
window.addEventListener('blur',()=>{down.clear();pointers.clear()});
for(let b of $('touch').querySelectorAll('button')){
b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);steerKey(b.dataset.key)};
b.onlostpointercapture=()=>down.delete(b.dataset.key)}
const canvas=$('film'),pointers=new Map();
function pinch(){let [a,b]=[...pointers.values()];return Math.hypot(a.x-b.x,a.y-b.y)}
canvas.onpointerdown=e=>{hideHint();canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY})};
canvas.onpointermove=e=>{let old=pointers.get(e.pointerId);if(!old||transition)return;
let prev=pointers.size===2?pinch():0;
pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
if(prev){zoom=clamp(zoom*prev/max(1,pinch()),.5,2.2);return}
yaw-=(e.clientX-old.x)*.006;
pitch=clamp(pitch+(e.clientY-old.y)*.005,-1.46,1.46)};
canvas.onlostpointercapture=e=>pointers.delete(e.pointerId);
canvas.onwheel=e=>{e.preventDefault();hideHint();zoom=clamp(zoom*Math.exp(e.deltaY*.001),.5,2.2)};
canvas.ondblclick=()=>changeView(view);
const focus=V(),look=V(),wanted=V();
function film(dt,u){
let interior=!transition&&(view===first||view===passenger),driving=carMode&&!transition;
bird.visible=!interior||view!==first;
windshieldBar.visible=screenGlass.visible=!interior;for(let pillar of pillars)pillar.visible=!interior;mitts.visible=interior&&view===first;
let portrait=camera.aspect<1;
let aim=V(.097,1.181,1.61),a=.352,h=.068,r=5.89,fov=38;
if(driving){aim.set(.09,.959,lane);a=.79;h=.182;r=7.88;fov=41}
if(transition){
let k=ease(u,.9,3.64),b=ease(u,3.71,5.1),both=sin(PI*ease(u,0,5.1));
aim.lerp(V(3.95,.959,lane),k);aim.z+=both*.49;
a=mix(.352,.79,b);h+=.164*b+.148*both;r+=1.84*b+2.74*both;fov+=3*b}
else if(view===chase){a=-PI/2+.026;h=.235;r=driving?7.93:5.45;aim.y=driving?1.04:1.25;fov=51}
else if(view===frontView){a=PI/2-.134;h=.114;r=driving?7.45:5.81;fov=40}
else if(view===orbit){
let sec=t-orbitStart;
a=.328+sec*.238+.15*sin(sec*.46);h=.201-.17*cos(sec*.51)+.267*pow(sin(sec*.38),4);
r=(driving?8.16:6.15)+.45*sin(sec*.87);fov=driving?42:39;
}
else if(view===topView){a=-.91;h=1.163;r=driving?14:10}
else if(view===lowView){a=.76;h=-.139;r=driving?6.61:4.935;aim.y=driving?.924:.908;fov=48}
if(interior){
let driver=view===first;
car.updateWorldMatrix(true,false);
wanted.copy(car.localToWorld(driver?V(-.405,1.391,.423):V(.22,1.593,-.742)));
let theta=(driver?0:1.766)+yaw,vertical=clamp((driver?-.26:-.117)-pitch,-1.32,1.32);
aim.copy(wanted).add(V(cos(theta-heading)*cos(vertical),sin(vertical),sin(theta-heading)*cos(vertical)));
fov=clamp((driver?75:85)*zoom*(portrait?1.18:1),32,108)
}else{
if(driving)a+=heading;
a+=yaw;h=clamp(h+pitch,-.29,1.49);
r*=zoom*(portrait?(driving?max(1.22,1.071/camera.aspect): max(1.07,.793/camera.aspect)):max(1,(driving?1.21:1)/camera.aspect));
if(portrait)aim.y-=.223;
if(!transition&&view===sideView){aim.y+=.26*tilt;r+=.85*tilt;h+=.012*sin(t*.51);a+=.034*sin(t*.343);r+=.083*sin(t*.74)}
wanted.set(sin(a)*cos(h),sin(h),cos(a)*cos(h)).multiplyScalar(r).add(aim);wanted.y=max(.185,wanted.y)}
let alpha=hardCut||interior?1:1-Math.exp(-dt*14);hardCut=false;
camera.position.lerp(wanted,alpha);focus.lerp(aim,alpha);camera.lookAt(focus);camera.fov=fov;camera.updateProjectionMatrix()}
const relax=(x,y,k,dt)=>mix(x,y,1-Math.exp(-k*dt));
function drive(dt){
t+=dt;
let u=carMode?5.1:0,bikeX=0,carX=3.86;
if(transition){
let tr=transition;tr.elapsed+=dt;
u=clamp(tr.returning?5.1-tr.elapsed:tr.elapsed,0,5.1);
speed=tr.fromSpeed*(1-ease(tr.elapsed,0,.88));
lane=mix(tr.fromLane,-.54,ease(tr.elapsed,0,.85));heading=relax(heading,0,9,dt);
if(tr.returning)bikeX-=tr.fromSpeed/3.6*.44*(1-clamp(tr.elapsed/.88))**2;
else carX+=2.94*(1-clamp(tr.elapsed/.88))**2;
if(tr.elapsed>=5.1){
carMode=!tr.returning;transition=null;manual=false;lane=-.54;action=0;
if(carMode){camera.position.x-=3.86;focus.x-=3.86}
renderDock();changeView(carMode?chase:sideView);notify(carMode?'自动驾驶中 · 按方向键或 WASD 接管':'继续骑行')}}
else if(carMode){
if(action===4)speed=Math.sign(speed)*max(0,abs(speed)-dt*52);
else if(action===3)speed=relax(speed,121,1.16,dt);
else if(!manual)speed=relax(speed,68,1.27,dt);
else if(down.has('w'))speed=min(146,speed+dt*(speed<0?52:26));
else if(down.has('s'))speed=reverse?max(-24,speed-dt*16):max(0,speed-dt*54);
else speed=Math.sign(speed)*max(0,abs(speed)-dt*(2+.035*abs(speed)));
let turn=manual?Number(down.has('d'))-Number(down.has('a')):clamp((1.64-lane)*.56,-.46,.46);
steeringInput=relax(steeringInput,turn,7,dt);
heading=relax(heading,-steeringInput*.371*clamp(abs(speed)/9),5,dt);
lane=clamp(lane-sin(heading)*speed/3.6*dt,-4.39,4.39);
if(abs(lane)>=4.389&&heading*lane*speed<0)heading*=.64;
}else speed=relax(speed,[24,46,19,23,12][action],2.06,dt);
let step=speed/3.6*dt;distance+=step*cos(heading);spin-=step/.43;
phase-=step*.943*(1-glide);
tilt=relax(tilt,action===2?1:0,5.2,dt);sprint=relax(sprint,action===1&&!carMode?1:0,5,dt);
wings=relax(wings,action===3&&!carMode?1:0,5,dt);glide=relax(glide,action===4?1:0,5,dt);
bike.visible=!carMode||!!transition;car.visible=carMode||!!transition;
bike.position.set(bikeX,0,1.61);bike.rotation.x=.117*ease(u,1,1.66);
car.position.set(transition?carX:0,0,lane);car.rotation.y=heading;
if(!carMode)steeringInput=0;
door.rotation.y=1.12*(ease(u,2.57,3.24)-ease(u,4.24,4.92));
steering.rotation.z=-steeringInput*1.21;needle.rotation.z=2.33-abs(speed)/160*4.66;
for(let w of steerers)w.rotation.y=-steeringInput*.33;
for(let w of rims)if(carMode)w.rotation.z=spin;
for(let w of wheels)if(!carMode)w.rotation.z=spin;
crank.rotation.z=phase;for(let p of pedals)p.rotation.z=-phase;
pivot.rotation.z=tilt*(.461+.035*sin(5*t));
let dismount=ease(u,.84,1.65),walk=ease(u,1.54,3.47),sit=ease(u,3.43,4.29),ride=1-dismount;
let root=frame.localToWorld(V(-.233,1.479,0));
root.lerp(V(.094+bikeX,.877,2.274),dismount);root.y+=.309*sin(dismount*PI);
root.lerp(V(3.49,.877,1.026),walk);
let wheelSeat=car.localToWorld(V(-.254,1.183,.424));
root.lerp(wheelSeat,sit);root.y+=.573*sin(PI*sit);
bird.position.copy(root);bird.scale.setScalar(1-.191*sit);
bird.rotation.z=pivot.rotation.z*ride;bird.rotation.y=.374*sin(PI*walk)+.75*sin(PI*sit)+heading*sit;
pose(t,ride,dismount-sit,sit,wings+.55*sin(PI*dismount)+.55*sin(PI*sit),sprint,glide,walk*PI*10);
$('speed').textContent=(speed<-.5?'−':'')+Math.round(abs(speed)).toString().padStart(2,'0');
$('distance').textContent=(abs(distance)/1000).toFixed(2)+' KM';
$('mode').textContent=transition?'换乘中':carMode?(manual?'手动':'自动'):['骑行中','冲刺','抬轮','展翅','滑行'][action];
$('fill').style.width=(clamp(abs(speed)/(carMode?146:48))*100)+'%';
film(dt,u);moveWorld(distance,t);audioUpdate()}
function resize(){camera.aspect=innerWidth/innerHeight;renderer.setPixelRatio(min(1.8,devicePixelRatio,Math.sqrt(2700000/(innerWidth*innerHeight))));renderer.setSize(innerWidth,innerHeight,false);hardCut=true}
window.addEventListener('resize',resize);resize();renderDock();refreshLens();
let last=performance.now();
function animate(now){
let dt=min(.082,max(0,(now-last)/1000));last=now;
if(!paused&&!$('guide').open)drive(dt);else{film(dt,transition?(transition.returning?5.1-transition.elapsed:transition.elapsed):carMode?5.1:0);sky.position.copy(camera.position)}
renderer.render(scene,camera);requestAnimationFrame(animate)}
animate(last);
