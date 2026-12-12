'use strict';
const bike=group(scene),pivot=group(bike,-.73,.43,0),frame=group(pivot,.73,-.43,0),wheels=[],crank=group(frame,-.08,.46,0);
const teal=paint(0x00aba7,.27,.3),darkTeal=paint(0x00605e,.3,.28);
const back=V(-.73,.43,0),front=V(.73,.43,0),seat=V(-.29,1,0),headTube=V(.52,1.03,0),handle=V(.47,1.23,0);
const bikeShadow=shade(bike,0,0,2.82,.65,.46);
for(let x of [-.73,.73]){
let w=group(frame,x,.43,0);wheels.push(w);
ring(w,rubber,0,0,0,.384,.046,80);
ring(w,ivory,0,0,0,.369,.041,80);
ring(w,steel,0,0,0,.331,.016,76);
ring(w,black,0,0,0,.344,.009,76);
tube(w,steel,V(0,0,-.077),V(0,0,.077),.059,.059);
for(let i=0;i<28;i++){let a=i*TAU/28;
tube(w,steel,V(.046*cos(a+.74),.046*sin(a+.74),(i%2?1:-1)*.044),V(.33*cos(a),.33*sin(a),0),.0035,.0035,5)}
for(let s of [-1,1]){
ell(w,gold,0,0,s*.081,.035,.035,.019,true);
box(w,gold,.27*s,0,0,.026,.084,.016)}
batch(w);shade(bike,x,0,.58,.24);
}
const rigid=group(frame);
for(let [a,b,r] of [[seat,headTube,.036],[V(.564,.88,0),crank.position,.045],[crank.position,seat,.035],[V(.56,.875,0),V(.5,1.093,0),.047]])tube(rigid,teal,a,b,r);
for(let s of [-1,1]){
let axle=V(-.73,.43,.068*s);
tube(rigid,teal,axle,seat,.017);tube(rigid,teal,axle,V(-.08,.46,.068*s),.018);
curve(rigid,teal,[[.55,.889,0],[.59,.78,.07*s],[.66,.52,.071*s],[.73,.43,.071*s]],.024);
curve(rigid,steel,[[.47,1.23,0],[.48,1.24,.22*s],[.41,1.29,.321*s],[.32,1.29,.335*s]],.02);
tube(rigid,leather,V(.44,1.29,.33*s),V(.265,1.29,.33*s),.032);
tube(rigid,gold,V(.284,1.29,.33*s),V(.26,1.29,.33*s),.034);
curve(rigid,black,[[.39,1.29,.29*s],[.62,1.21,.17*s],[.638,.94,.11*s],[.596,.82,.04*s]],.006)}
tube(rigid,steel,V(.545,.91,0),handle,.024);
tube(rigid,steel,seat,V(-.338,1.14,0),.026);
ell(rigid,leather,-.32,1.13,0,.191,.058,.12);
ell(rigid,black,-.32,1.1,0,.165,.032,.095);
for(let p of [seat,headTube,V(.55,.904,0)])ell(rigid,gold,p.x,p.y,p.z,.048,.045,.048,true);
for(let x of [.23,.28,.33])tube(rigid,ivory,V(x,1.019,0),V(x+.022,1.02,0),.038);
ell(rigid,darkTeal,.593,1.089,0,.106,.096,.094);
ring(rigid,gold,.662,1.089,0,.072,.012).rotation.y=PI/2;
ell(rigid,flat(0xfff1b1),.671,1.089,0,.023,.07,.07);
for(let y of [-1,1])tube(rigid,black,V(-.73,.43+y*.055,.092),V(-.08,.46+y*.119,.092),.009);
ring(rigid,black,-.73,.43,.091,.055,.012);
ring(crank,steel,0,0,.094,.112,.015);ring(crank,black,0,0,.094,.123,.008);
for(let i=0;i<5;i++)tube(crank,steel,V(0,0,.094),V(.11*cos(i*TAU/5),.11*sin(i*TAU/5),.094),.013);
const pedals=[];
for(let s of [-1,1]){
tube(crank,black,V(0,0,s*.133),V(s*.189,0,s*.133),.022);
const ped=group(crank,s*.189,0,s*.202);pedals.push(ped);
box(ped,black,0,0,0,.131,.035,.145);box(ped,gold,0,0,s*.074,.09,.022,.006)}
batch(rigid);
const bird=group(scene),body=group(bird),head=group(body,.421,.708,0);
const white=paint(0xfffbeb,.54),cream=paint(0xeee1ce),gray=paint(0xabbaca),navy=paint(0x263953),tip=paint(0x16253a),orange=paint(0xff8819,.46),apricot=paint(0xffad25),yellow=paint(0xffc136),red=paint(0xe6241b,.5),redLite=paint(0xff3e20,.5);
const plumage=group(body);
ell(plumage,white,0,0,0,.496,.391,.364).rotation.z=.23;
ell(plumage,white,.261,.332,0,.273,.486,.249).rotation.z=-.32;
ell(plumage,white,.344,.268,0,.24,.309,.235).rotation.z=-.34;
for(let i=-2;i<=2;i++){
let f=ell(plumage,abs(i)===2?gray:navy,-.492,.085,.067*i,.315-abs(i)*.045,.077,.078);f.rotation.z=-.38;f.rotation.y=i*.12}
batch(plumage);
// A swept crest, rounded face, hinged bill and a deep elastic throat pouch.
ell(head,white,0,0,0,.361,.363,.327);
ell(head,white,.058,-.09,0,.339,.301,.334);
for(let i=-1;i<=1;i++){
let t=ell(head,white,-.193,.296-abs(i)*.025,i*.094,.24-abs(i)*.045,.072,.076);t.rotation.z=-.46+.2*i;t.rotation.y=i*.31}
ell(head,white,-.08,.337,-.023,.154,.062,.07).rotation.z=-.94;
const eyes=[];
for(let s of [-1,1]){
ell(head,cream,.172,.045,s*.265,.132,.149,.071).rotation.y=-s*.3;
let eye=group(head,.184,.061,s*.277);eye.rotation.y=s*.51;eyes.push(eye);
ell(eye,white,0,0,0,.106,.131,.065);
ell(eye,0x124365,.023,-.002,s*.048,.078,.099,.037);
ell(eye,0x061326,.031,-.005,s*.059,.063,.084,.036);
ell(eye,flat(0xffffff),.055,.039,s*.09,.022,.025,.013,true);
ell(eye,flat(0xdffaff),.014,-.034,s*.094,.01,.011,.007,true);
curve(head,navy,[[.094,.234,.247*s],[.147,.251,.218*s],[.23,.219,.179*s]],.017);
for(let i=0;i<3;i++)ell(head,0xeeaa6f,.02+i*.037,-.094-.009*(i%2),s*.332,.009,.008,.005,true)}
const bill=group(head,.024,-.124,0);
shell(bill,0x8b321f,[[.087,.003,.001,.001],[.166,0,.04,.269],[.29,-.053,.022,.281],[.551,-.079,.021,.228],[.871,-.072,.012,.111],[.991,-.061,.005,.012]]);
shell(bill,apricot,[[.108,.038,.001,.001],[.16,.041,.044,.263],[.238,.055,.092,.292],[.309,.046,.112,.284],[.398,.018,.096,.264],[.591,-.004,.063,.218],[.817,-.012,.055,.15],[.954,-.029,.039,.075],[1,-.05,.035,.004]],.84);
shell(bill,orange,[[.934,-.031,.003,.01],[.959,-.036,.042,.079],[.997,-.058,.045,.053],[1.016,-.109,.007,.005]]);
const jaw=group(bill);
shell(jaw,orange,[[-.029,-.087,.002,.001],[.083,-.101,.136,.228],[.128,-.101,.136,.253],[.199,-.141,.159,.289],[.285,-.204,.139,.288],[.424,-.238,.141,.261],[.58,-.222,.12,.215],[.798,-.154,.072,.142],[.937,-.098,.034,.076],[.99,-.079,.002,.006]]);
for(let s of [-1,1]){
ell(bill,0xb35414,.403,.049,.188*s,.048,.011,.012).rotation.z=-.24;
curve(bill,0x9c391f,[[.122,.025,s*.27],[.182,-.011,s*.288],[.317,-.068,s*.284],[.55,-.084,s*.232],[.83,-.075,s*.132],[.978,-.063,s*.044]],.011);
ell(bill,0xa13517,.131,.019,s*.271,.023,.025,.013);
curve(jaw,0xffad22,[[.21,-.194,.275*s],[.417,-.323,.193*s],[.568,-.313,.137*s],[.764,-.2,.072*s]],.009)}
batch(jaw);
const scarf=group(body,.264,.368,0);scarf.rotation.z=-.29;
for(let i=0;i<3;i++)ring(scarf,i===1?redLite:red,0,-.045+i*.053,0,.262+.008*cos(i*3),.061).rotation.x=PI/2;
ell(scarf,red,-.279,.014,.133,.091,.106,.114);
ell(scarf,red,0,.005,0,.293,.094,.289);
const ribbons=[];
for(let i=0;i<2;i++){
let ribbon=mesh(body,new T.PlaneGeometry(1,1,24,1),i?red:redLite);
ribbon.material.side=T.DoubleSide;ribbon.frustumCulled=false;ribbons.push(ribbon)}
const limbs=[];
for(let s of [-1,1]){
let hip=group(bird),leg=group(bird),foot=group(bird),wing=group(bird),arm=group(bird);
ell(hip,white,0,.5,0,.159,.76,.14);
tube(leg,orange,V(),V(0,1,0),.046,.035);
ell(foot,orange,0,.042,0,.072,.071,.062);
ell(foot,orange,.087,0,0,.169,.043,.111);
for(let j=-1;j<=1;j++){
let toe=ell(foot,orange,.156,-.003,j*.062,.136,.037,.051);toe.rotation.y=-j*.264}
ell(wing,gray,0,.5,0,.175,.72,.103);
ell(wing,white,0,.377,s*.039,.175,.671,.099);
for(let j=-1;j<=1;j++)ell(arm,navy,j*.055,.55,.019*s,.066,.603,.055).rotation.z=-j*.074;
for(let j=-1;j<=1;j++)ell(arm,j===-1?gray:cream,j*.065,.268,.056*s,.071,.455,.057).rotation.z=-j*.088;
limbs.push({s,hip,leg,foot,wing,arm})}
function link(o,a,b){let dir=b.clone().sub(a);o.position.copy(a);o.scale.y=max(.001,dir.length());o.rotation.set(0,0,Math.atan2(-dir.x,dir.y));o.rotateX(Math.asin(clamp(dir.z/o.scale.y,-1,1)))}
function pose(time,ride,walk,drive,flap,push,coast,steps){
let bob=sin(time*5),stride=sin(steps),fly=flap;
body.position.y=.019*bob+.053*abs(stride)*walk+.122*push;
body.rotation.z=.034*bob-.216*push+.085*coast-.14*drive;
head.rotation.z=-.073+.04*sin(time*3)-body.rotation.z*.67+.09*fly;
head.rotation.y=.093*sin(time*.87)-ride*.078;
head.position.y=.69+.032*sin(time*4.3)-.06*push;
jaw.rotation.z=-.011-.044*max(0,sin(time*1.7))-.09*fly;
for(let eye of eyes)eye.scale.y=1-.96*pow(max(0,cos(time*2.15+1.74)),200);
for(let i=0;i<2;i++){
let geom=ribbons[i].geometry,att=geom.attributes.position;
for(let j=0;j<att.count;j++){
let f=j%25/24,b=j<25?1:-1;
att.setXYZ(j,-.011-f*(i?.88:1.21)*(1-.31*drive),.493+f*(.108-.208*i-.45*walk-.19*drive)+sin(f*9-time*9-i)*.057*f+b*(.069-.023*i)+push*.04,.137+.062*i+.051*sin(f*8-time*4)*f)}
att.needsUpdate=true;geom.computeVertexNormals()}
bird.updateWorldMatrix(true,false);frame.updateWorldMatrix(true,true);
for(let [i,{s,hip,leg,foot,wing,arm}] of limbs.entries()){
let start=V(.006,body.position.y-.139,s*.19);
let ankle=bird.worldToLocal(pedals[i].getWorldPosition(V())).add(V(-.053,.109,0));
let stridePos=V(s*.185*stride,-.833+max(0,s*cos(steps))*.138,s*.155);
ankle.lerp(stridePos,1-ride);ankle.lerp(V(.338,-.436,s*.176),drive);
let delta=ankle.clone().sub(start),knee=start.clone().lerp(ankle,.46);
knee.x+=sqrt(max(.005,.425**2-delta.lengthSq()*.25))*.73;knee.z+=s*.043;
link(hip,start,knee);link(leg,knee,ankle);foot.position.copy(ankle);foot.position.y-=.036;
foot.rotation.z=ride*.147*sin(crank.rotation.z)*s;
const shoulder=V(-.161,.112+body.position.y,s*.267),
hand=bird.worldToLocal(frame.localToWorld(V(.336,1.303,s*.347)));
hand.lerp(V(-.238,-.33,s*.312),1-ride);hand.lerp(V(.523,-.073,s*.253),drive);
let middle=shoulder.clone().lerp(hand,.48);middle.z+=s*.113;middle.y-=.053;
middle.lerp(V(-.226,.255+sin(time*5)*.18,s*.715),fly);
hand.lerp(V(-.319,.28+sin(time*5)*.59,s*1.202),fly);
link(wing,shoulder,middle);link(arm,middle,hand)}
}
