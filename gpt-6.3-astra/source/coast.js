'use strict';
const uniforms={time:{value:0},miles:{value:0}};
function landscape(g,fragment,side=T.FrontSide){
const s=new T.ShaderMaterial({side,uniforms,vertexShader:`
varying vec3 wp;
void main(){wp=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);}`,
fragmentShader:`
varying vec3 wp;
uniform float time,miles;
float hash(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
float noise(vec2 p){vec2 f=fract(p),i=floor(p);f=f*f*(3.-2.*f);
return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1)),f.x),f.y);}
float fb(vec2 p){return .53*noise(p)+.27*noise(p*2.13)+.13*noise(p*4.37)+.07*noise(p*8.71);}
const vec3 sun=vec3(-.052,.139,-.98894);
`+fragment});return add(scene,new T.Mesh(g,s))}
const sky=landscape(new T.SphereGeometry(410,48,32),`
void main(){
vec3 d=normalize(wp-cameraPosition);float h=max(0.,d.y),r=length(d-sun);
vec3 col=mix(vec3(1.,.846,.61),vec3(1.,.61,.43),smoothstep(-.02,.112,h));
col=mix(col,vec3(.24,.607,.813),smoothstep(.090,.356,h));
col=mix(col,vec3(.025,.24,.49),smoothstep(.32,.95,h));
vec2 uv=d.xz/(h+.035)*vec2(1.7,4.2)+vec2(time*.005+miles*.0007,17.);
float c=fb(uv+fb(uv*1.6)*1.4);
float cloud=smoothstep(.51,.65,c)*smoothstep(.015,.13,h)*(1.-smoothstep(.4,.86,h));
vec3 pink=mix(vec3(1.,.85,.63),vec3(.89,.51,.46),smoothstep(.51,.72,c));
col=mix(col,pink,cloud*.87);
col+=vec3(.39,.27,.058)*exp(-r*4.)+vec3(.82,.51,.24)*exp(-r*13.);
col=mix(col,vec3(1.,1.,.92),1.-smoothstep(.044,.046,r));
gl_FragColor=vec4(col+(hash(gl_FragCoord.xy)-.5)*.009,1.);
}`,T.BackSide);
const sea=landscape(new T.PlaneGeometry(680,680).rotateX(-PI/2),`
void main(){
vec3 d=normalize(wp-cameraPosition);float dist=length(wp-cameraPosition);
vec2 uv=vec2((wp.x+miles*.21)*.84,wp.z*5.8);
float w=noise(uv+vec2(time*.55,time*.47))*.62+noise(uv*2.2-time*.62)*.28+noise(uv*4.)*.1;
float a=abs(d.x-sun.x)+max(0.,d.z);
float s=exp(-a*6.);
vec3 col=mix(vec3(.018,.29,.405),vec3(.201,.704,.773),w);
col=mix(col,vec3(.43,.56,.71),smoothstep(14.,66.,dist)*.64);
col+=vec3(.23,.18,.11)*smoothstep(.52,.8,w);
col=mix(col,vec3(1.,.704,.39),s*.78);
col+=vec3(1.,.89,.53)*smoothstep(.684,.85,w+s*.255)*(.24+1.4*s);
col=mix(col,vec3(1.,.84,.65),smoothstep(48.,205.,dist));
gl_FragColor=vec4(col,1.);}`);sea.position.y=-2.2;
const roadTex=texture(768,768,(ctx,w,h)=>{
const img=ctx.createImageData(w,h);for(let j=0;j<img.data.length;j+=4){
let k=rand(-18,19)+rand(-9,9);img.data[j]=69+k;img.data[j+1]=73+k;img.data[j+2]=83+k;img.data[j+3]=255}ctx.putImageData(img,0,0);
for(let j=0;j<4400;j++){ctx.fillStyle=j%2?'#f5d2b113':'#100d1a18';ctx.fillRect(rand(0,w),rand(0,h),rand(2,45),rand(.4,1.8))}
});
roadTex.wrapS=roadTex.wrapT=T.RepeatWrapping;roadTex.repeat.set(52,2);roadTex.anisotropy=4;
// Use the tangent at the vehicle as the local forward direction. Keep distant bends continuous.
const bendParts=[];
function bendable(node,plane=false){
if(!plane&&node.geometry===cube)node.geometry=new T.BoxGeometry(1,1,1,126);
const pos=node.geometry.attributes.position;
bendParts.push({node,pos,base:pos.array.slice(),axis:plane?1:2,scale:plane?-1:node.scale.z});
return node}
function pavement(...args){return bendable(box(scene,...args))}
function bendRoad(s){
const a=s/49,b=s/97+.85,base1=sin(a),base2=sin(b),slope=.211*cos(a)+.103*cos(b);
function curveZ(x){
let delta=10.34*(sin(a+x/49)-base1)+10*(sin(b+x/97)-base2)-x*slope;
return 23*Math.tanh(delta/23)}
let lastX,offset;
for(let {node,pos,base,axis,scale} of bendParts){
for(let n=0;n<base.length;n+=3){
let x=node.position.x+node.parent.position.x+base[n]*node.scale.x;
if(lastX!==x){lastX=x;offset=curveZ(x)}
pos.array[n+axis]=base[n+axis]+offset/scale}
pos.needsUpdate=true}
for(let g of inland){
let x=g.position.x;
g.position.z=curveZ(x)+max(0,camera.position.z-5.75);
g.rotation.y=-Math.atan((curveZ(x+1)-curveZ(x-1))*.5)}
}
const road=mesh(scene,new T.PlaneGeometry(364,14,136,1),paint(0xffffff,.84,0,{map:roadTex}));road.rotation.x=-PI/2;bendable(road,true);
const inland=[],scenery=[];
function loop(obj,at,period,rate=1){scenery.push({obj,at,period,rate});obj.position.x=at;return obj}
const centerLine=0xffb236;
for(let z of [-.09,.09,-5.58,5.58])pavement(abs(z)<1?centerLine:ivory,0,0,z,350,.009,.096);
for(let z of [-6.4,6.4]){
pavement(0xb19983,0,0,z,344,.21,.93);
pavement(0xf8d6a6,0,.1,z,344,.06,.87)}
pavement(0x7d624f,0,-1.8,0,350,3.5,13.6);
pavement(0xad7952,0,-1.54,22.2,350,3.06,31.4);
const rail=paint(0x5b636a,.46,.28),post=0xd7ad84;
for(let y of [.37,.63])pavement(rail,0,y,-6.48,330,.046,.05);
const railSection=group(scene);
for(let i=-28;i<28;i++){
let x=i*5;box(railSection,post,x,.43,-6.48,.21,.86,.21);
box(railSection,rail,x,.83,-6.48,.23,.105,.23);
box(railSection,0xf5cd8c,x,.655,-6.36,.125,.09,.02);
for(let z of [-3.22,3.22])box(railSection,ivory,x,.001,z,1.8,.011,.072)}
batch(railSection);for(let m of railSection.children)bendable(m);loop(railSection,0,5);
function rock(p,x,y,z,w,h,b,col){
let g=new T.DodecahedronGeometry(1,0),att=g.attributes.position;
for(let j=0;j<att.count;j++){
let v=V().fromBufferAttribute(att,j);let t=1+.13*sin(v.x*18+v.z*11);
att.setXYZ(j,(v.x*(1-v.y*.26)+v.y*.18)*t,v.y*t,v.z*(1-v.y*.22)*t)}
g.computeVertexNormals();let m=mesh(p,g,col,x,y,z);m.scale.set(w,h,b);m.rotation.y=rand(-.23,.23);return m}
const cliffs=[0x975e50,0xb97859,0x995b46,0xd0926e,0x865044],leaf=[0x15524a,0x246444,0x5a843a,0x86a046];
function tree(p,x,y,z,s){
let g=group(p,x,y,z);g.scale.setScalar(s);
tube(g,0x4a3931,V(),V(0,2,0),.1,.042,6);
for(let i=0;i<3;i++)tube(g,leaf[i],V(0,.48+i*.57,0),V(0,2.2+i*.47,0),.66-i*.11,.02,8)}
function island(p,x,z,size){
let g=group(p,x,-2.45,z);g.scale.setScalar(size);
for(let j=0;j<13;j++){let dx=rand(-8,8),h=rand(1.4,3.3)*(1-abs(dx)*.079);
rock(g,dx,0,rand(-2,3),rand(1,4),h,rand(1,3),cliffs[j%5])}
tube(g,cliffs[1],V(0,-.17,0),V(0,2.906,0),5.56,3.64,10);
for(let k=0;k<8;k++)rock(g,cos(k*.785)*3.75,.763,sin(k*.785)*3.45,1.97,2.47,1.69,cliffs[k%5]);
ell(g,leaf[2],0,2.79,0,4.12,.49,3.74,true);
for(let j=0;j<10;j++)tree(g,rand(-3.5,3.5),2.7,rand(-1.93,-.44),rand(.42,1.17));
return g}
const lightIsland=group(scene);
let islandBase=island(lightIsland,0,-35,1.28);
function lighthouse(p){
let g=group(p,0,3.07,.56),red=0xd43c21;
for(let j=0;j<5;j++)tube(g,j%2?red:ivory,V(0,j,0),V(0,j+1,0),.85-.067*j,.85-.067*(j+1),20);
for(let j=0;j<3;j++)box(g,black,0,j*1.47+.56,.82-.1*j,.25,.51,.11);
tube(g,black,V(0,5,0),V(0,5.22,0),.83,.9,24);
tube(g,flat(0xffda6c),V(0,5.22,0),V(0,6.17,0),.49,.49);
for(let j=0;j<10;j++){let a=j*PI/5;box(g,black,sin(a)*.51,5.7,cos(a)*.51,.052,.99,.052);
box(g,black,sin(a)*.83,5.42,cos(a)*.83,.037,.44,.037)}
ring(g,black,0,5.63,0,.83,.032).rotation.x=PI/2;
tube(g,red,V(0,6.15,0),V(0,6.8,0),.81,.07,18);
tube(g,black,V(0,6.8,0),V(0,7.33,0),.05,.03)}
lighthouse(islandBase);batch(lightIsland);loop(lightIsland,-29,132,.105);
for(let j=0;j<8;j++){
let g=group(scene);island(g,0,rand(-76,-53),rand(.77,1.84));batch(g);loop(g,j*46+28,368,.14)}
for(let j=0;j<3;j++){
const g=group(scene);
for(let i=0;i<30;i++)rock(g,i*12-180,-3,-102-j*23,rand(10,24),rand(3,12),rand(6,16),[0x63557d,0xa5767c,0xac7977][j]);batch(g);loop(g,0,60,.036)}
for(let j=0;j<6;j++){
const g=group(scene,0,-2.18,rand(-46,-24));
ell(g,0x4c3340,0,0,0,1.64,.33,.52,true);tube(g,black,V(),V(0,4.8,0),.043);
const sail=flat(j%2?0xfff4cd:0xffae63,{side:T.DoubleSide});
mesh(g,geo([-.1,.46,0,-1.74,.58,0,-.1,4.56,0,.08,.61,0,1.33,.66,0,.08,3.92,0],[0,1,2,3,4,5]),sail);
loop(g,j*38-21,228,.31)}
// Wind-swept palm fronds built from folded ribbons.
function palm(p,x,y,z,h){
let g=group(p,x,y,z),lean=rand(-1.1,1.1);
for(let k=0;k<10;k++)tube(g,k%2?0x81503a:0x683f31,V(lean*(k/10)**2,k*h/10,0),V(lean*((k+1)/10)**2,(k+1)*h/10,0),.18-k*.006,.154-k*.006,7);
for(let i=0;i<14;i++){
let a=i*2.4,l=rand(1.9,3.36),b=i*.17-.55,v=[],ix=[];
for(let k=0;k<=10;k++){
let t=k/10,w=.34*pow(sin(PI*t),.65),u=l*t,y=h+b*t+sin(PI*t)*.8-1.12*t*t;
for(let s of [-1,0,1])v.push(lean+u*cos(a)-s*w*sin(a),y-abs(s)*w*.57,u*sin(a)+s*w*cos(a));
if(k)for(let f=0;f<2;f++){let m=k*3+f;ix.push(m-3,m-2,m,m,m-2,m+1)}}
let c=mat(leaf[i%4]);c.side=T.DoubleSide;mesh(g,geo(v,ix),c)}
}
for(let i=0;i<12;i++){
let g=group(scene);inland.push(g);
for(let j=0;j<6;j++)rock(g,rand(-11,11),-1,rand(15.6,24.6),rand(4,10),rand(4,17),rand(3.7,6),cliffs[j%5]);
for(let j=0;j<15;j++)ell(g,leaf[j%4],rand(-12,12),.32,rand(7.3,9.3),rand(.36,1.5),rand(.38,1.19),.86,true);
palm(g,0,0,7.6,rand(5,9));if(i%2) palm(g,3,0,9,rand(4,7));
batch(g);loop(g,i*23,276)}
const flock=[];
for(let i=0;i<11;i++){
let g=group(scene,0,rand(5.4,9.6),rand(-27,-17));
let c=flat(0x543e45,{side:T.DoubleSide});for(let s of [-1,1]){
let w=mesh(g,geo([0,0,.09,s*.42,.22,.02,s*.86,.09,0,s*.43,.14,-.02,0,-.065,-.04],[0,1,3,1,2,3,0,3,4]),c);w.name='wing'}
g.scale.setScalar(rand(.38,.68));flock.push(g);loop(g,(i<6?-22:4)+rand(-5,5),95,.15)}
function moveWorld(distance,time){
uniforms.time.value=time;uniforms.miles.value=distance;roadTex.offset.x=distance/7;
for(let {obj,at,period,rate} of scenery)obj.position.x=T.MathUtils.euclideanModulo(at-distance*rate+period/2,period)-period/2;
flock.forEach((g,i)=>{g.position.x+=4*sin(time*.22+i);g.children.forEach((w,j)=>w.rotation.z=(j?1:-1)*(.09+.2*sin(time*3+i)))});
bendRoad(distance);
sky.position.copy(camera.position)}
