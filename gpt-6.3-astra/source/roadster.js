'use strict';
const pillars=[];
const car=group(scene),chassis=group(car),rims=[],steerers=[],door=group(chassis,.58,.65,1.02);
const env=texture(256,128,(ctx,w,h)=>{let g=ctx.createLinearGradient(0,0,0,h);
for(let [v,c] of [[0,'#3b8acc'],[.34,'#c3f1ff'],[.44,'#ffefd2'],[.49,'#fffbee'],[.5,'#432918'],[.7,'#261d1d'],[1,'#505567']])g.addColorStop(v,c);ctx.fillStyle=g;ctx.fillRect(0,0,w,h)});
env.mapping=T.EquirectangularReflectionMapping;
const cherry=paint(0xf12615,.19,.31,{envMap:env,envMapIntensity:1.08}),chrome=paint(0xfafaff,.19,.76,{envMap:env,envMapIntensity:1.37}),cabin=paint(0x361d1a),tan=paint(0xb95d30,.51),stripe=paint(0xffefcf,.29,.18);
shade(car,0,0,6.55,3.5,.96);shade(car,0,0,4.79,2.77,.93);
shell(chassis,cherry,[[-2.35,.549,.018,.39],[-2.312,.558,.18,.824],[-2.18,.577,.308,.988],[-1.74,.59,.347,1.061],[-1.25,.6,.339,1.067],[-.89,.578,.296,1.029],[.4,.548,.273,1.018],[1.23,.539,.361,1.071],[1.62,.534,.36,1.064],[2.11,.515,.273,.991],[2.374,.48,.212,.863],[2.398,.478,.022,.665]],.42);
box(chassis,cabin,-.118,.834,0,1.683,.063,1.699);
box(chassis,black,-.144,.868,0,1.474,.043,1.58);
const mitts=group(chassis);
for(let s of [-1,1]){
ell(mitts,navy,.188,1.058,.424+s*.204,.051,.054,.044);
ell(mitts,cream,.121,1.002,.424+s*.21,.115,.06,.058).rotation.z=.595;
}
for(let s of [-1,1]){
const seat=group(chassis,-.584,.869,s*.425);
ell(seat,tan,0,0,0,.38,.11,.327);
ell(seat,cabin,-.203,.197,0,.167,.377,.36).rotation.z=.23;
ell(seat,tan,-.149,.204,0,.164,.36,.323).rotation.z=.21;
ell(seat,cabin,-.271,.535,0,.114,.139,.221);
for(let i=-2;i<=2;i++)ell(seat,leather,-.017,.209,i*.075,.014,.21,.008,true).rotation.z=.17;
curve(chassis,chrome,[[-1.04,.855,s*.71],[-1.01,1.347,s*.671],[-1.01,1.51,s*.43],[-1.01,1.35,s*.203],[-1.04,.86,s*.17]],.034);
pillars.push(curve(chassis,chrome,[[.71,.792,s*.878],[.39,1.388,s*.796],[.388,1.399,s*.718]],.029));
const doorBody=s===1?door:group(chassis,.58,.65,-1.02);
box(doorBody,cherry,-.639,-.013,s*.01,1.29,.43,.067);
box(doorBody,chrome,-.639,.201,s*.015,1.32,.029,.083);
box(doorBody,chrome,-1.085,.087,s*.054,.222,.039,.048);
box(doorBody,black,-.638,-.209,s*.04,1.27,.012,.013);
tube(doorBody,chrome,V(-.042,.19,0),V(-.098,.352,s*.115),.021);
ell(doorBody,cherry,-.088,.343,s*.143,.107,.08,.144);
ell(doorBody,chrome,-.137,.344,s*.149,.067,.068,.13);
for(let x of [-1.536,1.536]){
let steer=group(car,x,.418,s*.99),wheel=group(steer);
rims.push(wheel);if(x>0)steerers.push(steer);
shade(car,x,s*.99,1.26,.58,.95);
mesh(chassis,new T.TorusGeometry(.446,.036,10,40,PI),cherry,x,.418,s*1.015);
ell(chassis,black,x,.441,s*1.041,.424,.399,.058);
ring(wheel,rubber,0,0,0,.324,.096,64).scale.z=1.58;
ring(wheel,rubber,0,0,.102*s,.31,.074,64);ring(wheel,chrome,0,0,.169*s,.273,.026,64);
ring(wheel,ivory,0,0,.154*s,.345,.009);
tube(wheel,black,V(0,0,-.125),V(0,0,.14),.256,.256,36);
for(let j=0;j<10;j++){
let a=j*TAU/10;
tube(wheel,chrome,V(0,0,s*.193),V(.277*sin(a),.277*cos(a),s*.163),.037,.017,6)}
ell(wheel,chrome,0,0,s*.192,.106,.106,.027);
ell(wheel,cherry,0,0,s*.216,.053,.053,.015);batch(wheel)}
ell(chassis,cherry,1.567,.711,s*.763,.732,.249,.254);
ell(chassis,chrome,2.191,.668,s*.759,.164,.179,.181);
ell(chassis,flat(0xfff5d4),2.257,.668,s*.759,.124,.144,.15);
ell(chassis,orange,2.302,.433,s*.798,.044,.049,.095);
ell(chassis,chrome,-2.258,.611,s*.737,.083,.123,.211);
for(let i of [-1,1])ell(chassis,flat(0xff3012),-2.32,.616,s*.737+i*.084,.05,.087,.077);
tube(chassis,chrome,V(-2.18,.249,s*.673),V(-2.423,.249,s*.673),.068);
tube(chassis,black,V(-2.42,.249,s*.673),V(-2.429,.249,s*.673),.054);
curve(chassis,stripe,[[.698,.855,s*.133],[1.25,.906,s*.133],[1.603,.901,s*.133],[2.102,.794,s*.133],[2.36,.712,s*.133]],.066).scale.y=.95;
box(chassis,chrome,.02,.283,s*1.019,2.248,.043,.067)}
const windshieldBar=box(chassis,chrome,.384,1.397,0,.037,.031,1.567);
const glass=paint(0xb5e8fc,.12,.12,{side:T.DoubleSide,transparent:true,opacity:.118,depthWrite:false,envMap:env});
const screenGlass=mesh(chassis,geo([.727,.818,.876,.727,.818,-.876,.384,1.397,-.781,.384,1.397,.781],[0,1,2,0,2,3]),glass);
ell(chassis,chrome,2.357,.474,0,.083,.186,.631);
ell(chassis,black,2.394,.476,0,.061,.154,.596);
for(let i=-7;i<=7;i++)box(chassis,chrome,2.456-.066*(i/8)**2,.471,i*.073,.011,.233-.1*(i/7)**2,.009);
for(let s of [-1,1])box(chassis,chrome,s*2.312,.318,0,.159,.067,1.848);
const plateTex=texture(256,80,(ctx)=>{ctx.fillStyle='#17243c';ctx.fillRect(0,0,256,80);ctx.fillStyle='#ffda85';ctx.textAlign='center';ctx.font='bold 52px Arial';ctx.fillText("PELICAN",128,58)});
mesh(chassis,new T.PlaneGeometry(.58,.179),flat(0xffffff,{map:plateTex}),-2.365,.534,0).rotation.y=-PI/2;
const dash=group(chassis,.503,1.024,.42);
box(chassis,cabin,.574,.925,0,.285,.224,1.714);
box(chassis,tan,.418,.901,-.364,.052,.108,.834);
box(chassis,chrome,.383,.914,-.411,.028,.016,.138);
ell(chassis,black,.55,1.029,.42,.179,.124,.367);
const dialTex=texture(256,256,(ctx)=>{
ctx.translate(128,128);ctx.fillStyle='#111522';ctx.fillRect(-128,-128,256,256);
ctx.textAlign='center';ctx.font='bold 20px Arial';
for(let i=0;i<=40;i++){let a=(i/40-.5)*4.66;ctx.fillStyle=i<34?'#fff7da':'#ff683d';ctx.save();ctx.rotate(a);ctx.fillRect(-1,-121,3,i%4?9:19);ctx.restore();
if(i%4===0)ctx.fillText(''+i/4*16,82*sin(a),-82*cos(a)+6)}
ctx.fillStyle='#ffcd7c';ctx.font='bold 17px Arial';ctx.fillText('KM/H',0,56)});
let needle;
for(let j=-1;j<=1;j++){
let d=group(dash,-.139,0,j*.199);d.rotation.y=-PI/2;d.scale.setScalar(j?.7:1);
ring(d,chrome,0,0,0,.109,.009);
mesh(d,new T.CircleGeometry(.109,32),flat(0xffffff,{map:dialTex}));
let n=group(d,0,0,.006);box(n,flat(0xff5222),0,.04,0,.004,.105,.005);n.rotation.z=1;if(!j)needle=n}
const steering=group(chassis,.208,1.022,.424);steering.rotation.y=-PI/2;
ring(steering,leather,0,0,0,.214,.021);
for(let i=0;i<3;i++)tube(steering,chrome,V(),V(.207*sin(i*TAU/3),-.207*cos(i*TAU/3),0),.028,.017);
ell(steering,black,0,0,0,.07,.07,.029);
ell(steering,gold,0,0,.03,.037,.037,.012);
