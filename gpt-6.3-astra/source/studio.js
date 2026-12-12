'use strict';
const T=THREE,$=s=>document.getElementById(s), V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),
 PI=Math.PI,TAU=2*PI,{sin,cos,abs,pow,sqrt,min,max}=Math,clamp=(x,l=0,h=1)=>min(h,max(l,x)),
 mix=(a,b,t)=>a+(b-a)*t,smooth=t=>(t=clamp(t),t*t*(3-2*t)),ease=(t,a,b)=>smooth((t-a)/(b-a));
let seed=9274;
function rand(a=0,b=1){seed=Math.imul(1664525,seed)+1013904223>>>0;return mix(a,b,seed/4294967296)}
const scene=new T.Scene(),camera=new T.PerspectiveCamera(38,1,.035,550);
let renderer;
try{renderer=new T.WebGLRenderer({canvas:$('film'),antialias:true,alpha:false,powerPreference:"high-performance"})}
catch(err){$('error').hidden=false;throw err}
renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
scene.background=new T.Color(0xffddac);scene.fog=new T.FogExp2(0xffdfbd,.011);
function add(p,obj,x=0,y=0,z=0){p.add(obj);obj.position.set(x,y,z);return obj}
function group(p,x,y,z){return add(p,new T.Group(),x,y,z)}
const colors=new Map();
function paint(color,roughness=.65,metalness=0,props={}){return new T.MeshStandardMaterial({color,roughness,metalness,...props})}
function mat(c){if(c.isMaterial)return c;if(!colors.has(c)) colors.set(c,paint(c));return colors.get(c)}
function flat(color,props={}){return new T.MeshBasicMaterial({color,...props})}
function mesh(p,geo,c,x,y,z){let m=add(p,new T.Mesh(geo,mat(c)),x,y,z);m.castShadow=!m.material.transparent;m.receiveShadow=true;return m}
const sphere=new T.SphereGeometry(1,32,22),ball=new T.SphereGeometry(1,14,10),cube=new T.BoxGeometry();
function ell(p,c,x,y,z,a,b,d,low=false){let m=mesh(p,low?ball:sphere,c,x,y,z);m.scale.set(a,b,d);return m}
function box(p,c,x,y,z,a,b,d){let m=mesh(p,cube,c,x,y,z);m.scale.set(a,b,d);return m}
function tube(p,c,a,b,r,s=r,n=12){const dir=b.clone().sub(a),m=mesh(p,new T.CylinderGeometry(s,r,dir.length(),n),c,...a.clone().lerp(b,.5).toArray());m.quaternion.setFromUnitVectors(V(0,1),dir.normalize());return m}
function curve(p,c,pts,r,segments=24){let line=new T.CatmullRomCurve3(pts.map(k=>k.isVector3?k:V(...k)));return mesh(p,new T.TubeGeometry(line,segments,r,9),c)}
function ring(p,c,x,y,z,r,t,n=56){return mesh(p,new T.TorusGeometry(r,t,10,n),c,x,y,z)}
function geo(points,idx){const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(points,3));g.setIndex(idx);g.computeVertexNormals();return g}
// Cross sections along X. Each entry gives x, center height, half height and half width.
function shell(p,c,sections,power=1,steps=40){
let xyz=[],ix=[],f=x=>Math.sign(x)*pow(abs(x),power);
sections.forEach(([x,y,h,w,z=0],i)=>{for(let j=0;j<steps;j++){
let t=j*TAU/steps;xyz.push(x,y+h*f(cos(t)),z+w*f(sin(t)));
if(i){let a=(i-1)*steps+j,b=(i-1)*steps+(j+1)%steps;ix.push(a,b,a+steps,b,b+steps,a+steps)}
}});return mesh(p,geo(xyz,ix),c)}
function batch(parent){
const lists=new Map();parent.updateWorldMatrix(true,true);let inv=parent.matrixWorld.clone().invert();
parent.traverse(m=>{if(!m.isMesh||m.material.transparent)return;let k=m.material;
if(!lists.has(k))lists.set(k,[]);lists.get(k).push(m)});
for(const [c,ms] of lists){
if(ms.length<2)continue;
let v=[],n=[],i=[],u=[],pos=V(),normal=V();
for(const m of ms){
let g=m.geometry,att=g.attributes,xf=inv.clone().multiply(m.matrixWorld),nm=new T.Matrix3().getNormalMatrix(xf),base=v.length/3;
for(let j=0;j<att.position.count;j++){
pos.fromBufferAttribute(att.position,j).applyMatrix4(xf);normal.fromBufferAttribute(att.normal,j).applyNormalMatrix(nm);
v.push(pos.x,pos.y,pos.z);n.push(normal.x,normal.y,normal.z);if(att.uv)u.push(att.uv.getX(j),att.uv.getY(j));else u.push(0,0)}
if(g.index)for(let j of g.index.array)i.push(base+j);else for(let j=0;j<att.position.count;j++)i.push(base+j);
m.removeFromParent()}
let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setAttribute('normal',new T.Float32BufferAttribute(n,3));g.setAttribute('uv',new T.Float32BufferAttribute(u,2));g.setIndex(i);mesh(parent,g,c)
}}
function texture(w,h,draw){const can=document.createElement('canvas');can.width=w;can.height=h;draw(can.getContext('2d'),w,h);const tex=new T.CanvasTexture(can);tex.colorSpace=T.SRGBColorSpace;return tex}
const blur=texture(128,128,(ctx)=>{let g=ctx.createRadialGradient(64,64,0,64,64,64);g.addColorStop(0,'#000e');g.addColorStop(.45,'#0006');g.addColorStop(1,'#0000');ctx.fillStyle=g;ctx.fillRect(0,0,128,128)});
function shade(p,x,z,w,d,alpha=.68){let m=mesh(p,new T.PlaneGeometry(w,d),flat(0x24172a,{transparent:true,map:blur,opacity:alpha,depthWrite:false}),x,.011,z);m.rotation.x=-PI/2;m.receiveShadow=false;return m}
const hemi=add(scene,new T.HemisphereLight(0xfffaff,0xf5c5b7,1.68));
const sun=add(scene,new T.DirectionalLight(0xffd092,3.25),4,6,-7);
sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);
Object.assign(sun.shadow.camera,{left:-8,right:8,top:7,bottom:-7,near:.2,far:32});
sun.shadow.normalBias=.012;sun.shadow.bias=-.00022;
const fill=add(scene,new T.DirectionalLight(0xc9edff,1.13),2,4,6);
const steel=paint(0xe5f6fc,.22,.55),black=paint(0x172130,.56,.18),rubber=paint(0x161b27,.88),leather=paint(0x773726,.48),ivory=paint(0xffefd0),gold=paint(0xffae32,.32,.32);
