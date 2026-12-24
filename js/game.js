{
const $=id=>document.getElementById(id);

function game(){
const RM=matchMedia('(prefers-reduced-motion: reduce)').matches;
const TOUCH=matchMedia('(pointer: coarse)').matches;
const rand=(a,b)=>a+Math.random()*(b-a),clamp=(v,a,b)=>v<a?a:v>b?b:v,lerp=(a,b,t)=>a+(b-a)*t;
const sstep=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};
const lin=h=>new THREE.Color(h).convertSRGBToLinear();

/* ---------- settings ---------- */
const S={tod:'golden',q:TOUCH?'fast':'ultra',inv:false,best:0,view:'chase',mode:'free',fly:TOUCH?'easy':'real',diff:'pilot',mouse:!TOUCH,sens:1,music:.6,sfx:.9,tod0:'golden',prog:{}};
try{const s=JSON.parse(localStorage.getItem('skycanyon-v2')||'{}');Object.assign(S,s)}catch(e){}
if(!S.v3){if(S.q!=='fast'&&!TOUCH)S.q='ultra';S.v3=1}
const saveS=()=>{try{localStorage.setItem('skycanyon-v2',JSON.stringify(S))}catch(e){}};

/* ---------- terrain maths (CPU) ---------- */
const perm=new Uint8Array(512);
{const p=[...Array(256).keys()];let s=9871;const r=()=>(s=(s*16807)%2147483647)/2147483647;
 for(let i=255;i>0;i--){const j=Math.floor(r()*(i+1)),t=p[i];p[i]=p[j];p[j]=t}for(let i=0;i<512;i++)perm[i]=p[i&255]}
const GX=[1,-1,0,0,.7071,-.7071,.7071,-.7071],GY=[0,0,1,-1,.7071,.7071,-.7071,-.7071];
const gr=(h,x,y)=>GX[h&7]*x+GY[h&7]*y;
function pn(x,y){
  const xi=Math.floor(x),yi=Math.floor(y),xf=x-xi,yf=y-yi,X=xi&255,Y=yi&255;
  const u=xf*xf*xf*(xf*(xf*6-15)+10),v=yf*yf*yf*(yf*(yf*6-15)+10);
  const a=gr(perm[X+perm[Y]],xf,yf),b=gr(perm[X+1+perm[Y]],xf-1,yf),c=gr(perm[X+perm[Y+1]],xf,yf-1),d=gr(perm[X+1+perm[Y+1]],xf-1,yf-1);
  return (a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v)*1.4;
}
let ND=0,NDX=0,NDY=0;
function pnd(x,y){
  const xi=Math.floor(x),yi=Math.floor(y),xf=x-xi,yf=y-yi,X=xi&255,Y=yi&255;
  const u=xf*xf*xf*(xf*(xf*6-15)+10),v=yf*yf*yf*(yf*(yf*6-15)+10),du=30*xf*xf*(xf*(xf-2)+1),dv=30*yf*yf*(yf*(yf-2)+1);
  const ha=perm[X+perm[Y]]&7,hb=perm[X+1+perm[Y]]&7,hc=perm[X+perm[Y+1]]&7,hd=perm[X+1+perm[Y+1]]&7;
  const a=GX[ha]*xf+GY[ha]*yf,b=GX[hb]*(xf-1)+GY[hb]*yf,c=GX[hc]*xf+GY[hc]*(yf-1),d=GX[hd]*(xf-1)+GY[hd]*(yf-1),k1=b-a,k2=c-a,k3=a-b-c+d;
  ND=(a+k1*u+k2*v+k3*u*v)*1.4;
  NDX=(GX[ha]+(GX[hb]-GX[ha])*u+(GX[hc]-GX[ha])*v+(GX[ha]-GX[hb]-GX[hc]+GX[hd])*u*v+du*(k1+k3*v))*1.4;
  NDY=(GY[ha]+(GY[hb]-GY[ha])*u+(GY[hc]-GY[ha])*v+(GY[ha]-GY[hb]-GY[hc]+GY[hd])*u*v+dv*(k2+k3*u))*1.4;
}
function eroded(x,z,oc){let s=0,b=.5,dx=0,dz=0;for(let i=0;i<oc;i++){pnd(x,z);dx+=NDX;dz+=NDY;s+=b*(ND*.5+.5)/(1+dx*dx+dz*dz);b*=.5;const nx=1.6*x-1.2*z;z=1.2*x+1.6*z;x=nx}return s}
function ridged(x,z,oc){let s=0,a=.5,f=1,w=1;for(let i=0;i<oc;i++){let n=1-Math.abs(pn(x*f,z*f));n*=n;n*=w;w=clamp(n*2,0,1);s+=n*a;f*=2.03;a*=.5}return s}
const route=z=>260*Math.sin(z*.0009)+150*Math.sin(z*.00033+1.7);
const routeD=z=>.234*Math.cos(z*.0009)+.0495*Math.cos(z*.00033+1.7);
const roadX=z=>route(z)+78+18*Math.sin(z*.0021+.6),roadY=z=>7+3*Math.sin(z*.0011),roadD=z=>routeD(z)+.0378*Math.cos(z*.0021+.6);
/* airfields: flat pads with an obstacle-free approach corridor along each runway */
const AIRPORTS=[
  {name:'Valle Alta',code:'LVA',x:2400,z:-1500,h:0,y:70,s:-1,rl:2160},
  {name:'Lago Nord',code:'LGN',x:-6200,z:-19500,h:.42,y:38,s:1,rl:3200}
].map(a=>Object.assign(a,{dx:Math.sin(a.h),dz:-Math.cos(a.h),L:1300,W:300}));
AIRPORTS.forEach(a=>{const px=-a.dz,pz=a.dx;a.px=px;a.pz=pz;a.r0=[a.x+px*a.s*290,a.z+pz*a.s*290];a.r1=[a.r0[0]+px*a.s*a.rl,a.r0[1]+pz*a.s*a.rl]});
function apUV(a,x,z){const ex=x-a.x,ez=z-a.z;return [ex*a.dx+ez*a.dz,ex*a.px+ez*a.pz]}
function apShape(x,z,h){
  for(const a of AIRPORTS){
    const [u,v]=apUV(a,x,z),au=Math.abs(u),av=Math.abs(v);if(au>17000||av>12000)continue;
    /* a broad, natural-looking valley around the field that keeps the approaches clear */
    const w0=pn(x*.0010+3,z*.0010)*300+pn(x*.0037,z*.0037+8)*90,ou=Math.max(0,au-a.L),r=Math.hypot(ou,Math.max(0,av-a.W)),wq=w0*sstep(250,1100,r);
    const c1=a.y+3+ou*.036+Math.max(0,av+wq-420-ou*.09)**2*.00095,c2=a.y+3+Math.max(0,r+wq-420)*.4;
    const smin=(p,q,k)=>{const t=clamp(.5+.5*(q-p)/k,0,1);return q+(p-q)*t-k*t*(1-t)},ceil=smin(c1,c2,150);
    /* mountains shrink into foothills towards the field instead of being cut off */
    const f=clamp((ceil-a.y)/1150,.012,1);if(f<1&&h>a.y)h=a.y+(h-a.y)*f;
    const pad=sstep(a.W+380,a.W+40,av)*sstep(a.L+650,a.L+140,au);if(pad>0){const sv=v*a.s,q=(cu,cv,hu,hv)=>Math.hypot(Math.max(0,Math.abs(u-cu)-hu),Math.max(0,Math.abs(sv-cv)-hv));
      let dp=Math.min(q(0,0,1306,25),q(0,140,1226,14),q(20,262,400,104));for(const c of [-1200,-450,450,1200])dp=Math.min(dp,q(c,78,14,52));
      const un=sstep(9,46,dp)*(pn(x*.0105+4,z*.0105)*1.9+pn(x*.031,z*.031+7)*.75+pn(x*.083,z*.083)*.26);h+=(a.y+un-h)*pad}
  }
  return h;
}
function onAirport(x,z,m){for(const a of AIRPORTS){const [u,v]=apUV(a,x,z);if(Math.abs(u)<a.L+260+m&&Math.abs(v)<a.W+m)return a}return null}
/* secondary roads: wandering east-west and north-south roads, plus airport access roads */
let RNX=0,RNZ=0;
function rnet(x,z){
  const k=Math.round(z/7000),a1=x*.00031+k*1.7,a2=x*.0011+k*.9,zc=k*7000+900*Math.sin(a1)+300*Math.sin(a2),s1=.279*Math.cos(a1)+.33*Math.cos(a2);
  let d=Math.abs(z-zc)/Math.sqrt(1+s1*s1);RNX=x;RNZ=zc;
  const m=Math.round(x/8000),b1=z*.00027+m*2.3,b2=z*.0013+m*.7,xc=m*8000+1100*Math.sin(b1)+250*Math.sin(b2),s2=.297*Math.cos(b1)+.325*Math.cos(b2),d2=Math.abs(xc-route(z))<750?1e6:Math.abs(x-xc)/Math.sqrt(1+s2*s2);
  if(d2<d){d=d2;RNX=xc;RNZ=z}
  for(const a of AIRPORTS){const ax=a.r1[0]-a.r0[0],az=a.r1[1]-a.r0[1],t=clamp(((x-a.r0[0])*ax+(z-a.r0[1])*az)/(ax*ax+az*az),0,1),cx=a.r0[0]+ax*t,cz=a.r0[1]+az*t,d3=Math.hypot(x-cx,z-cz);if(d3<d){d=d3;RNX=cx;RNZ=cz}}
  return d;
}
/* the mountain range: a simulated, water-carved height map (tools/erode.mjs) that repeats every 16 km; two copies of it,
   turned against each other, are blended so the repeat never shows */
const RG=(()=>{const r=atob(window.SCA.range),n=r.length/2,h=new Float32Array(n);for(let i=0;i<n;i++)h[i]=(r.charCodeAt(i*2)|r.charCodeAt(i*2+1)<<8)*(2000/65535);window.SCA.range=null;return h})();
function range(x,z){
  x*=.0625;z*=.0625;const i=Math.floor(x),j=Math.floor(z),a=x-i,b=z-j,a2=a*a,a3=a2*a,b2=b*b,b3=b2*b;
  const w0=-.5*a3+a2-.5*a,w1=1.5*a3-2.5*a2+1,w2=-1.5*a3+2*a2+.5*a,w3=.5*a3-.5*a2,i0=(i-1)&1023,i1=i&1023,i2=(i+1)&1023,i3=(i+2)&1023;
  const row=q=>{const o=((j+q)&1023)*1024;return RG[o+i0]*w0+RG[o+i1]*w1+RG[o+i2]*w2+RG[o+i3]*w3};
  return row(-1)*(-.5*b3+b2-.5*b)+row(0)*(1.5*b3-2.5*b2+1)+row(1)*(-1.5*b3+2*b2+.5*b)+row(2)*(.5*b3-.5*b2);
}
function mount(x,z,oc){
  const fine=oc>3,wx=x+pn(x*.0011+71,z*.0011)*150+(fine?pn(x*.0052,z*.0052+9)*30:0),wz=z+pn(x*.0011,z*.0011+53)*150+(fine?pn(x*.0052+17,z*.0052)*30:0);
  /* the first copy is placed so its valley floor lies at Valle Alta, the second so another lies at Lago Nord */
  const b1=((x-2400)**2+(z+1500)**2)/4.2e7,b2=((x+6200)**2+(z+19500)**2)/4.2e7,k=sstep(-.13,.13,pn(x*.00012+5.3,z*.00012-9.1)-(b1<6?.75*Math.exp(-b1):0)+(b2<6?.75*Math.exp(-b2):0));
  let h=k<1?range(wx+2560,wz+10496):0;if(k>0)h=h*(1-k)+range(wx*.7986+wz*.6018+5120,wz*.7986-wx*.6018+4352)*k;
  h=Math.max(0,h);h=h*.62+1150*(1-Math.exp(-h*.00118));
  /* bare rock breaks up into buttresses and gullies; low ground stays smooth */
  const rock=sstep(60,420,h);
  if(rock>0){h+=(eroded(wx*.0068+3,wz*.0068,fine?5:2)-.36)*215*rock+(fine?(1-Math.abs(pn(wx*.021,wz*.021+8)))*16*rock:0);
    /* limestone beds: walls with ledges between them, strongest high up and broken along their length */
    const tb=sstep(260,560,h)*(.35+.65*sstep(-.2,.3,pn(x*.0014-5,z*.0014+9)));
    if(tb>0){const st=92+34*pn(x*.0009,z*.0009),t=(h+pn(wx*.004,wz*.004)*26)/st,f=t-Math.floor(t);h+=(sstep(.44,.86,f)-f)*st*tb*.85}}
  return h+22;
}
const H=(x,z)=>Hq(x,z,6),Hf=(x,z)=>Hq(x,z,4);
function Hq(x,z,oc,nr){
  const d=Math.abs(x-route(z));
  let mt=mount(x,z,oc)+pn(x*.0017+z*.0006,z*.0019-x*.0005)*34+pn(x*.0053+z*.0021,z*.0049-x*.0023)*9;
  /* the canyon: high rims along the river, cut by side valleys */
  const rim=sstep(2300,760,d+pn(x*.0016,z*.0016+4)*420)*sstep(-.32,.12,pn(z*.00042+3.1,7.7)+pn(x*.0011,z*.0011)*.35);
  if(rim>0){const e=eroded(x*.0036+9,z*.0036,oc>3?5:3);mt+=rim*(210+260*e+70*pn(x*.0021+2,z*.0021))}
  const rv=Math.max(0,1-d/42),fl=-11+(pn(x*.004+5,z*.004)*.5+.5)*26+d*.05-14*rv*rv;
  const v=sstep(60,590,d+(pn(x*.0024,z*.0024)*150+pn(x*.0083,z*.0083)*44)*sstep(55,230,d)),wall=v*(1-v)*4,sp=oc>3?1-Math.abs(pn(x*.0062+7,z*.0071)+pn(x*.017,z*.019+3)*.4):.7;
  let h=fl+(mt-fl)*v+(sp*sp-.45)*wall*62;
  const lk=sstep(-.3,-.56,pn(x*.00021+11.3,z*.00021-4.7));if(lk>0)h+=(-15+pn(x*.003,z*.003)*4-h)*lk;
  h=apShape(x,z,h);
  const rd=Math.abs(x-roadX(z));if(rd<44)h+=(roadY(z)-h)*sstep(44,11,rd);
  if(!nr){const d=rnet(x,z);if(d<46){const cx=RNX,cz=RNZ;let hc=Hq(cx,cz,3,true);const m=sstep(190,140,hc)*sstep(-1.5,1.5,hc);if(m>0){hc=Math.max(hc,2.2);h+=(hc+.25-h)*sstep(46,10,d)*m}}}
  return h;
}
const Hc=(x,z)=>Hq(x,z,2,true);
const ground=(x,z)=>Math.max(H(x,z),0);
const sunDir=new THREE.Vector3(0,.2,-1);
function sunShade(x,y,z){
  if(sunDir.y<=0)return 0;
  let res=1,t=6;const sx=sunDir.x,sy=sunDir.y,sz=sunDir.z;
  for(let i=0;i<24;i++){
    const py=y+3+sy*t;if(py>2500)break;
    const d=py-Hc(x+sx*t,z+sz*t);
    if(d<-1.5)return 0;
    res=Math.min(res,7*Math.max(d,0)/t);
    t+=Math.max(8,t*.3);
  }
  return clamp(res,0,1);
}

/* ---------- renderer ---------- */
const canvas=$('c');
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
renderer.outputEncoding=THREE.sRGBEncoding;
/* AgX-style tone curve: keeps colour in bright light and detail in the shadows */
const GL_TONE=`vec3 scTone(vec3 c){
  const mat3 A=mat3(0.842479062253094,0.0423282422610123,0.0423756549057051,0.0784335999999992,0.878468636469772,0.0784336,0.0792237451477643,0.0791661274605434,0.879142973793104);
  const mat3 B=mat3(1.19687900512017,-0.0528968517574562,-0.0529716355144438,-0.0980208811401368,1.15190312990417,-0.0980434501171241,-0.0990297440797205,-0.0989611768448433,1.15107367264116);
  c=A*max(c,vec3(1e-6));c=clamp((log2(c)+12.47393)/16.5,0.0,1.0);vec3 x2=c*c,x4=x2*x2;
  c=15.5*x4*x2-40.14*x4*c+31.96*x4-6.868*x2*c+0.4298*x2+0.1191*c-0.00232;
  c=pow(max(c,vec3(0.0)),vec3(1.30));float l=dot(c,vec3(0.2126,0.7152,0.0722));c=max(l+(c-l)*1.27,vec3(0.0));
  c=B*c;return pow(clamp(c,0.0,1.0),vec3(2.2));}`;
THREE.ShaderChunk.tonemapping_pars_fragment=THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }',GL_TONE+'\nvec3 CustomToneMapping(vec3 color){return scTone(color*toneMappingExposure);}');
renderer.toneMapping=THREE.CustomToneMapping;
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=THREE.PCFSoftShadowMap;
const scene=new THREE.Scene();
const camera=new THREE.PerspectiveCamera(62,1,1,24000);camera.layers.enable(1);
let baseFov=62;

/* ---------- shared atmosphere GLSL ---------- */
const AU={uFz:{value:0},uMip:{value:0},uSt:{value:0},uFr:{value:0},uSunDir:{value:new THREE.Vector3(0,.2,-1)},uBetaR:{value:new THREE.Vector3()},uBetaM:{value:new THREE.Vector3()},uSunE:{value:800},uMieG:{value:.8},
  uFogD:{value:1},uStorm:{value:0},uFl:{value:new THREE.Vector4(0,0,0,0)},uMieK:{value:1},uE0:{value:3.3},uAlt:{value:400},tSky:{value:null},uNight:{value:0},uDayK:{value:1},uFx:{value:1},uEnvK:{value:1},uMC:{value:0},tCloudM:{value:null},uRM:{value:new THREE.Vector2(1024,1024)},uVil:{value:[1e9,1e9,1e9,1e9,1e9]},uLp:{value:new THREE.Vector4(0,0,0,0)},uLd:{value:new THREE.Vector3(0,0,-1)},uMast:{value:Array.from({length:8},()=>new THREE.Vector4(0,-1e6,0,0))},uGnd:{value:new THREE.Color(.1,.1,.08)},uTime:{value:0},uCover:{value:.5},uCloudH:{value:2300},uSunCol:{value:new THREE.Color(1,1,1)},uHQ:{value:1},uUnder:{value:0},uVol:{value:0},uRefl:{value:0},tWeather:{value:null},tCloud:{value:null},uRes:{value:new THREE.Vector2(1,1)},uUW:{value:new THREE.Color(.02,.07,.08)}};
/* ---------- ray tracing against the terrain ----------
   The ground is kept on the GPU as two height maps: a sharp one that wraps around the camera (the tiles)
   and a coarse one out to the horizon. Rays are marched through them for sun shadows, sky light, bounce light and clouds. */
Object.assign(AU,{tHN:{value:null},tHF:{value:null},tGI:{value:null},tSN:{value:null},tSF:{value:null},tNoise:{value:null},uHN:{value:new THREE.Vector4(7000,0,0,-1)},uHNt:{value:new THREE.Vector2(616,11.3636)},uHF:{value:new THREE.Vector4(0,0,125,0)},uHFn:{value:323},
  uRT:{value:0},uBase:{value:1850},uTop:{value:3800}});
const GL_RT=`
uniform sampler2D tHN,tHF,tGI,tSN,tSF;uniform vec4 uHN,uHF;uniform vec2 uHNt;uniform float uHFn,uRT;
vec2 hnUV(vec2 p){return ((p+500.0)/uHNt.y+0.5)/uHNt.x;}
bool inNear(vec2 p){vec2 d=abs(p-uHN.yz);return max(d.x,d.y)<uHN.w;}
float hNear(vec2 p){vec2 r=texture2D(tHN,hnUV(p)).rg;return r.r+r.g;}
float hFar(vec2 p){vec2 r=texture2D(tHF,((p-uHF.xy)/uHF.z+(uHFn-1.0)*0.5+0.5)/uHFn).rg;return r.r+r.g;}
float hAt(vec2 p){return inNear(p)?hNear(p):hFar(p);}
vec2 hfUV(vec2 p){return ((p-uHF.xy)/uHF.z+(uHFn-1.0)*0.5+0.5)/uHFn;}
/* sun visibility of a point. Rays towards the sun are traced once per map cell and kept as the height the mountain
   shadow reaches there (r) and how far away the ridge casting it is (g), so any point is a single lookup. */
float sunRT(vec3 p){
  if(uSunDir.y<=0.0)return 0.0;
  vec2 e0=p.xz-uHN.yz;float m0=max(abs(e0.x),abs(e0.y));bool nr=uHN.w>0.0&&m0<uHN.w+uHNt.y*1.3;if(nr)p.xz=uHN.yz+clamp(e0,-uHN.w+0.5,uHN.w-0.5);
  vec2 s=nr?texture2D(tSN,hnUV(p.xz)).rg:texture2D(tSF,hfUV(p.xz)).rg;float w=(nr?1.2:7.0)+s.g*0.011;
  return smoothstep(-w,w,p.y-s.r+(nr?0.8:8.0));
}
/* traced sky visibility (a) and light bounced off sunlit slopes (rgb, relative to the sun colour) */
vec4 giAt(vec2 p){
  if(uRT<0.5||uHN.w<0.0)return vec4(0.02,0.021,0.015,0.9);
  vec2 d=abs(p-uHN.yz);float k=smoothstep(uHN.w,uHN.w-400.0,max(d.x,d.y));
  return mix(vec4(0.02,0.021,0.015,0.9),texture2D(tGI,hnUV(p)),k);
}
`;
const GL_NOISE3=`
uniform sampler2D tNoise;
/* 128^3 tileable noise stored as 16 x 8 slices */
vec4 tex3(vec3 p){p=fract(p);float z=p.z*127.0,z0=floor(z),f=z-z0,z1=min(z0+1.0,127.0);vec2 q=(p.xy*127.0+0.5)/128.0;
  return mix(texture2D(tNoise,(vec2(mod(z0,16.0),floor(z0/16.0))+q)/vec2(16.0,8.0)),texture2D(tNoise,(vec2(mod(z1,16.0),floor(z1/16.0))+q)/vec2(16.0,8.0)),f);}
uniform float uBase,uTop;
float rmp(float v,float a,float b){return clamp((v-a)/max(b-a,1e-4),0.0,1.0);}
vec3 cWind(){return vec3(uTime*6.0,0.0,uTime*2.5);}
/* cloud shape without the fine detail; h is 0 at the base and 1 at the top of the layer */
float cShape(vec3 p,float h,out float cov){
  vec4 w=texture2D(tWeather,p.xz/30000.0+uTime*vec2(0.0002,0.0000833));
  cov=smoothstep(uCover-0.09,uCover+0.25,w.r);if(cov<0.03||h<0.0||h>1.0)return 0.0;
  vec3 q=(p-cWind())*vec3(1.0,1.0,1.0);
  float a=tex3(q/6900.0).r,b=tex3((q+vec3(sin(q.y*0.0093+q.z*0.0061),sin(q.z*0.0087+q.x*0.0057),sin(q.x*0.0091+q.y*0.0067))*95.0+vec3(sin(q.z*0.029+q.y*0.021),sin(q.x*0.027-q.z*0.019),sin(q.y*0.031+q.x*0.017))*34.0)/1900.0+0.37).r;float f=a*0.65+b*(1.0-0.65);
  float topH=mix(0.34,1.0,smoothstep(0.3,0.72,w.g))*mix(0.5,1.0,cov);
  float k=h/topH;if(k>1.15)return 0.0;
  float thr=mix(0.785,0.475,cov)+0.22*k*k*k+0.05*k+0.5*(1.0-smoothstep(0.0,0.045,h));
  return clamp((f-thr)/0.21,0.0,1.0);
}
`;
const TSF_N=3072;
const GL_SKY=`
#define TSF_N ${TSF_N}.0
uniform vec3 uSunDir,uSunCol,uUW,uGnd;uniform sampler2D tSky;uniform vec4 uFl;uniform float uStorm,uMieK,uNight,uDayK,uFx,uEnvK,uFogD,uTime,uCover,uCloudH,uHQ,uUnder,uVol,uRefl,uSt,uFr;uniform sampler2D tWeather,tCloud;uniform vec2 uRes;
${GL_RT}${GL_NOISE3}
uniform float uVil[5];uniform vec4 uMast[8],uLp;uniform vec3 uLd;
float lpRoadX(float z){return 260.0*sin(z*0.0009)+150.0*sin(z*0.00033+1.7)+78.0+18.0*sin(z*0.0021+0.6);}
vec3 lampLight(vec3 p,vec3 n){
  if(uNight<0.5)return vec3(0.0);vec3 o=vec3(0.0);bool v=false;for(int i=0;i<5;i++)if(abs(p.z-uVil[i])<430.0)v=true;
  if(v&&abs(p.x-lpRoadX(p.z))<60.0){float k=floor(p.z/36.0+0.5);
    for(int j=-1;j<=1;j++){float m=k+float(j),z=m*36.0,sd=mod(m,2.0)*2.0-1.0;vec3 L=vec3(lpRoadX(z)+sd*3.4,7.0+3.0*sin(z*0.0011)+7.9,z)-p;float d2=dot(L,L);
      o+=vec3(1.0,0.74,0.46)*max(dot(n,L)/sqrt(d2)*0.85+0.15,0.0)*max(L.y,0.0)/sqrt(d2)*62.0/(d2+16.0)*smoothstep(1700.0,300.0,d2);}}
  for(int i=0;i<8;i++){vec4 q=uMast[i];vec3 L=q.xyz-p;float d2=dot(L,L);if(d2<22000.0)o+=vec3(1.0,0.86,0.66)*max(dot(n,L)/sqrt(d2)*0.85+0.15,0.0)*q.w/(d2+60.0)*smoothstep(22000.0,5000.0,d2);}
  if(uLp.w>0.5){vec3 L=uLp.xyz-p;float d2=dot(L,L),d=sqrt(d2);o+=vec3(1.0,0.96,0.88)*smoothstep(0.90,0.985,dot(-L/d,uLd))*max(dot(n,L)/d*0.7+0.3,0.0)*900.0/(d2+300.0)*smoothstep(420.0,120.0,d);}
  return o*0.42;
}
float sh1(vec2 p){vec3 q=fract(vec3(p.xyx)*0.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float sno(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(sh1(i),sh1(i+vec2(1.0,0.0)),f.x),mix(sh1(i+vec2(0.0,1.0)),sh1(i+1.0),f.x),f.y);}
/* rain hanging out of the clouds in curtains, some directions more than others */
float shaft(vec3 d){float a=atan(d.x,-d.z)+d.y*0.34;return smoothstep(0.36,0.92,sno(vec2(a*2.6+uTime*0.003,1.7+d.y*0.8))*0.74+sno(vec2(a*7.0-uTime*0.006,d.y*3.0+4.0))*0.26);}
/* a thunderstorm seen from below: heavy rolling bellies, darker where the cloud is thick, and pale light far away under its edge */
vec3 stormSky(vec3 d,float l){float y=max(d.y,0.02);vec2 q=(cameraPosition.xz+d.xz/y*max(1250.0-cameraPosition.y,260.0))*0.00036+uTime*vec2(0.0050,0.0016);
  float a=sno(q),b=sno(q*2.1+a*1.9+4.0),c=sno(q*4.7+b*1.5),e=sno(q*10.3+c*1.2),k=a*0.42+b*0.31+c*0.18+e*0.09;k=mix(0.5,k,smoothstep(0.015,0.20,d.y));
  float hz=exp(-max(d.y,0.0)*8.5),sd=0.5+0.5*dot(normalize(d.xz+1e-5),vec2(0.447,-0.894)),lum=mix(0.15,0.60,smoothstep(0.26,0.74,k))+hz*(0.06+0.62*sd*sd*sd);
  vec3 o=mix(vec3(0.74,0.85,1.0),vec3(1.04,1.0,0.90),clamp(hz*sd*1.2,0.0,1.0))*lum;return o*(1.0-0.62*shaft(d)*exp(-max(d.y,0.0)*3.6))*l;}
/* sky brightness, looked up from the simulated atmosphere (see SKYL): across = angle from the sun, up = height above the horizon */
vec3 skyCol(vec3 dir,float disk){
  float el=asin(clamp(dir.y,-1.0,1.0)),v=el>=0.0?0.2+0.8*sqrt(el/1.5707963):0.2*(1.0+max(el,-0.1)/0.1);
  float ca=dot(dir.xz,uSunDir.xz)/max(length(dir.xz)*length(uSunDir.xz),1e-5),u=sqrt(acos(clamp(ca,-1.0,1.0))/3.14159265);
  vec3 c=texture2D(tSky,vec2((u*255.0+0.5)/256.0,(v*127.0+0.5)/128.0)).rgb;
  if(uStorm>0.0)c=mix(c,stormSky(dir,dot(texture2D(tSky,vec2(0.5,(v*127.0+0.5)/128.0)).rgb,vec3(0.25,0.55,0.20))*0.92),uStorm*0.96);
  if(disk>0.5){float a=length(dir-uSunDir);vec3 sc=uSunCol;
    if(uNight<0.5)c+=sc*(28.0*smoothstep(0.0062,0.0048,a)+0.55*exp(-a*52.0)+0.10*exp(-a*13.0))*(1.0-uStorm);
    else{vec3 rt=normalize(cross(vec3(0.0,1.0,0.0),uSunDir)),up=cross(uSunDir,rt);vec2 q=vec2(dot(dir,rt),dot(dir,up))/0.011;float r2=dot(q,q);
      if(r2<1.3){float z=sqrt(max(1.0-r2,0.0)),mr=0.72+0.28*sin(q.x*7.0+sin(q.y*6.0)*1.7)*sin(q.y*5.0+1.3+sin(q.x*4.0));c=mix(c,vec3(1.0,0.97,0.9)*0.62*mr*(0.55+0.45*z),smoothstep(1.06,0.94,r2));}
      c+=vec3(0.5,0.62,0.85)*(0.05*exp(-a*26.0)+0.012*exp(-a*7.0));}}
  c*=mix(vec3(1.0),vec3(1.17,0.955,0.965),smoothstep(0.36,0.10,uSunDir.y)*(1.0-uNight)*smoothstep(0.50,0.0,dir.y));
  return c*(1.0-0.42*uNight);
}
float h2(vec2 p){vec3 p3=fract(vec3(p.xyx)*0.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
uniform sampler2D tTSh,tTSf;uniform mat4 uTShM,uTSfM;uniform vec4 uTShC,uTSfC;
float shBil(vec2 uv,float z){const float N=TSF_N;vec2 q=uv*N-0.5,i=floor(q),f=q-i,a=(i+0.5)/N;float s=1.0/N;
  vec4 o=step(vec4(z),vec4(texture2D(tTSf,a).r,texture2D(tTSf,a+vec2(s,0.0)).r,texture2D(tTSf,a+vec2(0.0,s)).r,texture2D(tTSf,a+vec2(s,s)).r));return mix(mix(o.x,o.y,f.x),mix(o.z,o.w,f.x),f.y);}
/* shadow of trees and houses: every leaf close by, simple crowns out to 2.4 km, and beyond that only their average */
float treeSh(vec3 p,float ndl){
  if(uRefl>0.5)return 1.0;float k=uTShC.w>0.5?smoothstep(uTShC.z*0.94,uTShC.z*0.72,length(p.xz-uTShC.xy)):0.0,n=1.0,f=1.0;
  if(k<1.0&&uTSfC.w>0.5){float kf=smoothstep(uTSfC.z*0.97,uTSfC.z*0.8,length(p.xz-uTSfC.xy));if(kf>0.0){vec3 c=(uTSfM*vec4(p,1.0)).xyz*0.5+0.5;f=mix(1.0,shBil(c.xy,c.z-0.0004),kf);}}
  if(k>0.0){vec3 c=(uTShM*vec4(p,1.0)).xyz*0.5+0.5;float o=0.0,z=c.z-0.0005,a=h2(gl_FragCoord.xy+uFr*uSt*3.7)*6.283;mat2 R=mat2(cos(a),sin(a),-sin(a),cos(a));
    for(int i=0;i<8;i++){float t=(float(i)+0.5)/8.0,g=float(i)*2.399963;vec2 d=R*vec2(cos(g),sin(g))*sqrt(t)*0.0010;o+=step(z,texture2D(tTSh,c.xy+d).r);}n=o/8.0;}
  return mix(f,n,k);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(h2(i),h2(i+vec2(1.0,0.0)),f.x),mix(h2(i+vec2(0.0,1.0)),h2(i+vec2(1.0,1.0)),f.x),f.y);}
float fbm(vec2 p,int oct){float s=0.0,a=0.5;for(int i=0;i<6;i++){if(i>=oct)break;s+=a*n2(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=0.5;}return s;}
float cloudCov(vec2 xz){return smoothstep(uCover-0.15,uCover+0.3,texture2D(tWeather,xz/30000.0+uTime*vec2(0.0002,0.0000833)).r);}
float cloudD(vec2 xz){float c=cloudCov(xz);return c*smoothstep(0.3,0.62,fbm(xz*0.0006+uTime*vec2(0.0002,0.00008),4)*0.75+c*0.45);}
float cloudShadow(vec3 p){
  if(uVol<0.5)return 1.0-0.75*cloudD(p.xz+uSunDir.xz/max(uSunDir.y,0.1)*(2200.0-p.y));
  if(p.y>uTop)return 1.0;
  vec3 d=uSunDir/max(uSunDir.y,0.12);float o=0.0,c,e=uTop-uBase;
  o+=cShape(p+d*(uBase+e*0.14-p.y),0.14,c);o+=cShape(p+d*(uBase+e*0.34-p.y),0.34,c);
  return mix(1.0,0.16,1.0-exp(-o*5.0));}
vec4 clouds(vec3 d,vec3 ro){
  if(d.y<0.004)return vec4(0.0);
  float t=(uCloudH-ro.y)/d.y;if(t<0.0)return vec4(0.0);
  vec2 p=ro.xz+d.xz*t;
  float den=cloudD(p);if(den<0.003)return vec4(0.0);
  float den2=cloudD(p+normalize(uSunDir.xz+vec2(1e-4))*260.0);
  float lit=clamp(0.62+(den-den2)*1.7,0.1,1.0);
  float ct=dot(d,uSunDir),g=0.7,gg=g*g;
  float hg=(1.0-gg)/pow(1.0+gg-2.0*g*ct,1.5)*0.06;
  vec3 amb=skyCol(vec3(0.0,1.0,0.0),0.0)*0.9;
  vec3 col=amb*(1.7-lit*0.6)+uSunCol*(lit*0.62+hg*(1.0-den)*1.1);
  col=mix(skyCol(d,0.0),col,exp(-t*0.000045));
  return vec4(col,den*smoothstep(0.0,0.06,d.y));
}
vec3 applyAtmo(vec3 c,vec3 p){
  vec3 v=p-cameraPosition;float dd=length(v);vec3 dir=v/max(dd,0.001);
  if(uUnder>0.5){float L=p.y<0.0?dd:min(dd,-cameraPosition.y/max(dir.y,0.02));return mix(c,uUW,1.0-exp(-L*0.045));}
  if(p.y<-0.05){float L=-p.y/max(-dir.y,0.04);c=mix(c,uUW,1.0-exp(-L*0.11));}
  /* air between you and the point: molecules scatter blue first, dust and moisture lie low in the valleys */
  float ya=max(cameraPosition.y,0.0),yb=max(p.y,0.0),dy=yb-ya;
  #define SCSEG(H) (abs(dy)<2.0?exp(-ya/H):H*(exp(-ya/H)-exp(-yb/H))/dy)
  vec3 f=1.0-exp(-dd*uFogD*(vec3(5.8e-6,13.5e-6,33.1e-6)*SCSEG(8000.0)+vec3(7.0e-6,7.2e-6,7.6e-6)*uMieK*SCSEG(1100.0)));
  if(uStorm>0.01&&uRefl<0.5)f=max(f,vec3(uStorm*(1.0-exp(-dd*(0.000055+0.00034*shaft(vec3(dir.x,0.05,dir.z)))))));
  vec3 fc=skyCol(normalize(vec3(dir.x,max(dir.y,0.0)*mix(0.3,0.92,uStorm)+0.012,dir.z)),0.0);
  if(dir.y<0.0)fc=mix(fc,skyCol(normalize(vec3(dir.x,0.3,dir.z)),0.0),smoothstep(-0.04,-0.6,dir.y)*0.6);
  if(uNight>0.5){float ln=dot(c,vec3(0.3,0.59,0.11));c=mix(vec3(ln)*vec3(0.84,0.96,1.18),c,mix(0.38,1.0,smoothstep(0.006,0.05,ln)));}
  if(uFl.w>0.01){float fl=uFl.w*exp(-length(p.xz-uFl.xy)/3600.0);c*=1.0+1.5*fl;fc+=vec3(0.20,0.24,0.32)*fl;}
  if(uStorm>0.01&&p.y>uBase-260.0&&cameraPosition.y<uBase){float k=uStorm*smoothstep(-200.0,150.0,p.y-uBase+(sno(p.xz*0.0031+uTime*0.02)-0.5)*300.0)*smoothstep(0.0,240.0,uBase-cameraPosition.y);f=max(f,vec3(k));fc=mix(fc,skyCol(dir,0.0),k);}
  c=mix(c,fc,f);
  #ifdef SC_CLD
  if(uVol>0.5&&uRefl<0.5&&max(cameraPosition.y,p.y)>uBase&&dd>60.0){vec4 cv=texture2D(tCloud,gl_FragCoord.xy/uRes);c=c*(1.0-cv.a)+cv.rgb;}
  #endif
  return c;
}
`;
const TERU={tSrfA:{value:null},tSrfN:{value:null}};
const GL_TER=`
varying vec3 vTx;
precision highp sampler2DArray;uniform sampler2DArray tSrfA,tSrfN;
vec3 triW(vec3 n){vec3 w=pow(abs(n),vec3(6.0));w/=w.x+w.y+w.z;w=max(w-0.03,0.0);return w/(w.x+w.y+w.z);}
vec3 gPx,gPy;
vec4 tri4(float t,vec3 p,vec3 w,float s){vec4 o=vec4(0.0);vec3 a=gPx*s,b=gPy*s;p*=s;
  if(w.x>0.03)o+=textureGrad(tSrfA,vec3(p.zy,t),a.zy,b.zy)*w.x;if(w.y>0.03)o+=textureGrad(tSrfA,vec3(p.xz,t),a.xz,b.xz)*w.y;if(w.z>0.03)o+=textureGrad(tSrfA,vec3(p.xy,t),a.xy,b.xy)*w.z;return o;}
vec3 triN(float t,vec3 p,vec3 w,float s){vec3 o=vec3(0.0),a=gPx*s*1.2,b=gPy*s*1.2;p*=s;
  if(w.x>0.03){vec2 q=textureGrad(tSrfN,vec3(p.zy,t),a.zy,b.zy).xy*2.0-1.0;o+=vec3(0.0,q.y,q.x)*w.x;}
  if(w.y>0.03){vec2 q=textureGrad(tSrfN,vec3(p.xz,t),a.xz,b.xz).xy*2.0-1.0;o+=vec3(q.x,0.0,q.y)*w.y;}
  if(w.z>0.03){vec2 q=textureGrad(tSrfN,vec3(p.xy,t),a.xy,b.xy).xy*2.0-1.0;o+=vec3(q.x,q.y,0.0)*w.z;}return o;}
float routeX(float z){return 260.0*sin(z*0.0009)+150.0*sin(z*0.00033+1.7);}
uniform sampler2D tFN;uniform vec4 uFN;
void terrainSurf(vec3 p,inout vec3 n,out vec3 col,out float rough,out vec3 nO){
  float dist=length(p-cameraPosition),near=1.0-smoothstep(200.0,1100.0,dist);
  vec2 fu=(p.xz-uFN.xy)*uFN.z;float fk=uFN.w>0.5&&min(fu.x,fu.y)>0.002&&max(fu.x,fu.y)<0.998?smoothstep(1500.0,2600.0,dist):0.0,foE=vTx.x,ao=vTx.z;
  vec3 nm=n;if(fk>0.0){vec4 e=texture2D(tFN,(p.xz-uFN.xy)*uFN.z);vec2 en=e.xy*2.0-1.0,es=en*0.86;nm=normalize(mix(n,vec3(en.x,sqrt(max(1.0-dot(en,en),0.02)),en.y),fk));n=normalize(mix(n,vec3(es.x,sqrt(max(1.0-dot(es,es),0.02)),es.y),fk));foE=mix(vTx.x,e.z,fk);ao=mix(ao,clamp(e.w*1.38,0.35,1.0),fk);}
  vec3 w=triW(nm);float sl=1.0-nm.y,h=p.y;
  float m1=fbm(p.xz*0.0035,4),m2=fbm(p.xz*0.009+7.3,3),m3=n2(p.xz*0.19);
  /* slide the cliff texture sideways and a little up and down so its repeats never line up */
  vec3 rp=p+vec3((m2-0.5)*44.0,(m1-0.5)*30.0,(m1-0.5)*52.0),p2=p+vec3(13.0,7.0,29.0);float near2=1.0-smoothstep(70.0,420.0,dist);
  gPx=dFdx(p);gPy=dFdy(p);float rkP=step(0.12,sl);vec4 ra=vec4(0.73,0.725,0.71,0.5),rb=ra,rc=ra,rd4=ra;
  float far1=smoothstep(350.0,1500.0,dist),far2=smoothstep(2500.0,8000.0,dist);
  if(rkP>0.5){if(far1<1.0)ra=tri4(0.0,rp,w,1.0/27.0);if(near2>0.0)rb=tri4(0.0,p2,w,1.0/7.7);rc=tri4(5.0,rp+vec3(31.0,55.0,77.0),w,1.0/118.0);rd4=tri4(5.0,p+vec3(171.0,133.0,9.0),w,1.0/690.0);}
  /* fine cracks close up, whole pillars and walls further away, each darkening or lifting the other */
  vec3 lc=pow(rc.rgb,vec3(2.2)),ld=pow(rd4.rgb,vec3(2.2));float gc1=dot(lc,vec3(0.333))/0.225,gd1=dot(ld,vec3(0.333))/0.225;
  vec3 rock=mix(pow(ra.rgb,vec3(2.2))*mix(1.0,dot(pow(rb.rgb,vec3(2.2)),vec3(0.333))/0.21,near2*0.6)*pow(gc1,0.85),lc*pow(gd1,0.7),far1);rock=mix(rock,ld*pow(gc1,0.45),far2);float rH=mix(ra.a*0.6+rc.a*0.4,rc.a,far1);
  /* streaks run down the rock: measured along two fixed directions and blended, so they stay steady while the slope turns */
  float zw=smoothstep(0.25,0.75,n.x*n.x/max(n.x*n.x+n.z*n.z,1e-5));
  float stk=mix(n2(vec2(p.x*0.08,h*0.0035))*0.6+n2(vec2(p.x*0.3,h*0.011))*0.4,n2(vec2(p.z*0.08+51.0,h*0.0035))*0.6+n2(vec2(p.z*0.3+51.0,h*0.011))*0.4,zw);
  rock*=(0.80+0.34*stk)*mix(vec3(1.0),vec3(1.12,1.0,0.84),smoothstep(0.35,0.75,m2));
  {float lum=dot(rock,vec3(.3,.55,.15));rock=mix(rock,vec3(lum)*vec3(1.03,1.0,.95),.35)*mix(1.0,1.2,smoothstep(220.0,600.0,h));}
  vec4 sc=vec4(0.46,0.45,0.42,0.5);if(h>90.0&&sl>0.03)sc=tri4(2.0,p,w,1.0/13.0);
  vec3 scree=pow(sc.rgb,vec3(2.2))*0.95*mix(vec3(1.0),vec3(1.08,1.0,0.9),m1);
  vec4 ga=texture(tSrfA,vec3((p.xz+vec2(m2-0.5,m1-0.5)*46.0)/36.0,1.0)),gb=texture(tSrfA,vec3(p.xz/9.0+0.37,1.0));
  vec2 gw=p.zx+vec2(m1-0.5,m2-0.5)*vec2(210.0,170.0);vec4 gc=mix(texture(tSrfA,vec3(gw/88.0+0.61,7.0)),texture(tSrfA,vec3(gw.yx/317.0+0.17,7.0)),0.42+0.3*far1);vec4 gg=mix(mix(ga,ga*0.5+gb*0.5,near),gc,0.30+0.62*far1);
  vec3 grass=pow(gg.rgb,vec3(2.2))*mix(vec3(0.98,1.0,0.86),vec3(1.34,1.13,0.74),smoothstep(0.45,0.8,m1+h*0.00035));
  grass=mix(grass,grass*vec3(1.2,1.02,0.82),smoothstep(620.0,900.0,h+m2*120.0));
  vec4 fa=texture(tSrfA,vec3(p.xz/7.0,3.0)),fb=texture(tSrfA,vec3(p.zx/31.0+0.3,3.0));vec4 fq=mix(fb,fa*0.6+fb*0.4,near);
  vec3 forest=0.46*pow(fq.rgb,vec3(2.2))*mix(vec3(0.80,0.82,0.62),vec3(0.70,0.88,0.48),smoothstep(0.45,0.7,m2));
  forest=mix(forest*1.25,grass*vec3(0.42,0.5,0.4),clamp(0.3+0.9*(m2-0.35)+(gg.a-fq.a)*0.7,0.0,0.8));
  {float cn=n2(p.xz*0.11)*0.6+n2(p.xz*0.037+5.0)*0.4;forest=mix(forest,vec3(0.0150,0.0215,0.0115)*(0.35+1.3*cn),smoothstep(1500.0,3000.0,dist));}
  float fpx=max(length(gPx),length(gPy)),fdt=1.0-smoothstep(1.2,4.5,fpx);float fz=smoothstep(1700.0,3000.0,dist),fmk=smoothstep(0.12,0.55,foE+(fq.a-gg.a)*0.35);if(fz>0.0)fmk=mix(fmk,smoothstep(0.14,0.34,foE+(n2(p.xz*0.045)-0.5)*0.30*fdt),fz);
  grass*=vec3(0.62,0.66,0.76);{float wd=n2(p.xz*0.0058+3.0)*0.55+n2(p.xz*0.023)*0.45;grass*=mix(vec3(0.70,0.80,0.70),vec3(1.20,1.10,0.94),smoothstep(0.28,0.74,wd));}
  /* hay meadows: every parcel is cut at a different time, so each has its own tone, some with mowing strips */
  {float mk=smoothstep(0.93,0.975,n.y)*(1.0-smoothstep(230.0,420.0,h+m2*120.0))*(1.0-fmk);if(mk>0.01){vec2 mg=mat2(0.87,0.49,-0.49,0.87)*p.xz+vec2(m1-0.5,m2-0.5)*150.0;float row=floor(mg.y/210.0);vec2 mc=vec2(mg.x/86.0+h2(vec2(row,3.0))*7.0,mg.y/210.0),id=floor(mc);float a1=h2(id+5.0),a2=h2(id+71.0);
    vec3 t=mix(vec3(0.74,0.80,0.72),vec3(1.24,1.12,0.92),a1);if(a2>0.78)t*=vec3(1.22,1.04,0.76);float st=sin(mg.x*1.05)*0.075*step(0.45,a2)*(1.0-smoothstep(0.8,2.6,fpx));float ed=min((0.5-abs(fract(mc.x)-0.5))*86.0,(0.5-abs(fract(mc.y)-0.5))*210.0);grass*=mix(vec3(1.0),t*(1.0+st)*mix(0.80,1.0,smoothstep(0.4,2.4+fpx,ed)),mk*0.85);}}
  col=mix(grass,forest,fmk);
  {float gk=near2*(1.0-smoothstep(0.1,0.4,vTx.x));vec2 gq=mat2(0.81,0.59,-0.59,0.81)*p.xz;vec4 g3=mix(texture(tSrfA,vec3(p.xz/2.3,1.0)),texture(tSrfA,vec3(gq/3.7,1.0)),smoothstep(0.35,0.65,n2(p.xz*0.31)));gk*=1.0-smoothstep(12.0,60.0,dist);float cl=n2(p.xz*0.9)*0.6+n2(p.xz*2.7)*0.4,bare=smoothstep(0.66,0.80,fbm(p.xz*0.075+5.0,4)+0.12*(cl-0.5));col*=mix(1.0,(0.45+1.1*cl)*(0.55+0.9*g3.g/0.34*0.5),gk);col=mix(col,vec3(0.13,0.10,0.068)*(0.6+g3.a*0.8),bare*0.75*gk);}
  {float lg=dot(col,vec3(0.3,0.59,0.11));col=mix(vec3(lg)*vec3(1.03,1.0,0.86),col,0.94);}
  float rxx=routeX(p.z)+78.0+18.0*sin(p.z*0.0021+0.6),rdx=abs(p.x-rxx);float rAl=p.z;
  if(h<176.0&&h>1.4&&n.y>0.84){float k=floor(p.z/7000.0+0.5),a1=p.x*0.00031+k*1.7,a2=p.x*0.0011+k*0.9,zc=k*7000.0+900.0*sin(a1)+300.0*sin(a2),s1=0.279*cos(a1)+0.33*cos(a2);
    float d1=abs(p.z-zc)/sqrt(1.0+s1*s1);if(d1<rdx){rdx=d1;rAl=p.x;}
    float m=floor(p.x/8000.0+0.5),b1=p.z*0.00027+m*2.3,b2=p.z*0.0013+m*0.7,xc=m*8000.0+1100.0*sin(b1)+250.0*sin(b2),s2=0.297*cos(b1)+0.325*cos(b2);
    float d2=abs(xc-routeX(p.z))<750.0?1e6:abs(p.x-xc)/sqrt(1.0+s2*s2);if(d2<rdx){rdx=d2;rAl=p.z;}
    ${AIRPORTS.map(a=>`{vec2 A=vec2(${a.r0[0].toFixed(1)},${a.r0[1].toFixed(1)}),D=vec2(${(a.r1[0]-a.r0[0]).toFixed(1)},${(a.r1[1]-a.r0[1]).toFixed(1)});float t=clamp(dot(p.xz-A,D)/dot(D,D),0.0,1.0);float d3=length(p.xz-A-D*t);if(d3<rdx){rdx=d3;rAl=t*length(D);}}`).join('')}
  }
  float fm=smoothstep(0.95,0.975,n.y)*smoothstep(4.0,9.0,h)*(1.0-smoothstep(70.0,120.0,h))*(1.0-smoothstep(0.1,0.35,vTx.x))*smoothstep(0.4,0.56,n2(p.xz*0.0009+3.0))*step(13.0,rdx)*(1.0-smoothstep(420.0,520.0,rdx));
  if(fm>0.0){vec2 fc=vec2((p.x-rxx)/48.0,p.z/130.0),cid=floor(fc);float hs=h2(cid+17.0);
    vec3 crop=hs<0.3?vec3(0.042,0.070,0.022):hs<0.55?vec3(0.20,0.165,0.075):hs<0.75?vec3(0.1,0.07,0.042):vec3(0.074,0.088,0.036);
    float fu=0.93+0.07*sin(fc.x*48.0*3.92)*(1.0-smoothstep(0.35,0.9,fpx));
    float ed=min((0.5-abs(fract(fc.x)-0.5))*48.0,(0.5-abs(fract(fc.y)-0.5))*130.0);
    col=mix(col,mix(vec3(0.018,0.036,0.014),crop*fu*(0.9+0.2*m3),smoothstep(1.0,2.6,ed)),fm);}
  float rkW=smoothstep(0.3,0.42,sl+(rH-0.5)*0.28+(m2-0.5)*0.2);
  float scW=(1.0-rkW)*smoothstep(0.15,0.29,sl+(sc.a-0.5)*0.2+(1.0-ao)*0.25)*smoothstep(190.0,520.0,h+m2*190.0);
  float slW=(1.0-rkW)*smoothstep(0.10,0.22,sl+(m2-0.5)*0.16+(gc.a-0.5)*0.12)*(1.0-0.65*fmk)*(1.0-scW)*step(9.0,rdx);
  if(slW>0.0){vec4 sq=texture(tSrfA,vec3((p.xz+vec2(m2-0.5,m1-0.5)*30.0)/47.0,6.0)),sr=texture(tSrfA,vec3(p.zx/163.0+0.4,6.0));vec3 slb=pow(mix(sq.rgb,sr.rgb,0.35+0.4*far1),vec3(2.2))*1.15;col=mix(col,slb,smoothstep(0.25,0.7,slW+(sq.a-0.5)*0.5*(1.0-far1))*0.9);}
  {float lg=smoothstep(0.56,0.66,rH*0.36+n2(vec2(p.x+p.z,h*2.3)*0.043)*0.26+n2(vec2(p.x-p.z,h*1.7)*0.21)*0.20+n2(vec2(p.x+p.z,h*2.0)*0.83)*0.16*fdt+0.08*(1.0-fdt)+(0.62-sl)*0.55)*(1.0-smoothstep(560.0,980.0,h+m1*260.0));rock=mix(rock,mix(vec3(0.050,0.066,0.022),vec3(0.092,0.098,0.034),m3)*(0.6+0.8*rH),lg*0.78);}
  col=mix(col,scree,scW);col=mix(col,rock,rkW);
  float sd=1.0-smoothstep(1.3,5.6,h+m3*2.6+(m2-0.5)*3.0);if(sd>0.0){vec4 pb=mix(texture(tSrfA,vec3(p.xz/5.2,2.0)),texture(tSrfA,vec3(p.zx/14.0+0.3,2.0)),0.4);vec3 peb=pow(pb.rgb,vec3(2.2))*vec3(1.42,1.40,1.32)*(0.72+0.5*m3)*mix(1.0,0.45+1.1*pb.a,1.0-smoothstep(40.0,240.0,dist));col=mix(col,peb,smoothstep(0.15,0.6,sd+(pb.a-0.5)*0.4));}
  float wet=1.0-smoothstep(0.1,1.1,h+m3*0.5);col*=mix(1.0,0.5,wet);
  float snl=1290.0+(m1-0.5)*420.0,snr=(rc.a-0.5)*0.55+(rd4.a-0.5)*0.45;
  float sn=smoothstep(snl,snl+110.0,h+rH*50.0-snr*260.0+m3*20.0+(1.0-ao)*120.0)*(1.0-smoothstep(0.30,0.46,sl+snr*0.75+(m2-0.5)*0.12-(1.0-ao)*0.3));
  if(sn>0.0){vec4 s1=texture(tSrfA,vec3(p.xz/79.0,8.0)),s2=texture(tSrfA,vec3(p.zx/410.0+0.3,8.0));col=mix(col,vec3(0.80,0.83,0.88)*(0.62+0.42*(pow(s1.g,2.2)*0.5+pow(s2.g,2.2)*0.5)/0.63),sn);}
  rough=mix(mix(mix(0.96,0.88,rkW),0.92,scW),0.45,sn);rough=mix(rough,0.68,wet);
  float rdM=0.0;
  if(rdx<7.0){float asp=1.0-smoothstep(3.6,4.0,rdx);rdM=asp*0.75;
    vec4 at=texture(tSrfA,vec3(p.xz/3.3,4.0));float rn=fbm(p.xz*0.12,3),fr=max(fwidth(rdx),0.01);
    vec3 a=pow(at.rgb,vec3(2.2))*0.62*mix(0.72,1.25,rn)*(1.0-0.28*exp(-pow((abs(rdx-1.75)-0.75)/0.32,2.0)));
    float cw=rAl+1.8*n2(p.xz*0.4)+0.4*n2(p.xz*2.1),cn=floor(cw/11.0+0.5),ckr=(0.5-abs(fract(cw/11.0)-0.5))*11.0;
    a=mix(a,vec3(0.014),(1.0-smoothstep(0.03,0.05+fwidth(cw),ckr))*step(0.55,h2(vec2(cn,4.0)))*smoothstep(0.25,0.5,n2(p.xz*0.35+cn))*0.75*near);
    float wr=clamp(0.45+0.9*smoothstep(0.25,0.6,at.a*0.5+rn*0.5),0.0,1.0);
    a=mix(a,vec3(0.58,0.57,0.53),(1.0-smoothstep(0.07,0.07+fr,rdx))*step(0.45,fract(rAl/9.0))*wr*min(1.0,0.13/fr));
    a=mix(a,vec3(0.6),(1.0-smoothstep(0.07,0.07+fr,abs(rdx-3.3)))*wr*min(1.0,0.13/fr));
    col=mix(col,vec3(0.13,0.12,0.105),(1.0-smoothstep(4.0,6.5,rdx))*(1.0-asp));col=mix(col,a,asp);rough=mix(rough,0.72,asp);}
  vec3 pert=vec3(0.0);
  if(uHQ>0.5){
    vec3 rn=vec3(0.0);
    if(rkW>0.01){rn=triN(5.0,rp+vec3(31.0,55.0,77.0),w,1.0/118.0)*(0.62+0.5*far1)+triN(5.0,p+vec3(171.0,133.0,9.0),w,1.0/690.0)*(0.45+0.6*far1);if(far1<1.0)rn+=triN(0.0,rp,w,1.0/27.0)*0.85*(1.0-far1);if(near2>0.0)rn+=triN(0.0,p2,w,1.0/7.7)*near2*0.4;}
    vec2 gn=texture(tSrfN,vec3(p.xz/9.0+0.37,1.0)).xy*2.0-1.0;
    vec3 skN=vec3((n2(vec2((p.x+0.6)*0.3,h*0.011))-n2(vec2(p.x*0.3,h*0.011)))*(1.0-zw),0.0,(n2(vec2((p.z+0.6)*0.3+51.0,h*0.011))-n2(vec2(p.z*0.3+51.0,h*0.011)))*zw);
    pert=rn*rkW*1.15+(scW>0.01&&near>0.0?triN(2.0,p,w,1.0/13.0)*scW*0.8:vec3(0.0))+vec3(gn.x,0.0,gn.y)*(1.0-rkW-scW)*(1.0-sn)*(0.30*near+0.8*(1.0-smoothstep(14.0,85.0,dist)))*mix(0.55,1.0,n2(p.xz*0.21))+skN*(0.4+0.8*m2)*rkW;
    if(slW>0.05||far1>0.0){vec2 sg=(texture(tSrfN,vec3((p.xz+vec2(m2-0.5,m1-0.5)*30.0)/47.0,6.0)).xy*2.0-1.0)*slW*0.9+(texture(tSrfN,vec3(gw/88.0+0.61,7.0)).yx*2.0-1.0)*(1.0-rkW)*(1.0-sn)*0.5;pert+=vec3(sg.x,0.0,sg.y);}
    if(far1>0.0&&rdx>9.0){vec2 gq=p.xz*0.0125;float e=0.30,f0=fbm(gq,4),k=far1*(0.25+0.75*fz)*smoothstep(0.015,0.16,sl)*(1.0-0.45*rkW);pert+=vec3(f0-fbm(gq+vec2(e,0.0),4),0.0,f0-fbm(gq+vec2(0.0,e),4))*3.4*k*(1.0-0.75*fk);}
    if(fz>0.0)pert+=vec3(n2(p.xz*0.16)-0.5,0.0,n2(p.zx*0.16+9.0)-0.5)*1.3*fz*fmk*fdt*(1.0-rkW)+vec3(n2(p.xz*0.021)-0.5,0.0,n2(p.zx*0.021+9.0)-0.5)*0.42*fz*fmk*(1.0-rkW);
    if(sn>0.05){vec2 sg=texture(tSrfN,vec3(p.xz/79.0,8.0)).xy*2.0-1.0;pert+=vec3(sg.x,0.0,sg.y)*sn*0.6;}
    pert*=1.0-sn*0.8;
  }
  nO=normalize(n+pert*(1.0-rdM));
}
`;

/* tarmac and concrete, drawn from a scanned asphalt plus everything that makes a real runway look used:
   lanes laid side by side, tar-filled joints and cracks, patches, tyre rubber, worn paint, crumbling edges.
   PV 0 runway, 1 taxiway, 2 apron. vPc = metres across and along, vPd = half width and half length of the paving */
const GL_PAVE=`
precision highp sampler2DArray;uniform sampler2DArray tSrfA,tSrfN;uniform sampler2D tNum;
void pave(out vec3 c,out float rg,out vec3 nO,out float al){
  vec2 p=vPc;float v=p.x,u=p.y,dist=length(vW-cameraPosition),near=1.0-smoothstep(25.0,170.0,dist);vec2 fw2=fwidth(p);float fx=max(fw2.x,0.004),fu=max(fw2.y,0.004);
  #define BX(d,h,f) clamp((h-abs(d))/f+0.5,0.0,1.0)
  vec4 a1=texture(tSrfA,vec3(p/3.1,4.0)),a2=texture(tSrfA,vec3(p.yx/14.7+0.31,4.0));vec3 tx=mix(a2.rgb,a1.rgb*0.62+a2.rgb*0.38,near);float hgt=mix(a2.a,a1.a,near*0.7);
  float m=fbm(p*vec2(0.05,0.021)+3.0,4),m2=n2(p*0.45),m3=fbm(p*0.23+9.0,3);c=pow(tx,vec3(2.2));c=mix(c,vec3(dot(c,vec3(0.3,0.59,0.11))),0.6);rg=0.93;
  #if PV==2
  vec2 sl=p/7.5,si=floor(sl),sf=(0.5-abs(fract(sl)-0.5))*7.5;float tone=0.82+0.36*h2(si+5.0);c=c*vec3(1.95,1.9,1.78)*tone*mix(0.74,1.12,m)*mix(0.93,1.07,m2);
  float jn=1.0-min(BX(sf.x-0.0,0.022+0.01*m2,fx),1.0)*1.0;float j1=max(BX(sf.x,0.025,fx),BX(sf.y,0.025,fu));c=mix(c,vec3(0.018),j1*0.9*clamp(0.07/max(fx,fu),0.25,1.0));
  float oil=smoothstep(0.62,0.8,fbm(p*0.17+31.0,4));c*=1.0-0.55*oil;rg=mix(0.8,0.5,oil);
  #else
  float lane=floor(v/5.0+0.5),sd=(abs(fract(v/5.0+0.5)-0.5)-0.5)*5.0;float seg=floor((u+lane*61.0)/230.0);
  c*=vec3(0.80,0.80,0.81)*(0.80+0.42*h2(vec2(lane+3.0,seg)))*mix(0.70,1.26,m)*mix(0.9,1.1,m2);
  /* tar in the joints between lanes, across the runway, and along wandering cracks */
  float jw=0.035+0.05*n2(vec2(lane*7.0,u*0.5)),jt=BX(sd,jw,fx)*smoothstep(0.25,0.45,n2(vec2(lane*3.0+1.0,u*0.03)));
  float cu=u+lane*17.0+2.0*n2(vec2(v*0.6,lane)),ju=BX((0.5-abs(fract(cu/47.0)-0.5))*47.0,0.05,fu)*step(0.35,h2(vec2(lane,floor(cu/47.0+0.5))));
  float cw=u+lane*5.3+2.2*n2(vec2(v*0.33,lane*4.0+u*0.02))+0.55*n2(vec2(v*1.9,u*0.3))+0.16*n2(vec2(v*7.0,u)),cn=floor(cw/14.0+0.5);
  float cr=BX((0.5-abs(fract(cw/14.0)-0.5))*14.0,0.012+0.03*n2(vec2(v*0.8,cn)),fu)*step(0.60,h2(vec2(cn,lane+9.0)))*smoothstep(0.2,0.5,n2(vec2(v*0.5+cn,3.0)));
  float tar=max(max(jt,ju),cr*0.85)*clamp(0.09/max(fx,0.02),0.2,1.0);c=mix(c,vec3(0.010,0.010,0.011),tar*0.88);rg=mix(rg,0.80,tar);
  /* repaired patches */
  vec2 pc2=vec2(v/6.5,u/21.0),pi=floor(pc2),pf=fract(pc2);float ph=h2(pi+41.0);if(ph>0.90){vec2 e=min(pf,1.0-pf)*vec2(6.5,21.0);float in1=smoothstep(0.7,0.75,min(e.x,e.y)),rim=in1-smoothstep(0.80,0.86,min(e.x,e.y));c=mix(c,c*(ph>0.95?0.55:1.55),in1*0.75);c=mix(c,vec3(0.012),rim*0.8);}
  #endif
  float dirt=smoothstep(3.6,0.0,vPd.x-abs(v)+1.4*(m3-0.5));c=mix(c,vec3(0.105,0.092,0.066)*(0.6+0.8*tx.g),dirt*0.55);
  /* paint, worn down to the stones */
  float wear=smoothstep(0.16,0.62,hgt*0.45+m2*0.34+m3*0.42),pt=0.0;vec3 pc=vec3(0.66,0.655,0.63);
  #if PV==0
  float au=abs(u),av=abs(v);
  pt=max(pt,BX(av-21.6,0.45,fx));
  pt=max(pt,BX(v,0.45,fx)*BX(fract((au+15.0)/50.0)*50.0-15.0,15.0,fu)*step(au,1175.0));
  if(au>1255.0)pt=max(pt,BX(au-1279.0,15.0,fu)*BX((fract(max(av-0.9,0.0)/3.6)-0.5)*3.6,0.9,fx)*step(0.9,av)*step(av,20.7));
  pt=max(pt,BX(au-870.0,30.0,fu)*BX(av-12.0,3.0,fx));
  float tz=BX(au-1139.0,11.25,fu)*step(av,16.2)+BX(au-989.0,11.25,fu)*step(av,13.2)+BX(au-689.0,11.25,fu)*step(av,10.2);pt=max(pt,min(tz,1.0)*BX((fract((av-7.5)/3.0)-0.5)*3.0,0.9,fx)*step(7.5,av));
  vec2 nq=vec2((u<0.0?v:-v)/13.0+0.5,1.0-(au-1229.0)/11.0);if(nq.x>0.0&&nq.x<1.0&&nq.y>0.0&&nq.y<1.0)pt=max(pt,textureGrad(tNum,vec2((nq.x+(u<0.0?0.0:1.0))*0.5,nq.y),dFdx(p)/26.0,dFdy(p)/26.0).r);
  /* tyre rubber where aircraft touch down, thickest on the wheel tracks */
  float td=exp(-pow((au-930.0)/190.0,2.0)),trk=exp(-pow((av-4.2)/2.6,2.0))+0.35*exp(-pow(v/1.6,2.0)),str=smoothstep(0.30,0.85,n2(vec2(v*5.5,u*0.013))*0.6+n2(vec2(v*17.0+4.0,u*0.031))*0.5);
  float rub=clamp(td*trk*(0.35+1.0*str)+0.22*trk*str*smoothstep(1250.0,300.0,au),0.0,1.0);
  #else
  float rub=0.25*exp(-pow((abs(v)-2.3)/0.7,2.0))*n2(vec2(v*5.0,u*0.03));pc=vec3(0.66,0.42,0.035);
  #if PV==1
  pt=max(BX(v,0.16,fx),max(BX(abs(v)-vPd.x+0.75,0.075,fx),BX(abs(v)-vPd.x+0.45,0.075,fx)));
  #else
  pt=max(BX(v,0.16,fx),BX(abs(v)-20.0,0.10,fx)*step(0.4,fract(u/6.0)));
  #endif
  #endif
  pt*=clamp(1.1-0.62*(1.0-wear)-0.25*m3,0.0,1.0);c=mix(c,pc*(0.72+0.5*tx.g)*mix(0.82,1.05,m),pt);rg=mix(rg,0.82,pt);
  c=mix(c,vec3(0.011),rub*0.86);rg=mix(rg,0.84,rub);
  /* the edge crumbles into earth and grass */
  float out1=abs(v)-vPd.x,oe=abs(u)-vPd.y,e=max(out1,oe),nz=n2(p*0.7)*1.3+n2(p*2.3)*0.7+n2(p*7.0)*0.35;
  vec3 soil=mix(vec3(0.115,0.095,0.066),vec3(0.17,0.155,0.13),n2(p*1.7))*(0.55+0.9*tx.g);float so=smoothstep(-0.25,0.35,e+(nz-1.2)*0.35);c=mix(c,soil,so);rg=mix(rg,0.95,so);
  al=1.0-smoothstep(0.5,1.9,e+nz*0.9-0.5);
  vec2 n1=texture(tSrfN,vec3(p/3.1,4.0)).xy*2.0-1.0;nO=vec3(n1*near*0.85*(1.0-pt*0.45)*(1.0-rub*0.4),0.0);
}
`;
const SUN_HOOK=THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalDirectLightIrradiance( directionalLight, geometry, directLight );','getDirectionalDirectLightIrradiance( directionalLight, geometry, directLight );directLight.color*=scSun;');
function patch(mat,terrain,tree,o){
  o=o||{};
  mat.customProgramCacheKey=()=>(terrain?'sc-ter':tree?'sc-tree':'sc-atmo')+(o.fol?'-fol':'')+(o.far?'-far':'')+(o.ts?'-ts':'')+(o.pv!==undefined?'-pv'+o.pv:'')+(o.win?'-win':'')+(o.bk?'-bk':'')+(o.car?'-car':'')+(mat.transparent?'-tr':'')+'16';
  mat.onBeforeCompile=sh=>{
    Object.assign(sh.uniforms,AU);
    if(o.far){Object.assign(sh.uniforms,vegU);sh.vertexShader=sh.vertexShader.replace('#include <beginnormal_vertex>','vec3 objectNormal=vec3(0.0,1.0,0.0);')
      .replace('#include <begin_vertex>',`int sp=int(iB.w+0.5);vec2 tc=uTC[sp]*iA.w;vec3 ctr=iA.xyz+vec3(0.0,tc.x,0.0),cw=(modelMatrix*vec4(ctr,1.0)).xyz,V=normalize(cameraPosition-cw);
        float hide=uLod.z>0.0&&uRefl<0.5&&distance(cw.xz,uLod.xy)<uLod.z?0.0:1.0;vec3 R=normalize(vec3(V.z,0.0,-V.x)+vec3(1e-5,0.0,0.0)),U=cross(V,R);
        vec3 transformed=ctr+(R*position.x+U*position.y)*tc.y*hide;float cr=cos(iB.x),sr=sin(iB.x),lx=V.x*cr-V.z*sr,lz=V.x*sr+V.z*cr;
        float fx=mod(floor(atan(-lz,lx)/6.2831853*8.0+0.5),8.0),fy=(V.y>0.8?2.0:V.y>0.34?1.0:0.0)+float(sp)*3.0;
        vFuv=vec2((fx+0.5+position.x*0.495)/8.0,(fy+0.5-position.y*0.495)/9.0);vRot=vec2(cr,sr);{float ta=0.5+0.5*sin(cw.x*0.61+1.7*sin(cw.z*0.43)),tb=0.5+0.5*sin(cw.z*0.57+2.1*sin(cw.x*0.37)+1.3),tw=ta*ta,tl=0.70+0.52*tb;vTnt=uTint[sp]*iB.y*(ta*tb>0.955?vec3(1.55,1.02,0.62):vec3(0.82+0.36*tw,0.95+0.10*tw,1.02-0.26*tw))*tl;}`)}
    sh.vertexShader='varying vec3 vW;\n'+(terrain?'varying vec3 vWN;\nattribute vec3 tx;\nvarying vec3 vTx;\n':'')+(o.far?'attribute vec4 iA,iB;uniform vec4 uLod;uniform vec2 uTC[3];uniform vec3 uTint[3];uniform float uRefl;varying vec2 vFuv,vRot;varying vec3 vTnt;varying float vIsh;\n':tree?'attribute float ish;\nvarying float vIsh;\n':'')+sh.vertexShader.replace('#include <worldpos_vertex>',
      '#include <worldpos_vertex>\nvec4 wp4=vec4(transformed,1.0);\n#ifdef USE_INSTANCING\nwp4=instanceMatrix*wp4;\n#endif\nvW=(modelMatrix*wp4).xyz;'+(terrain?'\nvWN=objectNormal;vTx=tx;':'')+(o.far?'\nvIsh=iB.z;':tree?'\nvIsh=ish;':''));
    let f='varying vec3 vW;\n'+(terrain?'varying vec3 vWN;\n':'')+(tree?'varying float vIsh;\n':'')+(terrain||tree?'#define SC_CLD\n':'')+GL_SKY+(terrain?GL_TER:'')+sh.fragmentShader;
    f=f.replace('#include <lights_fragment_begin>',(terrain?'float scSun=(uRT>0.5&&uRefl<0.5?(dot(wN,uSunDir)<-0.25?0.0:sunRT(vec3(vW.x+wN.x*2.0,max(vW.y,hAt(vW.xz))+wN.y*2.0,vW.z+wN.z*2.0))):smoothstep(0.0,1.0,vTx.y))*cloudShadow(vW)*treeSh(vW,0.0)*mix(1.0,0.5,smoothstep(0.3,0.8,vTx.x)*(uTSfC.w>0.5?smoothstep(uTSfC.z*0.8,uTSfC.z*0.97,distance(vW.xz,uTSfC.xy)):1.0));':tree?'float scSun='+'(uRT>0.5?sunRT(vW+vec3(0.0,1.0,0.0)):vIsh)*cloudShadow(vW)'+(o.far?'*mix(0.25,1.0,treeSh(vW+uSunDir*4.2,0.0))':o.ts?'*treeSh(vW+uSunDir*2.2,0.0)':'')+';':'float scSun=(uRT>0.5?sunRT(vW):1.0)*cloudShadow(vW)'+(o.ts?'*treeSh(vW,0.0)':'')+';')+'\n'+SUN_HOOK);
    const LMP='\nif(uNight>0.5)reflectedLight.directDiffuse+=diffuseColor.rgb*lampLight(vW,'+(terrain?'normalize(vWN)':'inverseTransformDirection(normal,viewMatrix)')+');';
    const GI=LMP+'\n{vec4 gi=giAt(vW.xz);'+(terrain?'':'float up=smoothstep(4.0,90.0,vW.y-(uRT>0.5?hAt(vW.xz):0.0));gi=mix(gi,vec4(0.03,0.032,0.022,1.0),up);')+
      'reflectedLight.indirectDiffuse=reflectedLight.indirectDiffuse*gi.a+directionalLights[0].color*gi.rgb*diffuseColor.rgb;reflectedLight.indirectSpecular*=gi.a;}';
    f=f.replace('#include <lights_fragment_end>','#include <lights_fragment_end>'+(terrain?'':GI)+
      (o.fol?'float trl=pow(max(dot(normalize(vW-cameraPosition),uSunDir),0.0),5.0);reflectedLight.directDiffuse+=diffuseColor.rgb*uSunCol*(trl*1.15+0.13)*scSun*directionalLights[0].color/max(uSunCol,vec3(0.05))*0.45;reflectedLight.indirectSpecular*=0.12;reflectedLight.directSpecular*=0.25;':''));
    if(o.fol)f=f.replace('#include <alphatest_fragment>',(o.far?'float al=diffuseColor.a;':'vec2 ax=dFdx(vUv)*1024.0,ay=dFdy(vUv)*1024.0;float al=diffuseColor.a*(1.0+0.3*max(0.0,0.5*log2(max(max(dot(ax,ax),dot(ay,ay)),1e-6))));')+'al=clamp((al-0.36)/max(fwidth(al),0.05)+0.5,0.0,1.0);if(al<(uSt>0.5?0.10+0.80*fract(52.9829189*fract(dot(gl_FragCoord.xy+uFr*5.588238,vec2(0.06711056,0.00583715)))):0.12))discard;diffuseColor.a=uSt>0.5?1.0:al;'+(o.far?'':'{float lg=dot(diffuseColor.rgb,vec3(0.3,0.59,0.11));diffuseColor.rgb=mix(diffuseColor.rgb,lg*vec3(0.8,1.0,0.5),0.62);}'));
    if(o.far)f='uniform sampler2D tFar,tFarN;varying vec2 vFuv,vRot;varying vec3 vTnt;\n'+f.replace('#include <map_fragment>','vec4 ft=texture2D(tFar,vFuv);diffuseColor.rgb=pow(ft.rgb,vec3(2.2));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(0.3,0.59,0.11)))*vec3(0.62,0.58,0.50),smoothstep(1.02,1.35,ft.r/max(ft.g,0.01)));diffuseColor.rgb*=vTnt;{float lg=dot(diffuseColor.rgb,vec3(0.3,0.59,0.11));diffuseColor.rgb=mix(diffuseColor.rgb,lg*vec3(0.8,1.0,0.5),0.62);}float fd=length(vW-cameraPosition);diffuseColor.a=ft.a*(1.0+clamp(fd/900.0,0.0,1.3));')
      .replace('#include <normal_fragment_begin>','float faceDirection=1.0;vec3 nt=texture2D(tFarN,vFuv).xyz*2.0-1.0;nt=vec3(nt.x*vRot.x+nt.z*vRot.y,nt.y,-nt.x*vRot.y+nt.z*vRot.x);vec3 normal=normalize((viewMatrix*vec4(nt,0.0)).xyz);vec3 geometryNormal=normal;');
    else if(o.fol)f=f.replace('#include <normal_fragment_begin>','float faceDirection=1.0;vec3 normal=normalize(vNormal);vec3 geometryNormal=normal;');
    if(o.car)f=f.replace('#include <color_fragment>','diffuseColor.rgb*=mix(vec3(1.0),vColor,clamp(texelColor.a*2.0-1.0,0.0,1.0));diffuseColor.a=1.0;');
    if(o.bk)f=f.replace('#include <map_fragment>','#include <map_fragment>\n{float lb=dot(diffuseColor.rgb,vec3(0.3,0.59,0.11));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(lb)*vec3(1.08,1.0,0.90),0.86)*0.72;}');
    /* not every room has its light on */
    if(o.win)f=f.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance*=step(0.38,h2(floor(vW.xz/4.5)+floor(vW.y/3.1)*7.0))*(0.6+0.8*h2(floor(vW.xz/4.5)+3.0));');
    if(o.pv!==undefined){
      Object.assign(sh.uniforms,TERU,{tNum:{value:o.num||null}});
      sh.vertexShader='attribute vec2 pc,pd;varying vec2 vPc,vPd;varying vec3 vAx,vAz;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvPc=pc;vPd=pd;');
      f='varying vec2 vPc,vPd;\n#define PV '+o.pv+'\n'+f.replace('void main() {',GL_PAVE+'void main() {')
       .replace('vec4 diffuseColor = vec4( diffuse, opacity );','vec3 alb;float rgh,pal;vec3 pN;pave(alb,rgh,pN,pal);vec4 diffuseColor=vec4(alb,pal);')
       .replace('#include <roughnessmap_fragment>','float roughnessFactor=rgh;')
       .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n{vec3 dpx=dFdx(vW),dpy=dFdy(vW);vec2 dux=dFdx(vPc),duy=dFdy(vPc);float dt=dux.x*duy.y-dux.y*duy.x;vec3 Tx=(dpx*duy.y-dpy*dux.y)/(abs(dt)<1e-12?1e-12:dt),Tz=(dpy*dux.x-dpx*duy.x)/(abs(dt)<1e-12?1e-12:dt);normal=normalize((viewMatrix*vec4(normalize(vec3(0.0,1.0,0.0)+normalize(Tx)*pN.x+normalize(Tz)*pN.y),0.0)).xyz);}');
    }
    if(terrain){
      Object.assign(sh.uniforms,TERU);
      f=f.replace('vec4 diffuseColor = vec4( diffuse, opacity );','vec3 alb;float rgh;vec3 tN;vec3 wN=normalize(vWN);terrainSurf(vW,wN,alb,rgh,tN);if(uFN.w>0.5)alb*=mix(1.0,clamp(texture2D(tFN,(vW.xz-uFN.xy)*uFN.z).w*1.38,0.62,1.0),smoothstep(1500.0,2600.0,length(vW-cameraPosition)));vec4 diffuseColor=vec4(alb,opacity);')
       .replace('#include <roughnessmap_fragment>','float roughnessFactor=rgh;')
       .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\nnormal=normalize((viewMatrix*vec4(tN,0.0)).xyz);')
       .replace('#include <lights_fragment_end>','#include <lights_fragment_end>'+GI+'\nreflectedLight.indirectDiffuse*=mix(1.0,vTx.z,0.6);reflectedLight.indirectSpecular*=vTx.z;if(vW.y<0.0&&uUnder>0.5){float ca=pow(1.0-abs(n2(vW.xz*0.33+uTime*0.35)-n2(vW.xz*0.41-uTime*0.28)),9.0);reflectedLight.directDiffuse*=(0.55+ca*2.4)*exp(vW.y*0.07);}');
    }
    sh.fragmentShader=(renderer.capabilities.isWebGL2?'uniform float uMip;\n#undef texture2D\n#define texture2D(a,b) texture(a,b,uMip)\n':'')+(o.fol||mat.transparent?'':'uniform float uFz;\n')+f.replace('#include <tonemapping_fragment>','gl_FragColor.rgb=applyAtmo(gl_FragColor.rgb,vW);'+(o.fol||mat.transparent?'':'if(uFz>0.5){float zz=distance(vW,cameraPosition);gl_FragColor.a=zz/(zz+200.0);}')+'\n#include <tonemapping_fragment>');
  };
  if(mat.userData.wear){const f0=mat.onBeforeCompile,k0=mat.customProgramCacheKey;mat.customProgramCacheKey=()=>k0()+'-wear';
    mat.onBeforeCompile=sh=>{f0(sh);sh.vertexShader='attribute vec3 op;varying vec3 vOp;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvOp=op;');sh.fragmentShader=sh.fragmentShader.replace('void main() {','varying vec3 vOp;\n'+GL_WEAR+'void main() {')
      .replace('#include <map_fragment>','#include <map_fragment>\nif(diffuseColor.g>0.22&&diffuseColor.r<diffuseColor.g*0.35&&diffuseColor.b<diffuseColor.g*0.5)diffuseColor.rgb*=0.10;/* a display in the cockpit, much too bright in the model */\ndiffuseColor.rgb*=wearCol();').replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor*(0.92+0.5*wrG),0.05,1.0);')}}
  return mat;
}

/* ---------- sky ---------- */
const GL_STARS=`
/* northern lights: thin folded curtains of glowing air, a hundred to two hundred kilometres up. The view ray collects light on its way through them, so the rays in the
   curtains lean together overhead as they do in reality; oxygen glows green below and red to violet above */
vec3 aurora(vec3 d){if(d.y<0.03)return vec3(0.0);float j=fract(52.9829189*fract(dot(gl_FragCoord.xy+uFr*5.588238,vec2(0.06711056,0.00583715)))),t=uTime;vec3 o=vec3(0.0);vec2 b=d.xz/(d.y+0.10);
  for(int i=0;i<14;i++){float u=(float(i)+j)/14.0;vec2 p=b*(1.0+u*0.95),q=p*0.34+vec2(t*0.0016,1.7);vec2 w=vec2(sno(q*1.25+vec2(t*0.012,3.0)),sno(q*1.25+vec2(8.0,-t*0.010)))-0.5;q+=w*1.5;float f=sno(q*vec2(0.55,1.15)+5.0)-0.5+0.16*(sno(q*3.1+t*0.02)-0.5),g=abs(f)*25.0;if(g>3.0)continue;
    float r=exp(-g*g*0.9),lx=q.x*26.0+w.y*11.0+t*0.05,ry=0.16+1.75*pow(sno(vec2(lx,q.y*2.0)),2.1)*(0.55+0.75*sno(vec2(lx*2.7+4.0,q.y*3.0-t*0.03))),v=smoothstep(0.0,0.05,u)*(exp(-u*4.2)+0.16*exp(-pow((u-0.62)*3.6,2.0)));o+=mix(vec3(0.16,1.0,0.46),vec3(0.62,0.20,0.72),smoothstep(0.22,0.75,u))*r*ry*v;}
  return o*(0.60+0.40*sin(t*0.031))*smoothstep(0.03,0.22,d.y)*smoothstep(-0.75,0.35,-d.z)*0.075;}

vec3 stars(vec3 d){vec3 o=vec3(0.0);
  for(int k=0;k<2;k++){float N=k==0?150.0:330.0;vec3 a=abs(d);float m=max(a.x,max(a.y,a.z));vec3 q=d/m;vec2 uv=m==a.y?q.xz:m==a.x?q.zy+vec2(3.0*sign(d.x),0.0):q.xy+vec2(0.0,3.0*sign(d.z));uv*=N*0.5;vec2 i=floor(uv),f=fract(uv)-0.5;
    float h=h2(i+float(k)*71.0),b=h2(i.yx+13.0);vec2 c=(vec2(h2(i+3.1),h2(i+7.7))-0.5)*0.6;float s=step(k==0?0.945:0.93,h)*smoothstep(0.16,0.0,length(f-c))*pow(b,k==0?3.0:5.0);
    o+=s*(k==0?0.55:0.22)*mix(vec3(0.7,0.82,1.0),vec3(1.0,0.86,0.68),h2(i+21.0))*(0.8+0.2*sin(uTime*(2.0+b*5.0)+h*90.0));}
  float mw=exp(-pow(dot(d,normalize(vec3(0.62,0.42,-0.66)))*3.1,2.0));o+=vec3(0.0045,0.0055,0.008)*mw*(0.35+1.1*smoothstep(0.35,0.75,fbm(d.xz*3.0+d.y*2.0,5)));
  return o*smoothstep(0.0,0.22,d.y)*(1.0-0.75*smoothstep(0.35,0.0,length(d-uSunDir)));}
`;
const skyMat=new THREE.ShaderMaterial({uniforms:AU,side:THREE.BackSide,depthWrite:false,
  vertexShader:'varying vec3 vP;void main(){vec4 w=modelMatrix*vec4(position,1.0);vP=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;gl_Position.z=gl_Position.w;}',
  fragmentShader:GL_SKY+'varying vec3 vP;uniform float uMC;uniform sampler2D tCloudM;uniform vec2 uRM;'+GL_STARS+'void main(){vec3 d=normalize(vP-cameraPosition);vec3 c=skyCol(uRefl<0.5&&d.y<0.004?normalize(vec3(d.x,0.004,d.z)):d,uRefl<0.5?1.0:0.0);if(uNight>0.5&&d.y>0.0)c+=stars(d)+aurora(d);if(uVol>0.5&&(uRefl<0.5||uMC>0.5)){ if(d.y>0.02){vec2 q=(cameraPosition.xz+d.xz*(9500.0-min(cameraPosition.y,9000.0))/d.y)*0.00006+uTime*0.00004;q=vec2(q.x*0.82+q.y*0.57,q.y*0.82-q.x*0.57);float wv=fbm(q*1.7+4.0,3); float ci=smoothstep(0.42,0.95,fbm(vec2(q.x*0.9,q.y*4.6)+wv*1.6,5)*0.8+fbm(q*0.55+9.0,3)*0.45)*smoothstep(0.02,0.22,d.y); c=mix(c,uSunCol*(0.22+0.5*pow(max(dot(d,uSunDir),0.0),8.0))+skyCol(vec3(0.0,1.0,0.0),0.0)*0.9,ci*0.24*(1.0-uStorm));} vec4 cv=uMC>0.5?texture2D(tCloudM,gl_FragCoord.xy/uRM):texture2D(tCloud,gl_FragCoord.xy/uRes);c=c*(1.0-cv.a)+cv.rgb;}else{vec4 cl=clouds(d,cameraPosition);c=mix(c,cl.rgb,cl.a*(1.0-uStorm));}if(uRefl>0.5)c=mix(c,uGnd,smoothstep(0.02,-0.06,d.y))*uEnvK;if(uEnvK>1.01)c=mix(c,vec3(dot(c,vec3(0.3,0.59,0.11))),0.50);gl_FragColor=vec4(c,1.0);\n#include <tonemapping_fragment>\n#include <encodings_fragment>\n}'});
const skyGeo=new THREE.BoxGeometry(1,1,1);
const sky=new THREE.Mesh(skyGeo,skyMat);sky.scale.setScalar(20000);sky.frustumCulled=false;sky.renderOrder=-1;scene.add(sky);
const skyScene=new THREE.Scene();{const s2=new THREE.Mesh(skyGeo,skyMat);s2.scale.setScalar(50);s2.frustumCulled=false;skyScene.add(s2)}
const pmrem=new THREE.PMREMGenerator(renderer);
let envRT=null;

/* ---------- light ---------- */
const sunLight=new THREE.DirectionalLight(0xffffff,5);
sunLight.castShadow=true;
Object.assign(sunLight.shadow.camera,{left:-26,right:26,top:26,bottom:-26,near:1,far:900});
sunLight.shadow.bias=-.0004;sunLight.shadow.normalBias=.02;
scene.add(sunLight);scene.add(sunLight.target);

const TODS={
  golden:{el:8.5,az:118,mie:1.0,haze:.95,g:.8,cover:.5,E:3.6,exp:1.95,env:1.75},
  morning:{el:25,az:-55,mie:.8,haze:.8,g:.8,cover:.53,E:3.4,exp:1.75,env:1.5},
  midday:{el:49,az:15,mie:.75,haze:.95,g:.8,cover:.52,E:3.3,exp:1.62},
  storm:{el:36,az:35,mie:5.2,haze:1.5,g:.72,cover:.10,E:1.75,exp:1.75,env:1.05,storm:1,base:1180,top:4100,dens:.085},
  night:{el:36,az:-152,mie:.7,haze:.8,g:.76,cover:.46,E:.05,exp:8,night:1}
};
/* the atmosphere: sunlight is followed through 60 km of air (molecules, dust, ozone) once for every direction in the sky */
const SKYL={rt:null,mat:null,alt:-1e9};
const AIR={R:6360e3,T:6420e3,bR:[5.802e-6,13.558e-6,33.1e-6],bO:[.65e-6,1.881e-6,.085e-6],bMs:3.996e-6,bMe:4.44e-6};
function airTrans(sy,h,mie){let o=[0,0,0];const r0=AIR.R+h,b=r0*sy,D=Math.sqrt(b*b+AIR.T*AIR.T-r0*r0)-b,n=48;for(let i=0;i<n;i++){const t=D*(i+.5)/n,y=Math.sqrt(r0*r0+t*t+2*b*t)-AIR.R,dR=Math.exp(-y/8000),dM=Math.exp(-y/1200)*mie,dO=Math.max(0,1-Math.abs(y-25000)/15000);for(let c=0;c<3;c++)o[c]+=(AIR.bR[c]*dR+AIR.bMe*dM+AIR.bO[c]*dO)*D/n}return o.map(v=>Math.exp(-v))}
function drawSky(alt){
  if(!SKYL.rt){SKYL.rt=new THREE.WebGLRenderTarget(256,128,{format:THREE.RGBAFormat,type:THREE.HalfFloatType,depthBuffer:false,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter});SKYL.rt.texture.generateMipmaps=false;
    SKYL.mat=new THREE.ShaderMaterial({uniforms:AU,depthTest:false,depthWrite:false,vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.0,1.0);}',fragmentShader:`
    uniform vec3 uSunDir;uniform float uE0,uMieK,uMieG,uAlt,uNight;varying vec2 vUv;
    const float R=6360e3,TP=6420e3;const vec3 bR=vec3(5.802e-6,13.558e-6,33.1e-6),bO=vec3(0.65e-6,1.881e-6,0.085e-6);
    float exitD(vec3 o,vec3 d,float r){float b=dot(o,d),c=dot(o,o)-r*r,q=b*b-c;return q<0.0?-1.0:-b+sqrt(q);}
    vec3 dens(float y){return vec3(exp(-y/8000.0),exp(-y/1200.0)*uMieK,max(0.0,1.0-abs(y-25000.0)/15000.0));}
    vec3 ext(vec3 q){return bR*q.x+4.44e-6*q.y+bO*q.z;}
    void main(){
      vec2 q=(gl_FragCoord.xy-0.5)/vec2(255.0,127.0);float az=q.x*q.x*3.14159265,el=q.y>=0.2?pow((q.y-0.2)/0.8,2.0)*1.5707963:(q.y/0.2-1.0)*0.1;
      float sy=uSunDir.y,sh=sqrt(max(1.0-sy*sy,0.0));vec3 S=vec3(sh,sy,0.0),d=vec3(cos(el)*cos(az),sin(el),cos(el)*sin(az)),o=vec3(0.0,R+uAlt,0.0);
      float D=exitD(o,d,TP),b=dot(o,d),g=b*b-dot(o,o)+R*R;if(b<0.0&&g>0.0)D=min(D,-b-sqrt(g));
      float ct=dot(d,S),pR=0.0596831*(1.0+ct*ct),gg=uMieG*uMieG,pM=0.1193662*(1.0-gg)*(1.0+ct*ct)/((2.0+gg)*pow(1.0+gg-2.0*uMieG*ct,1.5));
      vec3 L=vec3(0.0),tau=vec3(0.0);float t0=0.0;
      for(int i=0;i<44;i++){float t1=D*pow((float(i)+1.0)/44.0,1.8),dt=t1-t0,t=t0+dt*0.5;t0=t1;vec3 p=o+d*t;float r=length(p);vec3 q2=dens(r-R),e=ext(q2)*dt;
        float Ds=exitD(p,S,TP);vec3 ts=vec3(0.0);for(int j=0;j<10;j++){vec3 a=p+S*Ds*(float(j)+0.5)/10.0;ts+=dens(length(a)-R)*Ds/10.0;}
        vec3 Ts=exp(-ext(ts)),T=exp(-tau-e*0.5);
        /* light scattered more than once arrives from all sides and is less filtered */
        vec3 sR=bR*q2.x,sM=vec3(3.996e-6)*q2.y,ms=(sR+sM)*0.0795775*(0.62*pow(Ts,vec3(0.55))+0.10);
        L+=T*(sR*pR*Ts+sM*pM*Ts+ms)*dt;tau+=e;}
      vec3 c=L*uE0*3.14159265;if(uNight>0.5)c+=vec3(0.0016,0.0026,0.0052)*(0.6+0.7*exp(-max(el,0.0)*3.5));
      gl_FragColor=vec4(c,1.0);}`})}
  AU.uAlt.value=alt;SKYL.alt=alt;AU.tSky.value=null;quadPass(SKYL.mat,SKYL.rt);AU.tSky.value=SKYL.rt.texture;
}
function setTOD(){
  const T=TODS[S.tod]||TODS.golden,el=T.el*Math.PI/180,az=T.az*Math.PI/180,n=!!T.night;
  sunDir.set(Math.sin(az)*Math.cos(el),Math.sin(el),-Math.cos(az)*Math.cos(el));AU.uSunDir.value.copy(sunDir);
  AU.uNight.value=n?1:0;AU.uMieK.value=T.mie;AU.uFogD.value=T.haze;AU.uMieG.value=T.g;AU.uE0.value=T.E;AU.uCover.value=T.cover;AU.uStorm.value=T.storm?1:0;AU.uBase.value=T.base||1850;AU.uTop.value=T.top||3800;cloudU.uDens.value=T.dens||.055;cloudN=0;
  drawSky(Math.max(50,camera.position.y||400));
  const Tr=airTrans(sunDir.y,400,T.mie);if(n){Tr[0]*=.74;Tr[1]*=.88}const mx=Math.max(...Tr),I=T.E*mx;
  {const w=S.tod==='golden'?.36:.08;sunLight.color.setRGB(...Tr.map(v=>v/mx+(1-v/mx)*w))};sunLight.intensity=I*(T.storm?.22:1);if(typeof WX!=='undefined')WX.sun=I;AU.uSunCol.value.copy(sunLight.color).multiplyScalar(I);
  AU.uDayK.value=n?.022:1;AU.uFx.value=1.12/T.exp;renderer.toneMappingExposure=T.exp;
  /* light coming back up from the ground, for the undersides of things */
  const g=I*Math.max(0,sunDir.y)*.8+T.E*.12;AU.uGnd.value.setRGB(.105*g,.115*g,.07*g);
  FXU.uAmb.value.setRGB(.10,.115,.14).multiplyScalar(n?.03:.5+.9*sunDir.y);
  AU.uUW.value.setRGB(.012,.052,.06).multiplyScalar(n?.03:T.storm?.20:.5+.7*sunDir.y);
  if(underside)underside.material.color.setRGB(.22,.46,.5).multiplyScalar(n?.05:1.1);
  if(water&&water.material.uniforms&&water.material.uniforms.sunDirection){water.material.uniforms.sunDirection.value.copy(sunDir);water.material.uniforms.sunColor.value.copy(sunLight.color).multiplyScalar(I)}
  if(HM.n){HM.dirty=HM.farD=true;HM.wait=0}
  if(typeof setNight==='function')setNight(n);
  const prev=envRT;AU.uRefl.value=1;AU.uEnvK.value=n?3.2:(T.env||1.3);envRT=pmrem.fromScene(skyScene,0,.1,100);AU.uEnvK.value=1;AU.uRefl.value=0;if(typeof ck!=='undefined')ck.environment=envRT.texture;scene.environment=envRT.texture;if(prev)prev.dispose();
}

/* ---------- generated surface textures (rock, scree, grass) ---------- */
let WF1=0,WF2=0,WID=0,WDX=0,WDY=0;
function mkRng(seed){let st=seed>>>0||1;return()=>(st=(Math.imul(st,1664525)+1013904223)>>>0)/4294967296}
function tNoise(N,P,rng){const g=new Float32Array(P*P);for(let i=0;i<P*P;i++)g[i]=rng();
  return(x,y)=>{const fx=x/N*P,fy=y/N*P,xi=Math.floor(fx),yi=Math.floor(fy);let tx=fx-xi,ty=fy-yi;tx=tx*tx*(3-2*tx);ty=ty*ty*(3-2*ty);
    const i0=((xi%P)+P)%P,i1=(i0+1)%P,j0=((yi%P)+P)%P,j1=(j0+1)%P;return lerp(lerp(g[j0*P+i0],g[j0*P+i1],tx),lerp(g[j1*P+i0],g[j1*P+i1],tx),ty)}}
function tNoiseA(N,PX,PY,rng){const g=new Float32Array(PX*PY);for(let i=0;i<PX*PY;i++)g[i]=rng();
  return(x,y)=>{const fx=x/N*PX,fy=y/N*PY,xi=Math.floor(fx),yi=Math.floor(fy);let tx=fx-xi,ty=fy-yi;tx=tx*tx*(3-2*tx);ty=ty*ty*(3-2*ty);
    const i0=((xi%PX)+PX)%PX,i1=(i0+1)%PX,j0=((yi%PY)+PY)%PY,j1=(j0+1)%PY;return lerp(lerp(g[j0*PX+i0],g[j0*PX+i1],tx),lerp(g[j1*PX+i0],g[j1*PX+i1],tx),ty)}}
function tFbm(N,P,oc,rng){const L=[];for(let o=0;o<oc;o++)L.push(tNoise(N,P<<o,rng));return(x,y)=>{let s=0,a=.5,t=0;for(const f of L){s+=a*f(x,y);t+=a;a*=.5}return s/t}}
function tWorley(N,C,rng){const px=new Float32Array(C*C),py=new Float32Array(C*C),id=new Float32Array(C*C);for(let i=0;i<C*C;i++){px[i]=rng();py[i]=rng();id[i]=rng()}
  return(x,y)=>{const fx=x/N*C,fy=y/N*C,cx=Math.floor(fx),cy=Math.floor(fy);let f1=9,f2=9,k1=0;
    for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){const gx=cx+i,gy=cy+j,k=(((gy%C)+C)%C)*C+(((gx%C)+C)%C),dx=gx+px[k]-fx,dy=gy+py[k]-fy,d=Math.sqrt(dx*dx+dy*dy);
      if(d<f1){f2=f1;f1=d;k1=k;WDX=dx;WDY=dy}else if(d<f2)f2=d}
    WF1=f1;WF2=f2;WID=id[k1]}}
/* ground textures from BlenderKit (Poly Haven and Haseeb Ahmed), stacked as layers: 0 cliff, 1 meadow, 2 loose stone, 3 forest floor */
async function loadGround(){
  const N=1024,G=window.SCA.nature.ground,names=['cliff','meadow','scree','forest','asphalt','flute','slab','alp','snow'],A=new Uint8Array(N*N*36),B=new Uint8Array(N*N*36),c=document.createElement('canvas');c.width=c.height=N;const x=c.getContext('2d',{willReadFrequently:true});x.imageSmoothingEnabled=false;
  const get=async u=>{const i=new Image();i.src=u;await i.decode();x.setTransform(1,0,0,-1,0,N);x.drawImage(i,0,0);x.setTransform(1,0,0,1,0,0);return x.getImageData(0,0,N,N).data};
  for(let l=0;l<9;l++){const a=await get(G[names[l]][0]),o=l*N*N*4;for(let i=0;i<N*N*4;i+=4){A[o+i]=a[i];A[o+i+1]=a[i+1];A[o+i+2]=a[i+2]}
    const b=await get(G[names[l]][1]);for(let i=0;i<N*N*4;i+=4){A[o+i+3]=b[i+2];B[o+i]=b[i];B[o+i+1]=b[i+1];B[o+i+2]=255;B[o+i+3]=255}G[names[l]]=null}
  const mk=d=>{const t=new THREE.DataTexture2DArray(d,N,N,9);t.format=THREE.RGBAFormat;t.type=THREE.UnsignedByteType;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());t.needsUpdate=true;return t};
  TERU.tSrfA.value=mk(A);TERU.tSrfN.value=mk(B);
}

/* ---------- volumetric clouds ---------- */
function genWeather(){
  const N=512,r=mkRng(77),fb=tFbm(N,4,5,r),fb2=tFbm(N,6,3,r),wa=tFbm(N,8,4,r),wb=tFbm(N,8,4,r),wc=tWorley(N,9,r),d=new Uint8Array(N*N*4);let v=new Float32Array(N*N);
  /* cells are bent by noise and blurred a little, otherwise their straight borders show up as cuts in the clouds */
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){wc(x+(wa(x,y)-.5)*110,y+(wb(x,y)-.5)*110);const cl=Math.max(0,1-WF1*1.25);v[y*N+x]=clamp(fb(x,y)*.8+cl*.58-.3,0,1)}
  for(let k=0;k<4;k++){const o=new Float32Array(N*N),dx=k&1,R=4;for(let y=0;y<N;y++)for(let x=0;x<N;x++){let q=0;for(let i=-R;i<=R;i++)q+=dx?v[y*N+((x+i+N)%N)]:v[((y+i+N)%N)*N+x];o[y*N+x]=q/(2*R+1)}v=o}
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){const o=(y*N+x)*4;d[o]=v[y*N+x]*255;d[o+1]=fb2(x,y)*255;d[o+2]=0;d[o+3]=255}
  const t=new THREE.DataTexture(d,N,N,THREE.RGBAFormat);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=t.minFilter=THREE.LinearFilter;t.generateMipmaps=false;t.needsUpdate=true;
  AU.tWeather.value=t;
}
/* noise for the clouds, drawn once on the GPU: r = billowy Perlin-Worley, gba = Worley at three sizes */
let noiseRT=null;
function genCloudNoise(){
  if(noiseRT)return;
  noiseRT=new THREE.WebGLRenderTarget(2048,1024,{format:THREE.RGBAFormat,depthBuffer:false,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter});noiseRT.texture.generateMipmaps=false;
  const m=new THREE.ShaderMaterial({depthTest:false,depthWrite:false,vertexShader:'void main(){gl_Position=vec4(position.xy,0.0,1.0);}',fragmentShader:`
  vec3 h3(vec3 p){p=fract(p*vec3(0.1031,0.1030,0.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
  float gn(vec3 x,float P){vec3 i=floor(x),f=fract(x),u=f*f*f*(f*(f*6.0-15.0)+10.0);
    #define G(o) dot(normalize(h3(mod(i+o,P)+7.0)*2.0-1.0),f-o)
    return mix(mix(mix(G(vec3(0,0,0)),G(vec3(1,0,0)),u.x),mix(G(vec3(0,1,0)),G(vec3(1,1,0)),u.x),u.y),mix(mix(G(vec3(0,0,1)),G(vec3(1,0,1)),u.x),mix(G(vec3(0,1,1)),G(vec3(1,1,1)),u.x),u.y),u.z);}
  float wo(vec3 x,float P){x*=P;vec3 i=floor(x),f=fract(x);float m=9.0;for(int a=-1;a<=1;a++)for(int b=-1;b<=1;b++)for(int c=-1;c<=1;c++){vec3 o=vec3(float(a),float(b),float(c));vec3 r=o+h3(mod(i+o,P)+31.0)-f;m=min(m,dot(r,r));}return 1.0-min(1.0,sqrt(m));}
  void main(){vec2 px=floor(gl_FragCoord.xy),sl=floor(px/128.0),q=mod(px,128.0);vec3 p=vec3(q,sl.y*16.0+sl.x)/127.0;
    float pf=0.0,a=0.6,P=4.0;for(int i=0;i<4;i++){pf+=a*gn(p*P,P);a*=0.5;P*=2.0;}pf=clamp(pf*0.95+0.5,0.0,1.0);
    float a1=wo(p,4.0),b1=wo(p,8.0),c1=wo(p,16.0),d1=wo(p,32.0),wf=a1*0.625+b1*0.25+c1*0.125;
    gl_FragColor=vec4(clamp((pf-(wf-1.0))/(2.0-wf),0.0,1.0),a1*0.7+b1*0.3,b1*0.65+c1*0.35,c1*0.6+d1*0.4);}`});
  quadPass(m,noiseRT);m.dispose();AU.tNoise.value=noiseRT.texture;
}
const qScene=new THREE.Scene(),qCam=new THREE.OrthographicCamera(-1,1,1,-1,0,1),qMesh=new THREE.Mesh(new THREE.PlaneGeometry(2,2));qMesh.frustumCulled=false;qScene.add(qMesh);
function quadPass(mat,rt){const p=renderer.getRenderTarget(),tm=renderer.toneMapping,xr=renderer.autoClear;renderer.autoClear=false;renderer.toneMapping=THREE.NoToneMapping;qMesh.material=mat;renderer.setRenderTarget(rt);renderer.render(qScene,qCam);renderer.setRenderTarget(p);renderer.toneMapping=tm;renderer.autoClear=xr}
/* Clouds are ray marched at reduced size with a new random offset each frame, then blended with the previous
   frames (re-projected to the new view), so a few dozen steps per frame add up to several hundred. */
const cloudU=Object.assign({},AU,{uIP:{value:new THREE.Matrix4()},uIV:{value:new THREE.Matrix4()},uCam:{value:new THREE.Vector3()},uPVP:{value:new THREE.Matrix4()},uPCam:{value:new THREE.Vector3()},tPrev:{value:null},uFrame:{value:0},uBlend:{value:1},uDens:{value:.055}});
const cloudMat=new THREE.ShaderMaterial({uniforms:cloudU,defines:{STEPS:56},depthTest:false,depthWrite:false,
  vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.0,1.0);}',
  fragmentShader:'uniform vec3 uCam;\n'+GL_SKY.replace(/cameraPosition/g,'uCam')+`
uniform mat4 uIP,uIV,uPVP;uniform vec3 uPCam;uniform sampler2D tPrev;uniform float uDens,uFrame,uBlend,uMC;varying vec2 vUv;
float dens(vec3 p,float h,float dist){
  float cov,c=cShape(p,h,cov);if(c<=0.0)return 0.0;
  vec3 q=p-cWind()*1.3;vec4 d=tex3(q/1150.0);float df=d.g*0.5+d.b*0.32+d.a*0.18;
  if(dist<16000.0){vec4 e=tex3(q/305.0+df*0.12);df=mix(df,df*0.58+(e.g*0.5+e.b*0.5)*0.42,1.0-smoothstep(6000.0,16000.0,dist));}
  if(dist<5000.0){vec4 e=tex3(q/92.0);df=mix(df,df*0.8+(e.g*0.5+e.b*0.5)*0.2,1.0-smoothstep(1800.0,5000.0,dist));}
  /* wispy at the base, billowing above */
  df=mix(df,1.0-df,clamp(h*9.0,0.0,1.0));
  c=clamp((c-df*0.92)/(1.0-df*0.92),0.0,1.0);return min(c*c*5.0+c*2.6,1.0)*mix(0.55,1.0,h);
}
float hgp(float c,float g){float g2=g*g;return (1.0-g2)/pow(1.0+g2-2.0*g*c,1.5);}
/* where the view ray meets the ground, from the height maps */
float groundT(vec3 ro,vec3 rd,float tm){
  if(uMC>0.5)return 1e9;
  if(uRT<0.5)return rd.y<0.0?ro.y/-rd.y:1e9;
  if(ro.y+rd.y*400.0>2400.0&&rd.y>0.0)return 1e9;
  float t=20.0;for(int i=0;i<70;i++){vec3 q=ro+rd*t;if(q.y>2600.0&&rd.y>0.0)return 1e9;float d=q.y-max(hAt(q.xz),0.0);if(d<t*0.0015)return t;t+=max(d*0.6,6.0+t*0.012);if(t>tm)return 1e9;}
  return t;
}
void main(){
  vec4 v=uIP*vec4(vUv*2.0-1.0,1.0,1.0);v/=v.w;vec3 rd=normalize((uIV*vec4(v.xyz,0.0)).xyz),ro=uCam;
  float t0,t1;vec4 res=vec4(0.0);float rep=20000.0;bool go=true;
  if(ro.y<uBase){if(rd.y<=0.004)go=false;t0=(uBase-ro.y)/rd.y;t1=(uTop-ro.y)/rd.y;}
  else if(ro.y>uTop){if(rd.y>=-0.002)go=false;t0=(uTop-ro.y)/rd.y;t1=(uBase-ro.y)/rd.y;}
  else{t0=0.0;t1=rd.y>0.001?(uTop-ro.y)/rd.y:rd.y<-0.001?(uBase-ro.y)/rd.y:30000.0;}
  /* from far below, a thunderstorm is one closed ceiling (stormSky) and not single clouds */
  float cl=uStorm>0.5&&uMC<0.5?smoothstep(uBase-280.0,uBase-60.0,ro.y):1.0;if(cl<0.01)go=false;
  if(go&&t0<60000.0){
    t1=min(t1,t0+mix(26000.0,15000.0,step(t0,1.0)));
    t1=min(t1,groundT(ro,rd,t1));rep=t0+800.0;
    if(t1>t0){
      float nz=fract(52.9829189*fract(dot(gl_FragCoord.xy+5.588238*mod(uFrame,64.0),vec2(0.06711056,0.00583715))));
      float sl=max((t1-t0)/float(STEPS),24.0),t=t0+sl*nz,ct=dot(rd,uSunDir);
      if(t0<1.0){sl=26.0;t=sl*nz;}
      vec3 zen=skyCol(vec3(0.0,1.0,0.0),0.0),hor=skyCol(normalize(vec3(-uSunDir.x,0.25,-uSunDir.z)),0.0);vec3 ambT=(zen*0.5+hor*0.5)*1.5,ambB=ambT*0.42+uGnd*0.75;
      float p0=mix(hgp(ct,0.72),hgp(ct,-0.2),0.45),p1=mix(hgp(ct,0.4),hgp(ct,-0.1),0.5);
      vec3 sc=vec3(0.0);float T=1.0,tw=0.0,ws=0.0;
      for(int i=0;i<STEPS;i++){
        if(t>t1||T<0.015)break;
        vec3 p=ro+rd*t;float h=(p.y-uBase)/(uTop-uBase),d=dens(p,h,t);
        if(d>0.001){
          float od=0.0,ls=38.0,q=0.0,cv;
          for(int j=0;j<6;j++){float m=q+ls*0.5;vec3 lp=p+uSunDir*m;od+=cShape(lp,(lp.y-uBase)/(uTop-uBase),cv)*ls;q+=ls;ls*=1.75;}
          od*=uDens;
          /* several orders of scattering: each one dimmer, softer and deeper than the last */
          float E=exp(-od)*p0+0.62*exp(-od*0.32)*p1+0.34*exp(-od*0.10);
          float pw=1.0-0.72*exp(-d*uDens*170.0-h*1.2);
          float sg=d*uDens;vec3 S=(uSunCol*E*pw*1.22+mix(ambB,ambT,smoothstep(0.0,0.75,h))*(0.55+0.45*exp(-od*0.12)))*sg*(1.0-0.45*uNight);if(uFl.w>0.01){vec2 fq=(p.xz-uFl.xy)/1500.0;S+=vec3(0.70,0.84,1.15)*uFl.w*(1.35*exp(-dot(fq,fq)*2.6)+0.22*exp(-dot(fq,fq)*0.35)+0.015)*sg;}
          float tr=exp(-sg*sl);sc+=T*(S-S*tr)/sg;tw+=t*T*(1.0-tr);ws+=T*(1.0-tr);T*=tr;
        }
        t+=sl;if(t0<1.0)sl*=1.055;
      }
      float a=1.0-T;
      if(a>0.0005){float dist=tw/max(ws,1e-4);rep=dist;vec3 sk=skyCol(normalize(vec3(rd.x,max(rd.y,0.0)*0.3+0.03,rd.z)),0.0);vec3 fz=1.0-exp(-dist*uFogD*(vec3(5.8e-6,13.5e-6,33.1e-6)*0.8+4.0e-6*uMieK));sc=mix(sc,sk*a,fz);res=vec4(sc,a)*cl;}
    }
  }
  /* blend with history */
  vec4 pc=uPVP*vec4(ro+rd*rep,1.0);vec2 pu=pc.xy/pc.w*0.5+0.5;
  float k=uBlend;if(pc.w<=0.0||pu.x<0.0||pu.x>1.0||pu.y<0.0||pu.y>1.0)k=1.0;
  if(k<0.999){vec4 h=texture2D(tPrev,pu);k=max(k,clamp(length(uCam-uPCam)/max(rep,1.0)*14.0,0.0,0.4));res=mix(h,res,k);}
  gl_FragColor=res;
}`});
let cloudRT=null,cloudRT2=null,cloudN=0;const cloudVP=new THREE.Matrix4();
function sizeClouds(){
  const pr=renderer.getPixelRatio(),k=(S.q==='ultra'?.62:.42)*[1,.78,.62][TAA.tier||0],w=Math.max(64,Math.round(innerWidth*k)),h=Math.max(64,Math.round(innerHeight*k)),o={format:THREE.RGBAFormat,type:THREE.HalfFloatType,depthBuffer:false,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter};
  if(!cloudRT){cloudRT=new THREE.WebGLRenderTarget(w,h,o);cloudRT2=new THREE.WebGLRenderTarget(w,h,o)}else{cloudRT.setSize(w,h);cloudRT2.setSize(w,h)}
  cloudN=0;const st=S.q==='ultra'?56:34;if(cloudMat.defines.STEPS!==st){cloudMat.defines.STEPS=st;cloudMat.needsUpdate=true}
  AU.tCloud.value=cloudRT.texture;AU.uRes.value.set(innerWidth*pr,innerHeight*pr);
}
function renderClouds(){
  const u=cloudU;camera.updateMatrixWorld();camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
  u.uIP.value.copy(camera.projectionMatrixInverse);u.uIV.value.copy(camera.matrixWorld);u.uPCam.value.copy(u.uCam.value);u.uCam.value.copy(camera.position);u.uPVP.value.copy(cloudVP);
  if(u.uPCam.value.distanceTo(u.uCam.value)>400)cloudN=0;
  u.uFrame.value=(u.uFrame.value+1)%64;u.uBlend.value=AU.uFl.value.w>.03?.75:Math.max(.07,1/(++cloudN));
  const t=cloudRT;cloudRT=cloudRT2;cloudRT2=t;u.tPrev.value=cloudRT2.texture;
  quadPass(cloudMat,cloudRT);AU.tCloud.value=cloudRT.texture;cloudVP.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
}
/* the same clouds seen from below the water surface, for the lakes */
const MCL={a:null,b:null,n:0,vp:new THREE.Matrix4(),cam:new THREE.PerspectiveCamera(),pos:new THREE.Vector3()};
function mirrorClouds(){
  if(!AU.uVol.value||!cloudRT){AU.uMC.value=0;return}
  if(!MCL.a){const o={format:THREE.RGBAFormat,type:THREE.HalfFloatType,depthBuffer:false,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter};MCL.a=new THREE.WebGLRenderTarget(640,360,o);MCL.b=new THREE.WebGLRenderTarget(640,360,o)}
  const u=cloudU,m=MCL.cam,e=camera.matrixWorld.elements,keep=[u.uCam.value.clone(),u.uPCam.value.clone(),u.uPVP.value.clone(),u.uIP.value.clone(),u.uIV.value.clone(),u.uBlend.value,u.tPrev.value];
  m.position.set(camera.position.x,-camera.position.y,camera.position.z);m.up.set(e[4],-e[5],e[6]);m.lookAt(m.position.x-e[8],m.position.y+e[9],m.position.z-e[10]);m.updateMatrixWorld(true);m.matrixWorldInverse.copy(m.matrixWorld).invert();
  if(MCL.pos.distanceTo(m.position)>400)MCL.n=0;u.uIP.value.copy(camera.projectionMatrixInverse);u.uIV.value.copy(m.matrixWorld);u.uPCam.value.copy(MCL.pos);u.uCam.value.copy(m.position);u.uPVP.value.copy(MCL.vp);u.uBlend.value=Math.max(.14,1/(++MCL.n));
  const t=MCL.a;MCL.a=MCL.b;MCL.b=t;u.tPrev.value=MCL.b.texture;u.uMC.value=1;AU.uMC.value=1;AU.tCloudM.value=null;quadPass(cloudMat,MCL.a);AU.tCloudM.value=MCL.a.texture;MCL.vp.multiplyMatrices(camera.projectionMatrix,m.matrixWorldInverse);MCL.pos.copy(m.position);AU.uMC.value=0;
  u.uCam.value.copy(keep[0]);u.uPCam.value.copy(keep[1]);u.uPVP.value.copy(keep[2]);u.uIP.value.copy(keep[3]);u.uIV.value.copy(keep[4]);u.uBlend.value=keep[5];u.tPrev.value=keep[6];
}
/* ---------- height maps for the terrain rays, and the traced sky / bounce light map ---------- */
const HM={n:0,d:null,t:null,fd:null,ft:null,gi:null,dirty:false,wait:0,mat:null};
const halfF=THREE.DataUtils?THREE.DataUtils.toHalfFloat:null;
const HFC=new Uint16Array(256),HFF=new Uint16Array(2049);if(halfF){for(let i=0;i<256;i++)HFC[i]=halfF((i-64)*32);for(let i=0;i<=2048;i++)HFF[i]=halfF(i/64)}
const hmPut=(d,i,h)=>{const c=Math.floor(h/32);d[i*4]=HFC[c+64];d[i*4+1]=HFF[((h-c*32)*64+.5)|0];d[i*4+3]=15360};
const hmTex=(d,n,wrap)=>{const t=new THREE.DataTexture(d,n,n,THREE.RGBAFormat,THREE.HalfFloatType);t.magFilter=t.minFilter=THREE.LinearFilter;t.generateMipmaps=false;t.wrapS=t.wrapT=wrap?THREE.RepeatWrapping:THREE.ClampToEdgeWrapping;t.needsUpdate=true;return t};
function initHM(){
  const on=S.q!=='fast'&&renderer.capabilities.isWebGL2&&!!halfF&&!!renderer.extensions.get('EXT_color_buffer_float');AU.uRT.value=on?1:0;if(!on)return;
  const n=(2*TR+1)*TNV;[HM.t,HM.ft].forEach(t=>t&&t.dispose());if(HM.gi)HM.gi.dispose();
  HM.n=n;HM.d=new Uint16Array(n*n*4);HM.t=hmTex(HM.d,n,true);const W=FR.n+3;HM.fd=new Uint16Array(W*W*4);HM.ft=hmTex(HM.fd,W,false);
  HM.gi=new THREE.WebGLRenderTarget(n,n,{format:THREE.RGBAFormat,type:THREE.HalfFloatType,depthBuffer:false,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,wrapS:THREE.RepeatWrapping,wrapT:THREE.RepeatWrapping});HM.gi.texture.generateMipmaps=false;
  initShadowMaps();HM.farD=true;
  AU.tHN.value=HM.t;AU.tHF.value=HM.ft;AU.tGI.value=HM.gi.texture;AU.uHNt.value.set(n,TDX);AU.uHN.value.set(n*TDX,0,0,-1);AU.uHF.value.set(0,0,FR.cell,0);AU.uHFn.value=W;
  if(!HM.mat)HM.mat=new THREE.ShaderMaterial({uniforms:AU,depthTest:false,depthWrite:false,vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.0,1.0);}',fragmentShader:GL_SKY+`
  varying vec2 vUv;
  void main(){
    float L=uHN.x;vec2 w=(vUv*uHNt.x-0.5)*uHNt.y-500.0;w=uHN.yz+mod(w-uHN.yz+L*0.5,L)-L*0.5;
    float e=uHNt.y,h0=max(hAt(w),0.0);vec3 n=normalize(vec3(hAt(w-vec2(e,0.0))-hAt(w+vec2(e,0.0)),2.0*e,hAt(w-vec2(0.0,e))-hAt(w+vec2(0.0,e))));
    float vis=0.0;vec3 bn=vec3(0.0);
    for(int i=0;i<14;i++){
      float a=(float(i)+0.5)*0.4487989;vec2 d=vec2(cos(a),sin(a));
      float hor=-dot(n.xz,d)/max(n.y,0.2);hor=max(hor,-0.3);float s0=hor/sqrt(1.0+hor*hor),r=14.0;vec3 seg=vec3(0.0);
      for(int j=0;j<13;j++){
        vec2 q=w+d*r;float h=hAt(q),tn=(h-h0-1.0)/r;
        if(tn>hor){hor=tn;float s1=tn/sqrt(1.0+tn*tn);float g=max(r*0.12,e);
          vec3 m=normalize(vec3(hAt(q-vec2(g,0.0))-hAt(q+vec2(g,0.0)),2.0*g,hAt(q-vec2(0.0,g))-hAt(q+vec2(0.0,g))));
          vec3 alb=mix(vec3(0.075,0.1,0.035),vec3(0.36,0.34,0.31),smoothstep(0.86,0.68,m.y));
          seg+=alb*max(dot(m,uSunDir),0.0)*(s1*s1*sign(s1)-s0*s0*sign(s0));s0=s1;}
        r*=1.46;}
      float cs=max(s0,0.0);vis+=1.0-cs*cs;bn+=max(seg,vec3(0.0));}
    gl_FragColor=vec4(bn/14.0,vis/14.0);
  }`});
}
const SHM={mat:null};
function initShadowMaps(){
  [HM.sn,HM.sf].forEach(t=>t&&t.dispose());const mk=(n,w)=>{const t=new THREE.WebGLRenderTarget(n,n,{format:THREE.RGBAFormat,type:THREE.HalfFloatType,depthBuffer:false,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,wrapS:w,wrapT:w});t.texture.generateMipmaps=false;return t};
  HM.sn=mk(HM.n,THREE.RepeatWrapping);HM.sf=mk(FR.n+3,THREE.ClampToEdgeWrapping);
  if(!SHM.mat)SHM.mat=new THREE.ShaderMaterial({uniforms:Object.assign({},AU,{uFar:{value:0}}),depthTest:false,depthWrite:false,vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.0,1.0);}',fragmentShader:GL_SKY+`
  varying vec2 vUv;uniform float uFar;
  void main(){
    vec2 w;if(uFar>0.5)w=uHF.xy+(vUv*uHFn-0.5-(uHFn-1.0)*0.5)*uHF.z;else{float L=uHN.x;w=(vUv*uHNt.x-0.5)*uHNt.y-500.0;w=uHN.yz+mod(w-uHN.yz+L*0.5,L)-L*0.5;}
    float S=-4000.0,g=0.0,t=uFar>0.5?uHF.z*0.8:uHNt.y*1.1,mn=uFar>0.5?uHF.z*0.45:uHNt.y*0.6;
    for(int i=0;i<190;i++){float k=uSunDir.y*t;if(2300.0-k<S||t>16000.0)break;float v=(uFar>0.5?hFar(w+uSunDir.xz*t):hAt(w+uSunDir.xz*t))-k;if(v>S){S=v;g=t;}t+=max(mn,t*0.022);}
    gl_FragColor=vec4(S,g,0.0,1.0);
  }`});
  AU.tSN.value=HM.sn.texture;AU.tSF.value=HM.sf.texture;
}
function drawShadowMaps(far){const a=AU.tSN.value,b=AU.tSF.value;AU.tSN.value=AU.tSF.value=null;SHM.mat.uniforms.uFar.value=0;quadPass(SHM.mat,HM.sn);if(far){SHM.mat.uniforms.uFar.value=1;quadPass(SHM.mat,HM.sf)}AU.tSN.value=a;AU.tSF.value=b}
function hmTile(ch){if(!HM.n||!AU.uRT.value)return;const n=HM.n,N=TNV,m=2*TR+1,ox=(((ch.ti%m)+m)%m)*N,oz=(((ch.tj%m)+m)%m)*N;
  for(let j=0;j<N;j++)for(let i=0;i<N;i++)hmPut(HM.d,(oz+j)*n+ox+i,ch.hts[(j+1)*TW+i+1]);HM.dirty=true}
/* a tile that is still being built borrows heights from the coarse map */
function hmBorrow(ch){if(!HM.n||!AU.uRT.value||!FR.h)return;const n=HM.n,N=TNV,m=2*TR+1,ox=(((ch.ti%m)+m)%m)*N,oz=(((ch.tj%m)+m)%m)*N,W=FR.n+3;
  for(let j=0;j<N;j++){const fz=clamp((ch.z0-TS/2+j*TDX-FR.cz)/FR.cell+FR.n/2+1,0,W-1.01),z0=Math.floor(fz),tz=fz-z0;
    for(let i=0;i<N;i++){const fx=clamp((ch.x0-TS/2+i*TDX-FR.cx)/FR.cell+FR.n/2+1,0,W-1.01),x0=Math.floor(fx),tx=fx-x0,o=z0*W+x0;
      hmPut(HM.d,(oz+j)*n+ox+i,lerp(lerp(FR.h[o],FR.h[o+1],tx),lerp(FR.h[o+W],FR.h[o+W+1],tx),tz))}}HM.dirty=true}
function hmFar(){if(!HM.n||!AU.uRT.value||!FR.h)return;for(let i=0;i<FR.h.length;i++)hmPut(HM.fd,i,FR.h[i]);HM.ft.needsUpdate=true;AU.uHF.value.set(FR.cx,FR.cz,FR.cell,1);HM.dirty=HM.farD=true}
function hmUpdate(force){if(!AU.uRT.value)return;AU.uHN.value.y=tileC[0]*TS;AU.uHN.value.z=tileC[1]*TS;AU.uHN.value.w=(TR+.5)*TS-TDX;
  if(HM.dirty&&(force||--HM.wait<=0)){HM.dirty=false;HM.wait=20;HM.t.needsUpdate=true;drawShadowMaps(HM.farD);HM.farD=false;AU.tGI.value=null;quadPass(HM.mat,HM.gi);AU.tGI.value=HM.gi.texture}}

/* ---------- terrain chunks ---------- */
const TS=1000;let TR=3,TNV=88,TW=91,TDX=TS/88,TN=1100,IDX=null,IDX2=null,IDX4=null,chunks=[];
const terrainMat=patch(new THREE.MeshStandardMaterial({color:0xffffff,roughness:.95,metalness:0,envMapIntensity:1.05}),true),farMat=patch(new THREE.MeshStandardMaterial({color:0xffffff,roughness:.95,metalness:0,envMapIntensity:1.05,side:THREE.DoubleSide}),true);
/* ---------- trees and boulders: downloaded models prepared in Blender (tools/blender/build_trees.py) ----------
   Close to the camera every tree is the full model, further out a lighter one, and beyond that a picture of it taken
   from the nearest of 24 directions, so forests of tens of thousands of trees stay cheap. */
function canvasTex(w,h,draw,srgb,rep){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);
  if(srgb)t.encoding=THREE.sRGBEncoding;if(rep)t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());return t}
const NAT=window.SCA.nature;
const natTx=(u,srgb,rep)=>{const t=new THREE.TextureLoader().load(u);t.flipY=false;t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());if(srgb)t.encoding=THREE.sRGBEncoding;if(rep)t.wrapS=t.wrapT=THREE.RepeatWrapping;return t};
/* joins the bark and leaf parts of one detail level into a geometry with two material groups */
function natGeo(A,keys){
  if(!A.buf){const raw=atob(A.bin);A.buf=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)A.buf[i]=raw.charCodeAt(i);A.bin=null}
  let nv=0,ni=0;keys.forEach(k=>{nv+=A.parts[k].n;ni+=A.parts[k].i});
  const P0=new Float32Array(nv*3),N0=new Float32Array(nv*3),U0=new Float32Array(nv*2),C0=new Float32Array(nv*3),I0=new Uint16Array(ni),g=new THREE.BufferGeometry();let v=0,ix=0;
  keys.forEach((k,m)=>{const p=A.parts[k];let at=p.at;const rd=(T,c)=>{const a=new T(A.buf.buffer.slice(at,at+c*T.BYTES_PER_ELEMENT));at+=c*T.BYTES_PER_ELEMENT;return a};
    const q=rd(Int16Array,p.n*3),u=rd(Uint16Array,p.n*2),i=rd(Uint16Array,p.i),n=rd(Int8Array,p.n*3),c=rd(Uint8Array,p.n);
    for(let j=0;j<p.n*3;j++){P0[v*3+j]=q[j]*p.q/32767;N0[v*3+j]=n[j]/127;{const a=c[(j/3)|0]/255;C0[v*3+j]=k[0]==='l'?.4+.6*a:.25+.75*a}}
    for(let j=0;j<p.n;j++){U0[(v+j)*2]=u[j*2]/65535*p.us[0]+p.u0[0];U0[(v+j)*2+1]=u[j*2+1]/65535*p.us[1]+p.u0[1]}
    for(let j=0;j<p.i;j++)I0[ix+j]=i[j]+v;g.addGroup(ix,p.i,m);v+=p.n;ix+=p.i});
  g.setAttribute('position',new THREE.BufferAttribute(P0,3));g.setAttribute('normal',new THREE.BufferAttribute(N0,3));g.setAttribute('uv',new THREE.BufferAttribute(U0,2));g.setAttribute('color',new THREE.BufferAttribute(C0,3));g.setIndex(new THREE.BufferAttribute(I0,1));return g;
}
const SPN=['pine','spruce','broadleaf'],TINT=[[.37,.40,.37],[.68,.72,.66],[1.02,1.03,.66]],BARK=['#a8a29a','#a39c92','#8f8d86'];
const vegU={uLod:{value:new THREE.Vector4(0,0,0,0)},uTC:{value:SPN.map(n=>new THREE.Vector2(NAT.trees[n].cy,NAT.trees[n].r))},uTint:{value:TINT.map(t=>new THREE.Vector3(...t))},tFar:{value:null},tFarN:{value:null}};
const folMats=[],SP=SPN.map((n,k)=>{const A=NAT.trees[n],leaf=natTx(A.leaf,true);
  const bark=patch(new THREE.MeshStandardMaterial({color:lin(BARK[k]),map:natTx(A.bark,true,true),normalMap:natTx(A.barkn,false,true),vertexColors:true,roughness:.95,metalness:0,envMapIntensity:.9}),false,true,{bk:1});
  const fol=patch(new THREE.MeshStandardMaterial({color:new THREE.Color(...TINT[k]),map:leaf,vertexColors:true,alphaTest:.4,side:THREE.DoubleSide,roughness:1,metalness:0,envMapIntensity:.95}),false,true,{fol:1});folMats.push(fol);
  return {geo:[natGeo(A,['bark0','leaf0']),natGeo(A,['bark1','leaf1'])],mats:[bark,fol],leaf}});
vegU.tFar.value=natTx(NAT.far,false);vegU.tFarN.value=natTx(NAT.farn,false);
const bbMat=patch(new THREE.MeshStandardMaterial({color:0xffffff,roughness:.88,metalness:0,envMapIntensity:.9,side:THREE.DoubleSide,alphaTest:.4}),false,true,{fol:1,far:1});
const rockGeos=[natGeo(NAT.rock,['bark0']),natGeo(NAT.rock,['bark1'])];rockGeos.forEach(g=>g.clearGroups());
const rockMat=patch(new THREE.MeshStandardMaterial({map:natTx(NAT.rock.bark,true),normalMap:natTx(NAT.rock.barkn,false),vertexColors:true,roughness:.92,metalness:0}),false,true);
const rockCols=['#e9e3d3','#dcd6c8','#f0eadb','#cfcabd'].map(lin);
const shareGeo=g=>{const o=new THREE.BufferGeometry();Object.keys(g.attributes).forEach(k=>o.setAttribute(k,g.attributes[k]));o.setIndex(g.index);g.groups.forEach(q=>o.addGroup(q.start,q.count,q.materialIndex));return o};
/* one tile's trees: x, height, z (inside the tile), size, turn, brightness, sunlight, species */
const TD=8,quad=(()=>{const g=new THREE.PlaneGeometry(2,2);return g})();
function mkForest(n){const g=new THREE.InstancedBufferGeometry();g.index=quad.index;g.setAttribute('position',quad.attributes.position);g.setAttribute('normal',quad.attributes.normal);g.setAttribute('uv',quad.attributes.uv);
  const d=new Float32Array(n*TD),b=new THREE.InstancedInterleavedBuffer(d,TD);g.setAttribute('iA',new THREE.InterleavedBufferAttribute(b,4,0));g.setAttribute('iB',new THREE.InterleavedBufferAttribute(b,4,4));g.instanceCount=0;
  const m=new THREE.Mesh(g,bbMat);m.frustumCulled=true;m.receiveShadow=false;return {m,d,b,n:0}}
/* close trees: shared pools refilled from the tiles as the camera moves */
let POOL=null,poolAt=[1e9,1e9],treeDirty=true;const LODR=[115,310];
function mkPools(){
  if(POOL)POOL.forEach(l=>l.forEach(t=>{scene.remove(t);t.geometry.dispose()}));
  const cap=S.q==='fast'?[0,1100]:[800,3600];
  POOL=[0,1].map(l=>SP.map(sp=>{const n=Math.max(1,cap[l]),g=shareGeo(sp.geo[l]);g.setAttribute('ish',new THREE.InstancedBufferAttribute(new Float32Array(n).fill(1),1).setUsage(THREE.DynamicDrawUsage));
    const t=new THREE.InstancedMesh(g,sp.mats,n);t.instanceMatrix.setUsage(THREE.DynamicDrawUsage);t.setColorAt(0,tcol.setRGB(1,1,1));t.instanceColor.setUsage(THREE.DynamicDrawUsage);t.frustumCulled=false;t.receiveShadow=true;t.layers.set(1);t.count=0;t.cap=cap[l];scene.add(t);return t}));
  poolAt=[1e9,1e9];treeDirty=true;
}
/* no two trees have the same green; near and far trees use the same rule, so nothing changes colour on the way in */
function treeTone(x,z){const a=.5+.5*Math.sin(x*.61+1.7*Math.sin(z*.43)),b=.5+.5*Math.sin(z*.57+2.1*Math.sin(x*.37)+1.3),w=a*a,l=.70+.52*b,d=a*b>.955?1:0;return d?[1.55*l,1.02*l,.62*l]:[(.82+.36*w)*l,(.95+.10*w)*l,(1.02-.26*w)*l]}
function putTree(t,i,x,y,z,s,r,br,ish){const m=t.instanceMatrix.array,o=i*16,c=Math.cos(r)*s,q=Math.sin(r)*s;
  m[o]=c;m[o+1]=0;m[o+2]=-q;m[o+3]=0;m[o+4]=0;m[o+5]=s;m[o+6]=0;m[o+7]=0;m[o+8]=q;m[o+9]=0;m[o+10]=c;m[o+11]=0;m[o+12]=x;m[o+13]=y;m[o+14]=z;m[o+15]=1;
  if(ish!==undefined){const k=t.instanceColor.array;const q=treeTone(x,z);k[i*3]=br*q[0];k[i*3+1]=br*q[1];k[i*3+2]=br*q[2];t.geometry.attributes.ish.array[i]=ish}}
function eachTree(cx,cz,R,f){for(const ch of chunks){if(!ch.ready||!ch.fo.n||Math.abs(ch.x0-cx)>R+TS/2||Math.abs(ch.z0-cz)>R+TS/2)continue;const d=ch.fo.d,n=ch.fo.n*TD,ox=ch.x0,oz=ch.z0,R2=R*R;
  for(let i=0;i<n;i+=TD){const x=d[i]+ox,z=d[i+2]+oz,q=(x-cx)*(x-cx)+(z-cz)*(z-cz);if(q<R2)f(x,d[i+1],z,d,i,q)}}}
function updTrees(){
  if(!POOL)return;const c=camera.position,hi=c.y-Math.max(0,H(c.x,c.z));
  if(!treeDirty&&Math.hypot(c.x-poolAt[0],c.z-poolAt[1])<11)return;
  treeDirty=false;poolAt=[c.x,c.z];const fast=S.q==='fast',R1=hi>700?0:fast?200:LODR[1],q0=LODR[0]*LODR[0],cnt=[[0,0,0],[0,0,0]];
  if(R1)eachTree(c.x,c.z,R1,(x,y,z,d,i,q)=>{const sp=d[i+7],l=q<q0&&!fast&&cnt[0][sp]<POOL[0][sp].cap?0:1,t=POOL[l][sp];if(cnt[l][sp]<t.cap)putTree(t,cnt[l][sp]++,x,y,z,d[i+3],d[i+4],d[i+5],d[i+6])});
  POOL.forEach((a,l)=>a.forEach((t,k)=>{t.count=cnt[l][k];t.visible=t.count>0;if(t.count){t.instanceMatrix.needsUpdate=true;t.instanceColor.needsUpdate=true;t.geometry.attributes.ish.needsUpdate=true}}));
  vegU.uLod.value.set(c.x,c.z,R1,0);
}
/* grass tufts within 50 m, only when flying or standing close to the ground */
const GRS={L:[],at:[1e9,1e9]},GRL=[{R:25,C:2.05,r0:0,n:560,part:1},{R:100,C:3.5,r0:21,n:2600,part:.2}];
function initGrass(){GRS.L.forEach(t=>{scene.remove(t);t.geometry.dispose()});GRS.L=[];if(S.q==='fast')return;const A=window.SCA.buildings.grass;
  if(!GRS.g){GRS.g=natGeo(A,['bark0']);GRS.g.clearGroups();GRS.tx=natTx(A.col,true);GRS.mat=patch(new THREE.MeshStandardMaterial({color:new THREE.Color(.84,.95,.50),map:GRS.tx,vertexColors:true,alphaTest:.4,side:THREE.DoubleSide,roughness:1,metalness:0,envMapIntensity:1.1}),false,true,{fol:1,ts:1});folMats.push(GRS.mat)}
  for(const l of GRL){const g=shareGeo(GRS.g),ix=GRS.g.index;if(l.part<1){const k=Math.floor(ix.count*l.part/3)*3;g.setIndex(new THREE.BufferAttribute(ix.array.slice(ix.count-k),1))}
    g.setAttribute('ish',new THREE.InstancedBufferAttribute(new Float32Array(l.n).fill(1),1));
    const t=new THREE.InstancedMesh(g,GRS.mat,l.n);t.setColorAt(0,tcol.setRGB(1,1,1));t.instanceMatrix.setUsage(THREE.DynamicDrawUsage);t.instanceColor.setUsage(THREE.DynamicDrawUsage);t.frustumCulled=false;t.receiveShadow=true;t.layers.set(1);t.count=0;scene.add(t);GRS.L.push(t)}
  GRS.at=[1e9,1e9]}
function updGrass(){
  if(!GRS.L.length)return;const c=camera.position,g0=H(c.x,c.z);if(c.y-g0>60||c.y<0){if(GRS.at[0]<1e8)GRS.L.forEach(t=>t.visible=false);GRS.at=[1e9,1e9];return}
  if(Math.hypot(c.x-GRS.at[0],c.z-GRS.at[1])<(P.v>60?9:3.5))return;GRS.at=[c.x,c.z];
  GRL.forEach((l,li)=>{const t=GRS.L[li],C=l.C,n=Math.ceil(l.R/C),ix=Math.round(c.x/C),iz=Math.round(c.z/C),m=t.instanceMatrix.array,I=t.instanceColor.array;let k=0;
    for(let j=-n;j<=n;j++)for(let i=-n;i<=n;i++){if(k>=l.n)break;const X=ix+i,Z=iz+j,d0=Math.hypot(X*C-c.x,Z*C-c.z);if(d0>l.R||d0<l.r0)continue;const a=h01(X*1.37+Z*7.13+li*3),b=h01(X*5.71-Z*2.93+li),x=(X+(a-.5)*.9)*C,z=(Z+(b-.5)*.9)*C;
      const lush=pn(x*.021,z*.021)*.5+pn(x*.085+3,z*.085)*.5;if(lush<-.26+.1*li)continue;
      const y=H(x,z);if(y<3||y>1000||surfAt(x,z)[0]===2||Math.abs(x-roadX(z))<6.2||(y<180&&rnet(x,z)<6.2))continue;const e=1.5,sx=(H(x+e,z)-y)/e,sz=(H(x,z+e)-y)/e;if(sx*sx+sz*sz>.35)continue;
      const tall=a>.9?1.5:1,s=(.42+.4*b+.45*Math.max(0,lush))*tall*(1-sstep(l.R*.72,l.R,d0))*(li?1.15:1),q=b*40,cc=Math.cos(q)*s,ss=Math.sin(q)*s,o=k*16,w=s/tall;
      m[o]=cc/tall;m[o+1]=(cc*sx-ss*sz)/tall;m[o+2]=-ss/tall;m[o+3]=0;m[o+4]=0;m[o+5]=s;m[o+6]=0;m[o+7]=0;m[o+8]=ss/tall;m[o+9]=(ss*sx+cc*sz)/tall;m[o+10]=cc/tall;m[o+11]=0;m[o+12]=x;m[o+13]=y-.03;m[o+14]=z;m[o+15]=1;
      const dry=h01(a*57+b*3),br=.72+.4*h01(a*91);I[k*3]=br*(1+.35*dry*dry);I[k*3+1]=br;I[k*3+2]=br*(.92-.2*dry);k++}
    t.count=k;t.visible=k>0;t.instanceMatrix.needsUpdate=true;t.instanceColor.needsUpdate=true})}
/* shadows cast by the trees around the camera, drawn from the sun and re-used until the camera has moved on */
const TSH={rt:null,cam:new THREE.OrthographicCamera(-1,1,1,-1,1,3000),at:[1e9,1e9],sun:new THREE.Vector3(),sc:null,m:null,R:430};
/* the far shadow map: simple crowns of every tree within 2.4 km, drawn a few tiles per frame into a spare picture and then swapped in */
const TSL={rt:null,cam:new THREE.OrthographicCamera(-1,1,1,-1,1,7000),at:[1e9,1e9],sun:new THREE.Vector3(),R:2450,sc:null,list:null,i:0,dirty:true,wait:0,cur:0,b:null,mat:null};
Object.assign(AU,{tTSh:{value:null},uTShM:{value:new THREE.Matrix4()},tFN:{value:null},uFN:{value:new THREE.Vector4(0,0,1,0)},tTSf:{value:null},uTSfM:{value:new THREE.Matrix4()},uTSfC:{value:new THREE.Vector4(0,0,1,0)},uTShC:{value:new THREE.Vector4(0,0,1,0)}});
function initTreeShadow(){
  AU.uTShC.value.w=0;TSH.at=[1e9,1e9];if(S.q==='fast'||!AU.uRT.value){if(TSH.rt){TSH.rt.dispose();TSH.rt=null}return}
  const N=S.q==='ultra'?2048:1536;if(!TSH.rt||TSH.rt.width!==N){if(TSH.rt)TSH.rt.dispose();TSH.rt=new THREE.WebGLRenderTarget(N,N,{minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter});TSH.rt.depthTexture=new THREE.DepthTexture(N,N);TSH.rt.depthTexture.type=THREE.UnsignedIntType}
  if(!TSH.sc){TSH.sc=new THREE.Scene();TSH.m=SP.map(sp=>{const mt=a=>new THREE.ShaderMaterial({uniforms:{map:{value:sp.leaf},uA:{value:a}},side:THREE.DoubleSide,colorWrite:false,
    vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.0);}',fragmentShader:'uniform sampler2D map;uniform float uA;varying vec2 vUv;void main(){if(uA>0.5&&texture2D(map,vUv).a<0.35)discard;gl_FragColor=vec4(1.0);}'});
    const t=new THREE.InstancedMesh(shareGeo(sp.geo[1]),[mt(0),mt(1)],5200);t.instanceMatrix.setUsage(THREE.DynamicDrawUsage);t.frustumCulled=false;t.count=0;TSH.sc.add(t);return t});
    const sm=new THREE.MeshBasicMaterial({side:THREE.DoubleSide,colorWrite:false});TSH.b=BT.map(t=>{const m=new THREE.InstancedMesh(shareGeo(BLD[t.k].g[1]),sm,90);m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);m.frustumCulled=false;m.count=0;TSH.sc.add(m);return m});
    AP.solid.forEach(o=>{o.updateMatrixWorld(true);const m=new THREE.Mesh(o.geometry,sm);m.matrixAutoUpdate=false;m.matrix.copy(o.matrixWorld);TSH.sc.add(m)})}
}
function initFarShadow(){
  AU.uTSfC.value.w=0;TSL.at=[1e9,1e9];TSL.list=null;TSL.dirty=true;if(TSL.rt)TSL.rt.forEach(t=>t.dispose());TSL.rt=null;if(S.q==='fast'||!AU.uRT.value)return;
  TSL.rt=[0,1].map(()=>{const t=new THREE.WebGLRenderTarget(TSF_N,TSF_N,{minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter});t.texture.generateMipmaps=false;t.depthTexture=new THREE.DepthTexture(TSF_N,TSF_N);t.depthTexture.type=THREE.UnsignedIntType;return t});
  if(!TSL.mat){const w=SP.map((sp,i)=>{sp.geo[1].computeBoundingBox();const b=sp.geo[1].boundingBox;return clamp(.42*(b.max.x-b.min.x+b.max.z-b.min.z)/2/NAT.trees[SPN[i]].r,.2,.9)});
    TSL.cone=new THREE.ConeGeometry(1,2,6,1,true);TSL.mat=new THREE.ShaderMaterial({uniforms:{uTC:vegU.uTC,uTW:{value:w}},side:THREE.DoubleSide,colorWrite:false,
      vertexShader:'attribute vec4 iA,iB;uniform vec2 uTC[3];uniform float uTW[3];void main(){int sp=int(iB.w+0.5);vec2 tc=uTC[sp]*iA.w;vec3 q=iA.xyz+vec3(0.0,tc.x,0.0)+position*vec3(tc.y*uTW[sp],tc.y*0.95,tc.y*uTW[sp]);gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(q,1.0);}',fragmentShader:'void main(){gl_FragColor=vec4(1.0);}'})}
  TSL.sc=new THREE.Scene();
  chunks.forEach(ch=>{const g=new THREE.InstancedBufferGeometry(),q=ch.fo.m.geometry;g.index=TSL.cone.index;g.setAttribute('position',TSL.cone.attributes.position);g.setAttribute('iA',q.attributes.iA);g.setAttribute('iB',q.attributes.iB);const m=new THREE.Mesh(g,TSL.mat);m.frustumCulled=false;m.visible=false;TSL.sc.add(m);ch.sm=m});
  const sm=new THREE.MeshBasicMaterial({side:THREE.DoubleSide,colorWrite:false});TSL.b=BT.map(t=>{const m=new THREE.InstancedMesh(shareGeo(BLD[t.k].g[1]),sm,900);m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);m.frustumCulled=false;m.visible=false;TSL.sc.add(m);return m});
  TSL.solid=AP.solid.map(o=>{o.updateMatrixWorld(true);const m=new THREE.Mesh(o.geometry,sm);m.matrixAutoUpdate=false;m.matrix.copy(o.matrixWorld);m.visible=false;TSL.sc.add(m);return m});
}
/* shift a shadow camera so its picture only ever moves by whole pixels */
function texelLock(cam,t){cam.updateMatrixWorld(true);const e=cam.matrixWorld.elements,p=cam.position;for(const o of [0,4]){const d=p.x*e[o]+p.y*e[o+1]+p.z*e[o+2],q=Math.round(d/t)*t-d;p.x+=e[o]*q;p.y+=e[o+1]*q;p.z+=e[o+2]*q}}
function updFarShadow(all){
  if(!TSL.rt)return;const c=camera.position,R=TSL.R,sun=TSL.sun.distanceToSquared(sunDir)>1e-6;
  if(!TSL.list){
    if(TSL.wait>0)TSL.wait--;const mv=Math.hypot(c.x-TSL.at[0],c.z-TSL.at[1]);if(!(sun||mv>240||(TSL.dirty&&TSL.wait<=0)))return;
    if(sun||mv>1200)all=true;
    const cx=TSL.cx=Math.round(c.x/16)*16,cz=TSL.cz=Math.round(c.z/16)*16;TSL.at=[c.x,c.z];TSL.sun.copy(sunDir);TSL.dirty=false;TSL.wait=40;TSL.i=0;
    TSL.list=chunks.filter(ch=>ch.ph<0&&ch.ready&&Math.abs(ch.x0-cx)<R+TS/2&&Math.abs(ch.z0-cz)<R+TS/2);
    TSL.b.forEach((m,i)=>{let n=0;const a=m.instanceMatrix.array;for(const ch of TSL.list){const q=ch.bld[i],b=q.instanceMatrix.array;for(let j=0;j<q.count&&n<900;j++,n++){for(let k=0;k<16;k++)a[n*16+k]=b[j*16+k];a[n*16+12]+=ch.x0;a[n*16+14]+=ch.z0}}m.count=n;m.instanceMatrix.needsUpdate=true});
    const cam=TSL.cam,gy=Math.max(0,H(cx,cz));Object.assign(cam,{left:-R,right:R,top:R,bottom:-R});cam.position.set(cx,gy,cz).addScaledVector(sunDir,3500);cam.up.set(0,1,0);cam.lookAt(cx,gy,cz);texelLock(cam,2*R/TSF_N);cam.updateProjectionMatrix();cam.updateMatrixWorld(true)}
  const first=TSL.i===0,end=all?TSL.list.length:Math.min(TSL.list.length,TSL.i+4),rt=TSL.rt[1-TSL.cur];chunks.forEach(ch=>ch.sm.visible=false);
  for(;TSL.i<end;TSL.i++){const ch=TSL.list[TSL.i];if(!ch.fo.n)continue;ch.sm.geometry.instanceCount=ch.fo.n;ch.sm.position.set(ch.x0,0,ch.z0);ch.sm.visible=true}
  TSL.b.forEach(m=>m.visible=first&&m.count>0);TSL.solid.forEach(m=>m.visible=first);
  const p=renderer.getRenderTarget(),sa=renderer.shadowMap.autoUpdate,ac=renderer.autoClear;renderer.shadowMap.autoUpdate=false;renderer.autoClear=false;renderer.setRenderTarget(rt);if(first)renderer.clear();renderer.render(TSL.sc,TSL.cam);renderer.setRenderTarget(p);renderer.shadowMap.autoUpdate=sa;renderer.autoClear=ac;
  if(TSL.i>=TSL.list.length){TSL.list=null;TSL.cur=1-TSL.cur;AU.tTSf.value=rt.depthTexture;AU.uTSfM.value.multiplyMatrices(TSL.cam.projectionMatrix,TSL.cam.matrixWorldInverse);AU.uTSfC.value.set(TSL.cx,TSL.cz,R,1)}
}
function updTreeShadow(){
  updFarShadow(false);
  if(!TSH.rt)return;const c=camera.position,hi=c.y-Math.max(0,H(c.x,c.z));if(hi>900||sunDir.y<.05){AU.uTShC.value.w=0;return}
  if(Math.hypot(c.x-TSH.at[0],c.z-TSH.at[1])<70&&TSH.sun.distanceToSquared(sunDir)<1e-6&&!TSH.dirty)return;
  TSH.dirty=false;const cx=Math.round(c.x/8)*8,cz=Math.round(c.z/8)*8;TSH.at=[c.x,c.z];TSH.sun.copy(sunDir);const cnt=[0,0,0];
  eachTree(cx,cz,TSH.R,(x,y,z,d,i)=>{const sp=d[i+7];if(cnt[sp]<5200)putTree(TSH.m[sp],cnt[sp]++,x,y,z,d[i+3],d[i+4])});TSH.m.forEach((t,k)=>{t.count=cnt[k];t.visible=cnt[k]>0;t.instanceMatrix.needsUpdate=true});
  TSH.b.forEach((m,i)=>{let n=0;const a=m.instanceMatrix.array;for(const ch of chunks){if(!ch.ready||Math.abs(ch.x0-cx)>TSH.R+TS/2||Math.abs(ch.z0-cz)>TSH.R+TS/2)continue;const q=ch.bld[i],b=q.instanceMatrix.array;for(let j=0;j<q.count&&n<90;j++){const e=j*16,X=b[e+12]+ch.x0,Z=b[e+14]+ch.z0;if(Math.abs(X-cx)>TSH.R||Math.abs(Z-cz)>TSH.R)continue;for(let k=0;k<16;k++)a[n*16+k]=b[e+k];a[n*16+12]=X;a[n*16+14]=Z;n++}}m.count=n;m.visible=n>0;m.instanceMatrix.needsUpdate=true});
  const cam=TSH.cam,gy=Math.max(0,H(cx,cz));Object.assign(cam,{left:-TSH.R,right:TSH.R,top:TSH.R,bottom:-TSH.R,near:1,far:2600});cam.position.set(cx,gy,cz).addScaledVector(sunDir,1300);cam.up.set(0,1,0);cam.lookAt(cx,gy,cz);texelLock(cam,2*TSH.R/TSH.rt.width);cam.updateProjectionMatrix();cam.updateMatrixWorld(true);
  const p=renderer.getRenderTarget(),sa=renderer.shadowMap.autoUpdate,ac2=renderer.autoClear;renderer.shadowMap.autoUpdate=false;renderer.autoClear=true;AU.tTSh.value=null;renderer.setRenderTarget(TSH.rt);renderer.clear();renderer.render(TSH.sc,cam);renderer.setRenderTarget(p);renderer.shadowMap.autoUpdate=sa;renderer.autoClear=ac2;
  AU.tTSh.value=TSH.rt.depthTexture;AU.uTShM.value.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);AU.uTShC.value.set(cx,cz,TSH.R,1);
}
function TB(){return {P:[],N:[],U:[],C:[]}}
function tvx(b,p,n,u,v,c){b.P.push(p[0],p[1],p[2]);b.N.push(n[0],n[1],n[2]);b.U.push(u,v);b.C.push(c,c,c)}
const v3n=(x,y,z)=>{const l=Math.hypot(x,y,z)||1;return[x/l,y/l,z/l]};
const crs=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
function toGeo(parts){
  const g=new THREE.BufferGeometry(),cat=k=>[].concat(...parts.map(p=>p[k]));
  g.setAttribute('position',new THREE.Float32BufferAttribute(cat('P'),3));g.setAttribute('normal',new THREE.Float32BufferAttribute(cat('N'),3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(cat('U'),2));g.setAttribute('color',new THREE.Float32BufferAttribute(cat('C'),3));
  let st=0;parts.forEach((p,i)=>{const n=p.P.length/3;g.addGroup(st,n,i);st+=n});return g;
}
const forestAt=(x,z,y,ny)=>y<2||y>930||ny<.7||onAirport(x,z,34)?0:clamp((pn(x*.0042+9,z*.0042)+pn(x*.02,z*.02)*.35+.16)*2.6,0,1)*(1-sstep(740,930,y));
const AOD=[1,0,-1,0,0,1,0,-1,1,1,1,-1,-1,1,-1,-1];
const dummy=new THREE.Object3D(),tcol=new THREE.Color();
function mkInst(geo,mat,n,layer){const g2=geo.clone();g2.setAttribute('ish',new THREE.InstancedBufferAttribute(new Float32Array(n).fill(1),1));
  const t=new THREE.InstancedMesh(g2,mat,n);t.frustumCulled=false;t.receiveShadow=true;t.layers.set(layer);for(let i=0;i<n;i++)t.setColorAt(i,tcol.setRGB(1,1,1));t.count=0;return t}
/* ---------- buildings and traffic ---------- */
function hv(b,p,n,c){b.P.push(p[0],p[1],p[2]);b.N.push(n[0],n[1],n[2]);b.U.push(0,0);b.C.push(c[0],c[1],c[2])}
function boxC(b,x0,y0,z0,x1,y1,z1,c){
  const F=[[[1,0,0],[[x1,y0,z1],[x1,y0,z0],[x1,y1,z0],[x1,y1,z1]]],[[-1,0,0],[[x0,y0,z0],[x0,y0,z1],[x0,y1,z1],[x0,y1,z0]]],[[0,1,0],[[x0,y1,z1],[x1,y1,z1],[x1,y1,z0],[x0,y1,z0]]],
    [[0,-1,0],[[x0,y0,z0],[x1,y0,z0],[x1,y0,z1],[x0,y0,z1]]],[[0,0,1],[[x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1]]],[[0,0,-1],[[x1,y0,z0],[x0,y0,z0],[x0,y1,z0],[x1,y1,z0]]]];
  for(const [n,q] of F)[q[0],q[1],q[2],q[0],q[2],q[3]].forEach(p=>hv(b,p,n,c));
}
function triC(b,a,b2,c2,n,c){[a,b2,c2].forEach(p=>hv(b,p,n,c))}
function quadC(b,a,b2,c2,d2,n,c){[a,b2,c2,a,c2,d2].forEach(p=>hv(b,p,n,c))}
function gable(b,W,D,Hw,Hr,wc,rc,o){
  const y0=Hw-.15,y1=Hw+Hr,nz=v3n(0,D/2+o,Hr+.15);
  quadC(b,[-W/2-o,y0,D/2+o],[W/2+o,y0,D/2+o],[W/2+o,y1,0],[-W/2-o,y1,0],nz,rc);
  quadC(b,[W/2+o,y0,-D/2-o],[-W/2-o,y0,-D/2-o],[-W/2-o,y1,0],[W/2+o,y1,0],[0,nz[1],-nz[2]],rc);
  triC(b,[W/2,Hw,D/2],[W/2,Hw,-D/2],[W/2,y1,0],[1,0,0],wc);triC(b,[-W/2,Hw,-D/2],[-W/2,Hw,D/2],[-W/2,y1,0],[-1,0,0],wc);
}
/* buildings: downloaded models, prepared by tools/blender/build_buildings.py; [0] close up, [1] further away */
const BLD={};for(const n of ['chalet','cabin','barn','chapel','tower','hangar','terminal','truck','lamp']){const A=window.SCA.buildings[n],g=[natGeo(A,['bark0']),natGeo(A,[n==='chalet'?'bark0':'bark1'])];g.forEach(q=>q.clearGroups());BLD[n]={g,tx:natTx(A.col,true),gl:A.glow?natTx(A.glow):null,size:A.size}}
const NGT={em:[],spr:[],flat:[]};
const bMat=(n,inst,o)=>{const m=new THREE.MeshStandardMaterial(Object.assign({map:BLD[n].tx,roughness:.86,metalness:0,side:THREE.DoubleSide,envMapIntensity:.9},o));if(BLD[n].gl){m.emissiveMap=BLD[n].gl;m.emissive.setRGB(0,0,0);NGT.em.push([m,n==='lamp'?[1.5,1.05,.6]:n==='chalet'?[.52,.30,.12]:[.42,.36,.24]])}return patch(m,false,inst,{ts:1,win:n==='lamp'||!BLD[n].gl?0:1})};
const BT=[{k:'chalet',n:44,r:12},{k:'cabin',n:36,r:4.5},{k:'barn',n:12,r:10},{k:'chapel',n:3,r:7}];BT.forEach(t=>t.mat=bMat(t.k,true));
const h01=v=>{const t=Math.sin(v*12.9898+78.233)*43758.5453;return t-Math.floor(t)};
const tIdx=(xl,zl)=>(clamp(Math.round((zl+TS/2)/TDX),0,TNV)+1)*TW+clamp(Math.round((xl+TS/2)/TDX),0,TNV)+1;
function placeBuildings(ch){
  const occ=[],cnt=[0,0,0,0],zA=ch.z0-TS/2,zB=ch.z0+TS/2,xA=ch.x0-TS/2,xB=ch.x0+TS/2,M=ch.bld,txa=ch.mesh.geometry.attributes.tx.array;
  const site=(x,z,r,top)=>{if(Math.abs(x-roadX(z))<r+7||rnet(x,z)<r+7||onAirport(x,z,r+20))return null;const y=H(x,z);if(y<2.5||y>(top||170))return null;
    const a=H(x+r,z),b=H(x-r,z),c=H(x,z+r),d=H(x,z-r);if(Math.max(a,b,c,d,y)-Math.min(a,b,c,d,y)>1.1+r*.24)return null;
    const zl=z-ch.z0,xl=x-ch.x0;for(const o of occ)if((o[0]-xl)**2+(o[1]-zl)**2<o[2])return null;return Math.min(a,b,c,d,y)};
  const put=(ty,x,z,yaw,sc,top)=>{if(cnt[ty]>=BT[ty].n||z<zA||z>zB||x<xA||x>xB)return false;const y=site(x,z,BT[ty].r,top);if(y===null)return false;
    const zl=z-ch.z0;dummy.position.set(x-ch.x0,y,zl);dummy.rotation.set(0,yaw,0);dummy.scale.setScalar(sc);dummy.updateMatrix();
    tcol.setRGB(1,1,1).multiplyScalar(rand(.86,1.08));const t=M[ty],i=cnt[ty]++;t.setMatrixAt(i,dummy.matrix);t.setColorAt(i,tcol);
    t.geometry.attributes.ish.array[i]=txa[tIdx(x-ch.x0,zl)*3+1];occ.push([x-ch.x0,zl,(BT[ty].r+8)**2]);return true};
  const yawAt=z=>Math.atan2(-1,roadD(z));
  for(let vz=Math.floor((zA-400)/2600)*2600+1300;vz<zB+400;vz+=2600){
    const hv2=h01(vz);if(hv2>.86)continue;
    if(hv2<.45)for(let k=0;k<20;k++){const z=vz+rand(-50,50),x=roadX(z)+rand(26,48);if(put(3,x,z,yawAt(z),1))break}
    const nH=10+Math.floor(hv2*30);
    for(let k=0,pl=0;k<nH*16&&pl<nH;k++){const z=vz+rand(-340,340),sd=Math.random()<.72?1:-1,x=roadX(z)+sd*(24+176*Math.random()**1.5),r=Math.random(),ty=r<.68?0:r<.88?1:2;
      if(put(ty,x,z,yawAt(z)+(Math.random()<.25?Math.PI/2:0)+(sd<0?Math.PI:0),rand(.9,1.12)))pl++}
  }
  for(let k=0;k<12;k++){const z=rand(zA,zB),x=roadX(z)+(Math.random()<.65?1:-1)*rand(35,240);if(put(2,x,z,yawAt(z),1))put(1,x+rand(-26,26),z+rand(22,34),yawAt(z),1)}
  /* lone huts on high meadows */
  for(let k=0;k<14;k++)put(1,rand(xA,xB),rand(zA,zB),Math.random()*6.283,rand(.95,1.2),860);
  M.forEach((t,i)=>{t.count=ch.bldLo[i].count=cnt[i];t.instanceMatrix.needsUpdate=true;if(t.instanceColor)t.instanceColor.needsUpdate=true;t.geometry.attributes.ish.needsUpdate=true});
  return occ;
}
/* ---------- traffic: downloaded cars prepared in tools/blender/build_cars.py; the paint is white in the texture and marked in its
   alpha channel, so every car gets its own colour ---------- */
const CARN=34,cars=[],CARK=[['sedan',2.2],['saloon',2.3],['hatch',2.05],['lorry',3.05]],carCols=['#e9eaea','#c3c7cb','#8b9095','#4b5056','#15171a','#1f3f6e','#7a1518','#2f4a3c','#d9d6cc','#5a6f86'].map(lin);
const carM=CARK.map(([n])=>{const A=window.SCA.buildings[n],mt=patch(new THREE.MeshStandardMaterial({map:natTx(A.col,true),roughness:.36,metalness:.05,envMapIntensity:1.25}),false,false,{ts:1,car:1});
  return ['bark0','bark1'].map(k=>{const g=natGeo(A,[k]);g.clearGroups();const m=new THREE.InstancedMesh(g,mt,CARN);m.setColorAt(0,tcol.setRGB(1,1,1));m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);m.instanceColor.setUsage(THREE.DynamicDrawUsage);m.frustumCulled=false;m.count=0;scene.add(m);return m})});
const carSh=new THREE.InstancedMesh((()=>{const g=new THREE.PlaneGeometry(1,1);g.rotateX(-Math.PI/2);return g})(),new THREE.ShaderMaterial({transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4,
  vertexShader:'varying vec2 vP;varying float vD;void main(){vP=position.xz*2.0;vec4 m=viewMatrix*instanceMatrix*vec4(position,1.0);vD=-m.z;gl_Position=projectionMatrix*m;}',
  fragmentShader:'varying vec2 vP;varying float vD;void main(){vec2 q=max(abs(vP)-vec2(0.60,0.78),0.0)/vec2(0.40,0.22);float a=max(0.0,1.0-length(q));gl_FragColor=vec4(0.0,0.0,0.0,a*a*(3.0-2.0*a)*0.66*exp(-vD*0.0009));}'}),CARN);
carSh.frustumCulled=false;carSh.renderOrder=1;scene.add(carSh);
/* headlight beams on the road, at night */
const carBm=new THREE.InstancedMesh(carSh.geometry,new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4,vertexShader:carSh.material.vertexShader,
  fragmentShader:'varying vec2 vP;varying float vD;void main(){float t=0.5-vP.y*0.5,w=mix(0.24,0.9,t),x=vP.x/w;float a=exp(-x*x*3.2)*smoothstep(0.0,0.10,t)*pow(1.0-t,1.4)*smoothstep(1.0,0.8,abs(vP.x));gl_FragColor=vec4(vec3(1.0,0.93,0.78)*a*0.020*exp(-vD*0.0006),1.0);}'}),CARN);
carBm.frustumCulled=false;carBm.renderOrder=2;carBm.count=0;scene.add(carBm);
for(let i=0;i<CARN;i++){const r=(i*.618)%1;cars.push({z:1e9,dir:i%2?1:-1,v:rand(15,28),k:r<.34?0:r<.62?1:r<.86?2:3,c:carCols[(i*7)%carCols.length]})}
function updCars(dt){
  if(FILM.on&&FILM.sh&&FILM.sh.nocars){carM.forEach(q=>q.forEach(m=>m.visible=false));carSh.visible=carBm.visible=false;return}
  const cz=camera.position.z,n=carM.map(()=>[0,0]),ngt=AU.uNight.value>.5;let ns=0,nb=0;
  for(let i=0;i<CARN;i++){const c=cars[i];
    if(Math.abs(c.z-cz)>3300){c.z=cz-rand(-600,3200);c.v=c.k===3?rand(15,20):rand(17,28)}
    c.z-=c.dir*c.v*dt;const s=roadD(c.z),th=Math.atan2(s,1)+(c.dir>0?0:Math.PI),x=roadX(c.z)+(c.dir>0?1.8:-1.8),y=roadY(c.z),d=Math.hypot(x-camera.position.x,y-camera.position.y,c.z-cz),l=d<240?0:1,m=carM[c.k][l],k=n[c.k][l]++;
    dummy.position.set(x,y,c.z);dummy.rotation.set(0,th,0);dummy.scale.setScalar(1);dummy.updateMatrix();m.setMatrixAt(k,dummy.matrix);m.setColorAt(k,c.k===3&&i%3?carCols[0]:c.c);
    if(ngt&&d<1800){const q=Math.hypot(s,1),f=CARK[c.k][1]+12.5;dummy.position.set(x-s/q*c.dir*f,y+.07,c.z-1/q*c.dir*f);dummy.scale.set(9,1,26);dummy.updateMatrix();carBm.setMatrixAt(nb++,dummy.matrix)}
    if(d<1200&&sunDir.y>.05){const t=Math.min(1.1,.55/Math.max(sunDir.y,.2));dummy.position.set(x-sunDir.x*t,y+.05,c.z-sunDir.z*t);dummy.scale.set(2.7+Math.abs(sunDir.x)*t,1,CARK[c.k][1]*2+.9+Math.abs(sunDir.z)*t);dummy.updateMatrix();carSh.setMatrixAt(ns++,dummy.matrix)}}
  carM.forEach((q,k)=>q.forEach((m,l)=>{m.count=n[k][l];m.visible=m.count>0;m.instanceMatrix.needsUpdate=m.instanceColor.needsUpdate=true}));carSh.count=ns;carSh.visible=ns>0;carSh.instanceMatrix.needsUpdate=true;carBm.count=nb;carBm.visible=nb>0;carBm.instanceMatrix.needsUpdate=true;
}
function buildTerrain(){
  chunks.forEach(c=>{scene.remove(c.mesh);c.gHi.dispose();c.gLo.dispose();c.fo.m.geometry.dispose();c.inst.forEach(t=>t.geometry.dispose())});chunks=[];
  const hq=S.q!=='fast';TR=hq?3:2;TNV=S.q==='ultra'?120:hq?88:52;TW=TNV+3;TDX=TS/TNV;TN=S.q==='ultra'?17000:hq?9000:1600;AU.uHQ.value=hq?1:0;
  const a2c=hq&&renderer.capabilities.isWebGL2;
  folMats.concat([bbMat]).forEach(m=>{m.alphaToCoverage=a2c;m.alphaTest=a2c?.18:.4;m.needsUpdate=true});
  const nv=TW*TW,idx=new Uint16Array((TW-1)*(TW-1)*6);let k=0;
  for(let j=0;j<TW-1;j++)for(let i=0;i<TW-1;i++){const a=j*TW+i,b=a+1,c=a+TW,d=c+1;idx[k++]=a;idx[k++]=c;idx[k++]=b;idx[k++]=b;idx[k++]=c;idx[k++]=d}
  IDX=new THREE.BufferAttribute(idx,1);
  {const c=[0];for(let i=1;i<=TNV+1;i+=2)c.push(i);c.push(TW-1);const m=c.length,q=new Uint16Array((m-1)*(m-1)*6);let k=0;for(let j=0;j<m-1;j++)for(let i=0;i<m-1;i++){const a=c[j]*TW+c[i],b=c[j]*TW+c[i+1],e=c[j+1]*TW+c[i],f=c[j+1]*TW+c[i+1];q[k++]=a;q[k++]=e;q[k++]=b;q[k++]=b;q[k++]=e;q[k++]=f}IDX2=new THREE.BufferAttribute(q,1)}
  {const c=[0];for(let i=1;i<=TNV+1;i+=4)c.push(i);if(c[c.length-1]!==TNV+1)c.push(TNV+1);c.push(TW-1);const m=c.length,q=new Uint16Array((m-1)*(m-1)*6);let k=0;for(let j=0;j<m-1;j++)for(let i=0;i<m-1;i++){const a=c[j]*TW+c[i],b=c[j]*TW+c[i+1],e=c[j+1]*TW+c[i],f=c[j+1]*TW+c[i+1];q[k++]=a;q[k++]=e;q[k++]=b;q[k++]=b;q[k++]=e;q[k++]=f}IDX4=new THREE.BufferAttribute(q,1)}
  const NT=(2*TR+1)**2;
  for(let n=0;n<NT;n++){
    const g=new THREE.BufferGeometry();
    ['position','normal','tx'].forEach(a=>g.setAttribute(a,new THREE.BufferAttribute(new Float32Array(nv*3),3)));
    g.setIndex(IDX);const gLo=new THREE.BufferGeometry();['position','normal','tx'].forEach(a=>gLo.setAttribute(a,g.attributes[a]));gLo.setIndex(IDX4);
    const mesh=new THREE.Mesh(g,terrainMat);mesh.receiveShadow=true;mesh.visible=false;scene.add(mesh);
    const fo=mkForest(TN);mesh.add(fo.m);const RN=hq?130:60,rocks=mkInst(rockGeos[0],rockMat,RN,0),rocksLo=new THREE.InstancedMesh(shareGeo(rockGeos[1]),rockMat,RN);
    rocksLo.instanceMatrix=rocks.instanceMatrix;rocksLo.instanceColor=rocks.instanceColor;rocksLo.geometry.setAttribute('ish',rocks.geometry.attributes.ish);rocksLo.frustumCulled=false;rocksLo.count=0;
    const bld=BT.map(t=>mkInst(BLD[t.k].g[0],t.mat,t.n,0)),bldLo=BT.map((t,i)=>{const m=new THREE.InstancedMesh(shareGeo(BLD[t.k].g[1]),t.mat,t.n),q=bld[i];m.instanceMatrix=q.instanceMatrix;m.instanceColor=q.instanceColor;m.geometry.setAttribute('ish',q.geometry.attributes.ish);m.frustumCulled=false;m.count=0;return m});
    const inst=[rocks,rocksLo].concat(bld,bldLo);inst.forEach(t=>mesh.add(t));
    chunks.push({mesh,gHi:g,gLo,fo,rocks,rocksLo,bld,bldLo,inst,x0:0,z0:0,ti:1e9,tj:1e9,hts:new Float32Array(TW*TW),shd:new Float32Array((TNV+1)*(TNV+1)),ph:-1,row:0,ready:false});
  }
  buildFar();initHM();mkPools();initGrass();initTreeShadow();initFarShadow();initFN();snapTerrain(true);
}
/* put every tile around the camera; build the nearest ones (or all) straight away */
let tileC=[1e9,1e9];
function snapTerrain(all){
  tileC=[1e9,1e9];updTiles(0,true);
  const c=camera.position;chunks.slice().sort((a,b)=>Math.hypot(a.x0-c.x,a.z0-c.z)-Math.hypot(b.x0-c.x,b.z0-c.z)).forEach((ch,n)=>{if(all||n<9)while(ch.ph>=0)stepChunk(ch,1e9)});
  startFar(Math.round(c.x/500)*500,Math.round(c.z/500)*500);while(FR.b)stepFar(1e9);farDirty=true;farIndex();hmUpdate(true);
}
/* heights of tiles that have been worked out once are kept, and those for the next shot of a film are prepared while the current one is running, so a cut does not stop the picture */
const TLC={m:new Map(),q:[],c:null,
  get(i,j){const k=i+','+j,h=this.m.get(k);if(h){this.m.delete(k);this.m.set(k,h)}return h&&h.length===TW*TW?h:null},
  put(i,j,h){this.m.set(i+','+j,h);if(this.m.size>190)this.m.delete(this.m.keys().next().value)},
  want(L){this.q=[];this.c=null;for(const [x,z] of L){const cx=Math.round(x/TS),cz=Math.round(z/TS),T=[];for(let dj=-TR;dj<=TR;dj++)for(let di=-TR;di<=TR;di++)if(!this.get(cx+di,cz+dj))T.push([cx+di,cz+dj,di*di+dj*dj]);T.sort((a,b)=>a[2]-b[2]);this.q.push(...T)}},
  step(ms){const t0=performance.now();while(performance.now()-t0<ms){let c=this.c;if(!c){const n=this.q.shift();if(!n)return;if(this.get(n[0],n[1]))continue;c=this.c={i:n[0],j:n[1],r:0,h:new Float32Array(TW*TW)}}const z=c.j*TS-TS/2+(c.r-1)*TDX,o=c.r*TW;for(let k=0;k<TW;k++)c.h[o+k]=H(c.i*TS-TS/2+(k-1)*TDX,z);if(++c.r>=TW){this.put(c.i,c.j,c.h);this.c=null}}}};
function startChunk(ch,ti,tj){ch.ti=ti;ch.tj=tj;ch.x0=ti*TS;ch.z0=tj*TS;ch.ph=0;ch.row=0;ch.mesh.visible=false;ch.ready=false;farDirty=true;ch.fo.n=0;ch.fo.m.geometry.instanceCount=0;hmBorrow(ch)}
function stepChunk(ch,budget){
  const N1=TNV+1;
  while(budget>0&&ch.ph>=0){
    if(ch.ph===0){
      if(!ch.row){const h=TLC.get(ch.ti,ch.tj);if(h){ch.hts.set(h);ch.ph=1;budget-=2;continue}}
      const r=ch.row,z=ch.z0-TS/2+(r-1)*TDX,o=r*TW;
      for(let c=0;c<TW;c++)ch.hts[o+c]=H(ch.x0-TS/2+(c-1)*TDX,z);
      budget-=1;if(++ch.row>=TW){ch.ph=1;ch.row=0;TLC.put(ch.ti,ch.tj,Float32Array.from(ch.hts))}
    }else if(ch.ph===1){
      const j=ch.row*2;if(AU.uRT.value){ch.shd.fill(1);ch.ph=2;ch.row=0;continue}if(j>TNV){ch.ph=2;ch.row=0;continue}
      const z=ch.z0-TS/2+j*TDX,o=(j+1)*TW;
      for(let i=0;i<=TNV;i+=2)ch.shd[j*N1+i]=sunShade(ch.x0-TS/2+i*TDX,ch.hts[o+i+1],z);
      budget-=5;ch.row++;
    }else if(ch.ph===2){if(meshRows(ch,budget>1e6?1e4:14)){ch.ph=2.5;ch.row=0}budget-=12}
    else if(ch.ph===2.5){finishChunk(ch);ch.ph=3;budget-=40}
    else{if(plantTrees(ch,budget>1e6?1e9:1900))ch.ph=-1;budget-=22}
  }
}
function meshRows(ch,rows){
  const N1=TNV+1,h=ch.hts,sd=ch.shd,ga=ch.mesh.geometry.attributes,pa=ga.position.array,na=ga.normal.array,ta=ga.tx.array;
  if(!AU.uRT.value&&!ch.row)for(let j=0;j<=TNV;j+=2)for(let i=1;i<=TNV;i+=2)sd[j*N1+i]=i+1<=TNV?(sd[j*N1+i-1]+sd[j*N1+i+1])*.5:sd[j*N1+i-1];
  if(!AU.uRT.value&&!ch.row)for(let j=1;j<=TNV;j+=2)for(let i=0;i<=TNV;i++)sd[j*N1+i]=j+1<=TNV?(sd[(j-1)*N1+i]+sd[(j+1)*N1+i])*.5:sd[(j-1)*N1+i];
  const r0=ch.row,r9=Math.min(TW,r0+rows);let k=r0*TW*3;
  for(let r=r0;r<r9;r++)for(let c=0;c<TW;c++,k+=3){
    const rr=clamp(r,1,TW-2),cc=clamp(c,1,TW-2),skirt=r!==rr||c!==cc,id=rr*TW+cc,y=h[id];
    const xl=-TS/2+(cc-1)*TDX,zl=-TS/2+(rr-1)*TDX;
    pa[k]=xl;pa[k+1]=skirt?y-150:y;pa[k+2]=zl;
    const dx=(h[id+1]-h[id-1])/(2*TDX),dzz=(h[id+TW]-h[id-TW])/(2*TDX),l=Math.hypot(dx,1,dzz);
    na[k]=-dx/l;na[k+1]=1/l;na[k+2]=-dzz/l;
    let s=0;for(let a=0;a<8;a++)s+=h[clamp(rr+AOD[a*2]*3,0,TW-1)*TW+clamp(cc+AOD[a*2+1]*3,0,TW-1)];
    const fo=forestAt(ch.x0+xl,ch.z0+zl,y,1/l);
    ta[k]=fo;ta[k+1]=sd[(rr-1)*N1+cc-1];ta[k+2]=clamp(1-(s/8-y)*.018,.3,1)*(1-fo*.25);
  }
  ch.row=r9;return r9>=TW;
}
function finishChunk(ch){
  const h=ch.hts,ga=ch.mesh.geometry.attributes,na=ga.normal.array,ta=ga.tx.array;
  ga.position.needsUpdate=true;ga.normal.needsUpdate=true;ga.tx.needsUpdate=true;ch.gHi.computeBoundingSphere();ch.gLo.boundingSphere=ch.gHi.boundingSphere;
  ch.mesh.position.set(ch.x0,0,ch.z0);ch.mesh.visible=true;ch.ready=true;farSoon=farSoon||8;hmTile(ch);
  const occ=placeBuildings(ch);
  const set=(t,i,m,c,sh)=>{t.setMatrixAt(i,m);t.setColorAt(i,c);t.geometry.attributes.ish.array[i]=sh};ch.occ=occ;ch.fo.n=0;ch.fo.a=0;
  let nr=0;const R=ch.rocks,RN=R.instanceMatrix.count;
  for(let a=0;a<RN*6&&nr<RN;a++){
    const i=1+Math.floor(Math.random()*(TNV-1)),j=1+Math.floor(Math.random()*(TNV-1)),vi=((j+1)*TW+i+1)*3,y=h[(j+1)*TW+i+1],ny=na[vi+1];
    if(!(ny>.62&&ny<.8&&y>140)&&!(y>-1&&y<3&&Math.random()<.6))continue;
    if(onAirport(ch.x0-TS/2+i*TDX,ch.z0-TS/2+j*TDX,40))continue;
    const sz=y<4?rand(1.2,3.2):Math.random()<.12?rand(7,12):rand(1.8,6);
    tcol.copy(rockCols[nr%4]).multiplyScalar(rand(.9,1.15)*(.85+.15*ta[vi+2]));
    dummy.position.set(-TS/2+i*TDX+rand(-3,3),y-sz*.12,-TS/2+j*TDX+rand(-4,4));dummy.rotation.set(rand(-.3,.3),rand(0,6.28),rand(-.3,.3));dummy.scale.set(sz*rand(.8,1.3),sz,sz*rand(.8,1.3));dummy.updateMatrix();
    set(R,nr++,dummy.matrix,tcol,ta[vi+1]);
  }
  R.count=ch.rocksLo.count=nr;
  ch.inst.forEach(t=>{t.instanceMatrix.needsUpdate=true;if(t.instanceColor)t.instanceColor.needsUpdate=true;t.geometry.attributes.ish.needsUpdate=true;t.visible=t.count>0});
}
/* plant trees on a finished tile, a few hundred per frame; broadleaf in the valleys, spruce towards the tree line */
function plantTrees(ch,steps){
  const F=ch.fo,d=F.d,h=ch.hts,ta=ch.mesh.geometry.attributes.tx.array,na=ch.mesh.geometry.attributes.normal.array,cap=TN,tot=TN*1.7;
  for(let k=0;k<steps&&F.a<tot&&F.n<cap;k++,F.a++){
    const fx=Math.random()*TNV,fz=Math.random()*TNV,i=Math.floor(fx),j=Math.floor(fz),vi=((j+1)*TW+i+1)*3,fo=ta[vi];
    if(fo<.18){if(Math.random()>.006||na[vi+1]<.86)continue}else if(Math.random()>fo*1.15)continue;
    const tx=fx-i,tz=fz-j,r1=(j+1)*TW,r2=r1+TW,y=lerp(lerp(h[r1+i+1],h[r1+i+2],tx),lerp(h[r2+i+1],h[r2+i+2],tx),tz);if(y<2||y>940)continue;
    const px=-TS/2+fx*TDX,pz=-TS/2+fz*TDX,wx=ch.x0+px,wz=ch.z0+pz;
    if(Math.abs(wx-roadX(wz))<12||(y<180&&rnet(wx,wz)<10)||onAirport(wx,wz,34)||ch.occ.some(o=>(o[0]-px)**2+(o[1]-pz)**2<o[2]))continue;
    const q=Math.random(),pb=clamp(1-(y-8)/190,0,1)*(.28+.42*sstep(-.25,.35,pn(wx*.0046+31,wz*.0046))),ps=.1+.22*sstep(200,700,y),sp=q<pb?2:q<pb+ps?1:0,age=Math.random();
    const s=(sp===1?rand(.7,1.15):sp===2?rand(.75,1.25):lerp(.38,1.35,age*age*.35+age*.65))*(1-.5*sstep(680,930,y)),o=F.n++*TD;
    d[o]=px;d[o+1]=y-.35*s;d[o+2]=pz;d[o+3]=s;d[o+4]=Math.random()*6.283;d[o+5]=rand(.74,1.16)*(.8+.2*ta[vi+2]);d[o+6]=ta[vi+1];d[o+7]=sp;
  }
  if(F.a<tot&&F.n<cap)return false;
  F.b.needsUpdate=true;const g=F.m.geometry;g.instanceCount=F.n;g.boundingSphere=ch.mesh.geometry.boundingSphere;F.m.visible=F.n>0;treeDirty=true;TSH.dirty=true;TSL.dirty=true;return true;
}
/* stream tiles in every direction around the camera */
function updTiles(dt,force){
  const cp=!force&&FILM.on&&FILM.tc||camera.position,cx=Math.round(cp.x/TS),cz=Math.round(cp.z/TS);
  if(force||cx!==tileC[0]||cz!==tileC[1]){
    tileC=[cx,cz];
    const inR=c=>Math.abs(c.ti-cx)<=TR&&Math.abs(c.tj-cz)<=TR,have=new Set(),free=[];
    chunks.forEach(c=>inR(c)?have.add(c.ti+','+c.tj):free.push(c));
    const want=[];for(let dj=-TR;dj<=TR;dj++)for(let di=-TR;di<=TR;di++)if(!have.has((cx+di)+','+(cz+dj)))want.push([cx+di,cz+dj,di*di+dj*dj]);
    want.sort((a,b)=>b[2]-a[2]);for(const w of want){const c=free.pop();if(!c)break;startChunk(c,w[0],w[1])}
  }
  let pend=0,best=null,bd=1e18;for(const c of chunks)if(c.ph>=0){pend++;const d=(c.ti-cx)**2+(c.tj-cz)**2;if(d<bd){bd=d;best=c}}
  if(best)stepChunk(best,Math.min(44,(S.q!=='fast'?16:12)+pend*3));
  for(const ch of chunks)if(ch.ready){const dd=Math.hypot(ch.x0-cp.x,ch.z0-cp.z);ch.rocks.visible=dd<900&&ch.rocks.count>0;ch.rocksLo.visible=dd>=900&&dd<2600&&ch.rocks.count>0;const ix=dd<1750?IDX:IDX2;if(ch.gHi.index!==ix)ch.gHi.setIndex(ix);const nr=dd<1050;ch.bld.forEach((t,i)=>{t.visible=nr&&t.count>0;ch.bldLo[i].visible=!nr&&t.count>0})}
  /* far ring: rebuild in the background when the camera has moved a long way, cut a hole where tiles are ready */
  if(!FR.b&&Math.hypot(cp.x-FR.cx,cp.z-FR.cz)>3500)startFar(Math.round(cp.x/500)*500,Math.round(cp.z/500)*500);
  if(FR.b)stepFar(6);stepFN(false);
  if(farSoon&&--farSoon===0)farDirty=true;
  if(farDirty)farIndex();
  if(!force)hmUpdate(false);
}
/* coarse terrain out to the horizon */
const FR={n:320,cell:125,mesh:null,cx:1e9,cz:1e9,b:null};let farDirty=true,farSoon=0;
function buildFar(){
  if(FR.mesh){scene.remove(FR.mesh);FR.sec.forEach(s=>{s.hi.geometry.dispose();s.lo.geometry.dispose()});FR.mesh.geometry.dispose()}
  if(S.q==='fast'){FR.n=320;FR.cell=125}else{FR.n=480;FR.cell=1000/12}   /* a whole number of cells per tile, so the two never leave a gap */
  const n=FR.n,nv=(n+1)*(n+1),g=new THREE.BufferGeometry();
  ['position','normal','tx'].forEach(a=>g.setAttribute(a,new THREE.BufferAttribute(new Float32Array(nv*3),3)));
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(n*n*6),1));
  FR.mesh=new THREE.Group();FR.mesh.geometry=g;FR.mesh.visible=false;scene.add(FR.mesh);FR.cx=FR.cz=1e9;FR.b=null;
  /* sectors of 40 x 40 cells share the same points; each knows its own part of the index list. "lo" is the version with half the points for the mirror image in the water */
  const M=FR.S=40,q=n/M;FR.sec=[];FR.ix2=new THREE.BufferAttribute(new Uint32Array(n*n*6/4),1);
  for(let j=0;j<q;j++)for(let i=0;i<q;i++){const mk=ix=>{const h=new THREE.BufferGeometry();for(const a of ['position','normal','tx'])h.setAttribute(a,g.attributes[a]);h.setIndex(ix);h.boundingSphere=new THREE.Sphere(new THREE.Vector3(((i+.5)*M-n/2)*FR.cell,600,((j+.5)*M-n/2)*FR.cell),M*FR.cell*.7072+900);const m=new THREE.Mesh(h,farMat);FR.mesh.add(m);return m},s={i,j,hi:mk(g.index),lo:mk(FR.ix2)};s.lo.visible=false;FR.sec.push(s)}
}
/* The far mesh only knows the ground every 83 m. This works out the same mountain formulas on the graphics chip every 16 m and keeps the
   slope direction, forest cover and hollows in a picture, so distant hills show every gully and wood that is there when you arrive. */
const FN_N=2560,FNT=160,FN={rt:null,h:null,cur:0,i:-1,cx:1e9,cz:1e9,C:0,perm:null,rg:null,mh:null,mn:null,sc:null};
const GL_LAND=`
precision highp float;precision highp int;uniform sampler2D tPerm,tRG;
int P(int i){return int(texelFetch(tPerm,ivec2(i&255,0),0).r*255.0+0.5);}
vec2 G(int h){h&=7;return h==0?vec2(1.0,0.0):h==1?vec2(-1.0,0.0):h==2?vec2(0.0,1.0):h==3?vec2(0.0,-1.0):h==4?vec2(0.7071,0.7071):h==5?vec2(-0.7071,0.7071):h==6?vec2(0.7071,-0.7071):vec2(-0.7071,-0.7071);}
vec3 pnd(vec2 p){vec2 i=floor(p),f=p-i;ivec2 I=ivec2(i);vec2 w=f*f*f*(f*(f*6.0-15.0)+10.0),dw=30.0*f*f*(f*(f-2.0)+1.0);int y0=P(I.y),y1=P(I.y+1);
  vec2 ga=G(P(I.x+y0)),gb=G(P(((I.x)&255)+1+y0)),gc=G(P(I.x+y1)),gd=G(P(((I.x)&255)+1+y1));
  float a=dot(ga,f),b=dot(gb,f-vec2(1.0,0.0)),c=dot(gc,f-vec2(0.0,1.0)),d=dot(gd,f-1.0),k1=b-a,k2=c-a,k3=a-b-c+d;
  return vec3(a+k1*w.x+k2*w.y+k3*w.x*w.y,ga+(gb-ga)*w.x+(gc-ga)*w.y+(ga-gb-gc+gd)*w.x*w.y+dw*vec2(k1+k3*w.y,k2+k3*w.x))*1.4;}
float pn(vec2 p){return pnd(p).x;}
float ss(float a,float b,float x){float t=clamp((x-a)/(b-a),0.0,1.0);return t*t*(3.0-2.0*t);}
float eroded(vec2 p,int oc){float s=0.0,b=0.5;vec2 d=vec2(0.0);for(int i=0;i<6;i++){if(i>=oc)break;vec3 n=pnd(p);d+=n.yz;s+=b*(n.x*0.5+0.5)/(1.0+dot(d,d));b*=0.5;p=vec2(1.6*p.x-1.2*p.y,1.2*p.x+1.6*p.y);}return s;}
float rgA(ivec2 q){vec2 v=texelFetch(tRG,q&1023,0).rg*255.0;return floor(v.x+0.5)+floor(v.y+0.5)*256.0;}
float range(vec2 p){p*=0.0625;vec2 i=floor(p),f=p-i,f2=f*f,f3=f2*f;ivec2 I=ivec2(i);
  vec2 w0=-0.5*f3+f2-0.5*f,w1=1.5*f3-2.5*f2+1.0,w2=-1.5*f3+2.0*f2+0.5*f,w3=0.5*f3-0.5*f2;float s=0.0;
  for(int j=-1;j<3;j++){float wy=j==-1?w0.y:j==0?w1.y:j==1?w2.y:w3.y;s+=wy*(rgA(I+ivec2(-1,j))*w0.x+rgA(I+ivec2(0,j))*w1.x+rgA(I+ivec2(1,j))*w2.x+rgA(I+ivec2(2,j))*w3.x);}
  return s*(2000.0/65535.0);}
float mount(vec2 p){float x=p.x,z=p.y;
  vec2 w=p+vec2(pn(vec2(x*0.0011+71.0,z*0.0011)),pn(vec2(x*0.0011,z*0.0011+53.0)))*150.0+vec2(pn(vec2(x*0.0052,z*0.0052+9.0)),pn(vec2(x*0.0052+17.0,z*0.0052)))*30.0;
  vec2 q1=p-vec2(2400.0,-1500.0),q2=p-vec2(-6200.0,-19500.0);float b1=dot(q1,q1)/4.2e7,b2=dot(q2,q2)/4.2e7;
  float k=ss(-0.13,0.13,pn(vec2(x*0.00012+5.3,z*0.00012-9.1))-(b1<6.0?0.75*exp(-b1):0.0)+(b2<6.0?0.75*exp(-b2):0.0));
  float h=k<1.0?range(vec2(w.x+2560.0,w.y+10496.0)):0.0;if(k>0.0)h=h*(1.0-k)+range(vec2(w.x*0.7986+w.y*0.6018+5120.0,w.y*0.7986-w.x*0.6018+4352.0))*k;
  h=max(0.0,h);h=h*0.62+1150.0*(1.0-exp(-h*0.00118));float rock=ss(60.0,420.0,h);
  if(rock>0.0){h+=(eroded(vec2(w.x*0.0068+3.0,w.y*0.0068),5)-0.36)*215.0*rock+(1.0-abs(pn(vec2(w.x*0.021,w.y*0.021+8.0))))*16.0*rock;
    float tb=ss(260.0,560.0,h)*(0.35+0.65*ss(-0.2,0.3,pn(vec2(x*0.0014-5.0,z*0.0014+9.0))));
    if(tb>0.0){float st=92.0+34.0*pn(p*0.0009),t=(h+pn(w*0.004)*26.0)/st,f=t-floor(t);h+=(ss(0.44,0.86,f)-f)*st*tb*0.85;}}
  return h+22.0;}
float landH(vec2 p){float x=p.x,z=p.y,d=abs(x-(260.0*sin(z*0.0009)+150.0*sin(z*0.00033+1.7)));
  float mt=mount(p)+pn(vec2(x*0.0017+z*0.0006,z*0.0019-x*0.0005))*34.0+pn(vec2(x*0.0053+z*0.0021,z*0.0049-x*0.0023))*9.0;
  float rim=ss(2300.0,760.0,d+pn(vec2(x*0.0016,z*0.0016+4.0))*420.0)*ss(-0.32,0.12,pn(vec2(z*0.00042+3.1,7.7))+pn(p*0.0011)*0.35);
  if(rim>0.0)mt+=rim*(210.0+260.0*eroded(vec2(x*0.0036+9.0,z*0.0036),5)+70.0*pn(vec2(x*0.0021+2.0,z*0.0021)));
  float rv=max(0.0,1.0-d/42.0),fl=-11.0+(pn(vec2(x*0.004+5.0,z*0.004))*0.5+0.5)*26.0+d*0.05-14.0*rv*rv;
  float v=ss(60.0,590.0,d+(pn(p*0.0024)*150.0+pn(p*0.0083)*44.0)*ss(55.0,230.0,d)),wall=v*(1.0-v)*4.0,sp=1.0-abs(pn(vec2(x*0.0062+7.0,z*0.0071))+pn(vec2(x*0.017,z*0.019+3.0))*0.4);
  float h=fl+(mt-fl)*v+(sp*sp-0.45)*wall*62.0;
  float lk=ss(-0.3,-0.56,pn(vec2(x*0.00021+11.3,z*0.00021-4.7)));if(lk>0.0)h+=(-15.0+pn(p*0.003)*4.0-h)*lk;return h;}
`;
function initFN(){
  AU.uFN.value.w=0;FN.i=-1;FN.cx=1e9;if(FN.rt){FN.rt.forEach(t=>t.dispose());FN.h.dispose();FN.rt=FN.h=null}if(S.q==='fast'||!AU.uRT.value)return;
  if(!FN.perm){const d=new Uint8Array(1024);for(let i=0;i<256;i++)d[i*4]=perm[i];FN.perm=new THREE.DataTexture(d,256,1,THREE.RGBAFormat);FN.perm.needsUpdate=true;
    const n=RG.length,e=new Uint8Array(n*4);for(let i=0;i<n;i++){const v=Math.round(RG[i]*65535/2000);e[i*4]=v&255;e[i*4+1]=v>>8}FN.rg=new THREE.DataTexture(e,1024,1024,THREE.RGBAFormat);FN.rg.needsUpdate=true;
    const vs='void main(){gl_Position=vec4(position.xy,0.0,1.0);}',U={tPerm:{value:FN.perm},tRG:{value:FN.rg},uO:{value:new THREE.Vector2()},uC:{value:1},tH:{value:null},uAp:{value:AIRPORTS.map(a=>new THREE.Vector4(a.x,a.z,a.dx,a.dz))},uPx:{value:new THREE.Vector2()}};
    /* step 1: heights of one block with a border of one; step 2: slope, woods and hollows from them */
    FN.mh=new THREE.ShaderMaterial({uniforms:U,depthTest:false,depthWrite:false,vertexShader:vs,fragmentShader:GL_LAND+'uniform vec2 uO;uniform float uC;void main(){gl_FragColor=vec4(landH(uO+(gl_FragCoord.xy-1.5)*uC),0.0,0.0,1.0);}'});
    FN.mn=new THREE.ShaderMaterial({uniforms:U,depthTest:false,depthWrite:false,vertexShader:vs,fragmentShader:GL_LAND+`uniform vec2 uO,uPx;uniform float uC;uniform sampler2D tH;uniform vec4 uAp[2];
      float hh(ivec2 q){return texelFetch(tH,q,0).r;}
      void main(){vec2 lp=gl_FragCoord.xy-uPx;ivec2 q=ivec2(lp)+1;vec2 p=uO+(lp-0.5)*uC;float h=hh(q),l=hh(q-ivec2(1,0)),r=hh(q+ivec2(1,0)),b=hh(q-ivec2(0,1)),t=hh(q+ivec2(0,1));
        vec3 n=normalize(vec3(l-r,2.0*uC,b-t));float cv=((l+r+b+t)*0.25-h)/uC;
        for(int i=0;i<2;i++){vec2 e=p-uAp[i].xy;float u=abs(dot(e,uAp[i].zw)),v=abs(dot(e,vec2(-uAp[i].w,uAp[i].z)));n=normalize(mix(n,vec3(0.0,1.0,0.0),ss(1500.0,500.0,v)*ss(2600.0,1500.0,u)));}
        float fo=h<2.0||h>930.0||n.y<0.7?0.0:clamp((pn(p*0.0042+vec2(9.0,0.0))+pn(p*0.02)*0.35+0.16)*2.6,0.0,1.0)*(1.0-ss(740.0,930.0,h));
        gl_FragColor=vec4(n.xz*0.5+0.5,fo,clamp(0.72-cv*0.9,0.0,1.0));}`})}
  const o={format:THREE.RGBAFormat,type:THREE.UnsignedByteType,depthBuffer:false,minFilter:THREE.LinearMipmapLinearFilter,magFilter:THREE.LinearFilter};
  FN.rt=[0,1].map(()=>{const t=new THREE.WebGLRenderTarget(FN_N,FN_N,o);t.texture.anisotropy=4;t.texture.generateMipmaps=false;return t});
  FN.h=new THREE.WebGLRenderTarget(FNT+2,FNT+2,{format:THREE.RGBAFormat,type:THREE.FloatType,depthBuffer:false,minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter});FN.h.texture.generateMipmaps=false;
}
/* a few blocks per frame into the spare picture; swapped in when all are done */
function stepFN(all){
  if(!FN.rt)return;const nb=FN_N/FNT,tot=nb*nb,c=camera.position;
  if(FN.i<0){if(Math.hypot(c.x-FN.cx,c.z-FN.cz)<3000)return;if(FN.cx>1e8||Math.hypot(c.x-FN.cx,c.z-FN.cz)>9000)all=true;FN.C=FR.n*FR.cell/FN_N;FN.nx=Math.round(c.x/500)*500;FN.nz=Math.round(c.z/500)*500;FN.i=0}
  const rt=FN.rt[1-FN.cur],U=FN.mh.uniforms,L=FN.nx-FN_N*FN.C/2,T=FN.nz-FN_N*FN.C/2;U.uC.value=FN.C;
  for(let k=all?tot:2;k>0&&FN.i<tot;k--,FN.i++){const bx=FN.i%nb*FNT,by=Math.floor(FN.i/nb)*FNT;U.uO.value.set(L+(bx+.5)*FN.C,T+(by+.5)*FN.C);U.uPx.value.set(bx,by);U.tH.value=null;quadPass(FN.mh,FN.h);U.tH.value=FN.h.texture;
    rt.viewport.set(bx,by,FNT,FNT);rt.scissor.set(bx,by,FNT,FNT);rt.scissorTest=true;if(FN.i===tot-1)rt.texture.generateMipmaps=true;quadPass(FN.mn,rt);rt.texture.generateMipmaps=false}
  if(FN.i>=tot){FN.i=-1;FN.cur=1-FN.cur;FN.cx=FN.nx;FN.cz=FN.nz;AU.tFN.value=rt.texture;AU.uFN.value.set(L,T,1/(FN_N*FN.C),1)}
}
function startFar(cx,cz){FR.b={cx,cz,row:0,h:new Float32Array((FR.n+3)*(FR.n+3))}}
function stepFar(budget){
  const b=FR.b,n=FR.n,W=n+3,C=FR.cell;
  while(budget-->0&&b.row<W){const z=b.cz+(b.row-1-n/2)*C,o=b.row*W;for(let c=0;c<W;c++)b.h[o+c]=Hf(b.cx+(c-1-n/2)*C,z);b.row++}
  if(b.row<W)return;
  /* then the surface, a band of rows per frame, and show it all at once when finished */
  const ga=FR.mesh.geometry.attributes,pa=ga.position.array,na=ga.normal.array,ta=ga.tx.array,h=b.h;let j=b.vr||0;const end=budget>1e6?n:Math.min(n,j+16);let k=j*(n+1)*3;
  for(;j<=end;j++)for(let i=0;i<=n;i++,k+=3){const id=(j+1)*W+i+1,y=h[id],xl=(i-n/2)*C,zl=(j-n/2)*C;
    pa[k]=xl;pa[k+1]=y-3;pa[k+2]=zl;const dx=(h[id+1]-h[id-1])/(2*C),dz=(h[id+W]-h[id-W])/(2*C),l=Math.hypot(dx,1,dz);
    na[k]=-dx/l;na[k+1]=1/l;na[k+2]=-dz/l;ta[k]=forestAt(b.cx+xl,b.cz+zl,y,1/l);ta[k+1]=1;ta[k+2]=.92}
  b.vr=j;if(j<=n)return;
  ga.position.needsUpdate=ga.normal.needsUpdate=ga.tx.needsUpdate=true;
  FR.mesh.position.set(b.cx,0,b.cz);FR.cx=b.cx;FR.cz=b.cz;FR.h=b.h;FR.b=null;FR.mesh.visible=true;farDirty=true;hmFar();
}
/* switches the whole landscape to its simple version while the mirror image is drawn */
FR.low=on=>{for(const s of FR.sec){s.hi.visible=!on&&s.n>0;s.lo.visible=on&&s.n>0}for(const c of chunks){c.mesh.geometry=on?c.gLo:c.gHi;if(on){c.fv=c.fo.m.visible;const d=Math.hypot(c.x0-camera.position.x,c.z0-camera.position.z);c.fo.m.visible=c.fv&&d<2500}else if(c.fv!==undefined){c.fo.m.visible=c.fv;c.fv=undefined}}};
function farIndex(){
  farDirty=false;if(FR.cx>1e8)return;
  const n=FR.n,C=FR.cell,W=n+1,ia=FR.mesh.geometry.index.array,ib=FR.ix2.array,rd=new Set();chunks.forEach(c=>{if(c.ready)rd.add(c.ti*65536+c.tj)});let k=0,k2=0;
  const T=new Int32Array(n);for(let i=0;i<n;i++)T[i]=Math.round((FR.cx+(i+.5-n/2)*C)/TS);const U=new Int32Array(n);for(let j=0;j<n;j++)U[j]=Math.round((FR.cz+(j+.5-n/2)*C)/TS);
  for(const s of FR.sec){const i0=s.i*FR.S,j0=s.j*FR.S,a0=k,b0=k2;
    for(let j=j0;j<j0+FR.S;j++)for(let i=i0;i<i0+FR.S;i++){if(rd.has(T[i]*65536+U[j]))continue;const a=j*W+i,b=a+1,c=a+W,d=c+1;ia[k++]=a;ia[k++]=c;ia[k++]=b;ia[k++]=b;ia[k++]=c;ia[k++]=d}
    for(let j=j0;j<j0+FR.S;j+=2)for(let i=i0;i<i0+FR.S;i+=2){if(rd.has(T[i]*65536+U[j]))continue;const a=j*W+i,b=a+2,c=a+2*W,d=c+2;ib[k2++]=a;ib[k2++]=c;ib[k2++]=b;ib[k2++]=b;ib[k2++]=c;ib[k2++]=d}
    s.hi.geometry.setDrawRange(a0,k-a0);s.lo.geometry.setDrawRange(b0,k2-b0);s.n=k-a0}
  FR.mesh.geometry.index.needsUpdate=true;FR.ix2.needsUpdate=true;FR.low(false);
}

/* ---------- airfields: runway, taxiway, apron, hangars, tower, lights ---------- */
const AP={lights:[],papi:[],solid:[]};
function rwNum(h){let n=Math.round(((h*180/Math.PI)%360+360)%360/10)%36;return n===0?36:n}
/* the two runway numbers, side by side, as a mask */
function runwayTex(a){
  const c=document.createElement('canvas');c.width=512;c.height=256;const x=c.getContext('2d'),n1=rwNum(a.h),n2=(n1+18-1)%36+1;x.fillStyle='#000';x.fillRect(0,0,512,256);x.fillStyle='#fff';x.textAlign='center';x.textBaseline='middle';
  [n1,n2].forEach((n,i)=>{x.save();x.translate(128+i*256,136);x.scale(.92,1.32);x.font='bold 190px "Arial Narrow",Arial,sans-serif';x.fillText(String(n).padStart(2,'0'),0,0);x.restore()});
  const t=new THREE.CanvasTexture(c);t.flipY=false;t.anisotropy=8;return t;
}
function buildAirports(){
  const M=(pv,num)=>patch(new THREE.MeshStandardMaterial({roughness:.9,metalness:0,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-6}),false,false,{ts:1,pv,num});
  const rwM=AIRPORTS.map(a=>M(0,runwayTex(a))),twM=M(1),apM=M(2);
  const hangM=patch(new THREE.MeshStandardMaterial({color:lin('#9aa1a6'),roughness:.55,metalness:.55}),false),wallM=patch(new THREE.MeshStandardMaterial({color:lin('#c9c3b5'),roughness:.85}),false),
    darkM=patch(new THREE.MeshStandardMaterial({color:lin('#2b2f33'),roughness:.6,metalness:.3}),false),glassM=patch(new THREE.MeshStandardMaterial({color:lin('#30414e'),roughness:.08,metalness:.6,envMapIntensity:1.6}),false),
    redM=patch(new THREE.MeshStandardMaterial({color:lin('#d0461f'),roughness:.6}),false);
  const apB={hangar:bMat('hangar',false,{roughness:.7}),terminal:bMat('terminal',false,{roughness:.55}),tower:bMat('tower',false,{roughness:.7}),truck:bMat('truck',false,{roughness:.42})};
  const lG=new THREE.SphereGeometry(.17,8,6),lM=AP.lM=new THREE.MeshBasicMaterial({toneMapped:false});
  AIRPORTS.forEach((a,ai)=>{
    const g=new THREE.Group();g.position.set(a.x,a.y,a.z);g.rotation.y=-a.h;scene.add(g);a.g=g;
    /* paving with its own coordinates in metres; it reaches a little past the edge so it can break up there */
    const flat=(w,l,m,x,z,turn,lift)=>{const W=w+5,D=l+5,geo=new THREE.PlaneGeometry(W,D,1,Math.max(1,Math.round(D/200)));geo.rotateX(-Math.PI/2);const q=geo.attributes.position,n=q.count,pc=new Float32Array(n*2),pd=new Float32Array(n*2);
      for(let i=0;i<n;i++){pc[i*2]=q.getX(i);pc[i*2+1]=-q.getZ(i);pd[i*2]=w/2;pd[i*2+1]=l/2}geo.setAttribute('pc',new THREE.BufferAttribute(pc,2));geo.setAttribute('pd',new THREE.BufferAttribute(pd,2));
      const o=new THREE.Mesh(geo,m);o.position.set(x,.1+(lift||0),z);if(turn)o.rotation.y=Math.PI/2;o.receiveShadow=true;o.renderOrder=-3+(lift||0)*10;g.add(o);return o};
    for(const u of [-1200,-450,450,1200])flat(23,100,twM,a.s*78,-u,true);
    flat(23,2440,twM,a.s*140,0,false,.015);flat(90,640,apM,a.s*235,0,false,.03);flat(84,23,twM,a.s*168,0,false,.02);flat(45,2600,rwM[ai],0,0,false,.045);
    /* hangars along the apron, terminal, control tower and fuel trucks */
    const place=(k,m,x,z,yaw)=>{const o=new THREE.Mesh(BLD[k].g[0],m);o.position.set(x,.05,z);o.rotation.y=yaw;o.castShadow=o.receiveShadow=true;g.add(o);AP.solid.push(o);return o};
    for(let k=0;k<4;k++)place('hangar',apB.hangar,a.s*(282+BLD.hangar.size[0]/2),-150+k*104,k%2?Math.PI:0);
    place('terminal',apB.terminal,a.s*304,-262,a.s>0?Math.PI*.5:-Math.PI*.5);place('tower',apB.tower,a.s*318,-345,.3);
    [[262,-205,.15],[262,-196,.12],[270,190,1.5],[255,-60,2.9]].forEach(t=>place('truck',apB.truck,a.s*t[0],t[1],t[2]));
    {const ws=new THREE.Group();ws.position.set(-a.s*60,0,-900);g.add(ws);const pole=new THREE.Mesh(new THREE.CylinderGeometry(.12,.15,7,6),darkM);pole.position.y=3.5;ws.add(pole);
      const sock=new THREE.Mesh(new THREE.ConeGeometry(.9,5,12,1,true),redM);sock.rotation.z=Math.PI/2;sock.position.set(2.5,6.6,0);ws.add(sock);a.sock=ws}
    /* lights: edge (white), threshold (green), end (red), approach bars, PAPI */
    const L=[];const add=(v,u,c,h)=>L.push([v,u,c,h||.35]);
    for(let u=-1300;u<=1300;u+=60){add(-24,u,0);add(24,u,0)}
    for(let v=-21;v<=21;v+=3){add(v,-1302,1);add(v,1302,2)}
    for(const e of [-1,1])for(let k=1;k<=10;k++)for(let v=-6;v<=6;v+=3)add(v,e*(1300+k*60),0,.9);
    const n=L.length,lm=new THREE.InstancedMesh(lG,lM,n+8);lm.frustumCulled=false;
    const cw=new THREE.Color(3.2,3,2.6),cg=new THREE.Color(.3,3,.8),cr=new THREE.Color(3.2,.25,.15);
    L.forEach((l,i)=>{dummy.position.set(l[0],l[3],-l[1]);dummy.rotation.set(0,0,0);dummy.scale.setScalar(1);dummy.updateMatrix();lm.setMatrixAt(i,dummy.matrix);lm.setColorAt(i,[cw,cg,cr][l[2]])});
    const papi=[];for(const e of [-1,1])for(let k=0;k<4;k++){const i=n+papi.length;const v=-(36+k*9)*e,u=e*(-1300+320);dummy.position.set(v,.9,-u);dummy.scale.setScalar(1.4);dummy.updateMatrix();lm.setMatrixAt(i,dummy.matrix);lm.setColorAt(i,cw);papi.push({i,k,e})}
    g.updateMatrixWorld(true);a.lp=L.map(l=>[new THREE.Vector3(l[0],l[3],-l[1]).applyMatrix4(g.matrixWorld),l[2]]);a.pp=papi.map(q=>new THREE.Vector3(-(36+q.k*9)*q.e,.9,-q.e*(-980)).applyMatrix4(g.matrixWorld));
    lm.count=n+8;g.add(lm);AP.lights.push(lm);a.lm=lm;a.papi=papi;
  });
}
const _pc=new THREE.Color();
function updAirports(){
  /* PAPI: each light turns red when you are below its angle (2.5 to 3.5 degrees) */
  for(const a of AIRPORTS){if(!a.lm)continue;const [u,v]=apUV(a,camera.position.x,camera.position.z);
    for(const p of a.papi){const uL=p.e*(-980),dist=p.e*(uL-u),ang=Math.atan2(camera.position.y-a.y,Math.max(1,dist))*180/Math.PI;
      _pc.setRGB(...(ang>2.5+p.k*.333?[3.2,3,2.6]:[3.2,.2,.12]));a.lm.setColorAt(p.i,_pc);if(LMP.on&&a.p0){const w=a.pp[p.i-a.papi[0].i];putPt(LMP.pts,a.p0+p.i-a.papi[0].i,w.x,w.y,w.z,_pc.r*.38,_pc.g*.36,_pc.b*.33)}}
    if(LMP.on)LMP.pts.geometry.attributes.color.needsUpdate=true;
    a.lm.instanceColor.needsUpdate=true;
    if(a.sock)a.sock.rotation.y=.6+Math.sin(AU.uTime.value*.3+a.x)*.25}
}
buildAirports();

/* ---------- night: street lamps in the villages, apron masts, points of light, headlights ---------- */
const LMP={m:null,key:'',pts:null,car:null,on:false};
{const g=BLD.lamp.g[0],q=g.attributes.position;let sx=0,n=0;for(let i=0;i<q.count;i++)if(q.getY(i)<1){sx+=q.getX(i);n++}LMP.px=sx/Math.max(n,1);LMP.arm=LMP.px<0?1:-1;
  LMP.mat=bMat('lamp',true,{roughness:.5});LMP.m=new THREE.InstancedMesh(shareGeo(g),LMP.mat,160);LMP.m.geometry.setAttribute('ish',new THREE.InstancedBufferAttribute(new Float32Array(160).fill(1),1));LMP.m.frustumCulled=false;LMP.m.castShadow=false;LMP.m.count=0;scene.add(LMP.m);
  /* one light every 95 m along the apron, on the hangar side */
  AIRPORTS.forEach(a=>{a.masts=[-300,-205,-98,6,110,214,285].map(z=>{const v=a.s*283,L=new THREE.InstancedMesh(shareGeo(g),LMP.mat,1);L.geometry.setAttribute('ish',new THREE.InstancedBufferAttribute(new Float32Array([1]),1));
      dummy.rotation.set(0,(-a.s*LMP.arm)>0?0:Math.PI,0);dummy.scale.setScalar(1.95);dummy.position.set(v+a.s*LMP.arm*LMP.px*1.95,0,z);dummy.updateMatrix();L.setMatrixAt(0,dummy.matrix);L.frustumCulled=false;a.g.add(L);
      a.g.updateMatrixWorld(true);const w=new THREE.Vector3(v-a.s*7,15.6,z).applyMatrix4(a.g.matrixWorld);return w})});
  const mk=n=>{const b=new THREE.BufferGeometry();b.setAttribute('position',new THREE.BufferAttribute(new Float32Array(n*3),3));b.setAttribute('color',new THREE.BufferAttribute(new Float32Array(n*3),3));b.setDrawRange(0,0);
    const m=new THREE.ShaderMaterial({uniforms:Object.assign({uPx:{value:1}},AU),transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,vertexShader:'attribute vec3 color;varying vec3 vC,vW;uniform float uPx;void main(){vC=color;vW=position;vec4 m=viewMatrix*vec4(position,1.0);gl_Position=projectionMatrix*m;float d=-m.z;gl_PointSize=uPx*clamp(900.0/d,2.2,15.0);vC*=clamp(d/70.0,0.12,1.0)*clamp(5200.0/d,0.35,1.0);}',
      fragmentShader:GL_SKY+'varying vec3 vC,vW;void main(){float r=length(gl_PointCoord-0.5)*2.0;float a=exp(-r*r*7.0)+0.18*exp(-r*r*2.0)*step(r,1.0);gl_FragColor=vec4(vC*a*exp(-length(vW-cameraPosition)*0.00005),1.0);\n#include <tonemapping_fragment>\n#include <encodings_fragment>\n}'});
    const o=new THREE.Points(b,m);o.frustumCulled=false;o.visible=false;o.layers.set(1);o.renderOrder=4;scene.add(o);return o};
  LMP.pts=mk(2000);LMP.car=mk(CARN*4)}
const villageAt=z=>h01(z)<=.86;
function putPt(o,i,x,y,z,r,g,b){const p=o.geometry.attributes.position.array,c=o.geometry.attributes.color.array;p[i*3]=x;p[i*3+1]=y;p[i*3+2]=z;c[i*3]=r;c[i*3+1]=g;c[i*3+2]=b}
function updLamps(){
  const cz=camera.position.z,c0=Math.round((cz-1300)/2600),key=c0+(LMP.on?'n':'d');
  if(key!==LMP.key){LMP.key=key;let n=0,np=0;const vil=[];
    for(let d=-4;d<=4;d++){const vz=(c0+d)*2600+1300;if(!villageAt(vz))continue;if(Math.abs(d)<=2&&vil.length<5)vil.push(vz);
      for(let k=Math.ceil((vz-420)/36);k<=Math.floor((vz+420)/36);k++){const z=k*36,sd=(((k%2)+2)%2)*2-1,x=roadX(z)+sd*5.7,y=roadY(z)-.05;
        if(Math.abs(d)<=2&&n<160){const f=-sd*LMP.arm;dummy.rotation.set(0,f>0?0:Math.PI,0);dummy.scale.setScalar(1);dummy.position.set(x-f*LMP.px,y,z);dummy.updateMatrix();LMP.m.setMatrixAt(n++,dummy.matrix)}
        if(np<1300)putPt(LMP.pts,np++,roadX(z)+sd*3.4,y+8,z,.62,.40,.20)}}
    while(vil.length<5)vil.push(1e9);AU.uVil.value=vil;LMP.m.count=n;LMP.m.instanceMatrix.needsUpdate=true;
    AIRPORTS.forEach(a=>a.masts.forEach(w=>{putPt(LMP.pts,np++,w.x,w.y,w.z,1.1,.92,.68)}));
    AIRPORTS.forEach(a=>{a.lp.forEach(([w,c])=>putPt(LMP.pts,np++,w.x,w.y,w.z,...[[.85,.78,.62],[.08,.9,.28],[.95,.07,.04]][c]));a.p0=np;a.pp.forEach(w=>putPt(LMP.pts,np++,w.x,w.y,w.z,1,1,1))});
    const g=LMP.pts.geometry;g.setDrawRange(0,np);g.attributes.position.needsUpdate=g.attributes.color.needsUpdate=true}
  if(!LMP.on)return;
  const [a]=nearAp(camera.position.x,camera.position.z);for(let i=0;i<7;i++){const w=a.masts[i];AU.uMast.value[i].set(w.x,w.y,w.z,520)}
  LMP.pts.material.uniforms.uPx.value=LMP.car.material.uniforms.uPx.value=renderer.getPixelRatio();
  let k=0;const nr=cars.length;for(let i=0;i<nr;i++){const c=cars[i],s=roadD(c.z),l=Math.hypot(s,1),ux=-s/l*c.dir,uz=-1/l*c.dir,x=roadX(c.z)+(c.dir>0?1.8:-1.8),y=roadY(c.z)+.85;
    const q=CARK[c.k][1]-.06;for(const e of [-1,1]){putPt(LMP.car,k++,x+ux*q-uz*e*.62,y-.18,c.z+uz*q+ux*e*.62,.75,.72,.62);putPt(LMP.car,k++,x-ux*q-uz*e*.62,y-.05,c.z-uz*q+ux*e*.62,.30,.015,.01)}}
  LMP.car.geometry.setDrawRange(0,k);LMP.car.geometry.attributes.position.needsUpdate=LMP.car.geometry.attributes.color.needsUpdate=true;
  /* landing light, on with the gear down */
  if(jet.g.visible&&gearT>.6&&state!=='menu'){_t.set(0,-1.5,-5.6).applyMatrix4(jet.g.matrixWorld);AU.uLp.value.set(_t.x,_t.y,_t.z,1);AU.uLd.value.set(0,-.075,-1).normalize().transformDirection(jet.g.matrixWorld)}else AU.uLp.value.w=0;
}
function setNight(n){
  LMP.on=n;LMP.key='';LMP.pts.visible=LMP.car.visible=n;AU.uLp.value.w=0;NGT.em.forEach(([m,c])=>m.emissive.setRGB(n?c[0]:0,n?c[1]:0,n?c[2]:0));
  if(jet.navL){jet.navL.scale.setScalar(n?1.1:.42);jet.navR.scale.setScalar(n?1.1:.42)}
  const k=AU.uFx.value;NGT.spr.forEach(([m,c,add])=>m.color.copy(c).multiplyScalar(add?k*1.4:AU.uDayK.value));if(AP.lM)AP.lM.color.setScalar(n?.26:.9);
  if(!NGT.flat.length)ck.traverse(o=>{if(o.material)[].concat(o.material).forEach(m=>{if(m.isMeshBasicMaterial&&!m.map?.isRenderTargetTexture&&!NGT.flat.some(q=>q[0]===m))NGT.flat.push([m,m.color.clone(),0]);else if(m.isMeshStandardMaterial&&m.emissiveMap&&!NGT.flat.some(q=>q[0]===m))NGT.flat.push([m,null,m.emissiveIntensity])})});
  NGT.flat.forEach(([m,c,e])=>{if(c){if(!LIGHTS.some(l=>l&&l.m===m))m.color.copy(c).multiplyScalar(n?k*.75:1)}else m.emissiveIntensity=e*(n?.42:1)});ckNight(n);updLamps();
}

/* ---------- water ---------- */
/* ---------- waves ----------
   A square of open water made from a wind-wave spectrum (Phillips, as used for ocean simulations): slopes in red and green, height in blue. Used at five sizes at once; each size
   travels with the speed waves of that length really have, so long ones overtake short ones. */
function waterNormals(){
  const N=256,L=Math.log2(N),re=new Float32Array(N*N),im=new Float32Array(N*N),hr=new Float32Array(N*N),hi=new Float32Array(N*N);let s=9137;const rnd2=()=>(s=(s*16807)%2147483647)/2147483647,gs=()=>Math.sqrt(-2*Math.log(rnd2()+1e-9))*Math.cos(6.2831853*rnd2());
  const R=new Float32Array(N*N),I=new Float32Array(N*N);for(let j=0;j<N;j++)for(let i=0;i<N;i++){const kx=i<N/2?i:i-N,kz=j<N/2?j:j-N,k=Math.hypot(kx,kz);if(k<1.5||k>N*.36)continue;const c=kx/k,a=Math.sqrt(Math.exp(-Math.pow(3.6/k,2))/Math.pow(k,4)*(.22+.78*c*c)*(c<0?.35:1));R[j*N+i]=gs()*a;I[j*N+i]=gs()*a}
  /* waves must be real numbers: opposite directions belong together. Both slopes fit into one transform */
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){const o=j*N+i,q=((N-j)%N)*N+(N-i)%N,kx=i<N/2?i:i-N,kz=j<N/2?j:j-N,a=R[o]+R[q],b=I[o]-I[q];hr[o]=a;hi[o]=b;re[o]=-kx*b-kz*a;im[o]=kx*a-kz*b}
  const fft=(r,m,o,st)=>{for(let i=1,j=0;i<N;i++){let b=N>>1;for(;j&b;b>>=1)j^=b;j^=b;if(i<j){const a=o+i*st,c=o+j*st;let t=r[a];r[a]=r[c];r[c]=t;t=m[a];m[a]=m[c];m[c]=t}}for(let l=2;l<=N;l<<=1){const an=6.283185307/l,wr=Math.cos(an),wi=Math.sin(an);for(let i=0;i<N;i+=l){let cr=1,ci=0;for(let k=0;k<l/2;k++){const a=o+(i+k)*st,b=o+(i+k+l/2)*st,xr=r[b]*cr-m[b]*ci,xi=r[b]*ci+m[b]*cr;r[b]=r[a]-xr;m[b]=m[a]-xi;r[a]+=xr;m[a]+=xi;const t=cr*wr-ci*wi;ci=cr*wi+ci*wr;cr=t}}}};
  for(const [a,b] of [[re,im],[hr,hi]]){for(let j=0;j<N;j++)fft(a,b,j*N,1);for(let i=0;i<N;i++)fft(a,b,i,N)}
  let v=0,h=0;for(let i=0;i<N*N;i++){v+=re[i]*re[i]+im[i]*im[i];h+=hr[i]*hr[i]}v=Math.sqrt(v/N/N/2);h=Math.sqrt(h/N/N);const d=new Uint8Array(N*N*4),q=x=>clamp(Math.round(127.5+127.5*x),0,255);
  for(let i=0;i<N*N;i++){d[i*4]=q(re[i]/v*.25);d[i*4+1]=q(im[i]/v*.25);d[i*4+2]=q(hr[i]/h*.30);d[i*4+3]=255}
  const t=new THREE.DataTexture(d,N,N,THREE.RGBAFormat);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=8;t.needsUpdate=true;return t}
const GL_WATER=`
uniform mat4 textureMatrix;
#define WV(u) (texture2D(normalSampler,u).xyz*2.0-1.0)
/* rings where raindrops land */
vec2 rings(vec2 p,float t){vec2 o=vec2(0.0);for(int k=0;k<2;k++){float s=k==0?1.35:2.1;vec2 q=p*s+float(k)*7.3,c=floor(q),f=q-c;float r1=h2(c+float(k)*31.0),ti=t*1.5+r1*9.0,n=floor(ti),a=ti-n;vec2 e=vec2(h2(c+n*1.7),h2(c.yx+n*2.3))*0.6+0.2,d=f-e;float l=length(d),w=l-a*0.42;o+=d/max(l,1e-3)*sin(w*58.0)*exp(-w*w*420.0)*(1.0-a)*(1.0-a);}return o;}
void main(){
  vec3 P=worldPosition.xyz,ve=eye-P;float wd=length(ve);vec3 E=ve/wd;vec2 wp=P.xz;float t=time*1.6667,st=uStorm;
  /* wind comes in patches: dark ruffled water beside smooth mirrors */
  float gp=n2(wp*0.0031+t*0.0036)*0.62+n2(wp*0.0125-t*0.0066)*0.38,gust=mix(0.13+0.95*smoothstep(0.36,0.70,gp),2.5,st);
  /* five sizes of waves: metres per tile, slope, speed = sqrt(g*length/2pi). What is too small to see at this distance becomes roughness */
  vec2 ws=vec2(0.0);float vr=0.00003,hgt=0.0,fp=wd*0.0011/max(E.y,0.05);
  mat2 r1=mat2(0.921,0.390,-0.390,0.921),r2=mat2(0.874,-0.485,0.485,0.874),r3=mat2(0.985,0.174,-0.174,0.985);
  #define WL(T,A,R,O) {float am=A*gust,f=1.0-smoothstep(0.10,0.55,fp/(T*0.25)),v0=1.249*sqrt(T*0.25);if(f>0.01){vec3 w=WV((R*wp-vec2(v0*t,O*T))/T);ws+=(w.xy*R)*am*f;hgt+=w.z*T*A*f;}vr+=am*am*0.0625*(1.0-f*f);}
  WL(236.0,(0.03+0.30*st),r1,0.13) WL(67.0,(0.07+0.22*st),r2,0.41) WL(71.0,(0.06+0.20*st),r3,0.77) WL(18.3,0.26,r1,0.29) WL(16.1,0.22,r2,0.63) WL(4.7,0.34,r3,0.17) WL(3.9,0.28,r2,0.51) WL(1.13,0.30,r1,0.37)
  if(st>0.02&&wd<190.0)ws+=rings(wp,t)*0.34*st*smoothstep(190.0,30.0,wd);
  float sg=sqrt(vr);
  /* the mirror image, ray by ray: each ray leaves a differently tilted bit of the surface */
  vec3 rf=vec3(0.0);float F=0.0,j=fract(52.9829189*fract(dot(gl_FragCoord.xy+uFr*5.588238,vec2(0.06711056,0.00583715))));
  float nr=st>0.5?3.0:5.0;for(int i=0;i<5;i++){if(float(i)>=nr)break;float a=(float(i)+j)*2.3999632+j*6.2831853,r=sqrt(-2.0*log(1.0-(float(i)+0.35+0.3*j)/(nr+0.15)));vec2 s=ws+vec2(cos(a),sin(a))*r*sg;vec3 n=normalize(vec3(-s.x,1.0,-s.y));float c=dot(E,n);if(c<0.02){n=normalize(n+E*(0.04-c));c=0.03;}
    float fr=0.02+0.98*pow(1.0-c,5.0);vec3 R=reflect(-E,n);R.y=max(abs(R.y),0.004);vec4 q=textureMatrix*vec4(P+R*2200.0,1.0);vec2 uv=clamp(q.xy/max(q.w,1e-3),vec2(0.002),vec2(0.998));vec3 m=q.w>0.0?min(texture2D(mirrorSampler,uv).rgb,vec3(30.0)):skyCol(R,0.0);F+=fr;rf+=m*fr;}
  F/=nr;rf/=nr;
  /* the sun on thousands of small slopes */
  vec3 Hv=normalize(uSunDir+E);vec2 hs=-Hv.xz/max(Hv.y,0.05)-ws;float s2=max(vr*1.15,0.00035),D=exp(-dot(hs,hs)/(2.0*s2))/(6.2831853*s2);
  float sh=uSunDir.y>0.02?(uRT>0.5&&uRefl<0.5?sunRT(P+vec3(0.0,1.5,0.0)):1.0)*cloudShadow(P):0.0;
  vec3 sp=uSunCol*min(D*(0.02+0.98*pow(1.0-max(dot(E,Hv),0.0),5.0))/(4.0*max(E.y,0.06)*pow(max(Hv.y,0.3),4.0)),46.0)*sh*(1.0-0.9*st);
  /* light that goes in and comes back: turquoise over the shallows, deep teal further out, greener where a wave is thin */
  float dep=max(0.0,-hAt(wp)),thick=1.0-exp(-dep*0.21);vec3 sky0=skyCol(vec3(0.0,1.0,0.0),0.0),wLit=uSunCol*max(uSunDir.y,0.0)*sh+sky0*1.3;
  vec3 body=mix(vec3(0.085,0.20,0.165),mix(vec3(0.008,0.052,0.060),vec3(0.020,0.055,0.062),st),thick)*(1.0+0.35*clamp(dot(ws,-E.xz)*2.0,-0.6,1.2));
  vec3 col=body*wLit*(1.0-F)+rf+sp;
  /* foam: crests that break in a storm, and a thin line where the lake meets the land */
  float cap=0.0;if(st>0.02){vec2 wq=mat2(0.894,-0.447,0.447,0.894)*wp;float hn=clamp(hgt/62.0,-1.0,1.0),wc=n2(vec2(wq.x*0.13+t*0.42,wq.y*0.30))*0.58+n2(vec2(wq.x*0.41+t*0.9,wq.y*0.83+9.0))*0.42,br=n2(wp*vec2(2.1,1.6)+t*0.5)*0.55+n2(wp*5.3)*0.45;
    /* small breaking crests, and thin lines of foam that the wind combs out */
    cap=st*(smoothstep(0.725,0.80,wc+hn*0.075)*smoothstep(0.30,0.62,br)*0.85+smoothstep(0.80,0.90,n2(vec2(wq.x*0.021+t*0.05,wq.y*0.95)))*smoothstep(0.45,0.75,n2(wq*0.06+3.0))*smoothstep(0.35,0.65,br)*0.26)*smoothstep(3200.0,500.0,wd);}
  float lap=smoothstep(0.55+0.35*sin(t*0.7+n2(wp*0.08)*9.0),0.0,dep)*smoothstep(0.35,0.75,n2(wp*0.9+t*0.15)*0.6+n2(wp*3.1-t*0.1)*0.4)*smoothstep(900.0,150.0,wd);
  float fo=clamp(cap+lap*0.55,0.0,0.92);col=mix(col,vec3(0.80,0.84,0.86)*(uSunCol*max(uSunDir.y,0.0)*sh*0.80+sky0*0.95),fo);
  gl_FragColor=vec4(applyAtmo(col,P),max(max(1.0-exp(-dep*0.75),F),fo));
  #include <tonemapping_fragment>
  #include <encodings_fragment>
}`;

const wTex=waterNormals();
let water=null,simpleWater=false;
/* is there any water in the picture? Looks along eleven lines of sight across the ground */
const WSEE={on:true,d:0,look(){let n=1e9;const c=camera.position,e=camera.matrixWorld.elements,yaw=Math.atan2(-e[8],e[10]),hf=Math.atan(Math.tan(camera.fov*Math.PI/360)*camera.aspect)+.12;for(let i=0;i<11;i++){const a=yaw+hf*(i/5-1),s=Math.sin(a),k=-Math.cos(a);for(const d of [20,70,150,270,420,620,900,1300,1900,2800,4200,6500]){if(d>=n)break;if(H(c.x+s*d,c.z+k*d)<.5){n=d;break}}}this.d=n;return n<1e8}};
function buildWater(){
  if(water){scene.remove(water);water.geometry.dispose()}
  const geo=new THREE.PlaneGeometry(44000,44000);
  if(S.q!=='fast'&&THREE.Water){
    water=new THREE.Water(geo,{textureWidth:S.q==='ultra'?960:832,textureHeight:S.q==='ultra'?560:480,waterNormals:wTex,sunDirection:sunDir.clone(),sunColor:0xffffff,waterColor:lin('#123f47'),distortionScale:3,fog:false});
    AU.uRM.value.set(S.q==='ultra'?960:832,S.q==='ultra'?560:480);water.material.uniforms.size.value=1.6;
    Object.assign(water.material.uniforms,AU);
    water.material.uniforms.mirrorSampler.value.type=THREE.HalfFloatType;
    /* everything of three.js' own water except the picture itself: the mirror and its projection stay, the surface is ours */
    water.material.fragmentShader='#define SC_CLD\nuniform sampler2D mirrorSampler,normalSampler;uniform float time;uniform vec3 eye;varying vec4 mirrorCoord,worldPosition;\n#include <common>\n'+GL_SKY+GL_WATER;
    water.material.transparent=true;
    {const ob=water.onBeforeRender;let fr=0;water.onBeforeRender=function(a,b,c,d,e,f){
      const y=camera.position.y;if(fr++%8===0)WSEE.on=WSEE.look();if(!WSEE.on||y>1800&&fr%4||(y>900||WSEE.d>1200)&&fr%2)return;
      const hq=AU.uHQ.value,rt=AU.uRT.value;mirrorClouds();AU.uMC.value=AU.uVol.value&&MCL.a?1:0;AU.uRefl.value=1;AU.uHQ.value=0;FR.low(true);ob.call(this,a,b,c,d,e,f);FR.low(false);AU.uRefl.value=0;AU.uMC.value=0;AU.uHQ.value=hq;AU.uRT.value=rt}}
    simpleWater=false;
  }else{
    const m=patch(new THREE.MeshStandardMaterial({color:lin('#0a2229'),roughness:.10,metalness:0,transparent:true,opacity:.86,envMapIntensity:1.1}),false),pc=m.onBeforeCompile;m.customProgramCacheKey=()=>'sc-water0';
    m.onBeforeCompile=sh=>{pc(sh);sh.uniforms.tWv={value:wTex};sh.fragmentShader='uniform sampler2D tWv;\n'+sh.fragmentShader.replace('#include <normal_fragment_maps>',`{float wd=length(cameraPosition-vW),t=uTime,g=0.35+0.9*n2(vW.xz*0.0042+t*0.004)+1.6*uStorm;mat2 R=mat2(0.874,-0.485,0.485,0.874);vec2 s=(texture2D(tWv,(vW.xz+vec2(t*5.1,0.0))/67.0).xy*2.0-1.0)*(0.05+0.2*uStorm)+(texture2D(tWv,(R*vW.xz+vec2(t*2.7,t))/18.3).xy*2.0-1.0)*0.16*smoothstep(1500.0,150.0,wd)+(texture2D(tWv,(vW.zx+vec2(t*1.3,0.0))/4.9).xy*2.0-1.0)*0.16*smoothstep(300.0,20.0,wd);
      normal=normalize((viewMatrix*vec4(-s.x*g,1.0,-s.y*g,0.0)).xyz);}`)};
    water=new THREE.Mesh(geo,m);
    simpleWater=true;
  }
  water.rotation.x=-Math.PI/2;water.receiveShadow=true;scene.add(water);
  if(!underside){underside=new THREE.Mesh(new THREE.PlaneGeometry(44000,44000),patch(new THREE.MeshBasicMaterial({color:0xffffff,side:THREE.BackSide}),false));underside.rotation.x=-Math.PI/2;underside.visible=false;scene.add(underside)}
}
let underside=null;

/* ---------- glow sprites ---------- */
const glowTex=(()=>{const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d'),g=x.createRadialGradient(64,64,0,64,64,64);
  g.addColorStop(0,'rgba(255,255,255,1)');g.addColorStop(.07,'rgba(255,255,255,.95)');g.addColorStop(.15,'rgba(255,255,255,.36)');g.addColorStop(.30,'rgba(255,255,255,.11)');g.addColorStop(.6,'rgba(255,255,255,.025)');g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.fillRect(0,0,128,128);return new THREE.CanvasTexture(c)})();
const sprite=(col,size,add=true)=>{const s=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex,color:col,blending:add?THREE.AdditiveBlending:THREE.NormalBlending,depthWrite:false,transparent:true}));s.scale.setScalar(size);NGT.spr.push([s.material,s.material.color.clone(),add]);return s};

/* ---------- the jet: F/A-18E/F by andertan (CC BY 4.0), prepared in Blender by tools/blender/build_f18.py ---------- */
function loadParts(A){
  const raw=atob(A.bin),B=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)B[i]=raw.charCodeAt(i);
  const out={};
  for(const k in A.parts){
    const p=A.parts[k],n=p.n,g=new THREE.BufferGeometry();let at=p.at;
    const take=(T,c)=>{const a=new T(B.buffer.slice(at,at+c*T.BYTES_PER_ELEMENT));at+=c*T.BYTES_PER_ELEMENT;return a},flt=(a,s)=>{const f=new Float32Array(a.length);for(let i=0;i<a.length;i++)f[i]=a[i]*s;return f};
    g.setAttribute('position',new THREE.BufferAttribute(flt(take(Int16Array,n*3),A.q/32767),3));
    g.setAttribute('uv',new THREE.BufferAttribute(take(Uint16Array,n*2),2,true));
    g.setAttribute('uv2',new THREE.BufferAttribute(take(Uint16Array,n*2),2,true));
    g.setIndex(new THREE.BufferAttribute(p.w?take(Uint32Array,p.i):take(Uint16Array,p.i),1));
    g.setAttribute('normal',new THREE.BufferAttribute(flt(take(Int8Array,n*3),1/127),3));
    out[k]={g,o:new THREE.Vector3(...p.o)};
  }
  A.bin=null;return out;
}
const JETA=window.SCA.f18,JETP=loadParts(JETA);
const jetTx=(u,srgb)=>{const t=new THREE.TextureLoader().load(u);t.flipY=false;t.anisotropy=renderer.capabilities.getMaxAnisotropy();if(srgb)t.encoding=THREE.sRGBEncoding;return t};
const JETT={col:jetTx(JETA.col,true),orm:jetTx(JETA.orm),ao:jetTx(JETA.ao)};
const flameMat0={transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,
  vertexShader:'varying float vT;varying vec3 vN,vV;void main(){vT=position.z;vec4 m=modelViewMatrix*vec4(position,1.0);vV=-m.xyz;vN=normalMatrix*normal;gl_Position=projectionMatrix*m;}',
  fragmentShader:`uniform float uI,uT,uFx;varying float vT;varying vec3 vN,vV;
  void main(){float f=abs(dot(normalize(vN+1e-5),normalize(vV)));float k=pow(max(1.0-vT,0.0),1.7)*smoothstep(0.0,0.75,f);
    vec3 c=mix(vec3(0.62,0.78,1.0)*2.6,vec3(1.0,0.42,0.12)*1.5,smoothstep(0.0,0.5,vT));
    float d=0.62+0.38*pow(0.5+0.5*cos(vT*44.0),3.0)*(1.0-vT)+0.1*sin(vT*90.0-uT*60.0);gl_FragColor=vec4(c*k*d*uI*uFx,1.0);}`};
/* people: the pilot (in the player's jet, his wingman's and the cockpit), the ground crew and a sentry. Made with MPFB (MakeHuman, CC0) in tools/blender/build_humans.py; suit and helmets by SoftNote and waelXcm (CC BY 4.0) */
const PPL=(()=>{const D=window.SCA.people,raw=atob(D.bin),B=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)B[i]=raw.charCodeAt(i);D.bin=null;
  const tx=(u,s)=>{const t=new THREE.TextureLoader().load(u);if(s)t.encoding=THREE.sRGBEncoding;t.anisotropy=8;return t},T={pc:tx(D.tex.pc,1),pn:tx(D.tex.pn),pr:tx(D.tex.pr),hc:tx(D.tex.hc,1),hn:tx(D.tex.hn),ha:tx(D.tex.ha,1)},GE={};
  /* kinds of surface: 0 cloth, 1 visor, 2 hair, 3 skin, 4 eyes; each is a group of triangles with a material of its own */
  const geo=k=>{if(GE[k])return GE[k];const m=D.mesh[k],g=new THREE.BufferGeometry(),ps=o=>{const q=new Int16Array(B.buffer,o,m.nv*3),p=new Float32Array(m.nv*3);for(let i=0;i<p.length;i++)p[i]=m.lo[i%3]+(q[i]+32767)*m.s[i%3];return new THREE.BufferAttribute(p,3)},ns=o=>{const q=new Int8Array(B.buffer,o,m.nv*4),p=new Float32Array(m.nv*3);for(let i=0;i<m.nv;i++)for(let j=0;j<3;j++)p[i*3+j]=q[i*4+j]/127;return new THREE.BufferAttribute(p,3)};
    g.setAttribute('position',ps(m.p));g.setAttribute('normal',ns(m.n));g.setAttribute('uv',new THREE.BufferAttribute(new Uint16Array(B.buffer,m.u,m.nv*2),2,true));if(m.p2!==undefined){g.morphAttributes.position=[ps(m.p2)];g.morphAttributes.normal=[ns(m.n2)]}
    const kd=new Int8Array(B.buffer,m.n,m.nv*4),ix=m.big?new Uint32Array(B.buffer,m.i,m.ni):new Uint16Array(B.buffer,m.i,m.ni),L=[[],[],[],[],[]];for(let i=0;i<ix.length;i+=3)L[Math.round(kd[ix[i]*4+3]/30)].push(ix[i],ix[i+1],ix[i+2]);const all=[];L.forEach((l,k)=>{if(!l.length)return;g.addGroup(all.length,l.length,k);for(const v of l)all.push(v)});g.setIndex(all);return GE[k]=g};
  const std=o=>new THREE.MeshStandardMaterial(Object.assign({metalness:0},o)),clear=lin('#0a0c0e');
  /* the visor is smoked glass: you can see the eyes behind it when the light is right */
  const visor=o=>std(Object.assign({color:clear,roughness:.05,metalness:.35,envMapIntensity:2.4},o)),glassy={transparent:true,opacity:.58,depthWrite:false};
  const people=(mt,p)=>{const H=o=>p(std(Object.assign({map:T.hc,envMapIntensity:.7},mt,o)));return [H({normalMap:T.hn,roughness:.86}),p(visor(mt)),p(std(Object.assign({map:T.ha,alphaTest:.38,roughness:.75,side:THREE.DoubleSide,envMapIntensity:.5},mt))),H({roughness:.50,envMapIntensity:.55}),H({roughness:.10,envMapIntensity:1.3})]};
  const P0=m=>patch(m,false),cm=[people({},P0),people({morphTargets:true,morphNormals:true},P0)],suit=o=>std(Object.assign({map:T.pc,normalMap:T.pn,roughnessMap:T.pr,roughness:1,envMapIntensity:.8},o)),om=[P0(suit()),P0(visor(glassy))],hd=[];
  const sit=(M,F)=>{const g=new THREE.Group(),h=new THREE.Group(),b=new THREE.Mesh(geo('body'),M),q=new THREE.Mesh(geo('head'),M),f=new THREE.Mesh(geo('face'),F);h.position.set(...D.neck);q.position.set(-D.neck[0],-D.neck[1],-D.neck[2]);f.position.set(q.position.x,q.position.y+FACE[1],q.position.z+FACE[2]);f.scale.setScalar(FACE[3]);h.add(q,f);g.add(b,h);[b,q,f].forEach(o=>{o.castShadow=o.receiveShadow=true});q.renderOrder=1;h.name='pilotHead';hd.push(h);return g};
  const FACE=[0,.930,-3.918,.93];
  return {T,hd,ck:null,sit:()=>sit(om,cm[0]),ckSit(){const L=.62,m=[ckMat({map:T.pc,normalMap:T.pn,roughnessMap:T.pr,roughness:1,metalness:0},L),ckMat(Object.assign({color:clear,roughness:.05,metalness:.35,envMapIntensity:2.2},glassy),1)],H=o=>ckMat(Object.assign({map:T.hc,metalness:0},o),.5),f=[H({roughness:.86}),m[1],ckMat({map:T.ha,alphaTest:.38,roughness:.75,side:THREE.DoubleSide},.5),H({roughness:.48,envMapIntensity:.8}),H({roughness:.08,envMapIntensity:2})];this.ck=sit(m,f);this.ck.visible=false;return this.ck},
    person(k){const g=new THREE.Group(),two=D.mesh[k].p2!==undefined,m=new THREE.Mesh(geo(k),cm[two?1:0]);if(two)m.morphTargetInfluences=[0];m.castShadow=m.receiveShadow=true;m.frustumCulled=false;g.add(m);return g}}})();
function buildJet(o){
  const own=!!(o&&o.tint);o=Object.assign({tint:'#c3c7cc'},o||{});
  const g=new THREE.Group();g.rotation.order='YXZ';
  const paint=new THREE.MeshPhysicalMaterial({color:lin(o.tint),map:JETT.col,roughnessMap:JETT.orm,metalnessMap:JETT.orm,roughness:1,metalness:1,bumpMap:JETT.orm,bumpScale:.03,aoMap:JETT.ao,aoMapIntensity:1,
    clearcoat:.22,clearcoatRoughness:.38,envMapIntensity:1,side:THREE.DoubleSide});if(own)paint.userData.wear=1;
  const glass=new THREE.MeshPhysicalMaterial({color:lin('#2b3034'),metalness:0,roughness:.03,clearcoat:1,clearcoatRoughness:.02,transparent:true,opacity:.3,envMapIntensity:2.2,depthWrite:false});
  const mesh=(k,par,m)=>{const e=new THREE.Mesh(JETP[k].g,m||paint);e.castShadow=e.receiveShadow=true;e.position.copy(JETP[k].o);par.add(e);return e};
  /* parts are separate groups so the aircraft can break up */
  const parts={};['body','wingL','wingR','tail'].forEach(k=>{const p=parts[k]=new THREE.Group();p.name=k;g.add(p);mesh(k,p)});
  const pit=new THREE.Group();parts.body.add(pit);mesh('cockpit',pit);pit.add(PPL.sit());const cn=mesh('glass',pit,glass);cn.castShadow=false;cn.renderOrder=2;
  /* right side first, as the flight code expects */
  const ail=['R','L'].map(s=>{const k='ail'+s,a=JETA.hinge*(s==='R'?-1:1),pv=new THREE.Group(),h=new THREE.Group();pv.position.copy(JETP[k].o);pv.rotation.y=a;parts['wing'+s].add(pv);pv.add(h);
    const m=mesh(k,h);m.position.set(0,0,0);m.rotation.y=-a;return h});
  const stab=['R','L'].map(s=>{const m=mesh('stab'+s,parts.tail);return m});
  const mis=['misWingL','misWingR','misTipL','misTipR'].map(k=>mesh(k,parts['wing'+k.slice(-1)]));
  /* two engines */
  const EX=.45,EY=-.25,EZ=7.5,flameMat=new THREE.ShaderMaterial(Object.assign({uniforms:{uI:{value:0},uT:{value:0},uFx:AU.uFx}},flameMat0));
  const fg=new THREE.CylinderGeometry(.06,.31,1,28,8,true);fg.rotateX(Math.PI/2);fg.translate(0,0,.5);
  const flame=new THREE.Group();flame.position.set(0,EY,EZ);g.add(flame);
  const discM=new THREE.MeshBasicMaterial({color:new THREE.Color(1,.45,.15)}),disc=new THREE.Group();disc.material=discM;g.add(disc);
  const glow=sprite(new THREE.Color(1,.5,.2),5);glow.position.set(0,EY,EZ+.7);glow.material.opacity=0;g.add(glow);
  [-EX,EX].forEach(x=>{const f=new THREE.Mesh(fg,flameMat);f.position.x=x;f.frustumCulled=false;flame.add(f);
    const d=new THREE.Mesh(new THREE.CircleGeometry(.29,28),discM);d.position.set(x,EY,EZ-1);disc.add(d)});
  const navL=sprite(new THREE.Color(1,.15,.1),.5);navL.position.set(-6.2,-.18,2.6);g.add(navL);
  const navR=sprite(new THREE.Color(.1,1,.3),.5);navR.position.set(6.2,-.18,2.6);g.add(navR);
  const strobe=sprite(new THREE.Color(1,1,1),1.7);strobe.position.set(-1.82,2.42,5.9);g.add(strobe);
  return {g,pit,flame,flameMat,disc,glow,strobe,navL,navR,ail,stab,mis,tipL:new THREE.Vector3(-6.25,-.22,3.6),tipR:new THREE.Vector3(6.25,-.22,3.6)};
}
/* enemy: Su-57 by andertan (CC BY 4.0), prepared by tools/blender/build_su57.py */
/* a jet at work: seams, rivets, panels replaced at different times, soot drawn back by the wind. Close up it is all there; from flying distance only a hint is left */
const GL_WEAR=`float wrG;
float seam(vec2 g,float wd){vec2 f=0.5-abs(fract(g)-0.5),w=max(fwidth(g),1e-5),l=(1.0-smoothstep(vec2(wd),wd+1.4*w,f))*clamp(wd*2.2/w,0.0,1.0);return max(l.x,l.y);}
vec3 wearCol(){vec3 q=vOp;float ds=distance(vW,cameraPosition),cl=1.0-smoothstep(9.0,26.0,ds),nr=1.0-smoothstep(4.0,12.0,ds),ax=abs(q.x);vec2 s=vec2(q.x+q.y*0.55,q.z+q.y*0.12);
  float s1=n2(vec2(s.x*9.0,s.y*0.40)),s2=n2(vec2(s.x*31.0,s.y*0.9+4.0)),s3=n2(s*1.7);wrG=smoothstep(0.50,0.92,s1*0.42+s2*0.34+s3*0.24+0.08*smoothstep(1.0,6.0,q.z)*(1.0-smoothstep(1.4,2.4,ax)))*mix(0.10,1.0,cl);
  vec2 g=s*vec2(0.86,0.62)+vec2(0.0,0.37*step(1.5,ax)),g2=s*vec2(2.3,1.45)+0.31;float pr=h2(floor(g)+17.0),ln=seam(g,0.0045)*0.55+seam(g2,0.005)*0.30*step(0.55,h2(floor(g2)+9.0));
  vec3 c=pr>0.74?vec3(0.93,0.945,0.965):pr<0.16?vec3(1.05,1.045,1.03):vec3(1.0);c=mix(vec3(1.0),c,mix(0.35,1.0,cl));
  if(nr>0.0){vec2 e=0.5-abs(fract(g)-0.5),r=fract(s*19.0)-0.5;float by=smoothstep(0.045,0.036,min(e.x,e.y))*smoothstep(0.016,0.022,min(e.x,e.y));ln+=by*smoothstep(0.20,0.13,length(r))*0.30*nr;c*=1.0+(n2(s*85.0)-0.5)*0.055*nr+(n2(s*23.0)-0.5)*0.05*nr;}
  return c*mix(vec3(1.01),vec3(0.70,0.68,0.64),wrG*0.36)*(1.0-min(ln,0.75)*mix(0.45,1.0,cl));}
`;
function buildSu57(){
  const A=window.SCA.su57,G=loadParts(A),g=new THREE.Group();g.rotation.order='YXZ';const orm=jetTx(A.orm);
  const paint=new THREE.MeshPhysicalMaterial({color:lin('#d3d6da'),map:jetTx(A.col,true),roughnessMap:orm,metalnessMap:orm,roughness:1,metalness:1,bumpMap:orm,bumpScale:.03,aoMap:jetTx(A.ao),clearcoat:.18,clearcoatRoughness:.4,side:THREE.DoubleSide});
  /* the same seams and rivets as the player's jet */
  paint.userData.wear=1;for(const k in G)G[k].g.setAttribute('op',G[k].g.attributes.position);
  const glass=new THREE.MeshPhysicalMaterial({color:lin('#3a3222'),metalness:0,roughness:.04,clearcoat:1,transparent:true,opacity:.42,envMapIntensity:2.6,depthWrite:false,side:THREE.DoubleSide});
  ['body','wingL','wingR','tail'].forEach(k=>{const p=new THREE.Group();p.name=k;g.add(p);const m=new THREE.Mesh(G[k].g,paint);m.castShadow=m.receiveShadow=true;p.add(m);if(k==='body')p.add(new THREE.Mesh(G.glass.g,glass))});
  const fm=new THREE.ShaderMaterial(Object.assign({uniforms:{uI:{value:.75},uT:{value:0},uFx:AU.uFx}},flameMat0)),fg=new THREE.CylinderGeometry(.06,.33,1,20,6,true);fg.rotateX(Math.PI/2);fg.translate(0,0,.5);
  const dm=new THREE.MeshBasicMaterial({color:new THREE.Color(3,1.3,.45)});
  [-1.26,1.26].forEach(x=>{const f=new THREE.Mesh(fg,fm);f.position.set(x,.02,6.5);f.scale.set(1,1,3.4);g.add(f);const d=new THREE.Mesh(new THREE.CircleGeometry(.31,20),dm);d.position.set(x,.02,6.3);g.add(d)});
  return {g};
}
const jet=buildJet();scene.add(jet.g);
const PAINTS=[{id:'fleet',name:'Fleet grey',n:0,a:'#989da2',b:'#989da2',k:0},{id:'night',name:'Night black',n:3,a:'#43474d',b:'#32353a',k:1},{id:'splinter',name:'Blue splinter',n:6,a:'#93a7b8',b:'#46617a',k:2},{id:'desert',name:'Desert',n:10,a:'#d3b88c',b:'#94724c',k:1},{id:'alpine',name:'Alpine',n:14,a:'#e6eaeb',b:'#66766b',k:2},{id:'kite',name:'Red Kite',n:18,a:'#5a5d63',b:'#b32a1e',k:3}];
const PNT={uPa:{value:new THREE.Color(1,1,1)},uPb:{value:new THREE.Color(1,1,1)},uPk:{value:0}};let jetPaint=null;
for(const k in JETP){const g=JETP[k].g,o=JETP[k].o,q=g.attributes.position;if(g.attributes.op)continue;const a=new Float32Array(q.count*3);for(let i=0;i<q.count;i++){a[i*3]=q.getX(i)+o.x;a[i*3+1]=q.getY(i)+o.y;a[i*3+2]=q.getZ(i)+o.z}g.setAttribute('op',new THREE.BufferAttribute(a,3))}
jet.g.traverse(o=>{if(!jetPaint&&o.isMesh&&o.material.isMeshPhysicalMaterial&&!o.material.transparent)jetPaint=o.material});
const GL_PAINT=`varying vec3 vOp;uniform vec3 uPa,uPb;uniform float uPk;
vec3 paintCol(){float m=0.0;
  if(uPk>2.5)m=max(smoothstep(3.95,4.0,vOp.z+vOp.y*0.35),smoothstep(4.72,4.76,abs(vOp.x)));
  else if(uPk>1.5){vec2 g=mat2(0.83,0.55,-0.55,0.83)*(vOp.xz+vec2(vOp.y*0.9,0.0))/vec2(2.3,1.5),i=floor(g),f=fract(g);float bd=9.0,id=0.0;
    for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 o=vec2(float(x),float(y)),h=fract(sin(vec2(dot(i+o,vec2(127.1,311.7)),dot(i+o,vec2(269.5,183.3))))*43758.5),r=o+h-f;float d=abs(r.x)*0.9+abs(r.y);if(d<bd){bd=d;id=h.x;}}m=step(0.52,id);}
  else if(uPk>0.5)m=smoothstep(0.485,0.515,n2(vOp.xz*0.42+vOp.y*0.3+4.0)*0.62+n2(vOp.xz*1.1+9.0)*0.38);
  return mix(uPa,uPb,m);}
${GL_WEAR}`;
function paintShader(mat){const f0=mat.onBeforeCompile,k0=mat.customProgramCacheKey;mat.color.setRGB(1,1,1);mat.customProgramCacheKey=()=>k0()+'-paint';
  mat.onBeforeCompile=sh=>{f0(sh);Object.assign(sh.uniforms,PNT);sh.vertexShader='attribute vec3 op;varying vec3 vOp;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvOp=op;');sh.fragmentShader=sh.fragmentShader.replace('void main() {',GL_PAINT+'void main() {').replace('#include <map_fragment>','#include <map_fragment>\ndiffuseColor.rgb*=paintCol()*wearCol();').replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor*(0.90+0.55*wrG),0.05,1.0);')};mat.needsUpdate=true}
/* wings are earned with bonus goals; each paint needs a number of them */
const wings=()=>{let n=0;const p=S.prog||{};for(const k in p)for(let b=p[k].b||0;b;b>>=1)n+=b&1;return n};
function applyPaint(){const p=PAINTS.find(q=>q.id===S.paint&&(wings()>=q.n||S.all))||PAINTS[0];PNT.uPa.value.copy(lin(p.a));PNT.uPb.value.copy(lin(p.b));PNT.uPk.value=p.k}
/* landing gear: nose leg with twin wheels, two main legs; retracts in about 3.4 s */
const GEAR={legs:[],H:2.6,belly:1.1};
{
  jet.g.updateMatrixWorld(true);const body=jet.g.getObjectByName('body')||jet.g,bb=new THREE.Box3().setFromObject(body);
  const y0=bb.min.y+.2,zN=-4.6,zM=1.35;
  /* gloss white legs, bright pistons, black hoses, tyres with grooves: in the films the camera stands right beside them */
  const M=(c,o)=>patch(new THREE.MeshStandardMaterial(Object.assign({color:lin(c)},o)),false);
  const rimT=(()=>{const c=document.createElement('canvas');c.width=c.height=256;const x=c.getContext('2d'),ci=(X,Y,R,f)=>{x.fillStyle=f;x.beginPath();x.arc(X,Y,R,0,6.3);x.fill()};ci(128,128,128,'#8d9194');ci(128,128,118,'#d9dad6');ci(128,128,100,'#a9acae');ci(128,128,92,'#cfd1cf');
    for(let i=0;i<9;i++){const a=i*.698;ci(128+Math.cos(a)*66,128+Math.sin(a)*66,15,'#8b8f92');ci(128+Math.cos(a)*66,128+Math.sin(a)*66,12.5,'#17191b')}for(let i=0;i<14;i++){const a=i*.449;ci(128+Math.cos(a)*108,128+Math.sin(a)*108,3.6,'#6f7376')}ci(128,128,36,'#8d9194');ci(128,128,32,'#c6c8c7');for(let i=0;i<6;i++){const a=i*1.047;ci(128+Math.cos(a)*22,128+Math.sin(a)*22,4,'#5d6164')}ci(128,128,11,'#4c5053');
    x.globalAlpha=.16;for(let i=0;i<90;i++)ci(Math.random()*256,Math.random()*256,2+Math.random()*16,'#3a342c');const t=new THREE.CanvasTexture(c);t.encoding=THREE.sRGBEncoding;t.anisotropy=8;return t})();
  const tyM=M('#17171a',{roughness:.90}),rimM=M('#ffffff',{map:rimT,metalness:.25,roughness:.45}),whM=M('#b4b8b7',{metalness:.08,roughness:.42}),chM=M('#d6dade',{metalness:1,roughness:.16}),hoM=M('#1a1b1e',{roughness:.6}),stM=M('#8f9498',{metalness:.7,roughness:.38}),dM=M('#767c83',{metalness:.12,roughness:.46,side:THREE.DoubleSide}),lgM=M('#f4f1e4',{roughness:.12,metalness:.1});
  const V3=(a)=>new THREE.Vector3(...a),join=L=>{let n=0;const G=L.map(g=>{const q=g.index?g.toNonIndexed():g;n+=q.attributes.position.count;return q}),o=new THREE.BufferGeometry();for(const [k,s] of [['position',3],['normal',3],['uv',2]]){const a=new Float32Array(n*s);let at=0;for(const g of G){a.set(g.attributes[k].array,at);at+=g.attributes[k].array.length}o.setAttribute(k,new THREE.BufferAttribute(a,s))}return o};
  /* a rod between two points; a hose through several; a block; a cross pin */
  const UP=new THREE.Vector3(0,1,0),rod=(a,b,r,r2,s)=>{const A=V3(a),B=V3(b),d=B.clone().sub(A),l=d.length(),g=new THREE.CylinderGeometry(r2===undefined?r:r2,r,l,s||14);g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(UP,d.divideScalar(l))));g.translate((A.x+B.x)/2,(A.y+B.y)/2,(A.z+B.z)/2);return g};
  const hose=(P,r)=>new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P.map(V3)),14,r||.011,6),box=(p,s,rx)=>{const g=new THREE.BoxGeometry(...s);if(rx)g.rotateX(rx);g.translate(...p);return g},pin=(p,r,w)=>rod([p[0]-w/2,p[1],p[2]],[p[0]+w/2,p[1],p[2]],r);
  const lathe=(P,n)=>{const g=new THREE.LatheGeometry(P.map(p=>new THREE.Vector2(p[0],p[1])),n||40);g.rotateZ(Math.PI/2);return g};
  const leg=(x,z,L,r,twin,sgn)=>{
    const piv=new THREE.Group();piv.position.set(x,y0,z);jet.g.add(piv);const W=[],C=[],H2=[],S2=[];
    if(twin){/* nose leg */const f=-L;W.push(rod([0,.05,0],[0,-.92,0],.092),rod([0,-.86,0],[0,-.96,0],.108),rod([0,-.30,0],[0,-.36,0],.112),rod([0,-.55,0],[0,-.60,0],.112),rod([-.10,-.42,-.02],[-.17,-.05,-.72],.030),rod([.10,-.42,-.02],[.17,-.05,-.72],.030),rod([-.17,-.10,-.66],[.17,-.10,-.66],.024),box([0,-.80,.135],[.10,.05,.16],.5),box([0,-1.02,.215],[.075,.36,.028],.42),box([0,-1.33,.185],[.075,.32,.028],-.50),rod([0,f+.17,0],[0,f+.02,0],.082,.075));
      C.push(rod([0,-.94,0],[0,f+.12,0],.060));S2.push(pin([0,-.86,.14],.026,.15),pin([0,-1.18,.29],.022,.13),pin([0,f+.20,.12],.024,.15),pin([0,f,0],.045,.56),rod([.13,-.62,-.02],[.13,-.90,-.02],.034),rod([0,f+.20,-.07],[0,f+.62,-.40],.026),rod([-.05,f+.62,-.40],[.05,f+.62,-.40],.024),rod([.0,-.66,-.10],[.0,-.66,-.17],.075,.088));
      H2.push(hose([[.07,-.05,.09],[.11,-.4,.10],[.10,-.8,.13],[.13,-1.12,.20],[.07,f+.22,.10],[.05,f+.05,.05]]),hose([[-.07,-.05,.09],[-.12,-.5,.08],[-.10,-.88,.12],[-.12,-1.15,.17],[-.06,f+.2,.08]],.009));const lt=new THREE.Mesh(new THREE.CircleGeometry(.074,20),lgM);lt.rotation.y=Math.PI;lt.position.set(0,-.66,-.172);piv.add(lt)}
    else{/* main leg: the wheel hangs on an arm that swings back, a shock absorber above it */const K=[0,-.84,-.30];W.push(rod([0,.08,-.06],K,.086,.098),rod([0,-.30,-.14],[0,-.38,-.16],.116),pin(K,.105,.27),rod([-.085,K[1],K[2]],[-.075,-L+.02,-.02],.050,.062),rod([.085,K[1],K[2]],[.075,-L+.02,-.02],.050,.062),box([0,-1.16,-.17],[.16,.05,.12],.7),rod([0,-.70,-.22],[-sgn*.05,-.06,.58],.036),rod([0,-.62,-.20],[-sgn*.46,-.02,-.10],.034),rod([0,-.22,.02],[0,-.76,-.02],.070));
      C.push(rod([0,-.74,-.02],[0,-1.17,-.10],.043));S2.push(pin([0,-1.19,-.105],.034,.20),pin([0,-L,0],.052,.34),pin([0,-.20,.02],.038,.20),pin([-sgn*.02,-.40,.17],.026,.12),rod([sgn*.10,-L,0],[sgn*.17,-L,0],.20,.20,24));
      H2.push(hose([[.09,0,-.02],[.12,-.35,-.10],[.12,-.72,-.24],[.14,-.95,-.27],[.10,-1.25,-.13],[sgn*.13,-L+.12,-.02]],.012),hose([[-.09,0,-.02],[-.12,-.4,-.12],[-.13,-.8,-.30],[-.10,-1.1,-.20],[sgn*.11,-L+.15,.05]],.009))}
    for(const [Lg,m] of [[W,whM],[C,chM],[S2,stM],[H2,hoM]]){const q=new THREE.Mesh(join(Lg),m);q.castShadow=m!==hoM;q.receiveShadow=true;piv.add(q)}
    /* the door that covers the well: a curved skin with ribs inside */
    {const dl=twin?.80:.98,dh=twin?.52:.64,sd=sgn||1,g=new THREE.CylinderGeometry(1.5,1.5,dl,10,1,true,-dh/3,dh/1.5);g.rotateX(Math.PI/2);g.rotateZ(sd*Math.PI/2);g.translate(-1.5*sd,0,0);const dr=new THREE.Group(),sk=new THREE.Mesh(g,dM),rb=[];for(const k of [-.36,0,.36])rb.push(box([-.075*sd,0,k*dl],[.05,dh*.74,.022]));rb.push(box([-.055*sd,0,0],[.05,.028,dl*.92]),rod([-.05*sd,dh*.3,-.1],[-sd*.28,dh*.42,-.02],.018));const ri=new THREE.Mesh(join(rb),whM);sk.castShadow=true;dr.add(sk,ri);dr.position.set(sd*(twin?.30:.34),-dh*.46-.02,twin?.05:-.05);dr.rotation.z=sd*.10;piv.add(dr)}
    const wg=new THREE.Group();wg.position.y=-L;piv.add(wg);const wheels=[],w2=twin?r*.27:r*.29,ra=r*.62;
    const pr=[[ra,-w2*.80],[r*.78,-w2*.98],[r*.90,-w2*.90],[r*.965,-w2*.66]];for(const k of [-.42,0,.42])pr.push([r*(.995-Math.abs(k)*.03),(k-.13)*w2],[r*.965,(k-.09)*w2],[r*.965,(k+.09)*w2],[r*(.995-Math.abs(k)*.03),(k+.13)*w2]);pr.push([r*.965,w2*.66],[r*.90,w2*.90],[r*.78,w2*.98],[ra,w2*.80]);const tg=lathe(pr,48),rg=lathe([[r*.40,-w2*.35],[ra*.96,-w2*.62],[ra*1.02,-w2*.80],[ra*1.02,w2*.80],[ra*.96,w2*.62],[r*.40,w2*.35]],40),fc=new THREE.CircleGeometry(ra*.98,36);
    for(const o of twin?[-.2,.2]:[sgn*.21]){const w=new THREE.Group();w.position.x=o;wg.add(w);const ty=new THREE.Mesh(tg,tyM),ri=new THREE.Mesh(rg,stM);w.add(ty,ri);for(const s of [-1,1]){const f=new THREE.Mesh(fc,rimM);f.rotation.y=s*Math.PI/2;f.position.x=s*w2*.52;w.add(f)}
      [ty,ri].forEach(m=>{m.castShadow=m.receiveShadow=true});wheels.push(w)}
    const g={piv,wg,wheels,r,sgn};GEAR.legs.push(g);return g};
  leg(0,zN,1.66,.33,true,0);leg(-1.05,zM,1.5,.42,false,-1);leg(1.05,zM,1.5,.42,false,1);
  GEAR.H=-(y0-1.5-.42)+.045;GEAR.belly=-bb.min.y+.15;
}
let gndT=5,thrT=0,tThr=null,gearDown=false,gearT=0,onGround=false,rotA=0,landings=0,landedHere=false,tBrake=false,wheelRot=0,stallT=0;
function updGear(dt){
  for(const l of GEAR.legs){const k=1-gearT;if(l.sgn)l.piv.rotation.z=-l.sgn*k*1.57;else l.piv.rotation.x=k*1.57;l.piv.visible=gearT>.02;
    for(const w of l.wheels)w.rotation.x=-wheelRot/l.r}
}
function setGear(d){
  if(state!=='play'||pDying||CIN.on||onGround||S.mode==='race')return;
  gearDown=d;$('gearbtn').classList.toggle('down',d);AUD.play('clack',{g:.7,rate:.6});AUD.play('thud2',{g:.35,rate:.55,delay:3.2});
}
function surfAt(x,z){for(const a of AIRPORTS){const [u,v]=apUV(a,x,z),au=Math.abs(u),sv=v*a.s;
  if((au<1312&&Math.abs(v)<23.5)||(au<1222&&Math.abs(sv-140)<12.5)||(au<322&&sv>188&&sv<282)||(sv>18&&sv<132&&[-1200,-450,450,1200].some(c=>Math.abs(u-c)<12.5)))return [2,a];
  if(au<a.L+130&&Math.abs(v)<a.W)return [1,a]}return [0,null]}
function nearAp(x,z){let b=null,bd=1e18;for(const a of AIRPORTS){const d=Math.hypot(a.x-x,a.z-z);if(d<bd){bd=d;b=a}}return [b,bd]}
function placeOnRunway(a){
  const u=-a.L+150;P.x=a.x+a.dx*u;P.z=a.z+a.dz*u;P.psi=a.h;P.gam=0;P.phi=0;P.v=0;P.y=H(P.x,P.z)+GEAR.H;
  onGround=true;gearDown=true;gearT=1;thrT=0;AC.eng=0;AC.ab=0;tThr=null;rotA=0;landedHere=true;stallT=0;$('gearbtn').classList.add('down');
  dirV.set(Math.sin(P.psi),0,-Math.cos(P.psi));jet.g.position.set(P.x,P.y,P.z);jet.g.rotation.set(0,-P.psi,0);
  camera.position.set(P.x-dirV.x*24,P.y+6,P.z-dirV.z*24);snapTerrain(false);
}
function touchdown(vsp){
  gndT=0;
  landedHere=false;const s=-vsp;feed(s<1.2?'Perfect landing':s<2.4?'Smooth landing':s<3.8?'Firm landing':'Hard landing',s>=3.8);if(S.mode==='dogfight')MS.landed=true;
  jet.g.updateMatrixWorld();for(const l of GEAR.legs.slice(1)){const p=l.wg.getWorldPosition(new THREE.Vector3());for(let i=0;i<7;i++)pEmit(SMOKE,p.x,p.y,p.z,PV.x*.25+rand(-2,2),rand(.5,2),PV.z*.25+rand(-2,2),1.1,8,rand(1.5,3),0,.8,.55)}
  AUD.play('ric2',{g:.3,rate:.5});AUD.play('thud2',{g:.7,rate:.6});
  shake=Math.max(shake,.15+s*.05);
}
/* ---------- flight model: F/A-18E ----------
   Lift and drag against angle of attack are NASA's fitted wind-tunnel curves for the F-18 (CR-187469, tables 3.3 and 4.3), so the jet
   stalls, bleeds speed in hard turns and accelerates like the real one. The stick works like the real fly-by-wire: fore and aft asks
   for G, sideways asks for a roll rate, and the computer keeps the turn clean. tools/flight_test.mjs checks it against published figures. */
const FLT=(()=>{
  const S=46.45,M=19200,G=9.81,D=Math.PI/180,at=Math.atan,C=(x,a,b)=>x<a?a:x>b?b:x,ss=(a,b,x)=>{const t=C((x-a)/(b-a),0,1);return t*t*(3-2*t)},k=2.75;
  const fD=a=>{const x=a*77/80;return (2.17/2.10)*(.6/k*at((x+6)/30)+.6/k*at(-(x+1)/8)-.3/k*at(-(x+4)/90)-.2/k*at(-(x-7)/10)+1.95/k*at((x-29)/15)+2.2/k*at((x-59)/40)+1.55/k*at(-(x-74)/30)+2.3/k*at(-(x-139)/20)-.2834)+.0199};
  const lN=a=>1.06/k*at(-(a+5)/100)+1.79/k*at((a-5)/7)+2.5/k*at((a-15)/22)+2.71/k*at(-(a-59)/50)+1.21/k*at(-(a-70)/20)-.72;
  const lX=a=>.86/k*at(-(a+5)/100)+2.19/k*at((a-5)/7)+.9/k*at((a-24)/17)+1.71/k*at(-(a-53)*2/25)+.41/k*at(-(a-70)*2/7)-.05;
  /* tables every half degree; below zero the wing works mirrored, with less lift */
  const N=181,TL=new Float64Array(N),TD=new Float64Array(N);for(let i=0;i<N;i++){const a=i*.5;TL[i]=.64*lX(a)+.36*lN(a);TD[i]=fD(a)}
  const L0=TL[0],lk=(T,x)=>{x=C(x*2,0,N-1.001);const i=x|0;return T[i]+(T[i+1]-T[i])*(x-i)};
  const CL=a=>a>=0?lk(TL,a):L0-(lk(TL,-a)-L0)*.8,CD=a=>lk(TD,Math.abs(a));
  /* angle of attack that gives a wanted lift, up to the peak at 34 degrees */
  const AMAX=33,inv=c=>{let a=-14,b=AMAX;if(c>=CL(b))return b;if(c<=CL(a))return a;for(let i=0;i<14;i++){const m=(a+b)/2;CL(m)<c?a=m:b=m}return (a+b)/2};
  const air=y=>{const h=Math.max(0,y);return {rho:1.225*Math.pow(Math.max(.2,1-2.2558e-5*h),4.256),a:340.3-.0041*Math.min(h,11000)}};
  const wave=m=>m<.86?0:m<1.06?.030*ss(.86,1.06,m):.030-.010*ss(1.06,1.7,m);
  const thrust=(m,r)=>[116e3*Math.pow(r,.76)*(1-.10*Math.min(m,1)),196e3*Math.pow(r,.72)*(1+.12*m*m)];   /* dry, full afterburner (N) */
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const rot=(q,v)=>{const u=[q[0],q[1],q[2]],t=cross(u,v),w=q[3],c=cross(u,t);return [v[0]+2*(w*t[0]+c[0]),v[1]+2*(w*t[1]+c[1]),v[2]+2*(w*t[2]+c[2])]};
  const mul=(a,b)=>[a[3]*b[0]+a[0]*b[3]+a[1]*b[2]-a[2]*b[1],a[3]*b[1]-a[0]*b[2]+a[1]*b[3]+a[2]*b[0],a[3]*b[2]+a[0]*b[1]-a[1]*b[0]+a[2]*b[3],a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2]];
  const turn=(q,w,dt)=>{const l=Math.hypot(...w);if(l*dt<1e-9)return q;const s=Math.sin(l*dt/2)/l,r=mul([w[0]*s,w[1]*s,w[2]*s,Math.cos(l*dt/2)],q),n=Math.hypot(...r);return r.map(x=>x/n)};
  const make=()=>({q:[0,0,0,1],V:[0,0,-150],p:0,w:0,r:0,eng:.6,ab:0,al:2,be:0,nz:1,M:.4,qb:0,F:[0,0,-1],U:[0,1,0],R:[1,0,0],psi:0,gam:0,phi:0,the:0,v:150,buf:0,lim:0,Ps:0});
  const axes=f=>{f.F=rot(f.q,[0,0,-1]);f.U=rot(f.q,[0,1,0]);f.R=rot(f.q,[1,0,0])};
  /* heading, climb and bank angles, and the attitude to match them */
  const set=(f,psi,gam,phi,v,al)=>{const e=(ax,a)=>{const s=Math.sin(a/2);return [ax[0]*s,ax[1]*s,ax[2]*s,Math.cos(a/2)]};al=al===undefined?2:al;
    f.q=mul(mul(mul(e([0,1,0],-psi),e([1,0,0],gam)),e([0,0,1],-phi)),e([1,0,0],al*D));f.V=[v*Math.sin(psi)*Math.cos(gam),v*Math.sin(gam),-v*Math.cos(psi)*Math.cos(gam)];f.p=f.w=f.r=0;f.v=v;f.al=al;f.psi=psi;f.gam=gam;f.phi=phi;axes(f);read(f)};
  const read=f=>{const v=f.v,V=f.V;if(v>.5){const g=C(V[1]/v,-1,1);f.gam=Math.asin(g);if(Math.abs(g)<.999)f.psi=Math.atan2(V[0],-V[2])}
    f.the=Math.asin(C(f.F[1],-1,1));const c=Math.sqrt(Math.max(1e-4,1-f.F[1]*f.F[1]));if(c>.05)f.phi=Math.atan2(-f.R[1],f.U[1])};
  /* one step. i: sx roll stick, sy pitch stick, ru rudder (all -1..1), thr 0..1, ab 0/1, brk 0/1, gear 0..1, y height, agl height above ground, easy */
  function step(f,i,dt){
    const {rho,a:son}=air(i.y),r=rho/1.225,v=Math.max(f.v,1),V=f.V,h=[V[0]/v,V[1]/v,V[2]/v];axes(f);const {F,U,R}=f;
    const al=Math.atan2(-dot(h,U),dot(h,F))/D,be=Math.asin(C(dot(h,R),-1,1))/D,qb=.5*rho*v*v,m=v/son,flap=i.gear*C((135-v)/30,0,1);
    const Lu=(()=>{const d=dot(U,h),x=[U[0]-d*h[0],U[1]-d*h[1],U[2]-d*h[2]],l=Math.hypot(...x)||1;return x.map(q=>q/l)})(),Rt=cross(h,Lu);
    /* engines take a moment to spool; the afterburner lights faster */
    f.eng+=C(i.thr-f.eng,-.42*dt,.36*dt);f.ab+=((i.ab?1:0)-f.ab)*(1-Math.exp(-dt*2.6));
    const [Td,Ta]=thrust(m,r),T=(i.dead?0:i.pw===undefined?1:i.pw)*(5e3+(Td-5e3)*Math.pow(f.eng,1.25)+(Ta-Td)*f.ab*ss(.0,.5,f.eng+f.ab*.5));
    const ge=1+.10*Math.exp(-Math.max(0,i.agl)/5),mc=1-.18*ss(1,1.6,m),cl=(CL(al)+flap*.40)*mc*ge,cd=CD(al)+.05*Math.max(0,CL(al)-.3)**2+wave(m)+.045*i.gear+.070*flap+.075*i.brk+.0009*be*be+.0065;
    const W=M*G,A=qb*S/M,ax=[0,0,0];for(let k2=0;k2<3;k2++)ax[k2]=T/M*F[k2]+A*(cl*Lu[k2]-cd*h[k2]-.018*be*Rt[k2]);
    f.nz=dot(ax,U)/G;f.Ps=dot(ax,h)*v/G;ax[1]-=G;
    /* ---- the flight computer ---- */
    const cg=Math.cos(f.gam),bank=C(Lu[1]/Math.max(cg,.05),-1,1),phi=f.phi;
    /* hands off the stick: hold the flight path in gentle banks, simply fly straight in steep ones or upside down */
    const lvl=Math.max(cg,.05)/Math.max(bank,.28),kH=ss(.17,.33,bank);let nc=Lu[1]+(Math.min(lvl,3.3)-Lu[1])*kH,pc;const pm=200*D*C(v/150,.22,1)*(1-.62*ss(14,32,al))*(1-.35*i.gear);
    if(i.easy){const pt=i.sx*1.2;pc=C((pt-phi)*3.4,-pm,pm);nc=Math.min(Math.max(cg,.05)/Math.max(bank,.27),3.9)+(i.sy*.72-f.gam)*v/G*1.5;nc=C(nc,-1.5,6.5)}
    else{pc=i.sx*pm;if(Math.abs(i.sx)<.03&&Math.abs(phi)<9*D&&cg>.5)pc=-phi*.7;if(Math.abs(f.p)>1.1)nc=Lu[1];nc+=i.sy>0?i.sy*(7.5-nc):i.sy*(nc+2.4)}
    if(i.nc!==undefined){pc=C(i.pc,-pm,pm);nc=C(i.nc,-2,7.5)}                      /* flown by direction: mouse or cut-scene */
    if(i.hy!==undefined&&i.hy<1){pc*=i.hy;nc=Lu[1]+(nc-Lu[1])*(.4+.6*i.hy)}        /* damaged hydraulics: heavy controls */
    /* G to angle of attack; what the wing cannot give, it does not get */
    const want=(nc*W-T*Math.sin(al*D))/(Math.max(qb,60)*S*mc*ge)-flap*.40,am=i.gear>.5?16:i.easy?17:i.brk?AMAX:21,ac=C(inv(want),-11,am);f.lim=want>CL(am)-.02&&i.sy>.3?1:0;
    const au=C(qb/2600,.10,1),pr=dot(ax,Lu)/v,wc=C(pr+(ac-al)*D*3.6*C(v/110,.4,1.25),-.75,.95),rc=dot(ax,Rt)/v+be*D*2.6+(i.ru||0)*.16;
    f.p+=(pc-f.p)*(1-Math.exp(-dt*(2.2+(Math.abs(pc)<Math.abs(f.p)?17:5.2)*au)));   /* rolls build up, but stop crisply */f.w+=(wc-f.w)*(1-Math.exp(-dt*(3+7*au)));f.r+=(rc-f.r)*(1-Math.exp(-dt*(2+5*au)));
    if(v<55&&i.gear<.5)f.w-=(1-v/55)*.9*Math.max(0,cg)*dt*4;                       /* too slow: the nose falls */
    /* roll goes around the flight path, so rolling at high angle of attack does not turn into sideslip */
    f.q=turn(f.q,[f.p*h[0]+f.w*R[0]-f.r*U[0],f.p*h[1]+f.w*R[1]-f.r*U[1],f.p*h[2]+f.w*R[2]-f.r*U[2]],dt);
    for(let k2=0;k2<3;k2++)V[k2]+=ax[k2]*dt;f.v=Math.hypot(...V);f.al=al;f.be=be;f.M=m;f.qb=qb;f.rho=rho;f.T=T;
    f.buf=ss(13,26,al)*C(qb/5000,.2,1)+.55*ss(.90,.96,m)*(1-ss(1.01,1.08,m))+.25*i.brk*C(qb/9000,0,1);axes(f);read(f);
  }
  return {S,M,G,D,CL,CD,air,make,set,step,axes,read,turn,thrust,wave,AMAX};
})();
const AC=FLT.make(),noseD=new THREE.Vector3(0,0,-1),STK={x:0,y:0},FX2={g:0,red:0,sup:false,acc:0};
/* keys are on or off, a hand is not: the stick moves quickly to two thirds, then keeps coming back the longer you hold it */
function moveStick(dt,ix,iy){
  const go=(v,t,fast,slow,back)=>{const out=Math.abs(t)>Math.abs(v)&&t*v>=0,sp=out?(Math.abs(v)<.62?fast:slow):back;return v+clamp(t-v,-sp*dt,sp*dt)};
  STK.x=go(STK.x,ix,5.5,3,10);STK.y=go(STK.y,iy,4.2,.75,8);
}
function flyPhys(dt,ix,iy,boosting,FM,auto){
  const slow=slowK2,ab=boosting,dir=auto?autoDir():MA.use&&!onGround?MA.d:null;gearT=clamp(gearT+(gearDown?1:-1)*dt/3.4,0,1);
  /* anything that moved the jet by hand (runway start, water, tests) is picked up here */
  if(P.psi!==AC.psi||P.gam!==AC.gam||P.phi!==AC.phi||P.v!==AC.v)FLT.set(AC,P.psi,P.gam,P.phi,P.v,onGround?rotA*57.3:clamp(5200/Math.max(P.v*P.v,900),1,12));
  if(dir){const o=steer(dir,auto?0:lockTgt&&lockTgt.p.distanceTo(PP)<2200?.95:.62,auto?3:7.4);STK.x+=(clamp(MA.cmd.pc/3.4,-1,1)-STK.x)*(1-Math.exp(-dt*9));STK.y+=(clamp((MA.cmd.nc-1)/6.5,-1,1)-STK.y)*(1-Math.exp(-dt*9))}else moveStick(dt,ix,iy);
  if(onGround){thrT=clamp(thrT+(ab?.9:-1.6)*dt,0,1);groundRoll(dt,ix,ab&&thrT>.55,slow);return}
  /* one throttle for everything: hold to speed up (afterburner), hold to slow down, let go and the jet keeps the speed it has */
  if(ab||slow)CT.hold=clamp(P.v,gearT>.5?68:85,320);
  const thr=slow?0:ab?1:clamp(.55+(CT.hold-P.v)*.045,0,1),agl=P.y-Math.max(H(P.x,P.z),0)-GEAR.H,n=Math.max(1,Math.ceil(dt*120)),h=dt/n;
  const I={sx:STK.x,sy:STK.y,ru:clamp((keys.KeyX?1:0)-(keys.KeyZ?1:0)+GP.yaw+(!auto&&Math.abs(SYS.out)===1?SYS.out*.34*thr:0),-1,1),pw:auto||!SYS.out?1:SYS.out===2?0:.56,hy:auto?1:SYS.hy,thr,ab,brk:slow&&P.v>60?1:0,gear:gearT,y:P.y,agl,easy:S.fly==='easy',dead:pDying},v0=P.v;
  if(dir){I.pc=MA.cmd.pc;I.nc=MA.cmd.nc}
  for(let k=0;k<n;k++)FLT.step(AC,I,h);
  P.psi=AC.psi;P.gam=AC.gam;P.phi=AC.phi;P.v=AC.v;P.the=AC.the;FX2.acc+=((P.v-v0)/Math.max(dt,1e-3)-FX2.acc)*(1-Math.exp(-dt*3));
  rotA=AC.the-AC.gam;stallT=(AC.al>19.5&&P.v<100)||P.v<56?stallT+dt:0;
  shake=Math.max(shake,AC.buf*.17+clamp((P.v-230)/140,0,1)*clamp(1-agl/220,0,1)*.16+(AC.ab>.3?.035:0));
  if(AC.M>1&&!FX2.sup){FX2.sup=true;AUD.play('sonic',{g:.9});shake=Math.max(shake,.7)}else if(AC.M<.97)FX2.sup=false;
}
/* rolling on the wheels: thrust, drag, tyre friction, and lift that grows until the wing carries the jet */
function groundRoll(dt,ix,ab,brk){
  const {rho,a}=FLT.air(P.y),[Td,Ta]=FLT.thrust(P.v/a,rho/1.225),q=.5*rho*P.v*P.v*FLT.S,al=rotA*57.3,W=FLT.M*FLT.G,L=q*(FLT.CL(al)+.40)*1.08;
  AC.eng+=clamp(thrT-AC.eng,-.42*dt,.36*dt);AC.ab+=((ab?1:0)-AC.ab)*(1-Math.exp(-dt*2.6));
  const T=thrT>0||P.v>1.5?5e3+(Td-5e3)*Math.pow(AC.eng,1.25)+(Ta-Td)*AC.ab:0,load=Math.max(0,1-L/W),roll=P.v>.05?(.025+(brk?.42:0))*load*FLT.G:0,D=q*(FLT.CD(al)+.115+(brk?.09:0));
  const v0=P.v;P.v=Math.max(0,P.v+((T-D)/FLT.M-roll)*dt);if(T/FLT.M<.3&&P.v<.4)P.v=0;FX2.acc+=((P.v-v0)/Math.max(dt,1e-3)-FX2.acc)*(1-Math.exp(-dt*3));
  P.phi*=Math.exp(-dt*8);P.gam=0;P.psi+=ix*dt*.5*clamp(P.v/8,0,1)*clamp(30/Math.max(P.v,1),.12,1);
  /* the tail can only lift the nose once there is enough wind over it */
  rotA+=((STK.y>0?STK.y*.19*clamp((P.v-50)/14,0,1):0)-rotA)*(1-Math.exp(-dt*(STK.y>0?2:1.3)));P.the=rotA;gndT+=dt;stallT=0;shake=Math.max(shake,clamp(P.v/90,0,1)*.045);
  if(gndT>.9&&L>W&&rotA>.05){gndT=0;onGround=false;P.gam=.012;landedHere=false;CT.hold=Math.max(CT.hold,190)}
  FLT.set(AC,P.psi,P.gam,P.phi,P.v,rotA*57.3);P.psi=AC.psi;P.gam=AC.gam;P.phi=AC.phi;P.v=AC.v;AC.nz=1;AC.buf=0;AC.M=P.v/a;
}
const enemyTpl=buildSu57().g;
{const seen=new Set();[jet.g,enemyTpl].forEach(r=>r.traverse(o=>{if(o.isMesh&&o.material&&(o.material.isMeshStandardMaterial)&&!seen.has(o.material)){seen.add(o.material);patch(o.material,false)}}))}

paintShader(jetPaint);applyPaint();

/* ---------- vapour: air squeezed over the wings in a hard pull, and the cone around the jet close to the speed of sound ---------- */
const VAP=(()=>{
  const vs='varying vec2 vU;varying vec3 vN,vV;void main(){vU=uv;vec4 m=modelViewMatrix*vec4(position,1.0);vN=normalize(normalMatrix*normal);vV=-m.xyz;gl_Position=projectionMatrix*m;}';
  const nz='float hh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float nn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(hh(i),hh(i+vec2(1.0,0.0)),f.x),mix(hh(i+vec2(0.0,1.0)),hh(i+1.0),f.x),f.y);}';
  const mk=(fs)=>new THREE.ShaderMaterial({uniforms:{uA:{value:0},uT:{value:0},uDayK:AU.uDayK},transparent:true,depthWrite:false,side:THREE.DoubleSide,vertexShader:vs,fragmentShader:'uniform float uA,uT,uDayK;varying vec2 vU;varying vec3 vN,vV;'+nz+fs});
  /* wing: starts behind the leading edge, streams back and breaks up */
  const wm=mk('void main(){float x=vU.x,y=1.0-vU.y,n=nn(vec2(x*9.0,y*5.0-uT*9.0))*0.6+nn(vec2(x*23.0,y*13.0-uT*17.0))*0.4;float a=smoothstep(0.0,0.10,y)*smoothstep(1.0,0.30,y)*smoothstep(0.0,0.12,x)*smoothstep(1.0,0.72,x);a*=smoothstep(0.75-uA*0.75,1.0-uA*0.35,n+0.35*(1.0-y));gl_FragColor=vec4(vec3(0.96)*(0.004+0.996*uDayK),a*min(uA,1.0)*0.42);}');
  const g=new THREE.Group();g.visible=false;jet.g.add(g);
  for(const sd of [-1,1])for(const [h,tilt] of [[.34,.02],[.62,.09]]){const q=new THREE.PlaneGeometry(4.6,4.6,6,8);q.rotateX(-Math.PI/2);const p=q.attributes.position;for(let i=0;i<p.count;i++){const x=p.getX(i)/4.6+.5,z=p.getZ(i)/4.6+.5;p.setXYZ(i,sd*(1.15+x*4.7),h+Math.sin(Math.min(1,z*1.4)*Math.PI)*.22-x*.18+z*tilt*3,-1.7+x*1.9+z*4.4)}q.computeVertexNormals();g.add(new THREE.Mesh(q,wm))}
  /* cone: thin near the middle, denser at the rim, open at the back */
  const cm=mk('void main(){float y=vU.y,an=vU.x*6.2831853,n=nn(vec2(cos(an),sin(an))*5.0+vec2(y*3.0-uT*5.0,3.0))*0.5+nn(vec2(cos(an),sin(an))*14.0+vec2(y*7.0-uT*9.0,9.0))*0.5;float e=pow(1.0-abs(dot(normalize(vN),normalize(vV))),1.4);float a=(0.05+0.70*e+0.62*pow(y,3.0))*smoothstep(0.02,0.45,y)*smoothstep(1.0,0.975,y)*(0.45+0.85*n);gl_FragColor=vec4(vec3(0.98)*(0.004+0.996*uDayK),min(a*uA*0.56,0.70));}');
  const pts=[];for(let i=0;i<=14;i++){const t=i/14;pts.push(new THREE.Vector2(.9+5.6*Math.pow(t,.72),t*3.4))}const cg=new THREE.LatheGeometry(pts,56);cg.rotateX(Math.PI/2);const cone=new THREE.Mesh(cg,cm);cone.position.set(0,.1,-.9);cone.visible=false;jet.g.add(cone);
  [g,cone].forEach(o=>o.traverse(q=>{q.castShadow=false;q.renderOrder=7;q.layers.set(1)}));
  return {g,wm,cone,cm,w:0,c:0}})();
function updVapour(dt){
  const hum=state==='play'?1-sstep(2600,5200,P.y):0,m=AC.M,t=performance.now()/1000%600;
  VAP.w+=(clamp((gLoad-4.1)/2.9,0,1.15)*hum-VAP.w)*(1-Math.exp(-dt*(gLoad>4.1?7:3.5)));
  /* the cone flashes up while you pass the speed of sound, it does not stay */
  VAP.tm=m<.93?0:(VAP.tm||0)+(m>.955?dt:0);VAP.c+=(sstep(.955,.985,m)*(1-sstep(1.025,1.075,m))*(1-sstep(.7,1.7,VAP.tm))*hum-VAP.c)*(1-Math.exp(-dt*7));
  if(VAP.w>.06&&FX.ok&&dt>0&&S.q!=='fast'){VAP.ac=(VAP.ac||0)+dt*150*VAP.w;const q=jet.g.quaternion;for(;VAP.ac>=1;VAP.ac--){const sd=Math.random()<.5?-1:1,u=Math.random();_t.set(sd*(1+u*4.4),.45+rand(0,.35),-2.2+u*2.4+rand(0,2.2)).applyQuaternion(q);fbEmit(SMK,P.x+_t.x,P.y+_t.y,P.z+_t.z,PV.x*.90,PV.y*.90,PV.z*.90,rand(.7,1.3),rand(2.2,3.6),rand(.10,.24),.30*Math.min(1,VAP.w),.95,0,1,0,0,0,0,0,1)}}else VAP.ac=0;
  VAP.g.visible=VAP.w>.02;VAP.wm.uniforms.uA.value=VAP.w;VAP.wm.uniforms.uT.value=t;VAP.cone.visible=VAP.c>.02;VAP.cm.uniforms.uA.value=VAP.c;VAP.cm.uniforms.uT.value=t;VAP.cone.scale.setScalar(.92+.12*sstep(.95,1.04,m));
}
/* ---------- water effects: spray, bubbles, ripples ---------- */
const bubTex=(()=>{const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d');
  x.strokeStyle='rgba(255,255,255,.9)';x.lineWidth=5;x.beginPath();x.arc(32,32,24,0,6.283);x.stroke();
  x.fillStyle='rgba(255,255,255,.18)';x.fill();x.fillStyle='rgba(255,255,255,.9)';x.beginPath();x.arc(24,24,5,0,6.283);x.fill();return new THREE.CanvasTexture(c)})();
const mkPool=(n,map)=>Array.from({length:n},()=>{const sp=new THREE.Sprite(new THREE.SpriteMaterial({map,color:0xffffff,transparent:true,depthWrite:false}));sp.visible=false;scene.add(sp);return{s:sp,life:0,v:new THREE.Vector3()}});
const sprayP=null,bubP=mkPool(80,bubTex);let buI=0;
const spCol=new THREE.Color();
function emit(pool,bub,x,y,z,vx,vy,vz,size,life,op){
  if(!bub){SEA.drop(x,y,z,vx,vy,vz,size*1.25,Math.min(1,op*1.2),life,.45);return}const p=pool[buI=(buI+1)%pool.length];
  p.s.position.set(x,y,z);p.v.set(vx,vy,vz);p.life=p.max=life;p.size=size;p.op=op;p.bub=bub;p.s.visible=true;
  if(!bub)p.s.material.color.copy(spCol);p.s.material.opacity=op;p.s.scale.setScalar(size);
}
function splash(x,z,v,big,dx,dz){SEA.hit(x,z,big?clamp(1.2+v*.016,1.2,4.6):clamp(.8+v*.006,.8,2.2),(dx||0)*v*.6,(dz||0)*v*.6)}
function updWaterFx(dt){
  for(const p of bubP){
    if(p.life<=0)continue;p.life-=dt;
    if(p.life<=0||(p.bub&&p.s.position.y>-.1)){p.life=0;p.s.visible=false;continue}
    const k=p.life/p.max;p.s.position.addScaledVector(p.v,dt);
    if(p.bub){p.v.y+=dt*4;p.v.multiplyScalar(1-dt*1.5);p.s.scale.setScalar(p.size*(1+(1-k)*.6));p.s.material.opacity=p.op*Math.min(1,k*3)}
    else{p.v.y-=dt*15;p.v.multiplyScalar(1-dt*.6);p.s.scale.setScalar(p.size*(1+(1-k)*2.2));p.s.material.opacity=p.op*k;if(p.s.position.y<0&&p.v.y<0)p.life=Math.min(p.life,.15)}
  }
}

/* ---------- smoke ribbons: missile trails, burning aircraft, flares, vapour. Each trail is a line of points that drift, spread and
   tear apart; between two points one soft, sunlit piece of smoke is drawn, so there are no gaps and no separate puffs ---------- */
const RIB=(()=>{
  const MAX=3000,list=[],b=new THREE.PlaneGeometry(1,1),g=new THREE.InstancedBufferGeometry(),A={};g.index=b.index;g.setAttribute('position',b.attributes.position);
  for(const [k,n] of [['iA',4],['iB',4],['iP',3],['iN',3],['iK',4],['iC',3],['iD',3]]){A[k]=new Float32Array(MAX*n);g.setAttribute(k,new THREE.InstancedBufferAttribute(A[k],n).setUsage(THREE.DynamicDrawUsage))}g.instanceCount=0;
  const m=new THREE.ShaderMaterial({uniforms:Object.assign({},AU),transparent:true,depthWrite:false,side:THREE.DoubleSide,
    vertexShader:`attribute vec4 iA,iB,iK;attribute vec3 iP,iN,iC,iD;varying vec3 vW,vR,vV;varying vec4 vS;varying vec3 vK,vQ;varying float vF;
    void main(){float s=position.y+0.5;vec3 P=mix(iA.xyz,iB.xyz,s),ab=iB.xyz-iA.xyz;float L=max(length(ab),1e-3);vec3 T=normalize(mix(iB.xyz-iP,iN-iA.xyz,s)+ab*0.01);
      vec3 V=normalize(cameraPosition-mix(iA.xyz,iB.xyz,0.5)),R=cross(T,V);float l=length(R);R=l>0.02?R/l:normalize(cross(vec3(0.13,1.0,0.27),V));vec3 Y=cross(V,R);
      float w=mix(iA.w,iB.w,s),L2=L*l,cap=1.0-smoothstep(0.35,1.3,L2/max(w,0.01)),ex=0.5*w*cap;P+=R*position.x*w+Y*(s*2.0-1.0)*ex*(dot(Y,ab)<0.0?-1.0:1.0);
      vW=P;vR=R;vV=V;vS=vec4(position.x*2.0,(s*2.0-1.0)*(0.5*L2+ex),0.5*L2,ex);vK=vec3(mix(iK.x,iK.y,s)*mix(1.0,clamp(L2/w*1.5,0.10,1.0),cap),mix(iK.z,iK.w,s),iC.x);vF=mix(iC.y,iC.z,s);vQ=vec3(mix(iD.x,iD.y,s)+(s*2.0-1.0)*ex,position.x*w,iD.z);gl_Position=projectionMatrix*viewMatrix*vec4(P,1.0);}`,
    fragmentShader:GL_SKY+`varying vec3 vW,vR,vV;varying vec4 vS;varying vec3 vK,vQ;varying float vF;
    void main(){float x=abs(vS.x),e=vS.w>0.001?clamp((abs(vS.y)-vS.z)/vS.w,0.0,1.0):0.0,d=(1.0-x*x)*(1.0-e*e);if(d<0.004)discard;
      /* turbulence in the smoke, in sizes that fit the width of the trail */
      vec2 q=vQ.xy*vQ.z;q.y+=0.35*sin(q.x*0.9)+vQ.z*31.0;float n1=n2(q),n=n1*0.52+n2(q*2.7+7.0)*0.30+n2(q*6.6+n1*2.0)*0.18;
      float er=0.42+0.62*vK.y,den=smoothstep(er*n*0.9,er*n*0.9+0.85,d*(0.62+0.75*n)),a=vK.x*(1.0-exp(-den*3.4));if(!(a>0.004))discard;
      vec3 N=normalize(vR*vS.x*(0.8+0.5*n)+vV*sqrt(max(0.0,1.0-x*x)));float lam=0.5+0.5*dot(N,uSunDir),fw=pow(max(dot(-vV,uSunDir),0.0),4.0);
      vec3 c=vK.z*(uSunCol*(0.030+0.115*lam*lam+0.10*fw)*(0.46+0.95*n)+vec3(0.21,0.24,0.29)*uDayK*(0.55+0.25*N.y+0.4*n));
      c=applyAtmo(c,vW)+vec3(5.5,1.9,0.42)*vF*vF*(0.5+n)*uFx;gl_FragColor=vec4(c,min(a,0.97));
      #include <tonemapping_fragment>
      #include <encodings_fragment>
    }`});
  const mesh=new THREE.Mesh(g,m);mesh.frustumCulled=false;mesh.renderOrder=5;scene.add(mesh);
  const make=o=>Object.assign({w0:.7,w1:7,tg:1.6,life:5,a:.85,sh:.9,heat:0,rise:.6,turb:1,step:12,pts:[],on:false,hx:0,hy:0,hz:0,hk:0,idle:9},o);
  function emit(t,x,y,z,k){if(k===undefined)k=1;const P=t.pts,l=P[P.length-1];t.idle=0;if(!t.on){t.on=true;list.push(t)}if(!l)t.c=0;k*=Math.min(1,(t.c||0)/4);
    if(l){const d=Math.hypot(x-l.x,y-l.y,z-l.z);if(d>260){l.k=0;t.c=0;P.push(pt(t,x,y,z,0))}else if(d>t.step){t.cd=(t.cd||0)+d;t.c=(t.c||0)+1;P.push(pt(t,x,y,z,k))}}else{t.c=1;P.push(pt(t,x,y,z,0))}t.hx=x;t.hy=y;t.hz=z;t.hk=k}
  const pt=(t,x,y,z,k)=>({x,y,z,k,t:0,d:t.cd||0,vx:rand(-1,1)*t.turb+1.4,vy:rand(-1,1)*t.turb*.8+t.rise,vz:rand(-1,1)*t.turb+.6});
  function update(dt){
    let w=0;const c=camera.position;for(const t of list){const h=t.pts[t.pts.length-1];t.ds=h?(h.x-c.x)**2+(h.y-c.y)**2+(h.z-c.z)**2:0}list.sort((a,b)=>b.ds-a.ds);
    for(let i=list.length-1;i>=0;i--){const t=list[i],P=t.pts;t.idle+=dt;let k=0;while(k<P.length&&P[k].t>=t.life)k++;if(k)P.splice(0,k);if(!P.length&&t.idle>.1){t.on=false;list.splice(i,1)}}
    for(const t of list){const P=t.pts,live=t.idle<.05,n=P.length+(live?1:0),W=q=>t.w0+(t.w1-t.w0)*(1-Math.exp(-q/t.tg)),al=p=>p.k*t.a*Math.pow(Math.max(0,1-p.t/t.life),1.35),hd={x:t.hx,y:t.hy,z:t.hz,k:t.hk,t:0,d:0},l9=P[P.length-1];if(l9)hd.d=l9.d+Math.hypot(t.hx-l9.x,t.hy-l9.y,t.hz-l9.z);
      for(const p of P){p.t+=dt;const dr=Math.min(1,p.t*1.5);p.x+=p.vx*dt*dr;p.y+=p.vy*dt*dr;p.z+=p.vz*dt*dr}
      for(let i=0;i<n-1&&w<MAX;i++){const a=P[i],q=i+1<P.length?P[i+1]:hd,pv=i>0?P[i-1]:a,nx=i+2<P.length?P[i+2]:i+2===P.length&&live?hd:q;if(a.k<=0&&q.k<=0)continue;
        A.iA[w*4]=a.x;A.iA[w*4+1]=a.y;A.iA[w*4+2]=a.z;A.iA[w*4+3]=W(a.t);A.iB[w*4]=q.x;A.iB[w*4+1]=q.y;A.iB[w*4+2]=q.z;A.iB[w*4+3]=W(q.t);
        A.iP[w*3]=pv.x;A.iP[w*3+1]=pv.y;A.iP[w*3+2]=pv.z;A.iN[w*3]=nx.x;A.iN[w*3+1]=nx.y;A.iN[w*3+2]=nx.z;
        A.iK[w*4]=al(a);A.iK[w*4+1]=al(q);A.iK[w*4+2]=Math.min(1,a.t/t.life);A.iK[w*4+3]=Math.min(1,q.t/t.life);A.iC[w*3]=t.sh;A.iC[w*3+1]=t.heat*Math.exp(-a.t*15);A.iC[w*3+2]=t.heat*Math.exp(-q.t*15);A.iD[w*3]=a.d;A.iD[w*3+1]=q.d;A.iD[w*3+2]=1/(.30*t.w1+.12);w++}}
    g.instanceCount=w;mesh.visible=w>0;for(const k in A){const at=g.attributes[k];at.needsUpdate=true;at.updateRange.count=w*at.itemSize}}
  return {make,emit,update,clear(){list.forEach(t=>{t.on=false;t.pts.length=0});list.length=0},get n(){return g.instanceCount}}})();
/* wingtip vapour */
const trails=[0,1].map(()=>RIB.make({w0:.10,w1:.75,tg:.55,life:1.15,a:.62,sh:1,rise:-.2,turb:.55,step:5}));
const tv=new THREE.Vector3(),tv2=new THREE.Vector3(),tv3=new THREE.Vector3();
const updTrail=(t,p,op)=>{if(op>.02)RIB.emit(t,p.x,p.y,p.z,op)};
/* sparks: short glowing streaks, drawn together with the tracers. Fragments: burning pieces that pull a smoke ribbon behind them */
const SPK=[],FRG=[];
function sparks(p,n,v0,v1,vx,vy,vz,l0,l1){for(let i=0;i<n&&SPK.length<620;i++){const a=rand(0,6.283),b=rand(-.55,1),r=Math.sqrt(1-b*b),s=rand(v0,v1);SPK.push({x:p.x,y:p.y,z:p.z,vx:Math.cos(a)*r*s+vx,vy:b*s+vy,vz:Math.sin(a)*r*s+vz,t:0,l:rand(l0,l1),h:rand(.6,1.3)})}}
function fragments(p,n,sc,v){for(let i=0;i<n&&FRG.length<44;i++){const a=rand(0,6.283),b=rand(-.35,1),r=Math.sqrt(1-b*b),s=rand(34,92)*Math.sqrt(sc);FRG.push({p:p.clone(),v:new THREE.Vector3(Math.cos(a)*r*s,b*s,Math.sin(a)*r*s).addScaledVector(v,.55),t:0,l:rand(1.1,2.3),tr:RIB.make({w0:.55*sc,w1:rand(2.6,4.6)*sc,tg:.9,life:rand(2.2,3.4),a:.88,sh:rand(.10,.24),heat:1,rise:1.2,turb:1.4,step:4})})}}
function updFrag(dt){for(let i=FRG.length-1;i>=0;i--){const f=FRG[i];f.t+=dt;if(f.t>f.l||f.p.y<ground(f.p.x,f.p.z)){FRG.splice(i,1);continue}f.v.multiplyScalar(Math.exp(-dt*.95));f.v.y-=9.81*dt;f.p.addScaledVector(f.v,dt);const k=1-f.t/f.l;f.tr.heat=k;RIB.emit(f.tr,f.p.x,f.p.y,f.p.z,.35+.65*k);pEmit(FIRE,f.p.x,f.p.y,f.p.z,f.v.x,f.v.y,f.v.z,1.1*k+.3,.4,.05,1,0,k)}}
/* shock wave: a thin bright ring that races outwards, and bends the picture behind it (GRADE) */
const SHK=Array.from({length:5},()=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.ShaderMaterial({uniforms:{uT:{value:0},uFx:AU.uFx},transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,vertexShader:'varying vec2 vU;void main(){vU=uv*2.0-1.0;vec4 c=viewMatrix*modelMatrix*vec4(0.0,0.0,0.0,1.0);float s=length(modelMatrix[0].xyz);gl_Position=projectionMatrix*(c+vec4(position.xy*s,0.0,0.0));}',fragmentShader:'uniform float uT,uFx;varying vec2 vU;void main(){float r=length(vU);float k=smoothstep(0.80,0.95,r)*smoothstep(1.0,0.965,r);gl_FragColor=vec4(vec3(1.0,0.94,0.86)*k*pow(1.0-uT,2.2)*0.55*uFx,1.0);}'}));m.visible=false;m.frustumCulled=false;m.renderOrder=7;m.layers.set(1);scene.add(m);return{m,t:9,sc:1}});let shkI=0;
function shock(p,sc){const s=SHK[shkI=(shkI+1)%SHK.length];s.t=0;s.sc=sc;s.m.position.copy(p)}
function updShock(dt){for(const s of SHK){s.t+=dt;const u=s.t/.42;s.m.visible=u<1;if(u<1){s.m.scale.setScalar(12+190*s.sc*(1-Math.pow(1-u,2.2)));s.m.material.uniforms.uT.value=u}}}

/* ---------- explosion ---------- */
const fx=[];for(let i=0;i<70;i++){const add=i<40,s=sprite(add?new THREE.Color(1,.55,.2):new THREE.Color(.16,.15,.14),1,add);s.visible=false;scene.add(s);fx.push({s,add,life:0})}
function explode(p){
  fx.forEach((f,i)=>{f.s.position.copy(p).add(tv.set(rand(-3,3),rand(-2,3),rand(-3,3)));f.v=new THREE.Vector3(rand(-1,1),rand(-.2,1.2),rand(-1,1)).multiplyScalar(f.add?rand(15,40):rand(5,14));
    f.life=f.max=f.add?rand(.6,1.3):rand(2,3.5);f.size=f.add?rand(6,14):rand(10,22);f.s.visible=true;f.s.material.opacity=1});
}
function updFx(dt){for(const f of fx){if(f.life<=0)continue;f.life-=dt;if(f.life<=0){f.s.visible=false;continue}
  const k=f.life/f.max;f.s.position.addScaledVector(f.v,dt);f.v.multiplyScalar(1-dt*1.5);if(!f.add)f.v.y+=dt*3;
  f.s.scale.setScalar(f.size*(1.6-k*.9));f.s.material.opacity=f.add?k:k*.85}}

/* ---------- race gates (pylons) ---------- */
const pylGeo=new THREE.CylinderGeometry(1.2,1.9,32,24,1,true);pylGeo.translate(0,16,0);
const capGeo=new THREE.SphereGeometry(1.2,24,8,0,Math.PI*2,0,Math.PI/2);capGeo.translate(0,32,0);
const bandGeo=new THREE.CylinderGeometry(1.36,1.43,3,24,1,true);bandGeo.translate(0,26,0);
const pylMat=patch(new THREE.MeshStandardMaterial({color:lin('#ff3b16'),roughness:.55,metalness:0}),false);
const pylNext=patch(new THREE.MeshStandardMaterial({color:lin('#ff3b16'),roughness:.55,metalness:0,emissive:lin('#ff3b16'),emissiveIntensity:.35}),false);
const bandMat=patch(new THREE.MeshStandardMaterial({color:lin('#f3f3f3'),roughness:.5,metalness:0}),false);
const GW=27,GH=36;
let gates=[],lastGateZ=0;
function makeGate(z){
  let x=route(z)+rand(-45,45),th=Math.atan(routeD(z)),lat=new THREE.Vector3(Math.cos(th),0,-Math.sin(th));
  let bL=ground(x-lat.x*GW,z-lat.z*GW),bR=ground(x+lat.x*GW,z+lat.z*GW);
  if(Math.max(bL,bR)>22||Math.abs(bL-bR)>10){x=route(z);bL=ground(x-lat.x*GW,z-lat.z*GW);bR=ground(x+lat.x*GW,z+lat.z*GW)}
  const g=new THREE.Group(),pyl=[];
  [[-1,bL],[1,bR]].forEach(([s,b])=>{
    const p=new THREE.Group();p.position.set(x+lat.x*GW*s,b<=.01?-2:b-.5,z+lat.z*GW*s);
    const body=new THREE.Mesh(pylGeo,pylMat),cap=new THREE.Mesh(capGeo,pylMat),band=new THREE.Mesh(bandGeo,bandMat);
    [body,cap,band].forEach(m=>{m.castShadow=true;p.add(m)});
    const bc=sprite(new THREE.Color(1,.35,.15),26);bc.position.y=GH+4;bc.visible=false;p.add(bc);
    g.add(p);pyl.push({p,body,cap,bc,hit:0});
  });
  scene.add(g);
  const n=new THREE.Vector3(Math.sin(th),0,Math.cos(th));
  const gate={g,pyl,c:new THREE.Vector3(x,0,z),n,lat,top:Math.min(bL,bR)+GH,base:Math.min(bL,bR),sd:null,done:false};
  gates.push(gate);return gate;
}
function clearGates(){gates.forEach(g=>scene.remove(g.g));gates=[]}

/* ---------- sound: js/audio.js ---------- */
const AUD=window.SCAudio();AUD.vol.music=S.music*.85;AUD.vol.sfx=S.sfx*1.1;AUD.vol.voice=(S.voice===undefined?.8:S.voice)*2.6;

/* ---------- particles: fire, smoke, sparks, tracers ---------- */
const fireTex=(()=>{const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d');x.globalCompositeOperation='lighter';
  for(let i=0;i<46;i++){const a=rand(0,6.283),r=Math.sqrt(Math.random())*30,px=64+Math.cos(a)*r,py=64+Math.sin(a)*r,R=rand(14,34),g=x.createRadialGradient(px,py,0,px,py,R);
    g.addColorStop(0,'rgba(255,255,255,.22)');g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.fillRect(0,0,128,128)}
  const im=x.getImageData(0,0,128,128),d=im.data;for(let i=0;i<128*128;i++){const px=i%128-64,py=(i/128|0)-64,f=Math.max(0,1-Math.hypot(px,py)/62);const v=Math.min(255,d[i*4]*f*1.3);d[i*4]=d[i*4+1]=d[i*4+2]=v;d[i*4+3]=v}
  x.putImageData(im,0,0);return new THREE.CanvasTexture(c)})();
const smokeTex=(()=>{const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d');
  for(let i=0;i<70;i++){const a=rand(0,6.283),r=Math.sqrt(Math.random())*34,px=64+Math.cos(a)*r,py=64+Math.sin(a)*r,R=rand(10,28),g=x.createRadialGradient(px,py,0,px,py,R);
    g.addColorStop(0,'rgba(255,255,255,.16)');g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.fillRect(0,0,128,128)}
  const im=x.getImageData(0,0,128,128),d=im.data;for(let i=0;i<128*128;i++){const px=i%128-64,py=(i/128|0)-64,f=sstep(62,20,Math.hypot(px,py));d[i*4]=d[i*4+1]=d[i*4+2]=255;d[i*4+3]=Math.min(255,d[i*4+3]*f*1.6)}
  x.putImageData(im,0,0);return new THREE.CanvasTexture(c)})();
function makePS(n,tex,additive){
  const base=new THREE.PlaneGeometry(1,1),g=new THREE.InstancedBufferGeometry();
  g.index=base.index;g.setAttribute('position',base.attributes.position);g.setAttribute('uv',base.attributes.uv);
  const A={pos:new Float32Array(n*3),sz:new Float32Array(n),rot:new Float32Array(n),col:new Float32Array(n*4)};
  g.setAttribute('iPos',new THREE.InstancedBufferAttribute(A.pos,3));g.setAttribute('iSize',new THREE.InstancedBufferAttribute(A.sz,1));
  g.setAttribute('iRot',new THREE.InstancedBufferAttribute(A.rot,1));g.setAttribute('iCol',new THREE.InstancedBufferAttribute(A.col,4));
  ['iPos','iSize','iRot','iCol'].forEach(k=>g.attributes[k].setUsage(THREE.DynamicDrawUsage));g.instanceCount=0;
  const m=new THREE.ShaderMaterial({uniforms:Object.assign({},AU,{map:{value:tex}}),transparent:true,depthWrite:false,blending:additive?THREE.AdditiveBlending:THREE.NormalBlending,
    vertexShader:'attribute vec3 iPos;attribute float iSize,iRot;attribute vec4 iCol;varying vec2 vUv;varying vec4 vC;varying vec3 vW;void main(){vUv=uv;vC=iCol;vW=iPos;vec4 mv=viewMatrix*vec4(iPos,1.0);float c=cos(iRot),s=sin(iRot);mv.xy+=mat2(c,s,-s,c)*position.xy*iSize;gl_Position=projectionMatrix*mv;}',
    fragmentShader:GL_SKY+'uniform sampler2D map;varying vec2 vUv;varying vec4 vC;varying vec3 vW;void main(){vec4 t=texture2D(map,vUv);'+
      (additive?'float fo=exp(-length(vW-cameraPosition)*0.00022);gl_FragColor=vec4(vC.rgb*t.r*vC.a*fo*2.4*uFx,1.0);'
               :'gl_FragColor=vec4(applyAtmo(vC.rgb*uDayK*1.2,vW),t.a*vC.a);')+'\n#include <tonemapping_fragment>\n#include <encodings_fragment>\n}'});
  const mesh=new THREE.Mesh(g,m);mesh.frustumCulled=false;mesh.renderOrder=additive?6:5;scene.add(mesh);
  const S2={n,A,g,mesh,cnt:0,px:new Float32Array(n),py:new Float32Array(n),pz:new Float32Array(n),vx:new Float32Array(n),vy:new Float32Array(n),vz:new Float32Array(n),
    age:new Float32Array(n),life:new Float32Array(n),s0:new Float32Array(n),s1:new Float32Array(n),k:new Uint8Array(n),sh:new Float32Array(n),a0:new Float32Array(n),r0:new Float32Array(n),rv:new Float32Array(n)};
  return S2;
}
const FIRE=makePS(3200,fireTex,true),SMOKE=makePS(3200,smokeTex,false);
function pEmit(S2,x,y,z,vx,vy,vz,s0,s1,life,k,sh,a0){
  if(S2===SMOKE&&FX.ok){fbEmit(SMK,x,y,z,vx,vy,vz,s0*1.15,s1*1.1,life,Math.min(1,(a0==null?1:a0)*1.05),Math.min(.8,(sh||0)*.9+.02),0,1,0,0,0,1.1,2.2,1);return}
  if(S2.cnt>=S2.n)return;const i=S2.cnt++;
  S2.px[i]=x;S2.py[i]=y;S2.pz[i]=z;S2.vx[i]=vx;S2.vy[i]=vy;S2.vz[i]=vz;S2.age[i]=0;S2.life[i]=life;S2.s0[i]=s0;S2.s1[i]=s1;S2.k[i]=k|0;S2.sh[i]=sh||0;S2.a0[i]=a0==null?1:a0;S2.r0[i]=rand(0,6.283);S2.rv[i]=rand(-1,1);
}
const fc0=[1,.93,.7],fc1=[1,.5,.13],fc2=[.75,.17,.04],fc3=[.08,.04,.03];
const smL=new THREE.Color();
function pUpdate(S2,dt,fire){
  const A=S2.A;let w=0;smL.copy(sunLight.color).multiplyScalar(sunLight.intensity*.07).add(tcol.setRGB(.25,.27,.3));
  for(let i=0;i<S2.cnt;i++){
    const age=S2.age[i]+dt;if(age>=S2.life[i])continue;
    const t=age/S2.life[i],k=S2.k[i];
    let vx=S2.vx[i],vy=S2.vy[i],vz=S2.vz[i];
    const drag=fire?(k===1?.4:2.2):1.1;const dm=Math.exp(-drag*dt);vx*=dm;vy*=dm;vz*=dm;
    if(fire){vy+=(k===1?-9.8:6)*dt}else vy+=2.2*dt;
    const px=S2.px[i]+vx*dt,py=S2.py[i]+vy*dt,pz=S2.pz[i]+vz*dt;
    S2.px[w]=px;S2.py[w]=py;S2.pz[w]=pz;S2.vx[w]=vx;S2.vy[w]=vy;S2.vz[w]=vz;S2.age[w]=age;S2.life[w]=S2.life[i];S2.s0[w]=S2.s0[i];S2.s1[w]=S2.s1[i];S2.k[w]=k;S2.sh[w]=S2.sh[i];S2.a0[w]=S2.a0[i];S2.r0[w]=S2.r0[i];S2.rv[w]=S2.rv[i];
    A.pos[w*3]=px;A.pos[w*3+1]=py;A.pos[w*3+2]=pz;
    const ss=S2.s0[i]+(S2.s1[i]-S2.s0[i])*(fire?Math.sqrt(t):1-(1-t)*(1-t));A.sz[w]=ss;A.rot[w]=S2.r0[i]+S2.rv[i]*age*(fire?1.5:.35);
    if(fire){
      let c;if(k===1){c=fc0;A.col[w*4]=3;A.col[w*4+1]=2.4;A.col[w*4+2]=1.2;A.col[w*4+3]=(1-t)*S2.a0[i]}
      else{const a=t<.12?[fc0,fc1,t/.12]:t<.55?[fc1,fc2,(t-.12)/.43]:[fc2,fc3,(t-.55)/.45];const q=a[2],m2=t<.12?3.2:t<.55?2.2:1.2;
        A.col[w*4]=(a[0][0]+(a[1][0]-a[0][0])*q)*m2;A.col[w*4+1]=(a[0][1]+(a[1][1]-a[0][1])*q)*m2;A.col[w*4+2]=(a[0][2]+(a[1][2]-a[0][2])*q)*m2;A.col[w*4+3]=Math.pow(1-t,.7)*S2.a0[i]}
    }else{
      const sh=S2.sh[i];A.col[w*4]=sh*smL.r;A.col[w*4+1]=sh*smL.g;A.col[w*4+2]=sh*smL.b;A.col[w*4+3]=Math.min(1,t*8)*Math.pow(1-t,1.4)*S2.a0[i];
    }
    w++;
  }
  S2.cnt=w;S2.g.instanceCount=w;['iPos','iSize','iRot','iCol'].forEach(k=>{const at=S2.g.attributes[k];at.needsUpdate=true;at.updateRange.count=w*at.itemSize});
}
/* ---------- simulated fire: flipbooks baked offline from a 2D/3D fluid sim (fx/*.webp) ----------
   flame.webp: looping flame column; boom.webp: one-shot fireball; smoke.webp: lit volumetric puff.
   Data channels are coloured here: R = temperature/density, G = soot or top light, B = light from below. */
const FX={ok:false};
const FXU={uSun:{value:new THREE.Color(1,1,1)},uAmb:{value:new THREE.Color(.25,.27,.3)},uFire:{value:[0,1,2,3].map(()=>new THREE.Vector4(0,-1e6,0,0))}};
const GL_FB=`uniform sampler2D map;uniform vec2 uGrid;uniform float uFrames,uLoop;
vec3 fbS(vec2 uv,float f){float c=mod(f,uGrid.x),r=floor(f/uGrid.x);return texture2D(map,vec2((c+uv.x)/uGrid.x,(uGrid.y-r-1.0+uv.y)/uGrid.y)).rgb;}
vec3 fb(vec2 uv,float fr){float f0=floor(fr),t=fr-f0;float f1=uLoop>0.5?mod(f0+1.0,uFrames):min(f0+1.0,uFrames-1.0);return mix(fbS(uv,f0),fbS(uv,f1),t);}
vec3 bbody(float t){t=clamp(t,0.0,1.0);vec3 c=mix(vec3(.42,.025,.0),vec3(1.,.24,.02),smoothstep(.0,.33,t));c=mix(c,vec3(1.,.52,.1),smoothstep(.28,.6,t));return mix(c,vec3(1.,.82,.46),smoothstep(.58,.98,t));}
`;
function makeFB(n,tex,mode,opt){
  const base=new THREE.PlaneGeometry(1,1),g=new THREE.InstancedBufferGeometry();g.index=base.index;g.setAttribute('position',base.attributes.position);g.setAttribute('uv',base.attributes.uv);
  const A={pos:new Float32Array(n*3),dir:new Float32Array(n*3),sz:new Float32Array(n*2),rot:new Float32Array(n),fr:new Float32Array(n),col:new Float32Array(n*4)};
  const AT=[['iPos',A.pos,3],['iDir',A.dir,3],['iSize',A.sz,2],['iRot',A.rot,1],['iFr',A.fr,1],['iCol',A.col,4]];
  AT.forEach(([k,a,s])=>g.setAttribute(k,new THREE.InstancedBufferAttribute(a,s).setUsage(THREE.DynamicDrawUsage)));g.instanceCount=0;
  const fire=mode!=='smoke';
  const m=new THREE.ShaderMaterial({uniforms:Object.assign({},AU,FXU,{map:{value:tex},uGrid:{value:new THREE.Vector2(8,8)},uFrames:{value:64},uLoop:{value:opt.loop?1:0},uAnchor:{value:opt.anchor||0}}),
    transparent:true,depthWrite:false,blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcAlphaFactor,blendEquation:THREE.AddEquation,
    vertexShader:`uniform float uAnchor,uFx;uniform vec4 uFire[4];attribute vec3 iPos,iDir;attribute vec2 iSize;attribute float iRot,iFr;attribute vec4 iCol;
      varying vec2 vUv;varying vec4 vC;varying vec3 vW,vGlow;varying float vFr;
      void main(){vUv=uv;vC=iCol;vW=iPos;vFr=iFr;vec4 mv=viewMatrix*vec4(iPos,1.0);vec3 dv=(viewMatrix*vec4(iDir,0.0)).xyz;float a=iRot;
        if(length(dv.xy)>1e-3)a+=atan(-dv.x,dv.y);float c=cos(a),s=sin(a);vec2 q=position.xy;q.y+=uAnchor;q*=iSize;mv.xy+=mat2(c,s,-s,c)*q;
        vGlow=vec3(0.0);for(int i=0;i<4;i++){vec3 d=iPos-uFire[i].xyz;vGlow+=vec3(1.0,.4,.11)*uFire[i].w/(1.0+dot(d,d)/(420.0*max(uFire[i].w,.05)));}vGlow*=uFx*0.38;
        gl_Position=projectionMatrix*mv;}`,
    fragmentShader:GL_SKY+GL_FB+`uniform vec3 uSun,uAmb;varying vec2 vUv;varying vec4 vC;varying vec3 vW,vGlow;varying float vFr;
      void main(){vec3 d=fb(vUv,vFr);`+(fire?
      `float T=clamp(d.r*vC.w,0.0,1.0);vec3 em=bbody(T)*pow(T,2.4)*vC.x*1.35*vC.z*(1.0+7.0*T*T)*uFx;float a=clamp(d.g*vC.y*vC.z,0.0,1.0);
       vec3 sc=vec3(.032,.029,.027)*(uAmb+uSun*.5+vGlow*.6)+vec3(1.,.4,.11)*d.b*smoothstep(.03,.3,d.r)*vC.x*.012;
       float fo=exp(-length(vW-cameraPosition)*0.00016);gl_FragColor=vec4(applyAtmo(sc,vW)*a+em*fo,a);`
      :`vec2 ed=min(vUv,1.0-vUv);float a=clamp(d.r*vC.y,0.0,1.0)*smoothstep(0.0,0.09,min(ed.x,ed.y));float su=clamp(uSunDir.y*3.0+.15,0.0,1.0);
       vec3 lit=vec3(vC.x)*(uSun*d.g*su+uAmb*(.42+.58*d.g)+vGlow*(.3+.7*d.b)*vC.z*1.6);
       gl_FragColor=vec4(applyAtmo(lit,vW)*a,a);`)+`\n#include <tonemapping_fragment>\n#include <encodings_fragment>\n}`});
  const mesh=new THREE.Mesh(g,m);mesh.frustumCulled=false;mesh.renderOrder=opt.order;scene.add(mesh);
  const F=()=>new Float32Array(n);
  return {n,A,g,mesh,cnt:0,loop:!!opt.loop,fire,fps:opt.fps||30,ord:[],px:F(),py:F(),pz:F(),vx:F(),vy:F(),vz:F(),age:F(),life:F(),s0:F(),s1:F(),a0:F(),sh:F(),heat:F(),asp:F(),
    dx:F(),dy:F(),dz:F(),drag:F(),buoy:F(),gl:F(),r0:F(),rv:F(),fo:F(),dist:F()};
}
function fbEmit(P,x,y,z,vx,vy,vz,s0,s1,life,a0,sh,heat,asp,dx,dy,dz,drag,buoy,gl,rot){
  if(P.cnt>=P.n)return;const i=P.cnt++;
  P.px[i]=x;P.py[i]=y;P.pz[i]=z;P.vx[i]=vx;P.vy[i]=vy;P.vz[i]=vz;P.age[i]=0;P.life[i]=life;P.s0[i]=s0;P.s1[i]=s1;P.a0[i]=a0;P.sh[i]=sh;P.heat[i]=heat;P.asp[i]=asp;
  P.dx[i]=dx;P.dy[i]=dy;P.dz[i]=dz;P.drag[i]=drag;P.buoy[i]=buoy;P.gl[i]=gl;P.r0[i]=rot==null?rand(-.25,.25):rot;P.rv[i]=rand(-.12,.12);P.fo[i]=rand(0,64);
}
function fbUpdate(P,dt){
  let w=0;const cx=camera.position.x,cy=camera.position.y,cz=camera.position.z;
  for(let i=0;i<P.cnt;i++){
    const age=P.age[i]+dt;if(age>=P.life[i])continue;
    const dm=Math.exp(-P.drag[i]*dt);const vx=P.vx[i]*dm,vy=P.vy[i]*dm+P.buoy[i]*dt,vz=P.vz[i]*dm;
    const x=P.px[i]+vx*dt,y=P.py[i]+vy*dt,z=P.pz[i]+vz*dt;
    if(w!==i){for(const k of ['life','s0','s1','a0','sh','heat','asp','dx','dy','dz','drag','buoy','gl','r0','rv','fo'])P[k][w]=P[k][i]}
    P.px[w]=x;P.py[w]=y;P.pz[w]=z;P.vx[w]=vx;P.vy[w]=vy;P.vz[w]=vz;P.age[w]=age;
    P.dist[w]=(x-cx)*(x-cx)+(y-cy)*(y-cy)+(z-cz)*(z-cz);w++;
  }
  P.cnt=w;const o=P.ord;o.length=w;for(let i=0;i<w;i++)o[i]=i;const D=P.dist;o.sort((a,b)=>D[b]-D[a]);
  const A=P.A;
  for(let j=0;j<w;j++){const i=o[j],t=P.age[i]/P.life[i];
    A.pos[j*3]=P.px[i];A.pos[j*3+1]=P.py[i];A.pos[j*3+2]=P.pz[i];A.dir[j*3]=P.dx[i];A.dir[j*3+1]=P.dy[i];A.dir[j*3+2]=P.dz[i];
    const s=P.s0[i]+(P.s1[i]-P.s0[i])*(1-(1-t)*(1-t));A.sz[j*2]=s;A.sz[j*2+1]=s*P.asp[i];A.rot[j]=P.r0[i]+P.rv[i]*P.age[i];
    A.fr[j]=P.loop?(P.fo[i]+P.age[i]*P.fps)%64:Math.min(63.99,t*64);
    let env;
    if(P.fire){env=P.loop?sstep(0,.14,t)*(1-sstep(.55,1,t)):1-sstep(.82,1,t);A.col[j*4]=P.a0[i];A.col[j*4+1]=P.sh[i];A.col[j*4+2]=env;A.col[j*4+3]=P.heat[i]}
    else{env=Math.min(1,t*7)*(1-sstep(.55,1,t));A.col[j*4]=P.sh[i];A.col[j*4+1]=P.a0[i]*env;A.col[j*4+2]=P.gl[i];A.col[j*4+3]=0}
  }
  P.g.instanceCount=w;for(const k of ['iPos','iDir','iSize','iRot','iFr','iCol']){const at=P.g.attributes[k];at.needsUpdate=true;at.updateRange.count=w*at.itemSize}
}
let FLM=null,BOOM=null,SMK=null;
{const L=new THREE.TextureLoader();let left=4;const T={};
 const ld=f=>L.load((window.FXDATA&&window.FXDATA[f])||('fx/'+f+'.webp'),t=>{t.anisotropy=4;T[f]=t;if(--left===0){FLM=makeFB(700,T.flame,'fire',{loop:1,anchor:.42,order:6,fps:34});BOOM=makeFB(160,T.boom,'fire',{order:7});SMK=makeFB(2600,T.smoke,'smoke',{order:5});makeBlasts(T.crash);FX.ok=true}},undefined,()=>console.warn('fire textures unavailable, using simple fire'));
 ['flame','boom','smoke','crash'].forEach(ld)}
/* the big one: a real 3D fuel explosion (BlenderKit, simulated smoke and fire), played back as pictures that hold fire,
   smoke and sunlight separately, so it is lit like everything around it by day and glows by night */
const BLAST=[],TRL=[],_blp=new THREE.Vector3(),_blv=new THREE.Vector3();
function makeBlasts(tex){tex.generateMipmaps=true;tex.minFilter=THREE.LinearMipmapLinearFilter;const g=new THREE.PlaneGeometry(1,1);g.translate(0,.5,0);
  for(let i=0;i<9;i++){const m=new THREE.ShaderMaterial({uniforms:Object.assign({map:{value:tex},uF:{value:0},uW:{value:50},uMir:{value:1},uO:{value:1}},AU,FXU),transparent:true,depthWrite:false,blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcAlphaFactor,blendEquation:THREE.AddEquation,
    vertexShader:`uniform float uW,uMir,uF;varying vec2 vUv;varying vec3 vP;void main(){vUv=vec2(uMir>0.0?uv.x:1.0-uv.x,uv.y);vec3 c=(modelMatrix*vec4(0.0,0.0,0.0,1.0)).xyz,V=normalize(cameraPosition-c),R=normalize(vec3(V.z,0.0,-V.x)+vec3(1e-5,0.0,0.0)),U=normalize(mix(vec3(0.0,1.0,0.0),cross(V,R),clamp(V.y*V.y*1.1,0.0,0.85)));
      float w=uW*(uF<59.5?1.0:1.3636);vP=c+R*position.x*w+U*(position.y*w-0.02*uW)+V*uW*0.24;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.0);}`,
    fragmentShader:GL_SKY+`uniform sampler2D map;uniform float uF,uO;uniform vec3 uSun,uAmb;varying vec2 vUv;varying vec3 vP;
      vec4 cell(float f,vec2 u,float b){u=clamp(u,0.004,0.996);float c=mod(f,12.0),r=floor(f/12.0);return texture2D(map,vec2((c+u.x)/12.0,(7.0-r+u.y)/8.0),b);}
      void main(){float f=clamp(uF,0.0,95.0),a=floor(f),b=min(a+1.0,95.0),k=a==59.0?0.0:f-a;vec4 t=mix(cell(a,vUv,0.0),cell(b,vUv,0.0),k);float gl=mix(cell(a,vUv,4.0).r,cell(b,vUv,4.0).r,k);
        float R=t.r,lo=smoothstep(0.0,0.11,vUv.y+0.05*sin(vUv.x*31.0)*sin(vUv.x*13.0+1.0)),A=smoothstep(0.02,0.95,t.g)*uO*lo;vec3 hot=mix(vec3(0.85,0.09,0.01),vec3(1.0,0.36,0.06),smoothstep(0.10,0.42,R));hot=mix(hot,vec3(1.0,0.74,0.34),smoothstep(0.40,0.72,R));hot=mix(hot,vec3(1.0,0.93,0.76),smoothstep(0.70,0.95,R));
        vec3 em=hot*pow(R,1.9)*8.5*uFx*uO*lo;vec3 sm=vec3(0.078,0.073,0.068)*(uSun*t.b*2.6+uAmb*(0.7+0.9*t.b))+vec3(1.0,0.34,0.08)*gl*0.55*uFx;
        gl_FragColor=vec4(applyAtmo(sm,vP)*A+em,A);\n#include <tonemapping_fragment>\n#include <encodings_fragment>\n}`});
    const o=new THREE.Mesh(g,m);o.frustumCulled=false;o.visible=false;o.renderOrder=8;scene.add(o);BLAST.push({o,m,t:-1,d:0})}}
function blast(p,sc){
  const y=Math.max(H(p.x,p.z),0);const put=(dx,dz,w,d,mir)=>{let b=BLAST.find(q=>q.t<0);if(!b)return;b.t=0;b.d=d;b.o.position.set(p.x+dx,clamp(Math.max(H(p.x+dx,p.z+dz),0),y-5,y+5)-.5,p.z+dz);b.m.uniforms.uW.value=w;b.m.uniforms.uMir.value=mir;b.o.visible=false};
  put(0,0,62*sc,0,Math.random()<.5?1:-1);put(rand(-9,9)*sc,rand(-9,9)*sc,40*sc,.14,-1);put(rand(-15,15)*sc,rand(-15,15)*sc,33*sc,.32,1);
  /* dust racing outwards along the ground */
  for(let i=0;i<34;i++){const a=i/34*6.283+rand(-.1,.1),v=rand(34,58)*sc,d0=rand(13,18)*sc;fbEmit(SMK,p.x+Math.cos(a)*d0,clamp(H(p.x+Math.cos(a)*d0,p.z+Math.sin(a)*d0),y-9,y+9)+2,p.z+Math.sin(a)*d0,Math.cos(a)*v,rand(.5,3),Math.sin(a)*v,rand(6,9)*sc,rand(20,32)*sc,rand(2.4,4.2),rand(.45,.7),rand(.16,.26),0,1,0,0,0,1.9,.4,1)}
  /* burning pieces thrown high, trailing smoke */
  fragments(_blp.set(p.x,y+3,p.z),9,sc*1.25,_blv.set(0,34,0));
  _fd.copy(camera.position).sub(p).normalize();boomLight.position.set(p.x+_fd.x*26,y+22*sc,p.z+_fd.z*26);boomL=Math.max(boomL,15*sc);
}
function updBlasts(dt){
  for(const b of BLAST){if(b.t<0)continue;b.t+=dt;const t=b.t-b.d;if(t<0)continue;const f=t<.12?t*50:t<2.75?6+(t-.12)*20.2:59.2+(t-2.75)*4.6;if(f>=95){b.t=-1;b.o.visible=false;continue}b.o.visible=true;b.m.uniforms.uF.value=f;b.m.uniforms.uO.value=1-sstep(74,95,f);if(f<52)addFireSrc(b.o.position.x,b.o.position.y+12,b.o.position.z,5*(1-f/60))}
  for(let i=TRL.length-1;i>=0;i--){const q=TRL[i];q.t+=dt;q.vy-=16*dt;const dr=Math.exp(-dt*.35);q.vx*=dr;q.vz*=dr;q.x+=q.vx*dt;q.y+=q.vy*dt;q.z+=q.vz*dt;const g=H(q.x,q.z);if(q.t>q.l||q.y<g){TRL.splice(i,1);continue}
    q.k+=dt*34;while(q.k>1){q.k--;const h=1-q.t/q.l;fbEmit(SMK,q.x,q.y,q.z,q.vx*.12,q.vy*.12,q.vz*.12,1.2*q.s,rand(5,8)*q.s,rand(1.6,2.8),.62*h+.15,rand(.05,.10),0,1,0,0,0,1,.8,1);if(h>.35)pEmit(FIRE,q.x,q.y,q.z,q.vx*.3,q.vy*.3,q.vz*.3,1.7*q.s,.5,.22,0,0,1)}}
}
/* fire sources this frame -> flickering lights + orange glow on nearby smoke */
const fireSrc=[],fireL=[0,1].map(()=>{const l=new THREE.PointLight(0xff8a3a,0,170,2);scene.add(l);return l});
function addFireSrc(x,y,z,I){if(fireSrc.length<24)fireSrc.push([x,y,z,I])}
function updFireLights(){
  const c=camera.position,tm=performance.now()/1000;
  fireSrc.sort((a,b)=>(b[3]*1e6/(1+(a[0]-c.x)**2+(a[1]-c.y)**2+(a[2]-c.z)**2))-(a[3]*1e6/(1+(b[0]-c.x)**2+(b[1]-c.y)**2+(b[2]-c.z)**2)));
  for(let i=0;i<4;i++){const f=fireSrc[i],u=FXU.uFire.value[i];if(f){const fl=.78+.22*Math.sin(tm*21+i*3)*Math.sin(tm*7.3+i);u.set(f[0],f[1],f[2],f[3]*fl)}else u.set(0,-1e6,0,0)}
  for(let i=0;i<2;i++){const f=fireSrc[i];if(f){const fl=.7+.3*Math.sin(tm*23+i*5)*Math.sin(tm*6.1+i*2);fireL[i].position.set(f[0],f[1]+3,f[2]);fireL[i].intensity=f[3]*2.6*fl*AU.uFx.value*1.5}else fireL[i].intensity=0}
  fireSrc.length=0;
  FXU.uSun.value.copy(sunLight.color).multiplyScalar(sunLight.intensity*.3);
}
/* a burning point: flames streaming with the airflow, then black smoke */
const _fd=new THREE.Vector3();
function burnPoint(x,y,z,v,dt,rate,heavy,flame,nosmk){
  const spd=v.length();_fd.copy(v).multiplyScalar(-1/Math.max(spd,1));_fd.y+=Math.max(.35,1.2-spd/40);_fd.normalize();
  const k=heavy?1.45:1,st=Math.min(spd/55,2.4);
  let n=Math.floor(rate*.42*dt+Math.random());
  if(flame)for(let i=0;i<n;i++)fbEmit(FLM,x+rand(-.6,.6)*k,y+rand(-.4,.4),z+rand(-.6,.6)*k,v.x*.9+rand(-1.5,1.5),v.y*.9+rand(0,2),v.z*.9+rand(-1.5,1.5),
    rand(3,4.4)*k,rand(4.2,6)*k,rand(.38,.62),rand(7,10),.65,rand(.92,1.08),2+st,_fd.x,_fd.y,_fd.z,1.2,3,0,rand(-.18,.18));
  n=nosmk?0:Math.floor(rate*.5*dt+Math.random());
  for(let i=0;i<n;i++)fbEmit(SMK,x+rand(-1,1)*k,y+rand(0,1),z+rand(-1,1)*k,v.x*.42+rand(-2,2),v.y*.42+rand(1,3),v.z*.42+rand(-2,2),
    rand(3,5)*k,rand(16,30)*k,rand(3,6),rand(.75,.95),heavy?rand(.035,.07):rand(.12,.22),0,1,0,0,0,.75,2.2,1);
  if(flame)addFireSrc(x,y,z,heavy?2.4:1.3);
}
/* wreckage burning on the ground: tall flames and a thick black smoke column */
const wrecks=[];
function addWreck(p,I){if(wrecks.length>=6)wrecks.shift();wrecks.push({x:p.x,y:p.y,z:p.z,I,t:0})}
function updWrecks(dt){
  for(let i=wrecks.length-1;i>=0;i--){const w=wrecks[i];w.t+=dt;
    const I=w.I*(1-sstep(16,32,w.t))*(w.t<1.2?w.t/1.2:1);if(I<=.01&&w.t>1.2||w.z>camera.position.z+3000){wrecks.splice(i,1);continue}
    let n=Math.floor(16*I*dt+Math.random());
    for(let k=0;k<n;k++){const a=rand(0,6.283),r=Math.sqrt(Math.random())*4.5*w.I;
      fbEmit(FLM,w.x+Math.cos(a)*r,w.y-.5,w.z+Math.sin(a)*r,rand(-.6,.6),rand(.6,1.6),rand(-.6,.6),rand(8,12)*I,rand(10,15)*I,rand(1.4,2.4),rand(7,9.5),.7,rand(.9,1.05),2,0,1,0,.6,.8,0,rand(-.12,.12))}
    n=Math.floor(7*I*dt+Math.random());
    for(let k=0;k<n;k++)fbEmit(SMK,w.x+rand(-3,3),w.y+5*I,w.z+rand(-3,3),rand(-1,1)+2.2,rand(6,10),rand(-1,1),rand(7,11)*I,rand(38,70)*I,rand(8,13),rand(.8,.95),rand(.03,.065),0,1,0,0,0,.35,1.2,1);
    addFireSrc(w.x,w.y+3,w.z,2.8*I);
  }
}
/* tracers: glowing streaks between two points */
const TRN=1500,trG=new THREE.InstancedBufferGeometry();
{const b=new THREE.PlaneGeometry(1,1);trG.index=b.index;trG.setAttribute('position',b.attributes.position);
 ['iA','iB'].forEach(k=>trG.setAttribute(k,new THREE.InstancedBufferAttribute(new Float32Array(TRN*3),3).setUsage(THREE.DynamicDrawUsage)));
 trG.setAttribute('iW',new THREE.InstancedBufferAttribute(new Float32Array(TRN),1).setUsage(THREE.DynamicDrawUsage));
 trG.setAttribute('iC',new THREE.InstancedBufferAttribute(new Float32Array(TRN*3),3).setUsage(THREE.DynamicDrawUsage));trG.instanceCount=0}
const trU={uView:{value:new THREE.Vector2(1,1)}};
const trMesh=new THREE.Mesh(trG,new THREE.ShaderMaterial({uniforms:trU,side:THREE.DoubleSide,transparent:true,depthWrite:false,blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcAlphaFactor,blendEquation:THREE.AddEquation,
  vertexShader:'uniform vec2 uView;attribute vec3 iA,iB,iC;attribute float iW;varying vec4 vQ;varying vec3 vC;void main(){mat4 pv=projectionMatrix*viewMatrix;vec4 ca=pv*vec4(iA,1.0),cb=pv*vec4(iB,1.0);if(cb.w<0.1)cb=mix(ca,cb,(ca.w-0.1)/max(ca.w-cb.w,1e-4));vec4 c=mix(cb,ca,position.y+0.5);vec2 sa=ca.xy/max(ca.w,0.1),sb=cb.xy/max(cb.w,0.1);vec2 dd=(sa-sb)*uView;vec2 dr=length(dd)>0.5?normalize(dd):vec2(1.0,0.0);vec2 nr=vec2(-dr.y,dr.x);float px=iW*(6.0+520.0/max(c.w,14.0));c.xy+=(nr*position.x*2.0+dr*position.y*2.0)*px/uView*c.w;float L=length(dd);vQ=vec4(position.x*2.0,position.y<0.0?-1.0:L/px+1.0,L/px,1.0)*c.w;vC=iC;gl_Position=c;}',
  fragmentShader:'varying vec4 vQ;varying vec3 vC;void main(){vec3 q=vQ.xyz/vQ.w;float d=length(vec2(q.x,q.y-clamp(q.y,0.0,q.z)));if(d>1.0)discard;float k=(exp(-d*d*5.0)-0.0067)*(0.25+0.75*clamp(q.y/max(q.z,1e-3),0.0,1.0));\n/* a hot core in a coloured glow; it covers the bright sky behind it, so the colour survives in daylight */\nfloat m=max(vC.r,max(vC.g,vC.b)),co=pow(k,2.6);gl_FragColor=vec4(vC*k+vec3(0.9,0.72,0.42)*m*co*0.55,min(k*1.25,1.0)*smoothstep(0.0,1.2,m));\n#include <tonemapping_fragment>\n#include <encodings_fragment>\n}'}));
trMesh.material.blendSrcAlpha=THREE.ZeroFactor;trMesh.material.blendDstAlpha=THREE.OneMinusSrcAlphaFactor;trMesh.material.userData.ka=1;trMesh.frustumCulled=false;trMesh.renderOrder=7;scene.add(trMesh);
/* explosions */
const boomLight=new THREE.PointLight(0xff9a4a,0,520,2);scene.add(boomLight);let boomL=0;
function fireball(p,sc,v){
  v=v||tv3.set(0,0,0);sc*=1+clamp((p.distanceTo(camera.position)-250)/1300,0,.75);
  if(FX.ok){
    const gy=Math.max(H(p.x,p.z),0),big=sc>=.85&&p.y-gy<28&&BLAST.length&&!BLAST.some(b=>b.t>=0&&b.t<.6&&b.o.position.distanceTo(p)<70);if(big)blast(p,sc*(sc>1.2?1.12:.8));
    const air=!big&&p.y-gy>30,nb=big?0:Math.round(air?3+4*sc:4+7*sc);if(sc>=.5){shock(p,sc);SWV.push({x:p.x,y:p.y,z:p.z,t:0,s:sc});if(SWV.length>2)SWV.shift();fragments(p,Math.round((big?5:7)*sc+3),Math.min(1.5,sc),v)}sparks(p,Math.round(46*sc),50,210,v.x*.5,v.y*.5,v.z*.5,.35,1.25);
    for(let i=0;i<nb;i++){const a=rand(0,6.283),b=rand(-.25,.9),r=Math.sqrt(1-b*b),s=rand(3,12)*sc;
      fbEmit(BOOM,p.x+rand(-3,3)*sc,p.y+rand(-2,3)*sc,p.z+rand(-3,3)*sc,Math.cos(a)*r*s+v.x*.22,b*s+v.y*.22+2,Math.sin(a)*r*s+v.z*.22,rand(9,15)*sc,rand(24,37)*sc,air?rand(1.4,2.3):rand(1.9,2.9),air?rand(13,19):rand(7,10),1,rand(.95,1.15),1,0,0,0,1.5,2.8,0,rand(0,6.283))}
    for(let i=0;i<10*sc;i++){const a=rand(0,6.283),b=rand(-.1,1),r=Math.sqrt(1-b*b),s=rand(12,34),vx=Math.cos(a)*r*s,vy=b*s,vz=Math.sin(a)*r*s;
      fbEmit(FLM,p.x,p.y,p.z,vx+v.x*.3,vy+v.y*.3,vz+v.z*.3,rand(4,7)*sc,rand(7,12)*sc,rand(.6,1.1),9,.7,1.05,2.2,-vx,-vy+6,-vz,1.6,4,0,0)}
    pEmit(FIRE,p.x,p.y,p.z,v.x*.4,v.y*.4,v.z*.4,16*sc,46*sc,.085,0,0,.9);pEmit(FIRE,p.x,p.y,p.z,v.x*.4,v.y*.4,v.z*.4,8*sc,20*sc,.16,0,0,1);
    for(let i=0;i<(air?9:16)*sc;i++){const a=rand(0,6.283),b=rand(-.1,1),s=rand(3,14)*sc,r=Math.sqrt(1-b*b);
      fbEmit(SMK,p.x+rand(-4,4)*sc,p.y+rand(-2,4)*sc,p.z+rand(-4,4)*sc,Math.cos(a)*r*s+v.x*.15,b*s+3,Math.sin(a)*r*s+v.z*.15,rand(10,16)*sc,rand(40,70)*sc,rand(6,10),rand(.85,.95),rand(.035,.08),0,1,0,0,0,.8,2.5,1)}
    addFireSrc(p.x,p.y,p.z,4*sc);
    boomLight.position.copy(p);boomL=Math.max(boomL,7*sc);
    const d=p.distanceTo(camera.position);shake=Math.max(shake,clamp(1.2-d/900,0,1)*sc);
    boomAt(p,sc);
    return;
  }
  for(let i=0;i<70*sc;i++){const a=rand(0,6.283),b=rand(-.4,1),s=rand(8,48)*sc,r=Math.sqrt(1-b*b);
    pEmit(FIRE,p.x+rand(-2,2)*sc,p.y+rand(-2,2)*sc,p.z+rand(-2,2)*sc,Math.cos(a)*r*s+v.x*.3,b*s+v.y*.3,Math.sin(a)*r*s+v.z*.3,rand(5,10)*sc,rand(16,30)*sc,rand(.7,1.6),0,0,rand(.6,1))}
  for(let i=0;i<6;i++)pEmit(FIRE,p.x,p.y,p.z,0,0,0,10*sc,45*sc,.28,0,0,1);
  for(let i=0;i<50*sc;i++){const a=rand(0,6.283),b=rand(-.2,1),s=rand(40,130),r=Math.sqrt(1-b*b);pEmit(FIRE,p.x,p.y,p.z,Math.cos(a)*r*s+v.x*.5,b*s+v.y*.5,Math.sin(a)*r*s+v.z*.5,.5,.2,rand(.6,1.8),1,0,1)}
  for(let i=0;i<45*sc;i++){const a=rand(0,6.283),b=rand(-.2,1),s=rand(3,22)*sc,r=Math.sqrt(1-b*b);
    pEmit(SMOKE,p.x+rand(-4,4)*sc,p.y+rand(-3,3)*sc,p.z+rand(-4,4)*sc,Math.cos(a)*r*s+v.x*.15,b*s+4,Math.sin(a)*r*s+v.z*.15,rand(8,14)*sc,rand(30,60)*sc,rand(4,8),0,rand(.05,.16),rand(.55,.85))}
  boomLight.position.copy(p);boomL=Math.max(boomL,7*sc);
  const d=p.distanceTo(camera.position);shake=Math.max(shake,clamp(1.2-d/900,0,1)*sc);
  boomAt(p,sc);
}
function boomAt(p,sc){AUD.at(sc>1.2?'boom1':sc>.6?(Math.random()<.5?'boom2':'boom3'):'boom2',p,{g:clamp(.55+sc*.5,.3,1),ref:260+420*sc,rate:clamp(1.25-sc*.25,.8,1.3)*rand(.94,1.06)});if(sc>.6&&p.distanceTo(camera.position)>900)AUD.at('boomfar',p,{g:.5,ref:900*sc})}
const burnA=new THREE.Vector3(),burnB=new THREE.Vector3();
/* the smoke of a damaged aircraft: grey while it can still fly, black and thick when it is finished */
function smokeOn(obj,p,k,heavy){const u=obj.userData,key=heavy?'rbH':'rbL';if(!u[key])u[key]=RIB.make(heavy?{w0:1.3,w1:11,tg:1.7,life:6.5,a:.95,sh:.055,heat:.9,rise:1.6,turb:1.8,step:11}:{w0:.5,w1:5,tg:1.4,life:3.4,a:.55,sh:.30,rise:.8,turb:1.1,step:11});RIB.emit(u[key],p.x,p.y,p.z,k)}
function burnEmit(obj,v,rate,dt,heavy){
  /* flames and smoke streaming off a burning aircraft (obj is its group) */
  obj.updateMatrixWorld();
  if(FX.ok){
    burnA.set(rand(-.3,.3),rand(-.2,.3),rand(5.5,7.2)).applyMatrix4(obj.matrixWorld);const fast=v.lengthSq()>1600;burnPoint(burnA.x,burnA.y,burnA.z,v,dt,rate*.7,heavy,true,fast);if(fast)smokeOn(obj,burnA,heavy?1:.55,heavy);
    if(heavy){burnB.set(rand(.6,2.2)*(Math.random()<.5?-1:1),rand(-.1,.3),rand(-.5,1.5)).applyMatrix4(obj.matrixWorld);burnPoint(burnB.x,burnB.y,burnB.z,v,dt,rate*.45,true,true,fast)}
    return}
  const n=Math.floor(rate*dt+Math.random());
  for(let i=0;i<n;i++){
    const r=Math.random();burnA.set(r<.5?rand(-.4,.4):(r<.75?2.2:-2.2),rand(-.3,.4),r<.5?rand(5,7.5):rand(-.5,1.5)).applyMatrix4(obj.matrixWorld);
    pEmit(FIRE,burnA.x,burnA.y,burnA.z,v.x*.82+rand(-3,3),v.y*.82+rand(-2,4),v.z*.82+rand(-3,3),rand(1.5,3)*(heavy?1.6:1),rand(4,8)*(heavy?1.6:1),rand(.35,.8),0,0,1);
    if(Math.random()<.7)pEmit(SMOKE,burnA.x,burnA.y,burnA.z,v.x*.35+rand(-2,2),v.y*.35+rand(0,3),v.z*.35+rand(-2,2),rand(2.5,4),rand(14,26)*(heavy?1.4:1),rand(2.5,5),0,heavy?rand(.04,.09):rand(.18,.3),rand(.6,.9));
  }
}

/* ---------- combat: break-ups, bullets, missiles, enemies ---------- */
const debris=[],_q=new THREE.Quaternion(),_v=new THREE.Vector3(),_v2=new THREE.Vector3(),_t=new THREE.Vector3(),_t2=new THREE.Vector3(),_d=new THREE.Vector3(),_ax=new THREE.Vector3(),_bx=new THREE.Box3(),UP=new THREE.Vector3(0,1,0),PP=new THREE.Vector3(),PV=new THREE.Vector3();
function breakUp(obj,vel){
  obj.updateMatrixWorld(true);let main=null;
  for(const name of ['body','wingL','wingR','tail']){
    const part=obj.getObjectByName(name);if(!part||!part.children.length)continue;
    _bx.setFromObject(part);const c=_bx.getCenter(new THREE.Vector3()),holder=new THREE.Group(),piece=part.clone(true);
    holder.position.copy(c);part.matrixWorld.decompose(piece.position,piece.quaternion,piece.scale);piece.position.sub(c);holder.add(piece);scene.add(holder);
    const big=name==='body',v=vel.clone().multiplyScalar(big?.85:.7).add(_v.set(rand(-1,1),rand(-.1,1),rand(-1,1)).multiplyScalar(big?6:18));
    const d={o:holder,v,w:new THREE.Vector3(rand(-1,1),rand(-1,1),rand(-1,1)).multiplyScalar(big?1.2:3.6),age:0,burn:big?rand(10,15):rand(3,7),big,hit:false,wet:false};
    debris.push(d);if(big)main=d;
  }
  obj.visible=false;return main;
}
function updDebris(dt){
  for(let i=debris.length-1;i>=0;i--){
    const d=debris[i],p=d.o.position;d.age+=dt;
    if(!d.wet){d.v.y-=9.81*dt;d.v.multiplyScalar(Math.exp(-(d.hit?2.2:.12)*dt))}
    p.addScaledVector(d.v,dt);
    const wl=d.w.length();if(wl>1e-4){_q.setFromAxisAngle(_v.copy(d.w).divideScalar(wl),wl*dt);d.o.quaternion.premultiply(_q)}
    const bed=H(p.x,p.z);
    if(bed<0&&p.y<0){
      if(!d.wet){d.wet=true;splash(p.x,p.z,d.v.length(),true,0,0);d.burn=0;d.v.multiplyScalar(.12)}
      d.v.y=-2.5;d.w.multiplyScalar(.96);if(p.y<bed+1){p.y=bed+1;d.v.set(0,0,0)}
      if(Math.random()<dt*20)emit(bubP,true,p.x+rand(-2,2),p.y,p.z+rand(-2,2),0,rand(1,3),0,rand(.3,.8),1.5,.8);
    }else if(p.y<bed+(d.big?1.3:.5)){
      p.y=bed+(d.big?1.3:.5);
      if(!d.hit&&d.v.length()>22){fireball(p,d.big?.9:.4,d.v);d.burn=Math.max(d.burn,d.big?12:6);if(FX.ok&&bed>0)addWreck(p,d.big?1.25:.65)}
      d.hit=true;d.v.y=Math.abs(d.v.y)*.22;d.v.x*=.6;d.v.z*=.6;d.w.multiplyScalar(.55);
      if(d.v.length()<3){d.v.set(0,0,0);d.w.set(0,0,0)}
    }
    if(d.burn>0&&!d.wet){
      d.burn-=dt;if(FX.ok){const fs=!d.hit&&d.v.lengthSq()>900;burnPoint(p.x,p.y,p.z,d.v,dt,d.big?60:24,d.big,true,fs);if(fs){if(!d.tr)d.tr=RIB.make({w0:d.big?1.4:.7,w1:d.big?9:4.5,tg:1.4,life:d.big?6:3.6,a:.93,sh:d.big?.05:.11,heat:.8,rise:1.4,turb:1.5,step:9});RIB.emit(d.tr,p.x,p.y,p.z,1)}}else{const n=Math.floor((d.big?44:16)*dt+Math.random()),sc=d.big?1.6:1;
      for(let k=0;k<n;k++){const x=p.x+rand(-2,2)*sc,y=p.y+rand(-1,1),z=p.z+rand(-2,2)*sc;
        pEmit(FIRE,x,y,z,d.v.x*.85+rand(-2,2),d.v.y*.85+rand(1,5),d.v.z*.85+rand(-2,2),rand(1.5,3)*sc,rand(4,9)*sc,rand(.4,.9),0,0,1);
        if(Math.random()<.6)pEmit(SMOKE,x,y+1,z,d.v.x*.3+rand(-1,1),d.v.y*.3+rand(2,5),d.v.z*.3+rand(-1,1),rand(3,5),rand(18,40)*sc,rand(3,6),0,rand(.035,.09),.85)}}
    }else if(d.hit&&!d.wet&&d.age<40&&Math.random()<dt*6)pEmit(SMOKE,p.x,p.y+1,p.z,rand(-1,1),rand(3,6),rand(-1,1),3,30,6,0,.1,.5);
    if(d.age>50||p.z>camera.position.z+2500){scene.remove(d.o);debris.splice(i,1)}
  }
}
function segHit(a,b,c,r){_v.subVectors(b,a);const l2=_v.lengthSq();let t=l2>0?_v2.subVectors(c,a).dot(_v)/l2:0;t=clamp(t,0,1);return _v2.copy(a).addScaledVector(_v,t).distanceToSquared(c)<r*r}
/* ---------- units: every aircraft and vehicle in a fight. enemies = hostile, allies = your wingmen ---------- */
const UDEF={
  su57:{name:'Su-57',hp:100,r:10,air:1,pts:500},ace:{name:'Red Kite',hp:330,r:10,air:1,pts:3000},tu22:{name:'Tu-22M',hp:420,r:19,air:1,pts:1500},f18:{name:'Rook',hp:1e9,r:9,air:1,pts:0},seahawk:{name:'Angel Six',hp:300,r:9,air:1,pts:0,heli:1},chuter:{name:'Parachute',hp:1,r:2,air:1,pts:0,heli:1},
  ural:{name:'Supply truck',hp:45,r:8,pts:200},pantsir:{name:'Pantsir',hp:70,r:9,pts:800},radartruck:{name:'Radar',hp:90,r:10,pts:1000},
  pbomber:{name:'Parked bomber',hp:120,r:19,pts:900,wreck:1.7},pjet:{name:'Parked fighter',hp:60,r:11,pts:400,wreck:1.1},fuel:{name:'Fuel truck',hp:30,r:9,pts:300,wreck:1.6,chain:62}};
const DIFF={cadet:{sk:.12,dmg:.5,msl:1.7,atk:1,flr:.95},pilot:{sk:.5,dmg:1,msl:1,atk:2,flr:.86},ace:{sk:.9,dmg:1.4,msl:.62,atk:3,flr:.74}};
const dif=()=>DIFF[S.diff]||DIFF.pilot,rnd=(a,b)=>a+Math.random()*(b-a);
const enemies=[],allies=[],ME={p:PP,f:noseD,vel:PV,me:true,state:'alive',get v(){return P.v}};
let kills=0,score=0,hull=100,pDying=false,pDyT=0,crashFollow=null,misN=4,misReload=0,flrN=8,flrT=0,flrCd=0,hitT=0,hurtT=0,hurtD=null,ammo=800,gunAcc=0,hitFlash=0,aaGun=0;
const ST={shots:0,hits:0,kills:0,gnd:0,msl:0,mslHit:0,dmg:0,evaded:0};
/* models */
const UNT={};
for(const n of ['ural','radartruck','pantsir','tu22']){const A=window.SCA.units[n],m=patch(new THREE.MeshStandardMaterial({map:natTx(A.col,true),roughness:n==='tu22'?.5:.82,metalness:n==='tu22'?.15:0,side:THREE.DoubleSide,envMapIntensity:1}),false,false,{ts:1});
  const near=Object.keys(A.parts).filter(k=>k.startsWith('bark0')).map(k=>{const g=natGeo(A,[k]);g.clearGroups();return g}),far=natGeo(A,['bark1']);far.clearGroups();let dish=null;if(A.parts.dish){dish=natGeo(A,['dish']);dish.clearGroups()}UNT[n]={m,near,far,dish,pv:A.pivot,size:A.size}}
const burntM=patch(new THREE.MeshStandardMaterial({color:lin('#17140f'),roughness:.95}),false,false,{ts:1});
function legs(g,L){for(const [x,z,h] of L){const c=new THREE.Mesh(new THREE.CylinderGeometry(.11,.11,h,8),misMat);c.position.set(x,-h/2,z);g.add(c);const w=new THREE.Mesh(new THREE.CylinderGeometry(.48,.48,.42,14),burntM);w.rotation.z=Math.PI/2;w.position.set(x,-h+.05,z);g.add(w)}}
function unitMesh(type){
  if(type==='pbomber'){const g=new THREE.Group(),b=new THREE.Group();b.name='body';g.add(b);UNT.tu22.near.forEach(q=>{const m=new THREE.Mesh(q,UNT.tu22.m);m.castShadow=true;b.add(m)});legs(g,[[0,-13,1.9],[-3.2,2,2.1],[3.2,2,2.1]]);return g}
  if(type==='pjet'){const g=enemyTpl.clone(true);g.visible=true;g.traverse(o=>{if(o.isMesh&&(o.material.isShaderMaterial||o.material.isMeshBasicMaterial))o.visible=false});legs(g,[[0,-5,2.1],[-1.6,1.6,2.1],[1.6,1.6,2.1]]);return g}
  if(type==='fuel'){const g=new THREE.Group(),m=new THREE.Mesh(BLD.truck.g[0],bMat('truck',false,{roughness:.42}));m.castShadow=true;g.add(m);return g}
  if(type==='su57'){const g=enemyTpl.clone(true);g.visible=true;return g}
  if(type==='seahawk')return RSC.heli();if(type==='chuter')return RSC.chuter();
  if(type==='ace'){const g=enemyTpl.clone(true),mt={};g.visible=true;
    g.traverse(o=>{if(o.isMesh&&o.material.isMeshPhysicalMaterial&&!o.material.transparent){const pn=o.parent.name,k=pn==='tail'||pn.startsWith('wing')?'r':'d';if(!mt[k]){mt[k]=o.material.clone();mt[k].color.copy(lin(k==='r'?'#a5261b':'#54575c'));patch(mt[k],false)}o.material=mt[k]}});return g}
  if(type==='f18'){if(!unitMesh.f18){unitMesh.f18=buildJet({tint:'#aeb6be'});unitMesh.f18.flame.scale.set(1,1,1.6);unitMesh.f18.flameMat.uniforms.uI.value=.3;const seen=new Set();unitMesh.f18.g.traverse(o=>{if(o.isMesh&&o.material&&o.material.isMeshStandardMaterial&&!seen.has(o.material)){seen.add(o.material);patch(o.material,false)}})}return unitMesh.f18.g.clone(true)}
  const U=UNT[type],g=new THREE.Group(),b=new THREE.Group(),n=new THREE.Group(),f=new THREE.Mesh(U.far,U.m);b.name='body';g.add(b);b.add(n);b.add(f);U.near.forEach(q=>{const m=new THREE.Mesh(q,U.m);m.castShadow=true;n.add(m)});f.visible=false;
  if(U.dish){const d=new THREE.Mesh(U.dish,U.m);d.position.set(U.pv[0],0,U.pv[1]);n.add(d);g.userData.dish=d}
  if(type==='tu22'){for(const x of [-1.25,1.25]){const d=new THREE.Mesh(new THREE.CircleGeometry(.62,20),new THREE.MeshBasicMaterial({color:new THREE.Color(3,1.2,.4)}));d.position.set(x,1.35,19.2);b.add(d);const s=sprite(new THREE.Color(1,.5,.2),3.4);s.position.set(x,1.35,20);s.material.opacity=.28;b.add(s)}}
  g.userData.near=n;g.userData.far=f;return g}
/* o: x z, y or agl, psi, v, name, goal (point to fly to), sk, tgt, road:{dir,v}, alone (does not pick fights) */
function spawnUnit(type,o){
  o=o||{};const D=UDEF[type],g=unitMesh(type);scene.add(g);const psi=o.psi||0,x=o.x,z=o.z,gy=ground(x,z),y=D.air?(o.y!==undefined?o.y:gy+(o.agl||300)):gy;
  const e={type,D,g,name:o.name||D.name,p:new THREE.Vector3(x,y,z),f:new THREE.Vector3(Math.sin(psi),0,-Math.cos(psi)),up:new THREE.Vector3(0,1,0),vel:new THREE.Vector3(),w:new THREE.Vector3(),n:1,v:D.air?(o.v||200):0,hp:o.hp||D.hp,hp0:o.hp||D.hp,state:'alive',
    sk:o.sk===undefined?clamp(dif().sk+rnd(-.12,.12)+(type==='ace'?.35:0),0,1):o.sk,mode:o.goal?'go':'attack',mt:0,goal:o.goal||null,tgt:o.tgt||null,ally:type==='f18'||type==='seahawk',dir2:psi,vt:o.vt,hov:o.hov,ord:'free',alone:!!o.alone,road:o.road||null,psi,cd:rnd(1.5,3),mcd:rnd(4,9)*dif().msl,burst:0,acc:0,dyT:0,flares:0,flr:type==='ace'?6:2,mi:null,gm:0,gmT:0,jk:rnd(0,6),slot:o.slot||null,lk:0,obj:!!o.obj,by:'',ceil:o.ceil||3800,ql:0,lift:type==='pbomber'?3.3:type==='pjet'?2.5:type==='fuel'?.1:0};
  if(!D.air){e.dir=psi;placeGround(e)}else{e.vel.copy(e.f).multiplyScalar(e.v)}
  (e.ally?allies:enemies).push(e);return e}
function placeGround(e){if(e.lift){e.p.y=ground(e.p.x,e.p.z)+e.lift;e.g.quaternion.setFromAxisAngle(UP,-e.dir);e.g.position.copy(e.p);e.f.set(Math.sin(e.dir),0,-Math.cos(e.dir));return}const nx=(H(e.p.x+3,e.p.z)-H(e.p.x-3,e.p.z))/6,nz=(H(e.p.x,e.p.z+3)-H(e.p.x,e.p.z-3))/6;e.p.y=ground(e.p.x,e.p.z)+(e.road?.06:0);_v.set(-nx,1,-nz).normalize();_q.setFromUnitVectors(UP,_v);e.g.quaternion.setFromAxisAngle(UP,-e.dir).premultiply(_q);e.g.position.copy(e.p);e.f.set(Math.sin(e.dir),0,-Math.cos(e.dir))}
function removeUnit(L,i){scene.remove(L[i].g);L.splice(i,1)}
function clearCombat(){for(const c of CHU)scene.remove(c.g);CHU.length=0;for(const L of [enemies,allies])while(L.length)removeUnit(L,0);missiles.forEach(m=>scene.remove(m.o));missiles.length=0;FLRS.length=0;SALV.length=CHN.length=FLAK.src.length=0;FLX.length=SPK.length=FRG.length=0;RIB.clear();bullets.length=0;debris.forEach(d=>scene.remove(d.o));debris.length=0;BLAST.forEach(b=>{b.t=-1;b.o.visible=false});TRL.length=0;lockTgt=null;lockOK=false;lockT=0;wrecks.length=0;aaGun=0;if(FX.ok){FLM.cnt=BOOM.cnt=SMK.cnt=0}}
const hostileAlive=()=>{let n=0;for(const e of enemies)if(e.state==='alive')n++;return n};

/* ---------- the player's gun: a 20 mm rotary cannon on top of the nose, ahead of the windscreen ---------- */
const GUN=(()=>{
  /* find the skin of the nose where the port is */
  const zP=-6.75;let y=-1;for(const k of ['body'])if(JETP[k]){const q=JETP[k].g.attributes.op;for(let i=0;i<q.count;i++)if(Math.abs(q.getZ(i)-zP)<.28&&Math.abs(q.getX(i))<.12)y=Math.max(y,q.getY(i))}
  const at=new THREE.Vector3(0,y+.015,zP-.12),now=new THREE.Vector3(),g=new THREE.Group();g.position.copy(at);g.visible=false;jet.g.add(g);
  const cv=document.createElement('canvas');cv.width=cv.height=128;const c=cv.getContext('2d');c.translate(64,64);c.globalCompositeOperation='lighter';
  /* flash: a hot core with uneven spikes, as gas leaves the six barrels */
  for(let i=0;i<9;i++){const a=i/9*6.283+Math.random()*.5,l=26+Math.random()*34,w=5+Math.random()*6;c.save();c.rotate(a);const q=c.createLinearGradient(0,0,l,0);q.addColorStop(0,'rgba(255,235,190,.85)');q.addColorStop(.35,'rgba(255,170,80,.42)');q.addColorStop(1,'rgba(255,90,20,0)');c.fillStyle=q;c.beginPath();c.moveTo(0,-w);c.quadraticCurveTo(l*.5,-w*.5,l,0);c.quadraticCurveTo(l*.5,w*.5,0,w);c.fill();c.restore()}
  const q=c.createRadialGradient(0,0,0,0,0,26);q.addColorStop(0,'rgba(255,250,235,1)');q.addColorStop(.4,'rgba(255,200,120,.7)');q.addColorStop(1,'rgba(255,120,40,0)');c.fillStyle=q;c.fillRect(-64,-64,128,128);
  const lv=document.createElement('canvas');lv.width=128;lv.height=32;const d=lv.getContext('2d');const lg=d.createLinearGradient(0,0,128,0);lg.addColorStop(0,'rgba(255,240,205,1)');lg.addColorStop(.25,'rgba(255,190,100,.75)');lg.addColorStop(1,'rgba(255,90,20,0)');d.fillStyle=lg;d.beginPath();d.moveTo(0,12);d.quadraticCurveTo(50,2,128,16);d.quadraticCurveTo(50,30,0,20);d.fill();
  const mk=t=>{const T=new THREE.CanvasTexture(t);T.encoding=THREE.sRGBEncoding;return new THREE.MeshBasicMaterial({map:T,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,toneMapped:false})},mf=mk(cv),ml=mk(lv);
  const front=new THREE.Mesh(new THREE.PlaneGeometry(1,1),mf);g.add(front);const L=[0,1].map(k=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(1,1),ml);m.geometry.translate(.5,0,0);m.rotation.set(k*Math.PI/2,Math.PI/2,0,'YXZ');g.add(m);return m});
  [front,...L].forEach(m=>{m.renderOrder=7;m.castShadow=false});
  const gas=RIB.make({w0:.10,w1:.95,tg:.30,life:.42,a:.30,sh:.75,heat:.25,rise:.4,turb:.8,step:2.6});let on=false,n=0;
  return {at,now,g,
    /* once per frame, before the shells are drawn */
    update(firing,dt){jet.g.updateMatrixWorld();now.copy(at).applyMatrix4(jet.g.matrixWorld);n++;on=firing;const lit=firing&&n%3!==0;g.visible=lit;if(!firing)return;
      const k=rand(.75,1.25);front.scale.setScalar(.95*k);front.rotation.z=rand(0,6.283);front.position.z=-.10;const len=rand(.9,1.9);L.forEach(m=>m.scale.set(len,rand(.30,.5),1));const f=AU.uFx.value*(lit?rand(1.3,2.4):0);mf.color.setRGB(f,f*.92,f*.8);ml.color.setRGB(f,f*.9,f*.75);
      _t.copy(now).addScaledVector(noseD,.5);RIB.emit(gas,_t.x,_t.y,_t.z,rand(.5,1));if(lit)addFireSrc(now.x+noseD.x*1.2,now.y+noseD.y*1.2+.3,now.z+noseD.z*1.2,.10)}}})();

/* ---------- bullets ---------- */
const bullets=[];
function fireBullet(from,dir,spd,base,own,spread,dmg){
  _v.set(dir.x+rnd(-spread,spread),dir.y+rnd(-spread,spread),dir.z+rnd(-spread,spread)).normalize();
  bullets.push({p:from.clone(),q:from.clone(),v:_v.clone().multiplyScalar(spd).add(base),life:2.4,own,dmg:dmg||6.5,wz:false})}
function rocketHit(b){fireball(b.p,.42);const n=splash2(b.p,24,58,'p');if(n)ST.rkh=(ST.rkh||0)+1}
/* where to point the nose so that the shells and the target arrive together */
const LEAD=new THREE.Vector3();
function leadDir(e,out){let t=e.p.distanceTo(PP)/1050;for(let k=0;k<3;k++){out.copy(e.p).sub(PP).addScaledVector(e.vel,t).addScaledVector(PV,-t);out.y+=4.9*t*t;t=out.length()/1050}return out.normalize()}
function updBullets(dt){
  const A=trG.attributes.iA.array,B=trG.attributes.iB.array,Wd=trG.attributes.iW.array,C=trG.attributes.iC.array;let w=0;
  for(let i=bullets.length-1;i>=0;i--){
    const b=bullets[i],mine=b.own==='p',good=mine||b.own==='a';b.life-=dt;b.q.copy(b.p);b.v.y-=9.81*dt;b.p.addScaledVector(b.v,dt);let hit=false;
    if(good){for(const e of enemies){if(e.state!=='alive'&&e.state!=='dying')continue;if(segHit(b.q,b.p,e.p,e.D.r+(mine?1.5:0))){if(b.rk){rocketHit(b);hit=true;break}if(mine)ST.hits++;else e.byN=b.who;e.lastBy='gun';hitEnemy(e,b.dmg,b.p,b.own);hit=true;break}}}
    else if(allies.length&&allies.some(a=>a.state==='alive'&&a.p.distanceToSquared(b.p)<9e4&&segHit(b.q,b.p,a.p,6)&&(SQ.hit(a,b.dmg*1.1,b.p),true)))hit=true;
    else if(jet.g.visible&&!pDying){if(segHit(b.q,b.p,PP,6)){hitPlayer(b.dmg,b.p,'gun');hit=true}
      else if(!b.wz&&segHit(b.q,b.p,camera.position,24)){b.wz=true;if(Math.random()<.4)AUD.play(Math.random()<.5?'ric1':'ric2',{g:.10,rate:rnd(.8,1.2),pan:rnd(-1,1)})}}
    if(!hit&&(b.life<=0||b.p.y<Math.max(H(b.p.x,b.p.z),0))){
      /* go back to where the shell met the ground */
      if(b.life>0){const y0=b.q.y-Math.max(H(b.q.x,b.q.z),0),y1=b.p.y-Math.max(H(b.p.x,b.p.z),0);if(y0>y1)b.p.lerpVectors(b.q,b.p,clamp(y0/(y0-y1),0,1))}
      if(b.rk){if(b.life>0)rocketHit(b)}else if(b.life>0&&b.p.distanceToSquared(camera.position)<4e6){if(b.p.y<.5&&H(b.p.x,b.p.z)<0){spCol.setRGB(.9,.95,1);emit(sprayP,false,b.p.x,.2,b.p.z,0,rnd(6,14),0,rnd(.8,1.6),.6,.6)}
        else{pEmit(SMOKE,b.p.x,b.p.y+.5,b.p.z,rnd(-1,1),rnd(3,8),rnd(-1,1),1.2,rnd(5,9),rnd(1,1.8),0,.42,.8);pEmit(FIRE,b.p.x,b.p.y,b.p.z,rnd(-8,8),rnd(5,15),rnd(-8,8),.3,.1,.4,1,0,1);
          if(good)for(const e of enemies)if(!e.D.air&&e.state==='alive'&&e.p.distanceToSquared(b.p)<330){if(mine)ST.hits++;hitEnemy(e,b.dmg*.7,b.p,b.own);break}}}
      hit=true}
    if(b.rk&&!hit){RIB.emit(b.rk,b.p.x,b.p.y,b.p.z,1);pEmit(FIRE,b.p.x,b.p.y,b.p.z,b.v.x,b.v.y,b.v.z,.8,.4,.04,1,0,1)}
    if(hit){bullets.splice(i,1);continue}
    if(w<TRN&&(!mine||b.tr||b.rk)){
      let bx,by,bz,far=1;
      if(mine&&!b.rk){_v.copy(b.p).sub(GUN.now);const L=_v.length();if(L<4)continue;const tl=Math.min(L-1.5,17);_v.multiplyScalar(tl/L);bx=b.p.x-_v.x;by=b.p.y-_v.y;bz=b.p.z-_v.z;far=clamp(1.25-L/2300,.25,1)}
      else{const tl=b.rk?.012:.030;_v.copy(b.v).addScaledVector(PV,b.rk?-1:0);bx=b.p.x-_v.x*tl;by=b.p.y-_v.y*tl;bz=b.p.z-_v.z*tl}
      A[w*3]=b.p.x;A[w*3+1]=b.p.y;A[w*3+2]=b.p.z;B[w*3]=bx;B[w*3+1]=by;B[w*3+2]=bz;Wd[w]=(good?.74:.62)*(.6+.4*far);if(good){C[w*3]=6.5*far;C[w*3+1]=1.55*far;C[w*3+2]=.22*far}else{C[w*3]=1.0;C[w*3+1]=5.0;C[w*3+2]=.9}w++}
  }
  for(let i=SPK.length-1;i>=0;i--){const q=SPK[i];q.t+=dt;if(q.t>q.l){SPK.splice(i,1);continue}const dm=Math.exp(-dt*1.7);q.vx*=dm;q.vy=q.vy*dm-9.81*dt;q.vz*=dm;q.x+=q.vx*dt;q.y+=q.vy*dt;q.z+=q.vz*dt;if(w>=TRN)continue;const k=1-q.t/q.l,tl=.026;
    A[w*3]=q.x;A[w*3+1]=q.y;A[w*3+2]=q.z;B[w*3]=q.x-q.vx*tl;B[w*3+1]=q.y-q.vy*tl;B[w*3+2]=q.z-q.vz*tl;Wd[w]=.16+.08*q.h;C[w*3]=5.2*k*q.h;C[w*3+1]=2.7*k*k*q.h;C[w*3+2]=.9*k*k*k*q.h;w++}
  trG.instanceCount=w;['iA','iB','iW','iC'].forEach(k=>trG.attributes[k].needsUpdate=true)}

/* ---------- missiles and flares ---------- */
const missiles=[],FLRS=[],misGeo=new THREE.CylinderGeometry(.08,.08,3.2,10);misGeo.rotateX(Math.PI/2);
const misMat=new THREE.MeshStandardMaterial({color:lin('#d9dcdf'),roughness:.5,metalness:.1});
let lockTgt=null,lockT=0,lockOK=false,lockAway=0,lockBeep=0;
function addMissile(p,f,spd,tgt,own){const o=new THREE.Mesh(misGeo,misMat);o.position.copy(p);if(own==='s')o.scale.set(2.2,2.2,1.5);scene.add(o);const gl=sprite(new THREE.Color(1,.7,.35),own==='p'?3.5:5);o.add(gl);gl.position.z=2;
  const m={o,gl,p:p.clone(),f:f.clone(),spd,t:0,tgt,own,checked:false,dl:1e9,seen:false,tr:RIB.make(own==='s'?{w0:1.1,w1:9,tg:1.9,life:7.5,a:.92,sh:.95,heat:1,rise:.5,turb:1.3,step:12}:{w0:.55,w1:5.4,tg:1.7,life:5.2,a:.9,sh:1,heat:1,rise:.4,turb:1,step:13})};missiles.push(m);return m}
function launchMissile(){
  if(state!=='play'||pDying||CIN.on||P.y<0||onGround)return;if(wpn&&S.mode==='dogfight'){if(spw()==='quad')fireQuad();return}if(misN<=0){AUD.play('click',{g:.5});return}
  const src=jet.mis.find(m=>m.visible)||jet.mis[0];misN--;src.visible=false;src.getWorldPosition(_v);ST.msl++;
  addMissile(_v,noseD,P.v,lockOK?lockTgt:null,'p');AUD.play('mis',{g:.85,rate:rnd(.95,1.05)});shake=Math.max(shake,.22);GP.rumble(.5,.3,160);if(lockOK)radio('fox')}
function launchFlares(){
  if(state!=='play'||pDying||flrCd>0||CIN.on||onGround)return;if(flrN<=0){AUD.play('click',{g:.5});return}
  flrN--;ST.flr++;flrCd=.7;FLRS.push({n:7,t:0});AUD.play('mis',{g:.22,rate:1.9,dur:.35});
  for(const m of missiles)if(m.own!=='p'&&m.own!=='a'&&m.tgt===ME){const d=m.p.distanceTo(PP);if(d<3400&&Math.random()<dif().flr*(d<350?.35:1)){m.tgt=null;m.dec=PP.clone().addScaledVector(PV,-.4)}}}
function updFlares(dt){
  if(flrCd>0)flrCd-=dt;if(flrN<8&&(flrT+=dt)>8){flrT=0;flrN++}
  for(let i=FLRS.length-1;i>=0;i--){const f=FLRS[i];f.t-=dt;if(f.t<=0&&f.n>0){f.t=.09;f.n--;for(const s of [-1,1]){_t.set(s*1.2,-.8,5).applyQuaternion(jet.g.quaternion).add(PP);_t2.set(s*rnd(16,30),-rnd(8,18),rnd(10,26)).applyQuaternion(jet.g.quaternion).add(PV);flareFx(_t,_t2)}}if(f.n<=0)FLRS.splice(i,1)}
  for(let i=FLX.length-1;i>=0;i--){const f=FLX[i];f.t+=dt;if(f.t>f.l){FLX.splice(i,1);continue}f.v.multiplyScalar(Math.exp(-dt*1.1));f.v.y-=9.81*dt;f.p.addScaledVector(f.v,dt);const k=1-f.t/f.l;pEmit(FIRE,f.p.x,f.p.y,f.p.z,f.v.x,f.v.y,f.v.z,.85*k+.3,.3,.05,1,0,1);if(Math.random()<dt*20)sparks(f.p,1,4,16,f.v.x*.6,f.v.y*.6,f.v.z*.6,.2,.5);RIB.emit(f.tr,f.p.x,f.p.y,f.p.z,.35+.65*k)}}
const FLX=[];function flareFx(p,v){if(FLX.length<70)FLX.push({p:p.clone(),v:v.clone(),t:0,l:rnd(2.2,3.4),tr:RIB.make({w0:.32,w1:2.5,tg:.9,life:2.3,a:.7,sh:1,heat:1,rise:.5,turb:.9,step:3.2})})}
function updMissiles(dt){
  for(let i=missiles.length-1;i>=0;i--){
    const m=missiles[i],good=m.own==='p'||m.own==='a';m.t+=dt;if(m.t<.3)m.p.y-=(m.own==='s'?-9:6)*dt;else m.spd=Math.min(good?700:m.own==='s'?640:600,m.spd+430*dt);
    const tg=m.tgt&&(m.tgt.me?state==='play'&&!pDying&&P.y>-1:m.tgt.state==='alive'||m.tgt.state==='dying')?m.tgt:null,tr=good?1.75:.50+.12*dif().sk;
    if(tg&&m.t>.3){
      const dist=m.p.distanceTo(tg.p);_t.copy(tg.p).addScaledVector(tg.vel,dist/m.spd*(good?1:.9));if(!tg.me&&!tg.D.air)_t.y+=1.5;_d.copy(_t).sub(m.p).normalize();
      const a=m.f.angleTo(_d);if(a>1e-4){_ax.crossVectors(m.f,_d).normalize();m.f.applyAxisAngle(_ax,Math.min(a,tr*(m.own==='s'&&m.t<1.6?2.6:1)*dt))}
      if(!tg.me){tg.mi=m;if(!m.checked&&dist<1300&&tg.D.air){m.checked=true;if(tg.flr>0){tg.flr--;tg.flares=1.3;const p=tg.type==='tu22'?.18:tg.type==='ace'?.72:.16+.30*tg.sk,rear=m.f.dot(tg.f);if(Math.random()<p*(rear>.6?.75:1.15)){m.tgt=null;m.dec=tg.p.clone();if(m.own==='p')feed('Flares, missile lost',true)}}}}
      if(dist<(tg.me?13:(tg.D.r+9))){if(tg.me){fireball(m.p,.55,PV);if(m.sim){m.hitMe=1;shake=1;feed('Practice hit',true);AUD.play('crash',{g:.6})}else hitPlayer(34,m.p,'msl')}else if(tg.ally){fireball(m.p,.6,_v.copy(tg.vel));SQ.hit(tg,tg.D.heli?120:95,m.p)}else{if(m.own==='p')ST.mslHit++;else tg.byN=m.who;tg.lastBy='msl';fireball(m.p,.7,_v.copy(tg.vel));hitEnemy(tg,m.own==='p'?120:45,m.p,m.own)}killMissile(i);continue}
      /* flown past: a hard turn at the right moment beats the missile */
      if(tg.me&&dist>m.dl+4&&m.dl<420){m.tgt=null;ST.evaded++;feed('Missile evaded');if(m.dl<45)hitPlayer(9,m.p,'msl')}m.dl=Math.min(m.dl,dist);
    }else if(m.dec&&m.t>.3){_d.copy(m.dec).sub(m.p);if(_d.length()<40||m.t>9){if(!good)ST.evaded++;fireball(m.p,.4);killMissile(i);if(!good)feed('Missile evaded');continue}_d.normalize();const a=m.f.angleTo(_d);if(a>1e-4&&a<1.2){_ax.crossVectors(m.f,_d).normalize();m.f.applyAxisAngle(_ax,Math.min(a,1.2*dt))}}
    m.p.addScaledVector(m.f,m.spd*dt);m.o.position.copy(m.p);m.o.lookAt(_t2.copy(m.p).sub(m.f));
    if(m.t>.3){RIB.emit(m.tr,m.p.x-m.f.x*1.7,m.p.y-m.f.y*1.7,m.p.z-m.f.z*1.7,1);
      pEmit(FIRE,m.p.x-m.f.x*2.2,m.p.y-m.f.y*2.2,m.p.z-m.f.z*2.2,m.f.x*m.spd,m.f.y*m.spd,m.f.z*m.spd,1.2,.5,.045,0,0,1)}
    if(m.t>(good?12:13)||m.p.y<Math.max(H(m.p.x,m.p.z),0)){if(good&&m.p.y<Math.max(H(m.p.x,m.p.z),0)+5)for(const e of enemies)if(!e.D.air&&e.state==='alive'&&e.p.distanceToSquared(m.p)<700)hitEnemy(e,90,m.p,m.own);fireball(m.p,.45);killMissile(i)}
  }}
function killMissile(i){const m=missiles[i];if(m.tgt&&m.tgt.mi===m)m.tgt.mi=null;scene.remove(m.o);missiles.splice(i,1)}

/* ---------- how enemies and wingmen fly ---------- */
/* turn the flight path towards D with at most gl G, rolling into the turn like a jet does */
function turnTo(e,D,gl,dt){
  _ax.crossVectors(e.f,D);const s=_ax.length(),c=e.f.dot(D),a=Math.atan2(s,c);if(s>1e-4)_ax.divideScalar(s);else _ax.set(0,c<0?1:0,0);
  _ax.multiplyScalar(Math.min(a*2.4,9.81*Math.sqrt(Math.max(gl*gl-1,.3))/e.v));e.w.lerp(_ax,1-Math.exp(-dt*3.4));const q=e.w.length();if(q>1e-5)e.f.applyAxisAngle(_v2.copy(e.w).divideScalar(q),q*dt).normalize();
  e.n=Math.sqrt(1+(q*e.v/9.81)**2);_v2.crossVectors(e.w,e.f).multiplyScalar(e.v/9.81);_v2.y+=.8;_v2.addScaledVector(e.f,-_v2.dot(e.f));if(_v2.lengthSq()>.01){_v2.normalize();e.up.lerp(_v2,1-Math.exp(-dt*3.6));e.up.addScaledVector(e.f,-e.up.dot(e.f));if(e.up.lengthSq()<.02)e.up.copy(_v2);e.up.normalize()}}
const _mx=new THREE.Matrix4(),_mz=new THREE.Vector3();
function poseAir(e){_mz.copy(e.f).negate();_v.crossVectors(e.up,_mz).normalize();_v2.crossVectors(_mz,_v);_mx.makeBasis(_v,_v2,_mz);e.g.quaternion.setFromRotationMatrix(_mx);e.g.position.copy(e.p);if(e.type!=='tu22')e.g.rotateX(clamp(e.n-1,0,7)*.02+.02)}
function spd(e,vt,dt){e.v=clamp(e.v+((vt-e.v)*.32-Math.max(0,e.n-3.2)*2.1-9.81*e.f.y*.7)*dt,115,300)}
const near2=(a,b)=>a.p.distanceToSquared(b.p);
function pickTarget(e){
  if(e.ally){if(e.home||e.ord==='form')return null;if(e.ord==='atk'){if(e.ordT&&e.ordT.state==='alive')return e.ordT;e.ord='free'}
    let b=null,bd=1e18;for(const q of enemies){if(q.state!=='alive'||!q.D.air||q.quiet)continue;if(e.ord==='cov'&&!(q.tgt===ME&&q.p.distanceTo(PP)<4600))continue;let d=near2(e,q)*(q===lockTgt?4:1);if(d>1.7e8)continue;for(const a of allies)if(a!==e&&a.tgt===q)d*=2.4;if(d<bd){bd=d;b=q}}return b}
  const al=allies.filter(a=>a.state==='alive');if(al.length&&Math.random()<.3)return al[(Math.random()*al.length)|0];return ME}
function attackers(){let n=0;for(const e of enemies)if(e.state==='alive'&&e.D.air&&e.mode==='attack'&&e.tgt===ME)n++;return n}
function airAI(e,dt){
  const sk=e.sk,D=e.D2||(e.D2=new THREE.Vector3());let T=e.tgt,gl=lerp(4.6,7,sk),vt=e.type==='ace'?245:225;
  if(e.ally&&(e.rt=(e.rt||0)-dt)<=0){e.rt=1.3;if(e.ord==='cov')T=null}
  if(!T||(!T.me&&T.state!=='alive')){T=e.tgt=pickTarget(e)}
  if((e.gmT-=dt)<=0){e.gmT=.12;let gm=0;for(const dd of [150,400,750,1200,1800])gm=Math.max(gm,ground(e.p.x+e.f.x*dd,e.p.z+e.f.z*dd)-dd*.10);e.gm=gm;e.gh=ground(e.p.x,e.p.z);
    /* a wall ahead that cannot be climbed: look which side is lower and turn that way */
    e.wall=0;if(gm>e.p.y-60&&e.f.y<.9){const hl=Math.hypot(e.f.x,e.f.z)||1,fx=e.f.x/hl,fz=e.f.z/hl;let b=1e9;for(const sd of [-1,1]){let g=0;for(const [f,q] of [[500,420],[650,900],[300,900]])g=Math.max(g,ground(e.p.x+fx*f-fz*q*sd,e.p.z+fz*f+fx*q*sd));if(g<b-20){b=g;e.wall=sd}}e.wx=-fz*e.wall+fx*.25;e.wz=fx*e.wall+fz*.25}}
  /* the runner: follows the river, just above the water, and stretches away when you fall behind too little */
  if(e.mode==='river'){const d=e.p.distanceTo(PP),zt=e.p.z-e.v*1.7,j=d<1000?Math.sin(e.jk+performance.now()/900)*24*sk*2:0;let y=0;for(let k=0;k<=5;k++){const z=e.p.z-e.v*(.25+k*.5);y=Math.max(y,ground(route(z)+j,z)-k*14)}D.set(route(zt)+j,0,zt).sub(e.p);D.y=(y+58-e.p.y)*1.5;D.normalize();turnTo(e,D,8,dt);vt=(d<420?268:d<1100?242:d<1900?226:200)-(e.hp<e.hp0*.5?14:0);e.v+=clamp(vt-e.v,-16*dt,13*dt);return}
  /* bombers hold their course; wingmen without a fight fly beside you */
  if(e.type==='tu22'){D.copy(e.goal).sub(e.p);D.y=0;const far=D.length();D.normalize();D.y=clamp((Math.max(e.gm+260,e.goal.y)-e.p.y)/900,-.2,.25);D.normalize();turnTo(e,D,2.2,dt);e.v+=(e.vt||150)-e.v>0?dt*4:-dt*4;e.dist=far;
    if(!pDying&&state==='play'){_d.copy(PP).sub(e.p);const d=_d.length();if(d<1000&&_d.dot(e.f)<0&&(e.cd-=dt)<=0){e.burst=rnd(.5,1);e.cd=rnd(1.6,3)}gunAt(e,ME,d,.034-.012*sk,dt,-19)}return}
  /* a wingman on the way home, or limping along with one engine */
  if(e.home){D.copy(e.goal).sub(e.p);const l=Math.hypot(D.x,D.z);D.y=0;D.normalize();D.y=clamp((Math.max(e.gm+240,e.goal.y)-e.p.y)/900,-.18,.3);if(e.wall&&e.p.y<e.gm+40)D.set(e.wx,.5,e.wz);turnTo(e,D.normalize(),e.limp?2.6:4,dt);const v=e.vt||210;e.v+=clamp(v-e.v,-12*dt,9*dt);e.dist=l;if(!e.limp&&(l<1600||e.p.distanceTo(PP)>8500))e.state='dead';return}
  if(e.ally&&(!T||e.slot&&e.form)){const q=jet.g.quaternion;D.set(e.slot?e.slot[0]:34,e.slot?e.slot[1]:2,e.slot?e.slot[2]:26);D.applyAxisAngle(UP,-P.psi).add(PP).addScaledVector(PV,1.1);const lag=_d.copy(D).sub(e.p),al=lag.dot(e.f);vt=clamp(P.v+(al-P.v*1.1)*.55,115,330);D.copy(lag).addScaledVector(e.f,e.v*.4).normalize();
    if(e.p.y<e.gm+30)D.y=Math.max(D.y,.35);turnTo(e,D.normalize(),7.5,dt);e.v+=clamp(vt-e.v,-45*dt,45*dt);return}
  if(!T){D.copy(e.f);D.y=0;D.normalize();turnTo(e,D,2,dt);spd(e,200,dt);return}
  const dx=_d.copy(T.p).sub(e.p),d=dx.length();dx.divideScalar(d);const ahead=dx.dot(e.f),onMe=-dx.dot(T.f);e.mt-=dt;const sees=T.me&&!pDying&&state==='play'||!T.me;
  if(e.mode==='go'){D.copy(e.goal).sub(e.p);if(D.length()<900&&!e.alone)e.mode='attack';D.normalize();if(!e.alone&&(d<4300||e.hp<e.hp0))e.mode='attack';vt=e.vt||205;gl=4}
  else{
    if(e.mi&&e.mi.t<20&&missiles.includes(e.mi)&&e.mode!=='beam'&&e.mi.p.distanceTo(e.p)<900+900*sk){e.mode='beam';e.mt=2.2;e.side=Math.random()<.5?-1:1}else if(e.mi&&!missiles.includes(e.mi))e.mi=null;
    /* somebody on the tail: break hard, then change direction so the shooter overshoots */
    if(e.mode!=='defend'&&e.mode!=='beam'&&onMe>.93&&ahead<.4&&d<1500&&Math.random()<dt*(.35+1.7*sk)){e.mode='defend';e.mt=rnd(2.6,5);e.side=Math.random()<.5?-1:1;e.vs=rnd(-.55,.75);e.jt=rnd(1.1,2.2)}
    if((e.mode==='defend'||e.mode==='beam'||e.mode==='extend')&&e.mt<=0)e.mode='attack';
    if(e.mode==='attack'&&T.me&&!e.ally&&attackers()>dif().atk&&d>1300)e.mode='hold',e.mt=rnd(3,7);if(e.mode==='hold'&&(e.mt<=0&&attackers()<dif().atk||d<800))e.mode='attack';
    if(e.mode==='attack'&&(d<260&&ahead>.4||d<800&&ahead<-.35)){e.mode='extend';e.mt=rnd(1.6,3.2);e.vs=rnd(-.1,.45)}
    if(e.mode==='attack'){const t=d<1200?d/1000:Math.min(d/e.v,3)*.55;D.copy(T.p).addScaledVector(T.vel,t).sub(e.p).normalize();if(d>1600)D.y+=.05*Math.sin(e.jk+performance.now()/2300)}
    else if(e.mode==='extend'){D.copy(e.f);D.y=e.vs;D.normalize();gl=4;vt=265}
    else if(e.mode==='hold'){_v.set(-dx.z,0,dx.x).multiplyScalar(e.side||1);D.copy(_v).addScaledVector(dx,clamp((d-2400)/1500,-.8,.8));D.y=clamp((T.p.y+250-e.p.y)/900,-.3,.4);D.normalize();gl=4}
    else if(e.mode==='beam'){const mv=e.mi?e.mi.f:e.f;D.set(-mv.z,0,mv.x).multiplyScalar(e.side);D.y=-.25;D.normalize();gl=7.8;vt=260}
    else{if((e.jt-=dt)<0){e.jt=rnd(1.2,2.4);if(Math.random()<.25+.6*sk)e.side*=-1;e.vs=rnd(-.6,.8)}_v.set(-e.f.z,0,e.f.x).multiplyScalar(e.side);D.copy(e.f).multiplyScalar(.35).add(_v);D.y=e.vs;D.normalize();gl=lerp(5.4,8.2,sk);vt=210}
  }
  /* nose to nose: break away to the side instead of ramming you */
  if(d<620&&ahead>.55&&onMe>.45){_v.set(-dx.z,0,dx.x);const sd=_v.dot(_v2.copy(e.f).sub(dx))>=0?1:-1;D.copy(e.f).addScaledVector(_v,sd*(1.1-d/900)).normalize();D.y+=.35*(e.p.y>=T.p.y?1:-1);D.normalize();gl=Math.max(gl,8)}
  /* mountains come first */
  if(e.wall&&e.p.y<e.gm+40){D.set(e.wx,.55,e.wz);gl=Math.max(gl,8.5)}else if(e.p.y<e.gm+120){D.y=Math.max(D.y,clamp((e.gm+260-e.p.y)/500,.15,.8));gl=Math.max(gl,8.5)}else if(e.p.y>e.ceil)D.y=Math.min(D.y,-.15);if(e.p.y<e.gh+60){D.y=.7;gl=9}D.normalize();
  turnTo(e,D,gl,dt);spd(e,vt,dt);
  /* weapons */
  if(sees&&e.mode==='attack'){const a=Math.acos(clamp(ahead,-1,1));
    if(d<1050&&a<.10&&(e.cd-=dt)<=0){e.burst=rnd(.35,.75);e.cd=rnd(1.4,3.4)*(1.35-.6*sk)}
    if(T.me&&!e.noMsl&&d>800&&d<3600&&a<.35){e.lk+=dt;if((e.mcd-=dt)<=0&&e.lk>1.3){let live=0;for(const m of missiles)if(m.tgt===ME)live++;if(live<(dif().atk>2?2:1)){e.mcd=rnd(11,19)*dif().msl;e.lk=0;_t.set(0,-.9,0).applyQuaternion(e.g.quaternion).add(e.p);addMissile(_t,e.f,e.v,ME,'e');radio('missile')}else e.mcd=2.5}}else e.lk=Math.max(0,e.lk-dt)}
  /* wingmen fire missiles at the enemy, and the enemy at wingmen */
  if(!T.me&&e.mode==='attack'&&!e.noMsl&&d>850&&d<3700&&ahead>.955&&(e.mcd-=dt*(e.ally?1:.5))<=0){e.mcd=rnd(13,23)*(e.ally?1+.35*allies.length:dif().msl);_t.set(0,-.9,0).applyQuaternion(e.g.quaternion).add(e.p);const m=addMissile(_t,e.f,e.v,T,e.ally?'a':'e');m.who=e.name;AUD.at('mis',e.p,{g:.7,ref:240})}
  gunAt(e,T,d,e.ally?.012:.026-.017*sk,dt,8)}
/* tracers from an enemy gun, off = where the gun sits along the body */
function gunAt(e,T,d,spread,dt,off){if(e.burst<=0)return;e.burst-=dt;e.acc+=dt*18;while(e.acc>1){e.acc--;_t.copy(e.p).addScaledVector(e.f,off);const t=d/1000;_t2.copy(T.p).addScaledVector(T.vel,t).addScaledVector(e.vel,-t).sub(_t);_t2.y+=4.9*t*t;_t2.normalize();fireBullet(_t,_t2,980,e.vel,e.ally?'a':'e',spread,e.ally?3/Math.sqrt(Math.max(1,allies.length)):(e.D.air?3:2.3)*dif().dmg);if(e.ally)bullets[bullets.length-1].who=e.name}
  if(!e.ally)aaGun=Math.max(aaGun,clamp(1.1-d/1300,0,1))}
/* missile trucks see you only when no hill is in the way and you are not down in the clutter */
function sees(e){const y0=e.p.y+5,agl=P.y-ground(P.x,P.z);if(agl<e.floor)return false;for(let k=1;k<10;k++){const t=k/10,x=lerp(e.p.x,P.x,t),z=lerp(e.p.z,P.z,t);if(ground(x,z)>lerp(y0,P.y,t)-4)return false}return true}
function groundAI(e,dt){
  if(e.road){const r=e.road;if(r.v){e.p.z-=r.dir*r.v*dt;const s=roadD(e.p.z);e.p.x=roadX(e.p.z)+r.dir*1.8;e.dir=Math.atan2(-s*r.dir,1)*1;e.dir=r.dir>0?-Math.atan(s):Math.PI-Math.atan(s);placeGround(e);e.vel.set(-r.dir*s*r.v,0,-r.dir*r.v)}}
  if(e.type==='pantsir'&&state==='play'&&!pDying&&!CIN.on){
    if(e.floor===undefined)e.floor=lerp(95,55,dif().sk);const d=e.p.distanceTo(PP);if((e.ckT=(e.ckT||0)-dt)<=0){e.ckT=.2;e.vis=d<5200&&sees(e)}
    e.seen=e.vis;if(e.vis&&e.lk>.8)ST.seen+=dt;if(e.vis){e.lk=Math.min(3,e.lk+dt);if(e.lk>2.4&&(e.mcd-=dt)<=0&&d>700){e.mcd=rnd(9,14)*dif().msl;let live=0;for(const m of missiles)if(m.tgt===ME)live++;if(live<2){_t.copy(e.p);_t.y+=4.5;_d.copy(PP).sub(_t).normalize();_d.y+=.7;_d.normalize();addMissile(_t,_d,60,ME,'s');AUD.at('mis',e.p,{g:.8,ref:500});radio('sam')}else e.mcd=2}
      if(d<1700&&(e.cd-=dt)<=0){e.burst=rnd(.6,1.3);e.cd=rnd(1.2,2.6)}}else e.lk=Math.max(0,e.lk-dt*1.5);
    e.p.y+=4;gunAt(e,ME,d,.030-.014*e.sk,dt,2);e.p.y-=4}
  const c=camera.position.distanceToSquared(e.p),nr=c<360*360;if(!e.g.userData.near)return;e.g.userData.near.visible=nr;e.g.userData.far.visible=!nr;if(e.g.userData.dish)e.g.userData.dish.rotation.y+=dt*1.1}
function updUnits(dt){
  updChutes(dt);
  aaGun=Math.max(0,aaGun-dt*5);
  for(const L of [enemies,allies])for(let i=L.length-1;i>=0;i--){
    const e=L[i];if(e.state==='dead'){removeUnit(L,i);continue}if(e.state==='wreck'){e.wt=(e.wt||0)+dt;continue}
    if(!e.D.air){groundAI(e,dt);continue}
    if(e.state==='alive'&&e.D.heli){heliAI(e,dt);continue}
    if(e.state==='alive'){airAI(e,dt);if(e.state==='dead')continue;
      if(e.flares>0){e.flares-=dt;if(Math.random()<dt*16){_t.copy(e.p).addScaledVector(e.f,-6);_t2.copy(e.vel).multiplyScalar(.55).add(_v.set(rnd(-18,18),rnd(-20,-4),rnd(-18,18)));flareFx(_t,_t2)}}
      if(e.hp<e.hp0*.6||e.limp){_t.set(0,0,7).applyMatrix4(e.g.matrixWorld);smokeOn(e.g,_t,.9,false)}
      /* vapour off the wings in hard turns, and thin contrails up high, so you can see them from far away */
      if(e.type!=='tu22'){const k=clamp((e.n-3.4)/2.4,0,1);if(k>.05){if(!e.tw)e.tw=[-5.4,5.4].map(x=>[x,RIB.make({w0:.14,w1:1.1,tg:.6,life:1.7,a:.6,sh:1,rise:-.2,turb:.6,step:11})]);for(const [x,t] of e.tw){_t.set(x,0,3.4).applyMatrix4(e.g.matrixWorld);RIB.emit(t,_t.x,_t.y,_t.z,k)}}}
      if(e.p.y>1500){if(!e.ct)e.ct=RIB.make({w0:.5,w1:4.2,tg:2.2,life:5.5,a:.30,sh:1,rise:0,turb:.5,step:22});_t.set(0,0,8).applyMatrix4(e.g.matrixWorld);RIB.emit(e.ct,_t.x,_t.y,_t.z,clamp((e.p.y-1500)/900,0,1))}
      if(e.p.y<ground(e.p.x,e.p.z)+3){if(e.ally||e.type==='ace'){e.p.y=ground(e.p.x,e.p.z)+40;e.f.y=.4;e.f.normalize()}else{e.state='dying';e.dyT=0;onKill(e,'gnd')}}
      if(!e.ally&&state==='play'&&!pDying&&!CIN.on&&near2(e,ME)<130){hitEnemy(e,999,PP,'p');SYS.why='You collided with another jet';hitPlayer(200,PP,'ram')}
      /* a jet passing close by is one of the best sounds there is */
      const dc=e.p.distanceTo(camera.position);if(e.fd!==undefined&&dc>e.fd&&e.fd<230&&!(e.fly>performance.now())){e.fly=performance.now()+6000;const r=_v.copy(e.vel).sub(PV).length();if(r>70)AUD.at(e.ally?'fly2':Math.random()<.5?'fly1':'fly3',e.p,{g:clamp(r/300,.35,1)*.9,ref:260,lag:0,rate:rnd(.95,1.1),from:e.ally?2:0})}e.fd=dc;
    }else if(e.state==='dying'){
      if(e.bail>0&&(e.bail-=dt)<=0){dropChute(_t.copy(e.p).addScaledVector(e.up,9),e.vel);AUD.at('seat',e.p,{g:.9,ref:240})}
      e.dyT-=dt;e.f.y=Math.max(-.85,e.f.y-dt*(e.type==='tu22'?.10:.38));e.f.normalize();e.rl=(e.rl||rnd(1.6,3.2)*(Math.random()<.5?-1:1));e.up.applyAxisAngle(e.f,e.rl*dt*(e.type==='tu22'?.25:1));e.up.addScaledVector(e.f,-e.up.dot(e.f)).normalize();e.v=Math.max(80,e.v-dt*10);
      burnEmit(e.g,_v.copy(e.f).multiplyScalar(e.v),e.type==='tu22'?140:95,dt,true);
      if(e.dyT<=0||e.p.y<ground(e.p.x,e.p.z)+4){e.state='dead';const vv=_t.copy(e.f).multiplyScalar(e.v).clone(),bg=e.type==='tu22'?2.1:1.3;fireball(e.p,bg,vv);breakUp(e.g,vv);const gy=H(e.p.x,e.p.z);if(FX.ok&&e.p.y<gy+8&&gy>0)addWreck(e.p,1.3);if(KC.e===e&&KC.t<KC.dur-1.4)KC.t=KC.dur-1.4;continue}
    }
    e.vel.copy(e.f).multiplyScalar(e.v);e.p.addScaledVector(e.vel,dt);poseAir(e);if(e.type==='tu22'){const nr=e.p.distanceToSquared(camera.position)<9e5;e.g.userData.near.visible=nr;e.g.userData.far.visible=!nr}
  }}
/* rockets and big bangs: damage falls off with distance */
function splash2(p,R,dmg,own){let n=0;for(const e of enemies){if(e.state!=='alive')continue;const d=e.p.distanceTo(p)-e.D.r*.5;if(d<R){hitEnemy(e,dmg*(1-.6*clamp(d/R,0,1)),e.p,own);n++}}return n}
/* flak: shells that burst around you. FLAK.src are the guns; fewer guns, fewer shells; low and fast is safest */
const FLAK={src:[],t:0};
function updFlak(dt){for(let i=CHN.length-1;i>=0;i--){const c=CHN[i];if((c.t-=dt)<=0){CHN.splice(i,1);if(c.e.state==='alive')hitEnemy(c.e,200,c.e.p,c.own)}}
  const n=FLAK.src.filter(e=>e.state==='alive');if(!n.length||state!=='play'||pDying||CIN.on||MS.done)return;let d=1e9;for(const e of n)d=Math.min(d,e.p.distanceTo(PP));const agl=P.y-ground(P.x,P.z);if(d>3700||agl<45)return;
  if((FLAK.t-=dt)<=0){FLAK.t=rnd(.10,.42)*(4/(n.length+1));const s=rnd(26,95)*(agl<130?1.5:1);_t.copy(PP).addScaledVector(PV,rnd(.15,.8)).add(_v.set(rnd(-1,1),rnd(-.7,.8),rnd(-1,1)).normalize().multiplyScalar(s));flakBurst(_t)}}
function flakBurst(p){pEmit(FIRE,p.x,p.y,p.z,0,0,0,5,13,.09,0,0,1);sparks(p,8,40,120,0,0,0,.12,.4);if(FX.ok)for(let i=0;i<4;i++)fbEmit(SMK,p.x+rnd(-1.5,1.5),p.y+rnd(-1.5,1.5),p.z+rnd(-1.5,1.5),rnd(-4,4),rnd(-3,4),rnd(-4,4),rnd(3,5),rnd(11,18),rnd(3,5.5),.9,rnd(.04,.08),0,1,0,0,0,1.6,.6,1);const d=p.distanceTo(PP);AUD.at('boom2',p,{g:.5,ref:170,lag:.5,rate:rnd(1.3,1.7)});if(d<60)shake=Math.max(shake,.7*(1-d/60)+.15);if(d<24)hitPlayer(9*(1-d/30),p,'flak')}
function hitEnemy(e,dmg,at,own){
  if(e.state!=='alive'&&e.state!=='dying')return;
  sparks(at,7,20,75,e.vel.x*.8,e.vel.y*.8,e.vel.z*.8,.12,.4);
  if(own==='p'){hitFlash=.12;hitT=.16;if(!(hitEnemy.t>performance.now())){hitEnemy.t=performance.now()+45;AUD.play(Math.random()<.5?'thud1':'thud2',{g:.34,rate:rnd(1.1,1.5)})}}
  if(e.state!=='alive')return;if(own==='a'&&(e.type==='ace'||e.type==='tu22')){if(e.hp<e.hp0*.75)return;dmg*=.5}e.hp-=dmg;e.by=own;if(e.mode==='go'&&!e.alone&&e.type!=='tu22')e.mode='attack';
  if(e.hp<=0){if(e.D.air){e.state='dying';e.dyT=e.type==='tu22'?rnd(3.4,4.4):rnd(1.1,2.2);if(dmg>=90&&e.type==='su57')e.dyT=rnd(.05,.5)}else{e.state='wreck';e.g.traverse(o=>{if(o.isMesh)o.material=burntM});e.g.rotateZ(rnd(-.12,.12));fireball(_t.copy(e.p).setY(e.p.y+2),e.D.wreck||1.0);addWreck(e.p,e.D.wreck?1.4:1.1);
      /* fuel sets off whatever stands next to it */
      if(e.D.chain)for(const q of enemies)if(q!==e&&!q.D.air&&q.state==='alive'&&q.p.distanceTo(e.p)<e.D.chain)CHN.push({e:q,t:rnd(.25,.8),own})}onKill(e,own)}}
const CHN=[];
function onKill(e,own){
  const mine=own==='p';if(mine&&e.lastBy==='gun')ST.gunk=(ST.gunk||0)+1;if(e===lockTgt){lockT=0;lockOK=false}
  if(mine){ST['k_'+e.type]=(ST['k_'+e.type]||0)+1;if(e.type==='ace'&&e.lastBy==='gun')ST.aceg=1;}
  if(mine){kills++;ST.kills++;if(!e.D.air)ST.gnd++;const p=e.D.pts*(S.diff==='ace'?1.5:S.diff==='cadet'?.7:1);score+=Math.round(p);feed(e.name+' destroyed',false,Math.round(p));AUD.play('hit1',{g:.3,ui:1});GP.rumble(.3,.7,220);radio('kill',e)}
  else if(own==='a'){feed(e.name+' destroyed by '+(e.byN||'your wingman'));radio('wk',{name:e.byN})}else feed(e.name+' crashed');
  if(e.type==='ace'){MS.q=MS.q.filter(l=>l.w!==e.name);if(MS.line&&MS.line.w===e.name){MS.line=null;AUD.voiceStop()}}
  MS.kill(e,own)}
function hitPlayer(dmg,at,by){
  if(state!=='play'||pDying||CIN.on||KC.on||EJ.on)return;if(by!=='gun'&&by!=='ram')dmg*=dif().dmg;else if(by==='gun')ST.gunh=(ST.gunh||0)+1;const h0=hull;hull-=dmg;ST.dmg+=dmg;shake=Math.max(shake,by==='gun'?.35:1);hurtT=by==='gun'?.35:.9;hurtD=at.clone();GP.rumble(by==='gun'?.4:1,1,by==='gun'?90:420);
  sparks(at,9,15,60,PV.x*.9,PV.y*.9,PV.z*.9,.12,.45);
  if(by==='gun')AUD.play(Math.random()<.5?'hit1':'hit2',{g:.55,rate:rnd(.7,1)});else AUD.play('crash',{g:.8});if(hull>0&&hull<45&&!hitPlayer.w){hitPlayer.w=1;radio('hurt')}
  if(hull<=0)SYS.mortal(by);else SYS.hit(at,by,h0)}
/* ---------- damage: what breaks, fire on board, and how the pilot takes it ----------
   Hits cost hull and break systems on the side they came from. A fire keeps eating the jet until you use the extinguisher, and there is only one bottle.
   At zero the jet is lost, but not at once: there are a few seconds to get out (EJ). */
const SYS={fire:0,out:0,hy:1,leak:0,av:0,bot:1,ext:0,pan:0,br:0,hb:0,cau:0,cn:0,sim:false,L:[],vT:0,
  reset(){Object.assign(this,{fire:0,out:0,hy:1,leak:0,av:0,bot:1,ext:0,cau:0,cn:0,sim:false,vT:0});this.L.length=0},
  /* a caution: two notes, a line of text and the aircraft's own voice */
  note(t,v,bad){this.L=this.L.filter(q=>q.t!==t);this.L.unshift({t,bad:!!bad,a:0});if(this.L.length>5)this.L.pop();this.cn=bad?6:3;this.cau=0;if(v)AUD.warn('Jet|'+v)},
  clear(t){this.L=this.L.filter(q=>q.t!==t)},
  hit(at,by,h0){
    const s=_v.copy(at).sub(PP).applyQuaternion(qInv.copy(jet.g.quaternion).invert()).x<0?-1:1,X=a=>h0>a&&hull<=a;
    if(X(74)){if(Math.random()<.5){this.leak=1;this.note('Fuel leak','Fuel leak.')}else{this.av=1;this.note('Displays failing','Flight controls.')}}
    if(X(56)){this.hy=.62;this.note('Hydraulics, controls are heavy','Hydraulics.')}
    if(X(42)&&!this.out){this.out=s;this.note((s<0?'Left':'Right')+' engine out',(s<0?'Left':'Right')+' engine out.',true);AUD.play('boom2',{g:.5,cut:2600})}
    if(hull>0&&(X(30)||by==='msl'&&hull<72&&Math.random()<.4))this.ignite(s)},
  ignite(s,sim){if(this.fire||pDying)return;this.fire=s;this.sim=!!sim;this.ext=0;this.note('Fire, '+(s<0?'left':'right')+' engine','Engine fire. '+(s<0?'Left.':'Right.'),true);shake=Math.max(shake,.6);if(!sim)shout('fire')},
  /* one bottle: it puts the fire out and shuts that engine down */
  use(){if(state!=='play'||pDying||EJ.on||CIN.on)return;if(!this.fire||this.ext>0){AUD.play('click',{g:.4,ui:1});return}if(this.bot<=0){feed('The bottle is empty',true);AUD.play('click',{g:.5,ui:1});return}this.bot--;this.ext=1.5;AUD.play('clack',{g:.6,ui:1});AUD.play('ext',{g:.7,delay:.08,cut:inCk()?5200:3000})},
  mortal(by){hull=0;pDying=true;const q=by==='ram'||P.y-ground(P.x,P.z)<14;pDyT=q?.12:rnd(6.6,8.2);AUD.play('boom2',{g:.9});AUD.play('crash',{g:.6});shake=1.1;if(q)return;this.fire=this.fire||(Math.random()<.5?-1:1);this.ext=0;this.out=2;this.dy=rnd(0,6);this.sg=Math.random()<.5?-1:1;TSC.want=.45;AUD.slow(.6);this.slo=1.0;this.note('Eject','Eject. Eject.',true);shout('eject')},
  step(dt,raw){
    if(this.slo>0&&(this.slo-=raw)<=0&&!KC.on&&!EJ.on&&!FILM.on){TSC.want=1;AUD.slow(1)}
    const go=state==='play'&&!CIN.on&&!KC.on&&!MS.done&&!EJ.on;
    if(go&&!pDying){
      if(this.ext>0){if((this.ext-=dt)<=0){const s=this.fire;this.fire=0;this.clear('Fire, '+(s<0?'left':'right')+' engine');if(this.sim){this.sim=false;this.bot=1}else{if(!this.out)this.out=s;this.note((s<0?'Left':'Right')+' engine shut down');shout('fireout')}feed('The fire is out')}}
      else if(this.fire&&!this.sim){const d=dt*1.25*(.5+.5*dif().dmg);hull-=d;ST.dmg+=d;if(hull<=0)this.mortal('fire')}
      if(this.leak){fuel=Math.max(300,fuel-dt*26);if((this.lk=(this.lk||0)-dt)<=0){this.lk=.05;_t.set(rnd(-1.5,1.5),-.2,6).applyMatrix4(jet.g.matrixWorld);pEmit(SMOKE,_t.x,_t.y,_t.z,PV.x*.55,PV.y*.55,PV.z*.55,.5,rnd(3,5),.9,0,.75,.22)}}}
    /* caution tone */
    if(go&&this.cn>0&&(this.cau-=raw)<=0){this.cau=.42;this.cn--;const b=this.L[0]&&this.L[0].bad;AUD.tone(b?980:720,.13,'square',.045);AUD.tone(b?760:540,.13,'square',.045,.17)}
    if(go&&pDying&&(this.vT-=raw)<=0){this.vT=2.6;if(this.vT0)AUD.warn('Jet|Eject. Eject.');this.vT0=1}if(!pDying)this.vT0=0;
    for(const q of this.L)q.a+=raw;
    /* stress goes up fast and comes down slowly; the breath shows it, and every hard pull */
    const st=!go?0:pDying?1:Math.max(this.fire&&!this.sim?.86:0,hull<30?.74:hull<46?.5:hull<72?.26:0,MSLD<2400?.62:MSLD<5200?.34:0,this.sim?.4:0),g=go?clamp((Math.abs(gLoad)-3.5)/4,0,1):0;
    this.pan+=(st-this.pan)*(1-Math.exp(-raw*(st>this.pan?2.4:.32)));const p=EJ.on?.9:this.pan,ck=inCk()&&!FILM.on,on=state==='play'&&!CIN.on&&!MS.done||EJ.on;
    this.br=on?clamp((ck?.34:0)+p*(ck?.75:.62)+g*(ck?.5:.18),0,1):0;this.brr=1+p*.62+g*.22;this.hb=on&&p>.42?clamp((p-.42)*2.1,0,1):0;this.hbr=1.15+p*.95;
    if(this.fire&&go&&!RM)shake=Math.max(shake,pDying?.42:.13)}};
/* a line that cannot wait: it goes ahead of everything else on the radio */
function shout(k){const L=CALLS[k];if(!L||S.mode!=='dogfight')return;const o=L.filter(q=>q[0]==='Stella'||q[0]==='Angel Six'||allies.some(a=>a.state==='alive'&&a.name===q[0]&&!a.home));if(!o.length)return;const w=o[(Math.random()*o.length)|0],t=w[1][(Math.random()*w[1].length)|0];if(MS.line){MS.line.end=true;MS.line=null;AUD.voiceStop()}MS.gap=0;MS.say(w[0],t);MS.q.unshift(MS.q.pop())}

/* ---------- rescue gear: helicopter, parachute, ejection seat (assets/rescue.js) ---------- */
const RSC=(()=>{const A=window.SCA.rescue,M={},G={};for(const n in A)M[n]=patch(new THREE.MeshStandardMaterial({map:natTx(A[n].col,true),roughness:n==='chute'?.95:n==='seat'?.72:.55,metalness:n==='seahawk'?.12:0,side:THREE.DoubleSide,envMapIntensity:n==='chute'?1.25:.95}),false,false,{ts:1});
  const geo=(n,k)=>{const q=n+k;if(!G[q]){G[q]=natGeo(A[n],[k]);G[q].clearGroups()}return G[q]},mesh=(n,k)=>{const m=new THREE.Mesh(geo(n,k),M[n]);m.castShadow=true;return m};
  const disc=new THREE.CircleGeometry(8.2,48),dm=new THREE.MeshBasicMaterial({color:lin('#15181a'),transparent:true,opacity:.13,depthWrite:false,side:THREE.DoubleSide});disc.rotateX(-Math.PI/2);
  const heli=()=>{const g=new THREE.Group(),n=new THREE.Group(),f=mesh('seahawk','far'),pv=A.seahawk.pivots,b=new THREE.Group();b.name='body';g.add(b);n.add(mesh('seahawk','body'));b.add(n,f);f.visible=false;const spin=(k,p)=>{const r=new THREE.Group();r.position.set(...p);r.add(mesh('seahawk',k));b.add(r);return r},r=spin('rotor',pv.rotor),t=spin('trotor',pv.trotor),d=new THREE.Mesh(disc,dm);d.position.set(0,pv.rotor[1]-.1,0);b.add(d);b.position.y=-2.4;
    Object.assign(g.userData,{near:n,far:f,spin(dt){r.rotation.y-=dt*24;t.rotation.x+=dt*66}});return g};
  /* the pilot hangs about a metre below the point where all lines meet */
  const man=()=>{const g=new THREE.Group(),p=PPL.sit();p.position.set(0,-1.28,3.95);g.add(p);return g};
  const chuter=()=>{const g=new THREE.Group(),c=mesh('chute','body'),m=man();c.castShadow=true;g.add(c,m);g.userData.can=c;return g};
  const seat=()=>{const g=new THREE.Group(),s=mesh('seat','body');s.rotation.y=-Math.PI/2;s.position.set(0,-1.42,.16);g.add(s);return g};
  return {heli,man,chuter,seat}})();
/* somebody coming down under a parachute, far away in the world */
const CHU=[];function dropChute(p,v){const g=RSC.chuter();g.position.copy(p);scene.add(g);CHU.push({g,p:p.clone(),v:v.clone().multiplyScalar(.4),t:0,a:rnd(0,6)})}
function putMan(x,z){const g=PPL.person('guard'),y=H(x,z);g.position.set(x,y,z);scene.add(g);const c={g,p:new THREE.Vector3(x,y,z),man:1,t:0,k:0};CHU.push(c);return c}
function updChutes(dt){for(let i=CHU.length-1;i>=0;i--){const c=CHU[i];if(c.man){if((c.k-=dt)<=0){c.k=.16;pEmit(SMOKE,c.p.x+9+rnd(-.5,.5),c.p.y+.6,c.p.z+3,rnd(-.4,.4)+1.4,rnd(3,5),rnd(-.4,.4),1.4,rnd(9,14),rnd(5,8),0,.85,.6)}continue}const o=clamp((c.t-1.2)/1.4,0,1),k=lerp(.004,.23,o*o),s=c.v.length();c.t+=dt;c.v.y-=9.81*dt;c.v.multiplyScalar(1/(1+k*s*dt));c.p.addScaledVector(c.v,dt);const g=ground(c.p.x,c.p.z)+1.6;if(c.p.y<g){c.p.y=g;c.v.set(0,0,0)}c.g.position.copy(c.p);c.g.rotation.set(Math.sin(c.t*1.3+c.a)*.12,c.a,Math.cos(c.t*1.1)*.12);const w=lerp(.10,1,o);c.g.userData.can.scale.set(w,lerp(1.15,1,o),w);if(c.t>90){scene.remove(c.g);CHU.splice(i,1)}}}

/* ---------- ejection ---------- */
const EJ={on:false,hold:0,t:0,p:new THREE.Vector3(),v:new THREE.Vector3(),jp:new THREE.Vector3(),jv:new THREE.Vector3(),q:new THREE.Quaternion(),g:null,o:0,psi:0,ya:0,pi:0,btn:false,
  can(){return state==='play'&&!this.on&&!CIN.on&&!KC.on&&!MS.done&&P.y>1&&RUN.kind!=='race'&&jet.g.visible&&(!onGround||P.v>20)},
  need(){return pDying||hull<30||SYS.fire&&!SYS.sim?.26:.95},
  /* the handle has to be held: a moment when the jet is finished, longer when it is not */
  poll(raw){if((keys.KeyJ||this.btn||GP.ej)&&this.can()){this.hold+=raw;if(this.hold>=this.need())this.go()}else this.hold=Math.max(0,this.hold-raw*3)},
  go(){this.on=true;this.hold=0;this.t=0;this.o=0;this.sep=false;this.dn=false;this.fd=0;this.bu=SYS.fire||pDying;this.left=pDying?rnd(1.5,2.1):this.bu?2.6:4.2;this.jp.copy(PP);this.jv.copy(PV);this.q.copy(jet.g.quaternion);this.psi=P.psi;this.ya=this.pi=0;this.ph=rnd(0,6);
    const up=_t.set(0,1,0).applyQuaternion(this.q);this.up=up.clone();this.p.copy(_t2.set(0,1.1,-3.9).applyMatrix4(jet.g.matrixWorld));this.v.copy(PV).addScaledVector(up,17);
    this.g=new THREE.Group();this.can0=RSC.chuter();this.can0.userData.can.visible=false;this.seat=RSC.seat();this.g.add(this.can0,this.seat);scene.add(this.g);const f=sprite(new THREE.Color(1,.72,.35),3.4);f.position.set(0,-1.7,.2);this.g.add(f);this.fl=f;this.rb=RIB.make({w0:.5,w1:5,tg:1.7,life:5,a:.9,sh:.9,heat:1,rise:.6,turb:1.2,step:3});
    pDying=true;SYS.slo=0;MS.q.length=0;MS.line=null;MS.hintO=null;AUD.voiceStop();TSC.want=.42;AUD.slow(.6);AUD.play('seat',{g:1});AUD.play('mis',{g:.7,delay:.04});AUD.play('crash',{g:.5});shake=1.1;GP.rumble(1,1,700);lockTgt=null;MSLD=1e9;for(const m of missiles)if(m.tgt===ME)m.tgt=null;tFire=tBoost=tBrake=tMis=false;RUN.ej=(RUN.ej||0)+1;this.said=0},
  step(dt,raw){
    this.t+=dt;const t=this.t,p=this.p,v=this.v;if(t>1.0&&TSC.want<1){TSC.want=1;AUD.slow(1)}
    /* the seat's rocket, then air resistance: a man on a seat stops almost at once */
    if(t<.36){v.addScaledVector(this.up,86*dt);v.y+=30*dt;_t.set(0,-1.9,.3).applyMatrix4(this.g.matrixWorld);RIB.emit(this.rb,_t.x,_t.y,_t.z,1);for(let i=0;i<3;i++)pEmit(FIRE,_t.x,_t.y,_t.z,v.x-this.up.x*30+rnd(-4,4),v.y-this.up.y*30,v.z-this.up.z*30+rnd(-4,4),1.1,.3,.10,0,0,1)}this.fl.visible=t<.36;
    const agl=p.y-Math.max(H(p.x,p.z),0),t0=agl<170?1.05:2.0;if(!this.sep&&t>t0){this.sep=true;this.sv=v.clone().multiplyScalar(.8).addScaledVector(this.up,-4);this.sp=p.clone();this.g.remove(this.seat);scene.add(this.seat);this.can0.userData.can.visible=true;AUD.play('chute',{g:.9,delay:.12});this.t1=t}
    if(this.sep)this.o=clamp((t-this.t1-.1)/(agl<170?.8:1.25),0,1);const o=this.o,k=lerp(t<t0-.5?.0030:.012,.23,o*o*o),s=v.length();v.y-=9.81*dt;v.multiplyScalar(1/(1+k*s*dt));
    if(o>=1){if(!this.open){this.open=true;shake=Math.max(shake,.5);AUD.play('thud2',{g:.8})}const ix=(keys.ArrowRight||keys.KeyD?1:0)-(keys.ArrowLeft||keys.KeyA?1:0)+GP.x+sx;this.tr=(this.tr||0)+(clamp(ix,-1,1)*.7-(this.tr||0))*(1-Math.exp(-dt*2));this.psi+=this.tr*dt;v.x+=(Math.sin(this.psi)*5-v.x)*(1-Math.exp(-dt*.8));v.z+=(-Math.cos(this.psi)*5-v.z)*(1-Math.exp(-dt*.8))}
    p.addScaledVector(v,dt);const gy=Math.max(H(p.x,p.z),0)+1.55;if(p.y<gy){p.y=gy;v.set(0,0,0);if(!this.dn){this.dn=true;AUD.play('thud1',{g:.7})}}
    /* hanging and swinging */
    _qe.setFromEuler(_ee.set(Math.sin(t*1.25+this.ph)*.13*o,-this.psi,-(this.tr||0)*.35+Math.cos(t*1.05+this.ph)*.12*o,'YXZ'));this.q.slerp(_qe,1-Math.exp(-dt*(this.sep?2.6:.9)));this.g.position.copy(p);this.g.quaternion.copy(this.q);const w=lerp(.07,1,o<1?o*o*(1+.25*Math.sin(o*9)*(1-o)):1),c=this.can0.userData.can;c.scale.set(w,lerp(1.2,1,o),w);this.g.updateMatrixWorld();
    if(this.sep&&this.seat.parent===scene){this.sv.y-=9.81*dt;this.sv.multiplyScalar(1/(1+.0030*this.sv.length()*dt));this.sp.addScaledVector(this.sv,dt);this.seat.position.copy(this.sp);this.seat.rotateX(dt*2.2);this.seat.rotateZ(dt*.9);if(this.sp.y<Math.max(H(this.sp.x,this.sp.z),0))scene.remove(this.seat)}
    /* the empty jet flies on without you */
    if(jet.g.visible){this.jv.y-=9.81*dt*.55;this.jp.addScaledVector(this.jv,dt);_v.copy(this.jv).normalize();_qe.setFromUnitVectors(noseD,_v);jet.g.quaternion.premultiply(_qg.identity().slerp(_qe,1-Math.exp(-dt*1.5)));jet.g.rotateZ(dt*(this.bu?1.3:.35)*(SYS.sg||1));noseD.set(0,0,-1).applyQuaternion(jet.g.quaternion);jet.g.position.copy(this.jp);if(this.bu)burnEmit(jet.g,this.jv,120,dt,true);
      const jg=Math.max(H(this.jp.x,this.jp.z),0);if((this.left-=dt)<=0||this.jp.y<jg+3){fireball(this.jp,1.5,this.jv.clone().multiplyScalar(.5));crashP.copy(this.jp);crashFollow=breakUp(jet.g,this.jv.clone());if(FX.ok&&this.jp.y<jg+9&&jg>0)addWreck(this.jp,1.5);AUD.at('boom1',this.jp,{g:1,ref:260})}}
    P.x=p.x;P.y=p.y;P.z=p.z;P.v=v.length();P.psi=this.psi;if(P.v>.1)dirV.copy(v).divideScalar(P.v);onGround=false;
    if(!this.said&&t>4.6){this.said=1;const L=CALLS.chute.filter(q=>q[0]==='Stella'||allies.some(a=>a.state==='alive'&&a.name===q[0])),q=L[(Math.random()*L.length)|0];if(S.mode==='dogfight')MS.say(q[0],q[1][0]);else MS.say('Stella',CALLS.chute.find(q=>q[0]==='Stella')[1][0])}
    if(t>13||this.dn||this.skip&&t>1.6){this.fd+=raw*1.5;if(this.fd>=1)this.end()}},
  cam(dt,raw){const p=this.p,t=this.t,o=this.o,sw=sstep(1.6,3.6,t);this.ya-=(MA.dx*.0032)+(GP.rx||0)*raw*2;this.pi=clamp(this.pi+MA.dy*.0026+(GP.ry||0)*raw*1.4,-.9,.7);MA.dx=MA.dy=0;
    const a=this.psi+this.ya+lerp(1.75,.55,sw)+Math.max(0,t-3)*.05,R=lerp(7.5,17,sw),e=lerp(.02,-.04,sw)+this.pi;
    camera.position.set(p.x-Math.sin(a)*Math.cos(e)*R,p.y+Math.sin(e)*R+lerp(1.2,3.6,sw),p.z+Math.cos(a)*Math.cos(e)*R);const g=Math.max(H(camera.position.x,camera.position.z),0)+1.2;if(camera.position.y<g)camera.position.y=g;
    look.copy(p);look.y+=lerp(.4,3.4,o*sw);if(jet.g.visible)look.lerp(_t.copy(this.jp).sub(p).clampLength(0,9).add(p),.32*(1-sw));camera.up.set(0,1,0);camera.lookAt(look);camera.fov+=((t<1.2?66:54)-camera.fov)*(1-Math.exp(-raw*3));camera.updateProjectionMatrix();return true},
  hud(c,u,W,Hh){const t=this.t;if(t<.5){c.globalAlpha=(1-t/.5)*.55;c.fillStyle='#fff3dc';c.fillRect(0,0,W,Hh);c.globalAlpha=1}
    if(this.open){hT(Math.max(0,Math.round(this.p.y-Math.max(H(this.p.x,this.p.z),0)-1.5))+' m',W/2,Hh*.86,26,HC.w,'center',NUM);if(!TOUCH&&t<9){const k=K('ej')==='J'?'A  D':'Left stick';hT(k+'   steer the parachute',W/2,Hh*.86+26*u,16,HC.w,'center',SANS,500)}}
    if(!TOUCH&&t>1.6){c.globalAlpha=.6;hT('Space to skip',W-30*u,Hh-26*u,14,HC.w,'right',SANS,500);c.globalAlpha=1}
    subs(Hh-(TOUCH?64:44)*u);if(this.fd>0){c.globalAlpha=Math.min(1,this.fd);c.fillStyle='#000';c.fillRect(0,0,W,Hh);c.globalAlpha=1}},
  end(){const z=clamp(this.p.z,-17000,1500);MS.q=[];if(MS.line){MS.line.end=true;MS.line=null;AUD.voiceStop()}this.clear();state='play';this.res=true;const L=S.cine===false?null:FILM.scene('_rescue',Math.abs(this.p.x-route(z))<2600?'pick':'pick');P.x=clamp(this.p.x,-9000,5200);P.z=z;if(L)FILM.play(L,{soft:true,then:()=>this.over()});else this.over()},
  over(){this.res=false;this.clear();jet.g.visible=false;for(const l of [enemies,allies])for(const e of l)e.g.visible=false;crashFollow=null;crashP.copy(camera.position).add(_v.set(0,0,-1).applyQuaternion(camera.quaternion).multiplyScalar(60));RUN.why='The jet is gone. You are not.';RUN.won=false;RUN.deaths++;CIN.on=false;MS.gen=null;MS.q.length=0;MS.line=null;MS.obj=null;MS.hintO=null;MS.timer=null;MS.wps=[];AUD.music('');RUN.out=true;showOver()},
  clear(){if(this.g){scene.remove(this.g);this.g=null}if(this.seat)scene.remove(this.seat);this.on=false;this.hold=0;this.fd=0;this.skip=false;this.open=false;this.tr=0}};
const _qe=new THREE.Quaternion(),_qg=new THREE.Quaternion(),_ee=new THREE.Euler();

/* ---------- your squadron ----------
   Three wingmen with names. They fight on their own, follow four orders, get hit, go home when their jet is finished, or bail out. */
const SQM=[{n:'Rook',slot:[42,3,30]},{n:'Wren',slot:[-42,2,32]},{n:'Moose',slot:[86,6,62]}];
const SQ={ord:'free',lost:{},show:0,
  /* brings up the wingmen named, unless they are already here or were lost in this mission */
  call(names){for(const n of names){if(this.lost[n]||allies.some(a=>a.name===n&&a.state==='alive'))continue;const m=SQM.find(q=>q.n===n),s=m.slot,c=Math.cos(P.psi),k=Math.sin(P.psi),e=spawnUnit('f18',{name:n,x:P.x+c*s[0]*1.4-k*(s[2]+90),z:P.z+k*s[0]*1.4+c*(s[2]+90),y:Math.max(P.y+s[1]*4,ground(P.x+c*s[0],P.z+k*s[0])+60),psi:P.psi,v:Math.max(P.v,150),slot:s,hp:260,sk:.72});e.sq=1;e.mcd=rnd(7,16);if(this.ord!=='atk'){e.ord=this.ord;e.form=this.ord==='form'}}this.show=9;return allies.filter(a=>a.sq&&a.state==='alive')},
  alive:()=>allies.filter(a=>a.sq&&a.state==='alive'&&!a.home),
  /* 1 attack my target, 2 cover me, 3 form up, 4 fight freely */
  order(i){const L=this.alive();if(state!=='play'||CIN.on||EJ.on||S.mode!=='dogfight')return;if(!L.length){AUD.play('click',{g:.4,ui:1});return}const k=['atk','cov','form','free'][i],tg=lockTgt&&lockTgt.state==='alive'?lockTgt:null;if(k==='atk'&&!tg){feed('Choose a target first',true);AUD.play('click',{g:.5,ui:1});return}
    this.ord=k;this.show=6;this.fl=1.2;ST.ord=(ST.ord||0)+1;for(const e of L){e.ord=k;e.ordT=k==='atk'?tg:null;e.tgt=null;e.form=k==='form';e.mode='attack'}AUD.play('clack',{g:.45,ui:1,rate:1.3});const w=L[(Math.random()*L.length)|0],c=(CALLS[k]||[]).find(q=>q[0]===w.name);if(c&&!MS.q.length){if(MS.line&&!MS.line.film&&MS.line.a<.3)return;const t=c[1][(Math.random()*c[1].length)|0];if(!MS.line)MS.say(w.name,t)}},
  cycle(){this.order((['atk','cov','form','free'].indexOf(this.ord)+1)%4)},
  text(e){return e.state!=='alive'?'Down':e.home?'Heading home':e.hp<e.hp0*.6?'Damaged':!e.tgt?'With you':e.tgt.D&&!e.tgt.D.air?'Attacking the ground':'Fighting'},
  gone(e,how){this.lost[e.name]=1;ST.lost=(ST.lost||0)+1;const c=(CALLS[how]||[]).find(q=>how==='wout'?q[1][0].startsWith(e.name):q[0]===e.name);if(c){if(MS.line&&!MS.line.film){MS.line.end=true;MS.line=null;AUD.voiceStop()}MS.gap=0;MS.say(c[0],c[1][0]);MS.q.unshift(MS.q.pop())}},
  hit(e,dmg,at){if(e.state!=='alive'||state!=='play'||CIN.on||MS.done)return;sparks(at,6,20,70,e.vel.x*.8,e.vel.y*.8,e.vel.z*.8,.12,.4);e.hp-=dmg;
    if(e.hp<=0){e.state='dying';e.dyT=rnd(1.5,2.8);e.bail=.7;feed(e.name+(e.D.heli?' was shot down':' is hit'),true);if(e.sq)this.gone(e,'wout')}
    else if(e.sq&&!e.home&&e.hp<e.hp0*.34){e.home=1;e.tgt=null;e.goal=new THREE.Vector3(2400,1100,-300);feed(e.name+' is heading home',true);this.gone(e,'whit')}}};
/* a helicopter: flies to its goal low over the hills, slows down and hovers there */
function heliAI(e,dt){const G=e.goal||e.p,dx=G.x-e.p.x,dz=G.z-e.p.z,d=Math.hypot(dx,dz),vt=Math.min(e.vt||64,d*.22),al=e.v;e.v+=clamp(vt-e.v,-7*dt,6*dt);if(d>12){const a=Math.atan2(dx,-dz),y=Math.atan2(Math.sin(a-e.dir2),Math.cos(a-e.dir2));e.yr=(e.yr||0)+(clamp(y*1.2,-.45,.45)-(e.yr||0))*(1-Math.exp(-dt*2));e.dir2+=e.yr*dt}else e.yr=0;
  let g=ground(e.p.x,e.p.z);for(const k of [60,140,260,420])g=Math.max(g,ground(e.p.x+Math.sin(e.dir2)*k*Math.min(1,e.v/40),e.p.z-Math.cos(e.dir2)*k*Math.min(1,e.v/40))-k*.05);const ty=g+(d<160?(e.hov||16):46),vy=clamp((ty-e.p.y)*.5,-7,9);e.vy2=(e.vy2||0)+(vy-(e.vy2||0))*(1-Math.exp(-dt*1.6));
  e.f.set(Math.sin(e.dir2),0,-Math.cos(e.dir2));e.vel.copy(e.f).multiplyScalar(e.v);e.vel.y=e.vy2;e.p.addScaledVector(e.vel,dt);e.dist=d;e.pt2=(e.pt2||0)+(clamp(-(e.v*.0036)-(e.v-al)/Math.max(dt,.001)*.012,-.3,.2)-(e.pt2||0))*(1-Math.exp(-dt*1.4));e.g.position.copy(e.p);e.g.rotation.set(e.pt2,-e.dir2,-(e.yr||0)*.5,'YXZ');e.g.userData.spin(dt);
  const c=e.p.distanceToSquared(camera.position)<250000;e.g.userData.near.visible=c;e.g.userData.far.visible=!c;if(e.hp<e.hp0*.6){_t.set(0,1,3).applyMatrix4(e.g.matrixWorld);smokeOn(e.g,_t,.8,false)}}

/* ---------- special weapons: quad missiles that lock four targets at once, and unguided rockets ---------- */
const SPW={quad:{name:'Quad missiles',max:2,re:15,d:'Locks up to four targets at the same time and fires at all of them. Two salvos, then they reload.'},rocket:{name:'Rockets',max:38,re:11,d:'Hold to fire a stream of unguided rockets. The cross shows where they land. Devastating against vehicles and parked aircraft.'}};
let wpn=0,spN=2,spT=0,rkT=0,rkS=1,tMis=false;const SALV=[];
const spw=()=>SPW[S.spw]?S.spw:'quad';
function switchWeapon(){if(state!=='play'||CIN.on||S.mode!=='dogfight')return;wpn^=1;AUD.play('clack',{g:.5,ui:1,rate:1.2});for(const e of enemies)e.ql=0}
const quadTargets=()=>enemies.filter(e=>e.state==='alive'&&e.ql>=1).sort((a,b)=>angTo(a)-angTo(b)).slice(0,4);
function fireQuad(){const T=quadTargets();if(spN<=0||!T.length){AUD.play('click',{g:.5});return}spN--;spT=0;for(let i=0;i<4;i++)SALV.push({t:i*.13,e:T[i%T.length],s:i%2?1:-1,k:i});ST.msl+=4;for(const e of T)e.ql=0}
function updSpecial(dt){
  if(state!=='play'||S.mode!=='dogfight')return;const W=SPW[spw()],firing=!CIN.on&&!KC.on&&!MS.done&&!pDying&&!onGround&&P.y>0;
  if(spN<W.max&&!(wpn&&spw()==='rocket'&&tMis&&spN>0)){spT+=dt;if(spw()==='quad'?spT>W.re:spN<=0?spT>W.re:spT>2.5){spT=0;if(spw()==='quad')spN++;else spN=spN<=0?W.max:Math.min(W.max,spN+6);if(spw()==='quad'||spN===W.max)AUD.play('clack',{g:.4,ui:1})}}
  for(let i=SALV.length-1;i>=0;i--){const q=SALV[i];if((q.t-=dt)<=0){SALV.splice(i,1);if(!firing)continue;_t.set(q.s*(3.1+(q.k>1?.9:0)),-.9,.5).applyQuaternion(jet.g.quaternion).add(PP);_t2.copy(noseD).addScaledVector(_v.set(q.s,.25,0).applyQuaternion(jet.g.quaternion),.10).normalize();addMissile(_t,_t2,P.v+20,q.e.state==='alive'?q.e:null,'p');AUD.play('mis',{g:.6,rate:rnd(1,1.15),pan:q.s*.4});shake=Math.max(shake,.25);GP.rumble(.5,.4,130)}}
  if(wpn&&spw()==='quad'){if((updSpecial.t=(updSpecial.t||0)-dt)<=0){updSpecial.t=.2;for(const e of enemies)e.qv=e.state==='alive'&&!e.hide&&angTo(e)<.46&&e.p.distanceTo(PP)<5200*lockK()&&clearView(e)}
    let n=0;const L=enemies.filter(e=>e.qv&&e.state==='alive').sort((a,b)=>angTo(a)-angTo(b));for(const e of enemies){const k=L.indexOf(e),was=e.ql;e.ql=k>=0&&k<4&&spN>0?Math.min(1,e.ql+dt*1.15):Math.max(0,e.ql-dt*2);if(e.ql>=1&&was<1)AUD.tone(1400+200*n,.07,'square',.04);if(e.ql>=1)n++}}
  if(wpn&&spw()==='rocket'&&tMis&&firing&&spN>0){rkT-=dt;while(rkT<=0&&spN>0){rkT+=.075;spN--;rkS=-rkS;_t.set(rkS*3.6,-.95,-1).applyQuaternion(jet.g.quaternion).add(PP);_t2.copy(noseD);
      if(lockTgt&&!lockTgt.D.air){_v.copy(lockTgt.p).sub(PP).normalize();const a=_v.angleTo(_t2);if(a<.05)_t2.lerp(_v,.5).normalize()}
      fireBullet(_t,_t2,590,PV,'p',.008,1);const b=bullets[bullets.length-1];b.rk=RIB.make({w0:.22,w1:1.7,tg:.7,life:1.5,a:.7,sh:1,heat:1,rise:.3,turb:.7,step:9});b.life=3.4;ST.rk=(ST.rk||0)+1;AUD.play('rocket',{g:.55,rate:rnd(.9,1.1),pan:rkS*.4});shake=Math.max(shake,.22)}}else rkT=Math.max(0,rkT-dt)}
/* rain and cloud weaken the radar */
const lockK=()=>WX.on&&P.y<AU.uTop.value?.72:1;
/* where rockets fired now would land */
function rocketAim(out){_v.copy(noseD).multiplyScalar(590).add(PV);for(let t=.12;t<3.3;t*=1.07){out.copy(PP).addScaledVector(_v,t);out.y-=4.9*t*t;if(out.y<ground(out.x,out.z))return true}return false}
/* ---------- target choice and missile lock ---------- */
const canLock=e=>e.state==='alive',angTo=e=>_d.copy(e.p).sub(PP).normalize().angleTo(noseD);
function clearView(e){for(let k=1;k<7;k++){const t=k/7;if(ground(lerp(PP.x,e.p.x,t),lerp(PP.z,e.p.z,t))>lerp(PP.y,e.p.y+4,t)-2)return false}return true}
function nextTarget(){let b=null,bs=1e9;for(const e of enemies){if(!canLock(e)||e===lockTgt)continue;const s=angTo(e)+(e.tk||0)*3+e.p.distanceTo(PP)/14000;if(s<bs){bs=s;b=e}}if(b){enemies.forEach(e=>e.tk=(e.tk||0)*.5);if(lockTgt)lockTgt.tk=1;b.tk=.6;lockTgt=b;lockT=0;lockAway=-3;AUD.play('click',{g:.35,ui:1,rate:1.2})}}
function updLock(dt){
  if(lockTgt&&!canLock(lockTgt)){lockTgt=null;lockT=0;lockAway=0}
  let best=null,bs=1e9;for(const e of enemies){if(!canLock(e))continue;const a=angTo(e),d=e.p.distanceTo(PP);if(d>14000)continue;const s=a+d/9000+(e.D.air?0:.05);if(s<bs){bs=s;best=e}}
  if(!lockTgt){lockTgt=best;lockT=0;lockAway=0}else if(best&&best!==lockTgt){const a=angTo(lockTgt);if(a>.7&&angTo(best)<.35)lockAway+=dt;else lockAway=Math.min(lockAway,0)+dt*.0;if(lockAway>1.1){lockTgt=best;lockT=0;lockAway=0}}
  if(lockTgt){const a=angTo(lockTgt),d=lockTgt.p.distanceTo(PP);if((updLock.t=(updLock.t||0)-dt)<=0){updLock.t=.25;updLock.los=clearView(lockTgt)}if(!lockTgt.hide&&a<.36&&d<(lockTgt.D.air?4000:4600)*lockK()&&d>90&&updLock.los)lockT=Math.min(1.2,lockT+dt*(lockTgt.type==='ace'?.75:1.15));else lockT=Math.max(0,lockT-dt*2.6)}
  const was=lockOK;lockOK=!!lockTgt&&lockT>.8&&misN>0;if(lockOK&&!was){AUD.tone(1480,.09,'square',.05);AUD.tone(1980,.13,'square',.05,.1)}
  /* incoming: the closer the missile, the faster the warning */
  let md=1e9;for(const m of missiles)if(m.tgt===ME)md=Math.min(md,m.p.distanceTo(PP));MSLD=md;if(md<1e9&&(lockBeep-=dt)<=0){lockBeep=clamp(md/4500,.09,.42);AUD.tone(2350,.045,'square',.075);AUD.tone(1850,.045,'square',.06,.045)}}
let MSLD=1e9;

/* ---------- cockpit view: the F/A-18E cockpit from assets/cockpit.js, with the real sun, shadows and working displays ---------- */
const ck=new THREE.Scene(),ckCam=new THREE.PerspectiveCamera(70,1,.02,40);
const ckSun=new THREE.DirectionalLight(0xffffff,3),ckAmb=new THREE.HemisphereLight(0xbfd4ff,0x303030,.45),ckScr=new THREE.PointLight(0x8dffb4,0,1.3,2);ck.add(ckSun,ckSun.target,ckAmb,ckScr);ckScr.position.set(0,.62,-4.34);
const CKC=new THREE.Vector3(0,.70,-4.25);ckSun.target.position.copy(CKC);ckSun.castShadow=true;ckSun.shadow.mapSize.set(2048,2048);ckSun.shadow.bias=-.0007;ckSun.shadow.normalBias=.0012;ckSun.shadow.radius=1.6;Object.assign(ckSun.shadow.camera,{left:-1.05,right:1.05,top:1.05,bottom:-1.05,near:.4,far:5});
let hudPl=null,ckShT=0,ckShade=1,thr=null,stk=null,stkTrig=null,mirRT=null,mirCam=null,mirTk=0;
const EYE=new THREE.Vector3(0,.89,-3.92),headE=new THREE.Euler(0,0,0,'YXZ'),headQ=new THREE.Quaternion(),qInv=new THREE.Quaternion();
const cv2=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return [c,c.getContext('2d')]};
const D2R=Math.PI/180,HUDW=.21,[hudC,hudX]=cv2(512,512),hudTex=new THREE.CanvasTexture(hudC),NDL={},LIGHTS=[],LMPS={},SCR={};let adiBall=null,bankPtr=null,gMax=1,etT=0,gearH=null;
const P2=(cx,cy,R,a)=>[cx+Math.sin(a*D2R)*R,cy-Math.cos(a*D2R)*R],CKF='"B612",Arial,sans-serif',CKM='"B612 Mono",ui-monospace,Menlo,monospace';
const gAng=(o,v)=>o.f?o.f(v):o.a0+(clamp(v,o.min,o.max)-o.min)/(o.max-o.min)*(o.a1-o.a0);
const ckRR=(x,a,b,w,h,r)=>{x.beginPath();x.moveTo(a+r,b);x.arcTo(a+w,b,a+w,b+h,r);x.arcTo(a+w,b+h,a,b+h,r);x.arcTo(a,b+h,a,b,r);x.arcTo(a,b,a+w,b,r);x.closePath()};
/* the three round standby instruments */
const GDEF={asi:{a0:18,a1:342,f:v=>{v=clamp(v,0,850);return v<100?v*.25:v<200?25+(v-100)*.75:v<400?100+(v-200)*.55:210+(v-400)*.29},min:0,max:850,mi:50,mj:100,nums:[1,2,3,4,5,6,7,8].map(v=>v*100),fmt:v=>v/100,title:'KNOTS',ty:-.30,unit:'X 100',uy:-.14},
  alt:{a0:0,a1:360,min:0,max:1000,mi:20,mj:100,wrap:1,nums:[0,1,2,3,4,5,6,7,8,9].map(v=>v*100),fmt:v=>v/100,title:'ALT',ty:-.36,unit:'100 FT',uy:.42},
  vsi:{f:v=>-90+Math.sign(v)*Math.sqrt(Math.min(Math.abs(v),6)/6)*168,min:-6,max:6,mi:.5,mj:1,nums:[-6,-4,-2,-1,0,1,2,4,6],fmt:v=>Math.abs(v),title:'CLIMB',ty:-.30,unit:'1000 FT/MIN',uy:.30,tx:.16}};
function ckMarks(x,o,cx,cy,r){x.save();x.strokeStyle=x.fillStyle='#eceee6';x.lineCap='butt';const n=Math.round((o.max-o.min)/o.mi);
  for(let i=0;i<=n;i++){if(o.wrap&&i===n)break;const v=o.min+i*o.mi,mj=Math.abs(v/o.mj-Math.round(v/o.mj))<1e-6,a=gAng(o,v);x.lineWidth=mj?r*.035:r*.018;const [a1,b1]=P2(cx,cy,r*.97,a),[a2,b2]=P2(cx,cy,r*(mj?.81:.89),a);x.beginPath();x.moveTo(a1,b1);x.lineTo(a2,b2);x.stroke()}
  x.textAlign='center';x.textBaseline='middle';x.font=`700 ${Math.round(r*.2)}px ${CKF}`;for(const v of o.nums){const [a,b]=P2(cx,cy,r*.64,gAng(o,v));x.fillText(String(o.fmt(v)),a,b)}
  x.font=`700 ${Math.round(r*.115)}px ${CKF}`;x.fillText(o.title,cx+(o.tx||0)*r,cy+r*o.ty);x.font=`700 ${Math.round(r*.085)}px ${CKF}`;x.fillText(o.unit,cx+(o.tx||0)*r,cy+r*o.uy);x.restore()}
function ckBallTex(){const [c,x]=cv2(1024,1024),y=L=>(90-L)/180*1024;let g=x.createLinearGradient(0,0,0,512);g.addColorStop(0,'#5d6f7d');g.addColorStop(1,'#a9b7bd');x.fillStyle=g;x.fillRect(0,0,1024,512);x.fillStyle='#141210';x.fillRect(0,512,1024,512);
  x.fillStyle='#f0f0ea';x.fillRect(0,507,1024,10);x.font=`700 26px ${CKF}`;x.textAlign='center';x.textBaseline='middle';
  for(let L=-80;L<=80;L+=5){if(!L)continue;const yy=y(L),big=L%10===0,co=L>0?'#15181a':'#f0f0ea';x.strokeStyle=x.fillStyle=co;x.lineWidth=big?5:3;for(const u0 of [256,768]){const w=big?78:36;x.beginPath();x.moveTo(u0-w,yy);x.lineTo(u0+w,yy);x.stroke();if(big&&L%30===0){x.fillText(String(Math.abs(L)),u0-w-28,yy);x.fillText(String(Math.abs(L)),u0+w+28,yy)}}}return c}
/* fine surface grain: slope in red and green, height in blue */
function ckGrain(){const N=256,h=new Float32Array(N*N);for(const [f,a] of [[128,1],[64,.8],[32,.5],[16,.3]]){const g=new Float32Array(f*f).map(()=>Math.random()-.5);for(let j=0;j<N;j++)for(let i=0;i<N;i++){const u=i/N*f,v=j/N*f,i0=u|0,j0=v|0,s=u-i0,t=v-j0,S1=s*s*(3-2*s),T1=t*t*(3-2*t),q=(a,b)=>g[(b%f)*f+a%f];h[j*N+i]+=a*((q(i0,j0)*(1-S1)+q(i0+1,j0)*S1)*(1-T1)+(q(i0,j0+1)*(1-S1)+q(i0+1,j0+1)*S1)*T1)}}
  const d=new Uint8Array(N*N*4);for(let j=0;j<N;j++)for(let i=0;i<N;i++){const o=(j*N+i)*4,c=h[j*N+i];d[o]=clamp(128+(h[j*N+(i+1)%N]-c)*170,0,255);d[o+1]=clamp(128+(h[((j+1)%N)*N+i]-c)*170,0,255);d[o+2]=clamp(128+c*90,0,255);d[o+3]=255}
  const t=new THREE.DataTexture(d,N,N,THREE.RGBAFormat);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;t.generateMipmaps=true;t.anisotropy=4;t.needsUpdate=true;return t}
/* hairline scratches in the canopy: direction in red and green, strength in blue */
function ckScratch(){const [c,x]=cv2(1024,1024);x.fillStyle='rgb(128,128,0)';x.fillRect(0,0,1024,1024);x.lineCap='round';for(let i=0;i<2600;i++){const a=Math.random()*Math.PI,l=rand(8,90),u=Math.random()*1024,v=Math.random()*1024,b=Math.random();x.strokeStyle=`rgb(${128+127*Math.cos(2*a)|0},${128+127*Math.sin(2*a)|0},${60+195*b*b|0})`;x.lineWidth=rand(.5,1.1);x.beginPath();x.moveTo(u,v);x.quadraticCurveTo(u+Math.cos(a)*l*.5+rand(-2,2),v+Math.sin(a)*l*.5+rand(-2,2),u+Math.cos(a)*l,v+Math.sin(a)*l);x.stroke()}
  const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=8;return t}
/* things that are there for a moment only must not be averaged away by the frames before them: they leave a mark in the picture's fourth channel */
const flash=m=>{m.transparent=true;m.depthWrite=false;m.blending=THREE.CustomBlending;m.blendEquation=THREE.AddEquation;m.blendSrc=THREE.SrcAlphaFactor;m.blendDst=m.userData.soft?THREE.OneMinusSrcAlphaFactor:THREE.OneFactor;m.blendSrcAlpha=THREE.ZeroFactor;m.blendDstAlpha=THREE.OneMinusSrcAlphaFactor;m.userData.ka=1;return m};
const CKW={uWa:{value:0},uWt:{value:0},uWv:{value:1}};
const CKU={uJ:{value:new THREE.Matrix3()},tGr:{value:ckGrain()},uSd:{value:new THREE.Vector3(0,1,0)},uSc:{value:new THREE.Color(0,0,0)},tSr:{value:ckScratch()},uAmb:{value:2.4},uFz:AU.uFz,uMip:AU.uMip};
/* light: the baked map says how much sky each spot sees; the sky's own colour and mirror images turn with the jet. lit: map, lettering or one number */
function ckMat(o,lit){const m=new THREE.MeshStandardMaterial(o);m.onBeforeCompile=sh=>{Object.assign(sh.uniforms,CKU);const map=lit==='map',ltr=lit==='text';
    sh.vertexShader=(map?'attribute float aK;varying float vK;varying vec3 vOP,vON;':'')+(ltr?'varying float vLt;':'')+'\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n'+(map?'vK=aK;vOP=position;vON=normal;':'')+(ltr?'vLt=uv.x;':''));
    let f=sh.fragmentShader;const env=THREE.ShaderChunk.envmap_physical_pars_fragment.replace(/textureCubeUV\(\s*envMap,\s*reflectVec/g,'textureCubeUV( envMap, uJ*reflectVec').replace(/textureCubeUV\(\s*envMap,\s*worldNormal/g,'textureCubeUV( envMap, normalize(uJ*(worldNormal*0.45+vec3(0.0,1.0,0.0)))').replace('return PI * envMapColor.rgb * envMapIntensity;','{vec3 q=envMapColor.rgb;q=mix(q,vec3(dot(q,vec3(0.3,0.59,0.11)))*vec3(1.07,1.0,0.91),0.72);return PI*q*envMapIntensity*uAmb;}');if(!env.includes('uAmb'))console.error('cockpit light patch missed');
    f=(renderer.capabilities.isWebGL2?'uniform float uMip;\n#undef texture2D\n#define texture2D(a,b) texture(a,b,uMip)\n':'')+'uniform mat3 uJ;uniform float uAmb,uFz;uniform sampler2D tGr;\n'+(map?'varying float vK;varying vec3 vOP,vON;\n':'')+(ltr?'varying float vLt;\n':'')+f.replace('#include <envmap_physical_pars_fragment>',env);
    if(map)f=f.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      float gM=step(0.5,vK),gR=(vK-gM*0.504)*2.117;{vec3 an=abs(vON);vec2 gU;vec3 T1,T2;if(an.y>an.x&&an.y>an.z){gU=vOP.xz;T1=vec3(1.0,0.0,0.0);T2=vec3(0.0,0.0,1.0);}else if(an.x>an.z){gU=vOP.zy;T1=vec3(0.0,0.0,1.0);T2=vec3(0.0,1.0,0.0);}else{gU=vOP.xy;T1=vec3(1.0,0.0,0.0);T2=vec3(0.0,1.0,0.0);}
      vec3 g1=texture2D(tGr,gU*15.0).xyz-0.502,g2=texture2D(tGr,gU*47.0+0.37).xyz-0.502;vec2 gd=(g1.xy+g2.xy*0.7)*gR*1.25;normal=normalize(normal-(viewMatrix*vec4(T1*gd.x+T2*gd.y,0.0)).xyz);diffuseColor.rgb*=1.0+(g1.z+g2.z*0.6)*gR*0.55;}`)
      .replace('#include <metalnessmap_fragment>','float metalnessFactor=step(0.5,vK)*0.92;').replace('#include <aomap_fragment>','float lt=texture2D(aoMap,vUv2).r;lt=lt*lt*1.3;reflectedLight.indirectDiffuse*=lt;reflectedLight.indirectSpecular*=min(lt*1.15,1.0);');
    else f=f.replace('#include <aomap_fragment>',`float lt=${ltr?'vLt*vLt*1.3':(+lit||0).toFixed(3)};reflectedLight.indirectDiffuse*=lt;reflectedLight.indirectSpecular*=min(lt*1.15,1.0);`);
    if(!m.transparent)f=f.replace('#include <tonemapping_fragment>','if(uFz>0.5){float zz=length(vViewPosition);gl_FragColor.a=zz/(zz+200.0);}\n#include <tonemapping_fragment>');
    sh.fragmentShader=f};m.customProgramCacheKey=()=>'ck'+(m.transparent?'t':'')+(typeof lit==='string'?lit:'n'+(+lit||0).toFixed(3));return m}
const CKT={ink:null,face:[]};
{const D=window.SCA.cockpit,raw=atob(D.bin),B=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)B[i]=raw.charCodeAt(i);D.bin=null;const V=a=>new THREE.Vector3(...a),TL=new THREE.TextureLoader();
  const tex=(u,s)=>{const t=TL.load(u);if(s)t.encoding=THREE.sRGBEncoding;t.anisotropy=8;return t},ctex=c=>{const t=new THREE.CanvasTexture(c);t.encoding=THREE.sRGBEncoding;t.anisotropy=8;return t};
  const mats={};for(const g of ['A','B']){const o=tex(D.tex[g+'r']);mats[g]=ckMat({map:tex(D.tex[g+'c'],1),aoMap:o,roughnessMap:o,roughness:1,metalness:1},'map');mats[g].shadowSide=THREE.DoubleSide}
  CKT.ink=ckMat({color:lin('#dcdbd1'),roughness:.75,emissive:new THREE.Color(0,0,0)},'text');
  const geo=k=>{const m=D.mesh[k],g=new THREE.BufferGeometry(),q=new Int16Array(B.buffer,m.p,m.nv*3),p=new Float32Array(m.nv*3);for(let i=0;i<p.length;i++)p[i]=m.lo[i%3]+(q[i]+32767)*m.s[i%3];g.setAttribute('position',new THREE.BufferAttribute(p,3));
    const n=new THREE.InterleavedBuffer(new Int8Array(B.buffer,m.n,m.nv*4),4);g.setAttribute('normal',new THREE.InterleavedBufferAttribute(n,3,0,true));g.setAttribute('aK',new THREE.InterleavedBufferAttribute(n,1,3,true));const u=new THREE.BufferAttribute(new Uint16Array(B.buffer,m.u,m.nv*2),2,true);g.setAttribute('uv',u);g.setAttribute('uv2',u);
    g.setIndex(new THREE.BufferAttribute(m.big?new Uint32Array(B.buffer,m.i,m.ni):new Uint16Array(B.buffer,m.i,m.ni),1));return g};
  for(const k in D.mesh){const o=new THREE.Mesh(geo(k),k==='T'?CKT.ink:mats[k==='A'?'A':'B']);o.frustumCulled=false;o.receiveShadow=true;o.castShadow=k!=='T';o.position.set(...D.mesh[k].piv);ck.add(o);if(k==='stick')stk=o;if(k==='throttle')thr=o;if(k==='gear')gearH=o}
  thr.userData.z=thr.position.z;
  /* a flat frame on the model: u to the right, v up */
  const frame=(f,d)=>{const g=new THREE.Group(),u=V(f.u).normalize(),v=V(f.v).normalize(),n=u.clone().cross(v);g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(u,v,n));g.position.copy(V(f.c)).addScaledVector(n,d||0);ck.add(g);return g};
  const glass=(r,e)=>{const m=ckMat({color:0,roughness:r,metalness:0,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,envMapIntensity:e},1);return m},glS=glass(.10,.35),glG=glass(.07,.6);
  /* displays */
  for(const [k,w,h] of [['ddiL',512,512],['ddiR',512,512],['mpcd',512,512],['ufcd',472,368],['efd',472,408]]){const [c,x]=cv2(w,h),t=ctex(c),r=D.rect[k],g=frame(r);t.minFilter=THREE.LinearMipmapLinearFilter;const m=ckMat({color:lin('#050607'),roughness:.32,metalness:0,emissive:0xffffff,emissiveMap:t,emissiveIntensity:1.5,envMapIntensity:.4},.25);g.add(new THREE.Mesh(new THREE.PlaneGeometry(r.w,r.h),m));g.children[0].receiveShadow=true;const gl=new THREE.Mesh(new THREE.PlaneGeometry(r.w,r.h),glS);gl.position.z=.0008;gl.receiveShadow=true;g.add(gl);SCR[k]={x,t,w,h}}
  /* warning lamps: every legend in one picture */
  {const ks=Object.keys(D.lamp),[c,x]=cv2(1024,1024),t=ctex(c),CW=256,CH=128;x.fillStyle='#000';x.fillRect(0,0,1024,1024);x.fillStyle=x.strokeStyle='#fff';x.textAlign='center';x.textBaseline='middle';
   ks.forEach((k,i)=>{const L=D.lamp[k],cx=(i%4)*CW+CW/2,cy=(i>>2)*CH+CH/2,g=frame(L);
     if(k.startsWith('AOA:')){x.lineWidth=16;x.beginPath();if(L.t==='V'){x.moveTo(cx-46,cy-36);x.lineTo(cx,cy+34);x.lineTo(cx+46,cy-36)}else if(L.t==='A'){x.moveTo(cx-46,cy+36);x.lineTo(cx,cy-34);x.lineTo(cx+46,cy+36)}else x.arc(cx,cy,36,0,6.283);x.stroke()}
     else{const W1=L.t.split(' '),two=W1.length>1&&(L.w/L.h<2.2||L.t.length>9),ln=two?[W1.slice(0,-1).join(' '),W1[W1.length-1]]:[L.t];let fs=two?46:58;x.font=`700 ${fs}px ${CKF}`;const mw=Math.max(...ln.map(s=>x.measureText(s).width));if(mw>CW-30)fs*=(CW-30)/mw;x.font=`700 ${Math.floor(fs)}px ${CKF}`;ln.forEach((s,j)=>x.fillText(s,cx,cy+(j-(ln.length-1)/2)*50))}
     const pg=new THREE.PlaneGeometry(L.w,L.h),uv=pg.attributes.uv;for(let j=0;j<4;j++)uv.setXY(j,((i%4)+uv.getX(j))/4,1-((i>>2)+1-uv.getY(j))/8);const m=new THREE.MeshBasicMaterial({map:t,toneMapped:false,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,color:new THREE.Color(.02,.02,.02)});g.add(new THREE.Mesh(pg,m));LMPS[k]={m,on:null};LIGHTS.push(LMPS[k])})}
  /* round instruments */
  const wh=ckMat({color:lin('#f2f2ea'),roughness:.6,emissive:new THREE.Color(0,0,0)},.6);CKT.face.push(wh);
  const needle=(len,w,tail,m)=>{const s=new THREE.Shape();s.moveTo(-w/2,-tail);s.lineTo(w/2,-tail);s.lineTo(w*.42,len*.8);s.lineTo(0,len);s.lineTo(-w*.42,len*.8);s.closePath();const g=new THREE.Group();g.add(new THREE.Mesh(new THREE.ShapeGeometry(s),m||wh));const hub=new THREE.Mesh(new THREE.CylinderGeometry(w*1.1,w*1.2,.0012,20),ckMat({color:lin('#101214'),roughness:.5},.6));hub.rotation.x=Math.PI/2;g.add(hub);g.children.forEach(o=>o.castShadow=o.receiveShadow=true);return g};
  for(const k in D.gauge){const q=D.gauge[k],r=q.r,g=frame(q),gl=new THREE.Mesh(new THREE.CircleGeometry(r*1.02,40),glG);gl.position.z=q.glass;gl.renderOrder=3;g.add(gl);
    if(GDEF[k]){const [c,x]=cv2(384,384);x.fillStyle='#0a0b0c';x.fillRect(0,0,384,384);ckMarks(x,GDEF[k],192,192,188);if(k==='alt'){x.fillStyle='#000';x.fillRect(118,206,148,46)}const m=ckMat({map:ctex(c),roughness:.75,emissive:new THREE.Color(0,0,0)},.6);m.emissiveMap=m.map;CKT.face.push(m);const f=new THREE.Mesh(new THREE.CircleGeometry(r,48),m);f.receiveShadow=true;g.add(f);
      if(k==='alt'){const [c2,x2]=cv2(148,46),t=ctex(c2),d=new THREE.Mesh(new THREE.PlaneGeometry(148/384*2*r,46/384*2*r),ckMat({map:t,roughness:.7,emissive:new THREE.Color(0,0,0)},.6));d.material.emissiveMap=t;CKT.face.push(d.material);d.position.set(0,-37/384*2*r,.0004);g.add(d);SCR.drum={x:x2,t}}
      const n=needle(r*.86,r*.075,r*.2);n.position.z=.0022;g.add(n);NDL[k]=n}
    else if(k==='adi'){const R=r*2.0,dz=Math.sqrt(R*R-r*r),m=ckMat({map:ctex(ckBallTex()),roughness:.55,emissive:new THREE.Color(0,0,0)},.6);m.emissiveMap=m.map;CKT.face.push(m);adiBall=new THREE.Mesh(new THREE.SphereGeometry(R,48,32),m);adiBall.rotation.order='ZXY';adiBall.position.z=-dz-.001;adiBall.receiveShadow=true;g.add(adiBall);gl.position.z=Math.max(q.glass,R-dz+.002);
      const [c,x]=cv2(256,256);x.strokeStyle='#111';for(const [w,co] of [[13,'#0c0d0e'],[8,'#e9862a']]){x.lineWidth=w;x.strokeStyle=co;x.beginPath();x.moveTo(40,128);x.lineTo(94,128);x.lineTo(110,146);x.moveTo(216,128);x.lineTo(162,128);x.lineTo(146,146);x.stroke();x.beginPath();x.arc(128,128,3,0,6.283);x.stroke()}x.strokeStyle=x.fillStyle='#eceee6';for(const a of [-60,-30,-20,-10,0,10,20,30,60]){x.lineWidth=a%30?3:5;const [a1,b1]=P2(128,128,126,180+a),[a2,b2]=P2(128,128,a%30?114:108,180+a);x.beginPath();x.moveTo(a1,b1);x.lineTo(a2,b2);x.stroke()}
      const f=new THREE.Mesh(new THREE.PlaneGeometry(r*2,r*2),ckMat({map:ctex(c),transparent:true,depthWrite:false,roughness:.6},.6));f.position.z=R-dz+.0012;g.add(f);bankPtr=new THREE.Group();bankPtr.position.z=R-dz+.0010;const s=new THREE.Shape();s.moveTo(0,-r*.84);s.lineTo(-r*.07,-r*.70);s.lineTo(r*.07,-r*.70);s.closePath();bankPtr.add(new THREE.Mesh(new THREE.ShapeGeometry(s),wh));g.add(bankPtr)}
    else{const [c,x]=cv2(320,320),t=ctex(c),m=ckMat({color:lin('#050706'),roughness:.4,emissive:0xffffff,emissiveMap:t,emissiveIntensity:1.5},.25);g.add(new THREE.Mesh(new THREE.CircleGeometry(r,48),m));SCR.rwr={x,t}}}
  /* mirrors */
  mirRT=new THREE.WebGLRenderTarget(512,144,renderer.capabilities.isWebGL2?{type:THREE.HalfFloatType}:{});mirCam=new THREE.PerspectiveCamera(30,3.5,2,9000);mirRT.texture.wrapS=THREE.RepeatWrapping;mirRT.texture.repeat.x=-1;
  for(const q of D.mir){const w=q.w,h=q.h,r=h*.32,s=new THREE.Shape();s.moveTo(-w/2+r,-h/2);s.lineTo(w/2-r,-h/2);s.absarc(w/2-r,-h/2+r,r,-Math.PI/2,0);s.lineTo(w/2,h/2-r);s.absarc(w/2-r,h/2-r,r,0,Math.PI/2);s.lineTo(-w/2+r,h/2);s.absarc(-w/2+r,h/2-r,r,Math.PI/2,Math.PI);s.lineTo(-w/2,-h/2+r);s.absarc(-w/2+r,-h/2+r,r,Math.PI,Math.PI*1.5);
    const g=new THREE.ShapeGeometry(s,8),p=g.attributes.position,uv=g.attributes.uv;for(let i=0;i<p.count;i++)uv.setXY(i,p.getX(i)/w+.5,p.getY(i)/h+.5);frame(q).add(new THREE.Mesh(g,new THREE.MeshBasicMaterial({map:mirRT.texture,toneMapped:false,color:new THREE.Color(.80,.82,.84)})))}
  /* head-up display glass and its picture, focused far away */
  {const H=D.hud,g=new THREE.Group();g.position.set(...H.c);g.rotation.x=-H.tilt;ck.add(g);const pl=new THREE.PlaneGeometry(H.w,H.h);g.add(new THREE.Mesh(pl,new THREE.MeshBasicMaterial({color:lin('#0c2a1c'),transparent:true,opacity:.085,depthWrite:false,toneMapped:false})));const gl=new THREE.Mesh(pl,glass(.05,.22));gl.position.z=.001;g.add(gl);
   const ed=new THREE.Mesh(new THREE.BoxGeometry(H.w,.0022,.004),ckMat({color:lin('#5f7a6c'),roughness:.2},1));ed.position.y=H.h/2;g.add(ed);
   const hp=new THREE.Mesh(new THREE.PlaneGeometry(HUDW,HUDW),new THREE.MeshBasicMaterial({map:hudTex,color:new THREE.Color(2.7,2.7,2.7),transparent:true,depthWrite:false,toneMapped:false}));hp.position.set(0,.89,-4.60);hp.renderOrder=4;ck.add(hp);hudPl=hp}
  /* canopy: faint mirror images, and hairline scratches that light up in rings around the sun */
  {const g=new THREE.SphereGeometry(1,48,32);g.scale(.452,.655,1.75);const cn=glass(.05,.5);cn.side=THREE.BackSide;const o=new THREE.Mesh(g,cn);o.position.set(0,.60,-3.95);o.renderOrder=5;ck.add(o);
   const sm=new THREE.ShaderMaterial({uniforms:CKU,side:THREE.BackSide,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,vertexShader:'varying vec3 vP,vO;void main(){vec4 w=modelMatrix*vec4(position,1.0);vP=w.xyz;vO=position;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader:`uniform vec3 uSd,uSc;uniform sampler2D tSr;varying vec3 vP,vO;void main(){vec3 rd=normalize(vP-cameraPosition);float c=dot(rd,uSd);if(c<0.55)discard;vec3 r=normalize(uSd-rd*c+1e-4),t=cross(rd,r);
      vec2 U=vO.xz*3.2;vec3 s=texture2D(tSr,U).xyz,s2=texture2D(tSr,U*2.3+0.31).xyz;float a=atan(s.y-0.502,s.x-0.502)*0.5,a2=atan(s2.y-0.502,s2.x-0.502)*0.5;vec3 d1=vec3(cos(a),0.0,sin(a)),d2=vec3(cos(a2),0.0,sin(a2));
      float k=s.z*pow(abs(dot(normalize(d1),t)),24.0)+0.6*s2.z*pow(abs(dot(normalize(d2),t)),24.0),x=acos(min(c,1.0));gl_FragColor=vec4(uSc*(k*exp(-x*4.2)*0.030+exp(-x*7.0)*0.0045),1.0);}`});
   const so=new THREE.Mesh(g,sm);so.position.copy(o.position);so.renderOrder=6;ck.add(so);
   /* rain on the glass: the wind drives it back in thin streams, and every drop is a small lens that shows the world upside down */
   const wm=new THREE.ShaderMaterial({uniforms:Object.assign({},AU,CKU,CKW),side:THREE.BackSide,vertexShader:'varying vec3 vP,vO;void main(){vec4 w=modelMatrix*vec4(position,1.0);vP=w.xyz;vO=position;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader:GL_SKY+`uniform mat3 uJ;uniform float uWa,uWt,uWv;varying vec3 vP,vO;
     vec3 dr(vec2 c,vec2 r){vec2 q=c/r;float l=dot(q,q);return l<1.0?vec3(q,sqrt(1.0-l)):vec3(0.0);}
     void main(){float a=atan(vO.x/0.452,vO.y/0.655),z=vO.z;if(z<-1.62)discard;vec3 b=vec3(0.0);float wd=0.0;
       /* streams */
       for(int L=0;L<3;L++){float f=float(L),N=L==0?17.0:L==1?29.0:47.0,sp=(L==0?0.55:L==1?0.95:1.5)*uWv;vec2 g=vec2(a*N,z*(1.3+f*0.9)-uWt*sp+sh1(vec2(floor(a*N),f*9.0))*13.0),i=floor(g),q=fract(g)-0.5;float r=sh1(i+f*17.0),r2=sh1(i.yx+f*5.0+3.0);if(r>0.62*uWa)continue;
         q.x+=(r2-0.5)*0.5+0.10*sin(z*21.0+r*40.0)+0.05*sin(z*53.0+r2*20.0);float t=clamp(0.5-q.y,0.0,1.0),w=mix(0.17,0.035,t)*(0.7+0.6*r2),e=smoothstep(0.0,0.05,0.42-q.y)*smoothstep(-0.5,-0.2,q.y);if(e<=0.0)continue;w*=0.75+0.35*sin(q.y*34.0+r*50.0);float u=q.x/max(w,0.01);if(abs(u)<1.0){b=vec3(u,0.0,sqrt(1.0-u*u));wd=max(wd,e*0.8);}}
       /* drops that sit for a moment before the wind takes them */
       for(int L=0;L<2;L++){float N=L==0?46.0:88.0,M=L==0?25.0:48.0;vec2 g=vec2(a*N,z*M);float c0=sh1(floor(g)+float(L)*31.0),t=uWt*(0.7+c0)+c0*9.0,n=floor(t),p=t-n;vec2 i=floor(g),q=fract(g)-0.5;float r=sh1(i+n*7.0),r2=sh1(i.yx+n*3.0+1.0);if(r>0.40*uWa)continue;
         vec2 cc=vec2(r2-0.5,sh1(i+n*13.0)-0.5)*0.55+vec2(0.0,p*p*p*0.8);vec3 d=dr(q-cc,vec2(0.20,0.20+0.18*p)*(0.45+0.75*r2)*smoothstep(0.0,0.05,p));if(d.z>0.0){b=d;wd=max(wd,smoothstep(1.0,0.75,p));}}
       if(wd<0.02)discard;vec3 rd=normalize(vP-cameraPosition),ta=normalize(vec3(cos(a),-sin(a),0.0)),tz=vec3(0.0,0.0,1.0);
       vec3 v=normalize(uJ*normalize(rd-(ta*b.x+tz*b.y*0.8)*1.15));vec3 col=v.y>-0.02?skyCol(normalize(vec3(v.x,max(v.y,0.02),v.z)),0.0):mix(uGnd,skyCol(normalize(vec3(v.x,0.05,v.z)),0.0),exp(v.y*7.0));
       float rim=smoothstep(0.0,0.55,b.z);col=col*(0.30+0.80*rim)+vec3(0.55,0.60,0.68)*uFl.w*b.z;gl_FragColor=vec4(col,wd*(0.42+0.40*(1.0-rim))*min(uWa*1.4,1.0));
       #include <tonemapping_fragment>
       #include <encodings_fragment>
     }`});wm.userData.soft=1;flash(wm);const wo=new THREE.Mesh(g,wm);wo.position.copy(o.position);wo.renderOrder=3;wo.visible=false;ck.add(wo);CKW.o=wo}
  D.tex=null}
ck.add(PPL.ckSit());
/* night: the lettering and dials glow softly, the displays are turned down and light the pilot's lap */
function ckNight(n){const k=n?1:0;CKT.ink.emissive.setRGB(.030*k,.075*k,.045*k);for(const m of CKT.face)m.emissive.setRGB(.028*k,.060*k,.038*k);ckScr.intensity=n?.030:0;ckNight.n=n}
let view=S.view||'chase',hudTk=0,mfdTk=0,dgTk=0,gLoad=1,pPsi=0,pGam=0,fuel=7200;
function setView(v){view=v;S.view=v;saveS();document.body.classList.toggle('ckv',v==='cockpit');const t=v==='cockpit'?'Chase view':'Cockpit view';}
const _hq=new THREE.Quaternion(),_hv=new THREE.Vector3();
function hudVec(p){return _hv.copy(p).sub(camera.position).applyQuaternion(_hq.copy(jet.g.quaternion).invert())}
function hudPt(p){const v=hudVec(p);if(v.z>-.5)return null;const t=.68/-v.z;return [256+v.x*t/HUDW*512,256-v.y*t/HUDW*512]}
function setNeedle(k,v){const n=NDL[k];if(n)n.rotation.z=-gAng(GDEF[k],v)*D2R}
const ENG=()=>{const d=pDying,r=d?Math.max(20,60-pDyT*20):P.y<0?62:64+thrT*32+boostVis*4;return {rpm:r,egt:d?1150:430+thrT*330+boostVis*130+(hull<30?170:0),ff:d?0:(.9+thrT*5.4+boostVis*22)*1000/2,noz:boostVis>.3?40+boostVis*45:clamp(62-thrT*58,5,80),oil:d?8:52+r*.45}};
const LON=[1,.62,.10],LRD=[1,.09,.05],LGR=[.25,1,.36];
function updInstruments(dt){
  const kt=P.v*1.944,ft=P.y*3.281,vs=P.v*Math.sin(P.gam)*196.85/1000,play=state==='play',dg=S.mode==='dogfight',now=performance.now(),bl=Math.floor(now/280)%2===0;
  if(play)gMax=Math.max(gMax,gLoad);
  setNeedle('asi',kt);NDL.alt.rotation.z=-(((ft%1000)+1000)%1000)/1000*2*Math.PI;setNeedle('vsi',vs);adiBall.rotation.set(P.the||0,0,P.phi);bankPtr.rotation.z=P.phi;
  let tgt=null;if(dg){tgt=lockTgt;if(!tgt){let bd=1e9;for(const e of enemies)if(e.state==='alive'){const dd=e.p.distanceToSquared(PP);if(dd<bd){bd=dd;tgt=e}}}tgt=tgt&&tgt.p}else{const g=gates.find(g=>!g.done);tgt=g&&g.c}if(MS.wps.length&&!lockTgt)tgt=MS.wps[0].p;
  hsiTgt=tgt||null;hsiRange=tgt?Math.hypot(tgt.x-P.x,tgt.z-P.z):0;
  thr.position.z=thr.userData.z+.045-.075*thrT-.028*boostVis;thr.rotation.x=.10-.16*thrT-.06*boostVis;gearH.rotation.x+=((gearDown?.50:-.50)-gearH.rotation.x)*(1-Math.exp(-dt*9));stk.rotation.set(-cs.y*.20,0,-cs.x*.20);
  let sam=false,mdl=false;for(const m of missiles)if(m.tgt===ME){mdl=true;break}for(const e of enemies)if(e.state==='alive'&&!e.D.air&&e.p.distanceToSquared(PP)<36e6){sam=true;break}
  const al=AC.al,gd=gearT>.99,gt=gearT>.01&&!gd,set=(k,on,c,b)=>{const L=LMPS[k];if(!L)return;const v=on?b||2.6:0;if(L.on===v)return;L.on=v;v?L.m.color.setRGB(c[0]*v,c[1]*v,c[2]*v):L.m.color.setScalar(ckNight.n?.004:.022)};
  set('L:FIRE L',pDying||hull<30,LRD,3.4);set('R:FIRE R',pDying,LRD,3.4);set('L:MASTER CAUTION',(hull<60||fuel<1200||warnTxt!=='')&&bl,LON,3);set('M:A/A',dg&&!(wpn&&spw()==='rocket'),LGR);set('M:A/G',dg&&wpn&&spw()==='rocket',LGR);
  set('S:LOCK',!!lockTgt&&!lockOK&&lockT>.05,LGR,3);set('S:SHOOT',lockOK&&bl,LGR,3.4);set('R:AI',dg&&enemies.some(e=>e.state==='alive'&&e.D.air),LRD);set('R:SAM',sam||mdl&&bl,LRD);set('R:AAA',aaGun>.05&&bl,LRD);set('R:DISP',flrN<8&&bl,LGR);set('R:RCDR ON',play,LGR,1.4);set('L:GO',play,LGR,1.4);
  for(const k of ['NOSE','LEFT','RIGHT'])set('G:'+k,gd||gt&&bl,gd?LGR:LON);set('F:HALF',gd&&P.v>85,LGR);set('F:FULL',gd&&P.v<=85,LGR);set('F:FLAPS',false,LON);const app=gd&&!onGround;set('AOA:V',app&&al>8.8,LGR,3.2);set('AOA:O',app&&al>7&&al<9.4,LON,3.2);set('AOA:A',app&&al<7.6,LRD,3.2);
  if((dgTk-=dt)<=0){dgTk=.1;const x=SCR.drum.x,s=String(Math.max(0,Math.round(ft/10)*10)).padStart(5,'0');x.fillStyle='#0a0a0a';x.fillRect(0,0,148,46);x.font=`700 34px ${CKM}`;x.textAlign='center';x.textBaseline='middle';for(let i=0;i<5;i++){x.fillStyle=i<2?'#0a0a0a':'#ece9dd';x.fillRect(i*29.6+1,1,27.6,44);x.fillStyle=i<2?'#ece9dd':'#0a0a0a';x.fillText(s[i],i*29.6+14.8,25)}SCR.drum.t.needsUpdate=true}
}
let hsiRange=0,hsiTgt=null,tFireOn=false;
/* ---------- minimap: heading-up, shaded relief with contours, water, roads, runways ---------- */
const MM={N:320,mpp:50,c:document.createElement('canvas'),w:document.createElement('canvas'),bx0:0,bz0:0,cx:1e9,cz:1e9,b:null,zoom:0,el:document.getElementById('mmap')};
MM.c.width=MM.c.height=MM.w.width=MM.w.height=MM.N;MM.x=MM.el.getContext('2d');
MM.el.addEventListener('click',()=>{MM.zoom^=1});
function mmStart(cx,cz){MM.b={cx,cz,row:0,h:new Float32Array((MM.N+1)*(MM.N+1))}}
function mmStep(rows){
  const b=MM.b,N=MM.N,W=N+1,m=MM.mpp;
  while(rows-->0&&b.row<=N){const z=b.cz+(b.row-N/2)*m,o=b.row*W;for(let c=0;c<=N;c++)b.h[o+c]=Hq(b.cx+(c-N/2)*m,z,3,true);b.row++}
  if(b.row<=N)return;
  const x=MM.w.getContext('2d'),im=x.createImageData(N,N),d=im.data,h=b.h,bx0=b.cx-N/2*m,bz0=b.cz-N/2*m;
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){
    const k=j*W+i,y=h[k],dx=(h[k+1]-y)/m,dz=(h[k+W]-y)/m,o=(j*N+i)*4;
    let r,g,bl;
    if(y<.4){const dp=clamp(-y/14,0,1);r=46-12*dp;g=122-28*dp;bl=146-18*dp}
    else{
      const sh=clamp(.78-dx*.9-dz*.75,.35,1.2),ny=1/Math.hypot(dx,1,dz),fo=forestAt(bx0+i*m,bz0+j*m,y,ny),sn=sstep(1050,1250,y)*(ny>.55?1:.4),rk=sstep(.85,.6,ny);
      r=88-30*fo+40*rk;g=104-24*fo+30*rk;bl=86-28*fo+42*rk;r+=(222-r)*sn;g+=(228-g)*sn;bl+=(234-bl)*sn;r*=sh;g*=sh;bl*=sh;
      if(ny>.8){const c0=Math.floor(y/200);if(c0!==Math.floor(h[k+1]/200)||c0!==Math.floor(h[k+W]/200)){const a=c0%5===0?.26:.11;r+=(255-r)*a;g+=(255-g)*a;bl+=(255-bl)*a}}
    }
    d[o]=r;d[o+1]=g;d[o+2]=bl;d[o+3]=255;
  }
  x.putImageData(im,0,0);
  /* roads and runways baked in, in base-map pixels */
  const P2M=(wx,wz)=>[(wx-bx0)/m,(wz-bz0)/m],line=(pts,col,wd)=>{x.strokeStyle=col;x.lineWidth=wd;x.lineCap='round';x.lineJoin='round';let pen=false;x.beginPath();
    for(const p of pts){if(!p){pen=false;continue}const q=P2M(p[0],p[1]);pen?x.lineTo(q[0],q[1]):x.moveTo(q[0],q[1]);pen=true}x.stroke()};
  const zA=bz0,zB=bz0+N*m,xA=bx0,xB=bx0+N*m,ok=(px,pz)=>Hq(px,pz,3,true)<600;
  const sec=[];
  for(let k=Math.floor(zA/7000)-1;k<=Math.ceil(zB/7000)+1;k++){const pts=[];for(let px=xA;px<=xB;px+=120){const a1=px*.00031+k*1.7,a2=px*.0011+k*.9,pz=k*7000+900*Math.sin(a1)+300*Math.sin(a2);pts.push(pz>zA&&pz<zB&&ok(px,pz)?[px,pz]:null)}sec.push(pts)}
  for(let mm=Math.floor(xA/8000)-1;mm<=Math.ceil(xB/8000)+1;mm++){const pts=[];for(let pz=zA;pz<=zB;pz+=120){const b1=pz*.00027+mm*2.3,b2=pz*.0013+mm*.7,px=mm*8000+1100*Math.sin(b1)+250*Math.sin(b2);pts.push(px>xA&&px<xB&&ok(px,pz)?[px,pz]:null)}sec.push(pts)}
  for(const a of AIRPORTS)sec.push([a.r0,a.r1]);
  sec.forEach(p=>line(p,'rgba(20,22,24,.7)',3.2));sec.forEach(p=>line(p,'#d6d2c4',1.6));
  const mr=[];for(let pz=zA;pz<=zB;pz+=80)mr.push([roadX(pz),pz]);line(mr,'rgba(20,22,24,.7)',4);line(mr,'#f0c75a',2.2);
  for(const a of AIRPORTS){const p0=[a.x-a.dx*a.L,a.z-a.dz*a.L],p1=[a.x+a.dx*a.L,a.z+a.dz*a.L],t0=[p0[0]+a.px*a.s*140,p0[1]+a.pz*a.s*140],t1=[p1[0]+a.px*a.s*140,p1[1]+a.pz*a.s*140];
    line([t0,t1],'#9aa0a8',1.4);line([p0,p1],'#111',5);line([p0,p1],'#ffffff',2.6)}
  MM.c.getContext('2d').drawImage(MM.w,0,0);MM.bx0=bx0;MM.bz0=bz0;MM.cx=b.cx;MM.cz=b.cz;MM.b=null;
}
function updMinimap(){
  if(!MM.b&&Math.hypot(P.x-MM.cx,P.z-MM.cz)>1800)mmStart(Math.round(P.x/50)*50,Math.round(P.z/50)*50);
  if(MM.b)mmStep(MM.cx>1e8?40:10);
  const el=MM.el,dpr=Math.min(2,window.devicePixelRatio||1),S2=Math.round(el.clientWidth*dpr);if(!S2)return;
  if(el.width!==S2){el.width=el.height=S2}
  const x=MM.x,R=S2/2,cx=R,cy=R,rad=MM.zoom?5500:2800,k=(R-3)/rad,ps=P.psi,cs2=Math.cos(ps),sn=Math.sin(ps);
  const toS=(wx,wz)=>{const dx=wx-P.x,dz=wz-P.z;return [cx+(dx*cs2+dz*sn)*k,cy+(-dx*sn+dz*cs2)*k]};
  x.setTransform(1,0,0,1,0,0);x.clearRect(0,0,S2,S2);x.save();x.beginPath();x.arc(cx,cy,R-2,0,6.283);x.clip();
  x.fillStyle='#1d2226';x.fillRect(0,0,S2,S2);
  x.save();x.translate(cx,cy);x.rotate(-ps);x.scale(k*MM.mpp,k*MM.mpp);x.translate(-(P.x-MM.bx0)/MM.mpp,-(P.z-MM.bz0)/MM.mpp);x.imageSmoothingQuality='high';x.drawImage(MM.c,0,0);x.restore();
  const g=x.createRadialGradient(cx,cy,R*.55,cx,cy,R);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(1,'rgba(0,0,0,.35)');x.fillStyle=g;x.fillRect(0,0,S2,S2);
  const fs=Math.round(11*dpr);x.font=`700 ${fs}px "B612",sans-serif`;x.textAlign='center';x.textBaseline='middle';
  for(const a of AIRPORTS){const q=toS(a.x,a.z);if(Math.hypot(q[0]-cx,q[1]-cy)<R-12){x.fillStyle='rgba(0,0,0,.55)';x.fillText(a.code,q[0]+1,q[1]-11*dpr+1);x.fillStyle='#ffffff';x.fillText(a.code,q[0],q[1]-11*dpr)}}
  if(S.mode==='race')for(const gt of gates){if(gt.done)continue;const q=toS(gt.c.x,gt.c.z);x.fillStyle=gt===RUN.next?'#ffc65a':'#f4f3ec';x.beginPath();x.moveTo(q[0],q[1]-4*dpr);x.lineTo(q[0]+4*dpr,q[1]);x.lineTo(q[0],q[1]+4*dpr);x.lineTo(q[0]-4*dpr,q[1]);x.closePath();x.fill()}
  if(S.mode==='dogfight'){const arrow=(e,col)=>{const q=toS(e.p.x,e.p.z);let ux=q[0]-cx,uy=q[1]-cy;const ul=Math.hypot(ux,uy),mx=R-9*dpr;if(ul>mx){ux*=mx/ul;uy*=mx/ul}x.save();x.translate(cx+ux,cy+uy);x.fillStyle=col;x.strokeStyle='rgba(0,0,0,.7)';x.lineWidth=1.4*dpr;x.beginPath();
      if(e.D.air){x.rotate(Math.atan2(e.f.x,-e.f.z)-ps);const z=(e.type==='tu22'?1.5:1)*dpr;x.moveTo(0,-6*z);x.lineTo(4.4*z,5*z);x.lineTo(-4.4*z,5*z);x.closePath()}else x.rect(-3.6*dpr,-3.6*dpr,7.2*dpr,7.2*dpr);x.stroke();x.fill();x.restore()};
    for(const e of enemies)if(e.state==='alive')arrow(e,e===lockTgt?'#ffc65a':'#ff6b4a');for(const e of allies)arrow(e,'#93cfff');
    x.fillStyle='#fff';for(const m of missiles){const q=toS(m.p.x,m.p.z);x.fillRect(q[0]-1.5*dpr,q[1]-1.5*dpr,3*dpr,3*dpr)}}
  for(const w of MS.wps){const q=toS(w.p.x,w.p.z);let ux=q[0]-cx,uy=q[1]-cy;const ul=Math.hypot(ux,uy),mx=R-9*dpr;if(ul>mx){ux*=mx/ul;uy*=mx/ul}x.strokeStyle='#f4f3ec';x.lineWidth=2*dpr;x.strokeRect(cx+ux-4*dpr,cy+uy-4*dpr,8*dpr,8*dpr)}
  x.restore();
  x.strokeStyle='rgba(255,255,255,.55)';x.lineWidth=1.5*dpr;x.beginPath();x.arc(cx,cy,R-2,0,6.283);x.stroke();
  const nx=cx-sn*(R-10*dpr),ny=cy-cs2*(R-10*dpr);x.fillStyle='rgba(10,12,16,.85)';x.beginPath();x.arc(nx,ny,8*dpr,0,6.283);x.fill();x.fillStyle='#fff';x.fillText('N',nx,ny+.5);
  {const [a,d]=nearAp(P.x,P.z);if(d>rad*.95&&S.mode==='free'){const q=toS(a.x,a.z),an=Math.atan2(q[1]-cy,q[0]-cx),px=cx+Math.cos(an)*(R-9*dpr),py=cy+Math.sin(an)*(R-9*dpr);
    x.save();x.translate(px,py);x.rotate(an+Math.PI/2);x.fillStyle='#7fd8ff';x.beginPath();x.moveTo(0,-7*dpr);x.lineTo(6*dpr,4*dpr);x.lineTo(-6*dpr,4*dpr);x.closePath();x.fill();x.restore()}}
  x.save();x.translate(cx,cy);x.fillStyle='#fff';x.strokeStyle='rgba(0,0,0,.6)';x.lineWidth=1.5*dpr;x.beginPath();x.moveTo(0,-9*dpr);x.lineTo(6.5*dpr,7*dpr);x.lineTo(0,3.5*dpr);x.lineTo(-6.5*dpr,7*dpr);x.closePath();x.fill();x.stroke();x.restore();
  x.font=`700 ${Math.round(9*dpr)}px "B612",sans-serif`;x.fillStyle='rgba(255,255,255,.85)';x.fillText((rad/1000).toFixed(1)+' km',cx,S2-14*dpr);
}
/* ---------- head-up display, laid out as in the Hornet ---------- */
function drawHUD(){
  const x=hudX,W=512,c=256,pd=W/HUDW*.68*Math.tan(D2R),ft=Math.max(0,P.y)*3.281,dg=S.mode==='dogfight',air=state==='play'&&!onGround;x.clearRect(0,0,W,W);
  x.strokeStyle=x.fillStyle='rgb(34,255,84)';x.lineWidth=3;x.shadowColor='rgba(0,26,8,.85)';x.shadowBlur=5;x.lineCap='round';x.lineJoin='round';x.textBaseline='middle';const T=(s,u,v,f,al)=>{x.font=`700 ${f||24}px ${CKM}`;x.textAlign=al||'center';x.fillText(s,u,v)},Ln=(...p)=>{x.beginPath();for(let i=0;i<p.length;i+=4){x.moveTo(p[i],p[i+1]);x.lineTo(p[i+2],p[i+3])}x.stroke()};
  const vy=clamp((air?AC.al:0)*pd,-150,168),vx=clamp((air?AC.be:0)*pd,-96,96);
  /* pitch ladder: bars bend towards the horizon, dashed below it */
  x.save();x.beginPath();x.rect(118,74,276,316);x.clip();x.translate(c,c);x.rotate(-P.phi);const gd=(P.the||0)*57.3;
  for(let p=-90;p<=90;p+=5){const y=(gd-p)*pd;if(Math.abs(y)>300)continue;if(!p){Ln(-210,y,-34,y,34,y,210,y);continue}const w=48,k=p*.0052;x.setLineDash(p<0?[10,7]:[]);for(const s of [-1,1]){x.beginPath();x.moveTo(s*(34+w),y+w*k*0);x.lineTo(s*34,y);x.stroke();x.setLineDash([]);Ln(s*(34+w),y,s*(34+w),y+(p>0?9:-9));x.setLineDash(p<0?[10,7]:[]);T(String(Math.abs(p)),s*(34+w+19),y+(p>0?5:-5),17)}}x.restore();x.setLineDash([]);
  /* waterline, velocity vector */
  if(!air||gearT>.5){x.beginPath();x.moveTo(c-26,c);x.lineTo(c-12,c);x.lineTo(c-6,c+11);x.lineTo(c,c);x.lineTo(c+6,c+11);x.lineTo(c+12,c);x.lineTo(c+26,c);x.stroke()}
  {const u=c+vx,v=c+vy;x.beginPath();x.arc(u,v,9,0,6.283);x.moveTo(u-9,v);x.lineTo(u-25,v);x.moveTo(u+9,v);x.lineTo(u+25,v);x.moveTo(u,v-9);x.lineTo(u,v-19);x.stroke();if(gearT>.5&&air){const e=clamp((AC.al-8.1)*9,-40,40);x.beginPath();x.moveTo(u-32,v-13-e);x.lineTo(u-32,v+13-e);x.moveTo(u-32,v-13-e);x.lineTo(u-25,v-13-e);x.moveTo(u-32,v+13-e);x.lineTo(u-25,v+13-e);x.moveTo(u-32,v-e);x.lineTo(u-25,v-e);x.stroke()}}
  /* heading: always at the top edge of the glass */
  const up=clamp((ckCam.position.y-.889)/HUDW*W,0,110),hd=((P.psi*57.3)%360+360)%360;for(let k=-20;k<=20;k+=5){const hv=Math.round(hd/5)*5+k,u=c+(hv-hd)*7.2;if(Math.abs(u-c)>112)continue;Ln(u,48+up,u,(hv%10?53:59)+up);if(hv%10===0)T(String(((hv%360)+360)%360).padStart(3,'0'),u,34+up,18)}x.beginPath();x.moveTo(c,64+up);x.lineTo(c-6,73+up);x.moveTo(c,64+up);x.lineTo(c+6,73+up);x.stroke();
  /* speed, height, climb */
  const B=(u,s)=>{x.strokeRect(u-46,152,92,32);T(s,u,169.5,25)};B(62,String(Math.round(P.v*1.944)));B(450,ft>=1000?`${Math.floor(ft/1000)},${String(Math.floor(ft%1000)).padStart(3,'0')}`:String(Math.round(ft)));T(String(Math.round(P.v*Math.sin(P.gam)*196.85/10)*10),450,136,18);
  const agl=(P.y-Math.max(H(P.x,P.z),0))*3.281;if(agl<5000&&P.y>0)T(String(Math.round(agl/10)*10)+' R',494,201,18,'right');
  let y=222;const L=(a,b)=>{T(a,20,y,20,'left');T(b,104,y,20,'right');y+=25};L('α',AC.al.toFixed(1));L('M',AC.M.toFixed(2));L('G',gLoad.toFixed(1));if(gMax>4)L('',gMax.toFixed(1));if(hull<100)L('DMG',Math.round(100-hull)+'%');
  /* bank scale */
  for(const a of [-45,-30,-15,0,15,30,45]){const [a1,b1]=P2(c,c-20,160,180-a),[a2,b2]=P2(c,c-20,a%30&&a?166:171,180-a);Ln(a1,b1,a2,b2)}{const a=180-clamp(P.phi*57.3,-47,47),[q,w]=P2(c,c-20,158,a);x.save();x.translate(q,w);x.rotate((a-180)*D2R);x.beginPath();x.moveTo(0,0);x.lineTo(-7,-12);x.lineTo(7,-12);x.closePath();x.stroke();x.restore()}
  const tn=S.mode==='race';
  if(dg){const sp=wpn?(spw()==='quad'?'4X':'RKT'):'AC';T(`${sp} ${wpn?spN:misN}`,494,352,24,'right');T('GUN '+ammo,494,378,19,'right');
    for(const e of enemies){if(e.state!=='alive'&&e.state!=='dying')continue;const q=hudPt(e.p);if(!q||q[0]<16||q[0]>496||q[1]<16||q[1]>496)continue;const lk=e===lockTgt;if(lk){x.strokeRect(q[0]-15,q[1]-15,30,30);if(misN>0&&!wpn&&!lockOK){const r=22+44*(1-clamp(lockT/.9,0,1));x.save();x.translate(q[0],q[1]);x.rotate(lockT*4);x.beginPath();x.moveTo(0,-r);x.lineTo(r,0);x.lineTo(0,r);x.lineTo(-r,0);x.closePath();x.stroke();x.restore()}}else{x.beginPath();x.arc(q[0],q[1],4,0,6.283);x.stroke()}}
    if(lockTgt&&lockTgt.state==='alive'){const d=lockTgt.p.distanceTo(PP),q=hudPt(lockTgt.p),R=78,mx=5500;T((d/1852).toFixed(1)+' RNG',494,226,20,'right');if(lockTgt.v){const cl=-_hv.copy(lockTgt.f).multiplyScalar(lockTgt.v).addScaledVector(dirV,-P.v).dot(_t.copy(lockTgt.p).sub(PP).normalize());T(Math.round(cl*1.944/10)*10+' Vc',494,251,20,'right')}
      if(!wpn){x.lineWidth=1.8;x.beginPath();x.arc(c,c,R,0,6.283);x.stroke();const a=clamp(d/mx,0,1)*360;x.lineWidth=5;x.beginPath();x.arc(c,c,R-4,-Math.PI/2,-Math.PI/2+a*D2R);x.stroke();x.lineWidth=2.6;const m=P2(c,c,R+13,288);x.beginPath();x.moveTo(m[0]+9,m[1]+4);x.lineTo(m[0]-1,m[1]-7);x.lineTo(m[0]-4,m[1]+6);x.closePath();x.stroke()}
      if(lockOK&&Math.floor(performance.now()/180)%2)T('SHOOT',c,c-R-20,27);
      if(!q||q[0]<16||q[0]>496||q[1]<16||q[1]>496){const v=hudVec(lockTgt.p),a=Math.atan2(v.x,v.y),s=Math.sin(a),k=-Math.cos(a);Ln(c+s*28,c+k*28,c+s*66,c+k*66,c+s*66,c+k*66,c+s*56-k*7,c+k*56+s*7,c+s*66,c+k*66,c+s*56+k*7,c+k*56-s*7);T(String(Math.round(Math.acos(clamp(-v.z/v.length(),-1,1))*57.3)),c+s*82,c+k*82,19)}
      if(d<1700||tFireOn){x.beginPath();x.arc(c,c,24,0,6.283);x.stroke();x.beginPath();x.arc(c,c,2,0,6.283);x.fill()}}
    else if(tFireOn){x.beginPath();x.arc(c,c,24,0,6.283);x.stroke();x.beginPath();x.arc(c,c,2,0,6.283);x.fill()}}
  else if(tn){T('GATE '+(gatesN+1),494,352,22,'right');T(mmss(RUN.clock),494,378,20,'right')}
  else{if(gearT>.01&&gearT<.99)T('GEAR',494,352,22,'right');else if(slowK2)T('BRAKE',494,352,22,'right');const [a]=nearAp(P.x,P.z),[u,v]=apUV(a,P.x,P.z),du=Math.sin(P.psi)*a.dx-Math.cos(P.psi)*a.dz,e=du>=0?1:-1,dist=e*(-e*a.L-u),td=dist+300;
    if(air&&dist>-900&&dist<20000&&Math.abs(du)>.6){const loc=Math.atan2(e*v,Math.max(td,50))*57.3,gs=Math.atan2(P.y-a.y-GEAR.H,Math.max(td,50))*57.3-3,lx=c+vx+clamp(-loc*34,-84,84),gy=c+vy+clamp(gs*80,-84,84);x.lineWidth=3;Ln(lx,c+vy-52,lx,c+vy+52,c+vx-52,gy,c+vx+52,gy);x.lineWidth=2.6;T('ILS '+String(rwNum(e>0?a.h:a.h+Math.PI)).padStart(2,'0'),494,226,19,'right');T((Math.max(0,dist)/1852).toFixed(1)+' '+a.code,494,250,19,'right')}
    else T((Math.hypot(P.x-a.x,P.z-a.z)/1852).toFixed(1)+' '+a.code,494,226,19,'right')}
  if(warnTxt==='PULL UP'&&Math.floor(performance.now()/250)%2){x.lineWidth=6;Ln(c-86,c-86,c+86,c+86,c-86,c+86,c+86,c-86);x.lineWidth=2.6}else if((hull<30||pDying)&&Math.floor(performance.now()/300)%2)T('ENGINE FIRE',c,c-104,25);
  hudTex.needsUpdate=true}
/* ---------- the displays ---------- */
const DG='#6dff93',DGd='rgba(109,255,147,.45)';
function dspT(x,s,u,v,f,al,co){x.font=`700 ${f||20}px ${CKM}`;x.textAlign=al||'center';x.textBaseline='middle';if(co)x.fillStyle=co;x.fillText(s,u,v)}
function dspFrame(x,t,b,l,r,bg){x.fillStyle=bg||'#010302';x.fillRect(0,0,512,512);x.fillStyle=DG;x.strokeStyle=DG;x.lineWidth=2.2;x.lineCap='round';x.lineJoin='round';const box=(s,u,v,al)=>{const on=s[0]==='*';if(on)s=s.slice(1);dspT(x,s,u,v,19,al);if(on){const w=x.measureText(s).width+8,a=al==='left'?u-4:al==='right'?u-w+4:u-w/2;x.strokeRect(a,v-12,w,23)}};
  for(let i=0;i<5;i++){const p=256+(i-2)*84.5;if(t[i])box(t[i],p,17);if(b[i])box(b[i],p,496);if(l[i])box(l[i],9,p,'left');if(r[i])box(r[i],503,p,'right')}}
const seg=(x,...p)=>{x.beginPath();for(let i=0;i<p.length;i+=4){x.moveTo(p[i],p[i+1]);x.lineTo(p[i+2],p[i+3])}x.stroke()};
/* radar attack page: angle left to right, distance bottom to top */
function drawFCR(){const x=SCR.ddiR.x,A=62,Z=450,T=52,B=458,cx=256,now=performance.now()/1000;let far=0;for(const e of enemies)if(e.state==='alive'&&e.D.air)far=Math.max(far,lockTgt&&lockTgt!==e?0:e.p.distanceTo(PP));const R=[5,10,20,40,80].find(r=>r*1852>far*1.12)||80;
  dspFrame(x,['*TWS','','AUTO','','SIL'],['ERASE','DATA','MENU','EXP','RSET'],['PRF','','4B','60°',''],['','','','',''],'#010302');x.lineWidth=1.8;x.strokeStyle=DGd;x.strokeRect(A,T,Z-A,B-T);for(const f of [.25,.5,.75]){const y=B-f*(B-T);seg(x,A,y,A+14,y,Z-14,y,Z,y);const u=A+f*(Z-A);seg(x,u,B,u,B-12,u,T,u,T+12)}
  x.strokeStyle=x.fillStyle=DG;dspT(x,String(R),Z+8,T+8,21,'left');dspT(x,String(Math.round(((P.psi*57.3)%360+360)%360)).padStart(3,'0')+'°',cx,T+18,20);
  x.save();x.translate(cx,(T+B)/2);x.rotate(-P.phi);const hy=clamp(P.gam*57.3*4,-150,150);seg(x,-122,hy,-30,hy,30,hy,122,hy,-122,hy,-122,hy+8,122,hy,122,hy+8);x.restore();{const y=(T+B)/2;x.beginPath();x.arc(cx,y,6,0,6.283);x.moveTo(cx-6,y);x.lineTo(cx-18,y);x.moveTo(cx+6,y);x.lineTo(cx+18,y);x.moveTo(cx,y-6);x.lineTo(cx,y-13);x.stroke()}
  const sw=Math.sin(now*1.7),su=cx+sw*(Z-A)/2;x.strokeStyle=DGd;seg(x,su,T,su,B);x.strokeStyle=DG;const ey=(T+B)/2+Math.sin(now*.43)*60;seg(x,A-12,ey-7,A-3,ey,A-3,ey,A-12,ey+7);
  dspT(x,String(Math.round(P.v*1.944)),A+6,B-18,19,'left');dspT(x,'M'+AC.M.toFixed(2),A+6,B-42,19,'left');dspT(x,String(Math.round(P.y*3.281/100)*100),Z-6,B-18,19,'right');
  for(const e of enemies){if(e.state!=='alive'||!e.D.air)continue;const v=hudVec(e.p);if(v.z>0)continue;const az=Math.atan2(v.x,-v.z)/D2R,rg=v.length();if(Math.abs(az)>70||rg>R*1852)continue;const u=cx+clamp(az/70,-1,1)*(Z-A)/2,y=B-rg/(R*1852)*(B-T),lk=e===lockTgt,sp=e.v||0;x.strokeStyle=x.fillStyle=lk?'#e8ffee':DG;x.lineWidth=2.4;
    const hv=_hv.copy(e.f).applyQuaternion(_hq.copy(jet.g.quaternion).invert());x.beginPath();x.moveTo(u-11,y+2);x.lineTo(u,y-10);x.lineTo(u+11,y+2);x.stroke();seg(x,u,y-10,u+hv.x*26,y-10+hv.z*26);
    if(lk){x.beginPath();x.moveTo(u,y-6);for(let i=1;i<10;i++){const [q,w]=P2(u,y+2,i%2?3.4:8.5,i*36);x.lineTo(q,w)}x.closePath();x.fill()}else x.fillRect(u-2,y,4,4);dspT(x,(sp/335).toFixed(1),u-15,y+4,15,'right');dspT(x,String(Math.round(e.p.y*3.281/1000)),u+15,y+4,15,'left');
    if(lk){const cl=-(_t.copy(e.f).multiplyScalar(sp).addScaledVector(dirV,-P.v)).dot(_t2.copy(e.p).sub(PP).normalize());seg(x,Z-9,y,Z,y-6,Z-9,y,Z,y+6);dspT(x,Math.round(cl*1.944)+' Vc',Z-12,y,16,'right');const rr=70+26*clamp(1-rg/9000,0,1);x.lineWidth=1.8;x.beginPath();x.arc(cx,(T+B)/2,rr,0,6.283);x.stroke();const k=clamp(Math.hypot(v.x,v.y)/-v.z,0,1),an=Math.atan2(v.x,v.y);x.beginPath();x.arc(cx+Math.sin(an)*k*rr*1.8,(T+B)/2-Math.cos(an)*k*rr*1.8,5,0,6.283);x.fill();if(lockOK&&Math.floor(now*5)%2)dspT(x,'SHOOT',cx,T+46,24)}}
  x.fillStyle=x.strokeStyle=DG;SCR.ddiR.t.needsUpdate=true}
/* stores page: the jet from above with what hangs under it */
const HORN=[[0,-150],[7,-128],[11,-96],[14,-60],[24,-34],[28,4],[120,38],[122,30],[126,30],[126,74],[122,74],[121,62],[34,66],[31,92],[66,118],[66,132],[26,126],[18,134],[0,130]];
function hornet(x,cx,cy,k){x.beginPath();HORN.forEach(([a,b],i)=>i?x.lineTo(cx+a*k,cy+b*k):x.moveTo(cx+a*k,cy+b*k));for(let i=HORN.length-1;i>=0;i--)x.lineTo(cx-HORN[i][0]*k,cy+HORN[i][1]*k);x.stroke()}
function drawSMS(){const x=SCR.ddiL.x,cx=256,cy=250,rk=wpn&&spw()==='rocket',q4=wpn&&!rk;dspFrame(x,['','',(wpn?'':'*')+'AC','',''],['GUN','SPD','MENU','UPDT','JETT'],['',(q4?'*':'')+'4X','',(rk?'*':'')+'RKT',''],['','','','',''],'#010302');x.lineWidth=2;hornet(x,cx,cy,1.28);
  dspT(x,String(ammo),cx,cy-118,21);const mis=jet.mis||[];[[2,'2',-152],[0,'4',-86],[1,'8',86],[3,'10',152]].forEach(([i,n,u])=>{const ok=mis[i]&&mis[i].visible,y=cy+(Math.abs(u)>100?112:92);seg(x,cx+u,cy+(Math.abs(u)>100?68:40),cx+u,y-14);dspT(x,ok?'AC':'--',cx+u,y,21);if(ok)dspT(x,'1',cx+u,y+24,17);if(ok&&!wpn&&n==='8')x.strokeRect(cx+u-17,y-13,34,25)});
  dspT(x,'QTY '+misN,70,66,20,'left');dspT(x,(SPW[spw()].name).toUpperCase().slice(0,8)+' '+spN,442,66,20,'right');dspT(x,'FLR '+flrN,442,92,20,'right');if(misN<4&&misReload>0)dspT(x,'RELOAD '+Math.ceil(misReload),70,92,20,'left',DG);dspT(x,lockOK?'IN ZONE':lockTgt?'TRACK':'ARM',cx,430,22);
  if(hull<100){x.strokeStyle=DG;let y=406;const c=[];if(hull<85)c.push('FCS');if(hull<60)c.push('HYD 1A');if(hull<45)c.push('L AMAD');if(hull<30)c.push('L ENG');if(fuel<1200)c.push('FUEL LO');c.forEach((s,i)=>dspT(x,s,i%2?442:70,y+(i>>1)*26,23,i%2?'right':'left'))}
  SCR.ddiL.t.needsUpdate=true}
/* flight-control page: where every surface stands */
function drawFCS(){const x=SCR.ddiL.x,cx=256;dspFrame(x,['','','*FCS','',''],['BIT','','MENU','',''],['','','','',''],['','','','',''],'#010302');x.lineWidth=2;hornet(x,cx,236,.86);const r=cs.x,p=cs.y,fl=gearT*30,row=(n,l,rr,y)=>{dspT(x,n,cx,y,20);for(const [v,s] of [[l,-1],[rr,1]]){dspT(x,String(Math.round(Math.abs(v))),cx+s*96,y,22,s<0?'right':'left');const u=cx+s*140;seg(x,u,y-10,u,y+10);x.beginPath();const d=v<0?1:-1;x.moveTo(u-7,y-d*2);x.lineTo(u,y+d*9);x.lineTo(u+7,y-d*2);x.stroke()}};
  row('LEF',clamp(AC.al,0,34),clamp(AC.al,0,34),58);row('TEF',fl+r*6,fl-r*6,86);row('AIL',-r*22+fl*.6,r*22+fl*.6,392);row('RUD',AC.be*2,AC.be*2,420);row('STAB',-p*14-r*7,-p*14+r*7,448);dspT(x,'G-LIM 7.5',74,130,19,'left');dspT(x,'CH 1 2 3 4',438,130,19,'right');SCR.ddiL.t.needsUpdate=true}
/* attitude page */
function drawADI(){const x=SCR.ddiR.x,c=256,R=178,k=4.4;dspFrame(x,['INS','','*ADI','','STBY'],['','','MENU','',''],['','','','',''],['','','','',''],'#010302');x.save();x.beginPath();x.arc(c,c,R,0,6.283);x.clip();x.translate(c,c);x.rotate(-P.phi);const y0=(P.the||0)*57.3*k;x.fillStyle='rgba(46,120,66,.35)';x.fillRect(-300,y0,600,900);x.lineWidth=3;seg(x,-300,y0,300,y0);x.lineWidth=2;for(let p=-80;p<=80;p+=10){if(!p)continue;const y=y0-p*k;if(Math.abs(y)>R+10)continue;const w=p%30?28:52;x.setLineDash(p<0?[8,6]:[]);seg(x,-w,y,w,y);x.setLineDash([]);if(p%30===0){x.fillStyle=DG;dspT(x,String(Math.abs(p)),w+18,y,16);dspT(x,String(Math.abs(p)),-w-18,y,16)}}x.restore();x.fillStyle=DG;x.lineWidth=2.2;x.beginPath();x.arc(c,c,R,0,6.283);x.stroke();
  x.lineWidth=4;x.beginPath();x.moveTo(c-70,c);x.lineTo(c-26,c);x.lineTo(c-14,c+14);x.lineTo(c,c);x.lineTo(c+14,c+14);x.lineTo(c+26,c);x.lineTo(c+70,c);x.stroke();x.lineWidth=2.2;for(const a of [-60,-30,0,30,60]){const [a1,b1]=P2(c,c,R,180+a),[a2,b2]=P2(c,c,R+14,180+a);seg(x,a1,b1,a2,b2)}{const [q,w]=P2(c,c,R+15,180-clamp(P.phi*57.3,-80,80));x.beginPath();x.arc(q,w,5,0,6.283);x.fill()}
  dspT(x,String(Math.round(P.v*1.944)),66,72,22,'left');dspT(x,String(Math.round(P.y*3.281/10)*10),446,72,22,'right');dspT(x,String(Math.round(P.v*Math.sin(P.gam)*196.85/10)*10),446,444,20,'right');SCR.ddiR.t.needsUpdate=true}
/* centre display: moving map, heading up */
function drawSA(){const x=SCR.mpcd.x,cx=256,cy=286,R=176,ps=P.psi,rg=2.5,k=R/(rg*1852),cs2=Math.cos(ps),sn=Math.sin(ps),toS=(wx,wz)=>{const dx=wx-P.x,dz=wz-P.z;return [cx+(dx*cs2+dz*sn)*k,cy+(-dx*sn+dz*cs2)*k]};
  x.fillStyle='#030505';x.fillRect(0,0,512,512);x.save();x.beginPath();x.arc(cx,cy,R+32,0,6.283);x.clip();x.translate(cx,cy);x.rotate(-ps);x.scale(k*MM.mpp,k*MM.mpp);x.translate(-(P.x-MM.bx0)/MM.mpp,-(P.z-MM.bz0)/MM.mpp);x.imageSmoothingQuality='high';x.drawImage(MM.c,0,0);x.restore();x.fillStyle='rgba(4,10,12,.30)';x.beginPath();x.arc(cx,cy,R+33,0,6.283);x.fill();
  x.strokeStyle=x.fillStyle='#e8f4ea';x.lineWidth=2;x.lineCap='round';for(let a=0;a<360;a+=10){const b=a-ps*57.3,[a1,b1]=P2(cx,cy,R,b),[a2,b2]=P2(cx,cy,a%30?R-7:R-14,b);seg(x,a1,b1,a2,b2);if(a%30===0){const [q,w]=P2(cx,cy,R+16,b);dspT(x,a%90?String(a/10):'NESW'[a/90],q,w,a%90?18:22)}}x.beginPath();x.moveTo(cx,cy-R-30);x.lineTo(cx-7,cy-R-42);x.lineTo(cx+7,cy-R-42);x.closePath();x.fill();
  for(const a of AIRPORTS){const q=toS(a.x,a.z);if(Math.hypot(q[0]-cx,q[1]-cy)<R+60){const p0=toS(a.x-a.dx*a.L,a.z-a.dz*a.L),p1=toS(a.x+a.dx*a.L,a.z+a.dz*a.L);x.lineWidth=5;x.strokeStyle='#f4f8f4';seg(x,p0[0],p0[1],p1[0],p1[1]);dspT(x,a.code,q[0],q[1]-20,17,'center','#f4f8f4')}}
  if(S.mode==='race')for(const g of gates){if(g.done)continue;const q=toS(g.c.x,g.c.z),nx=g===RUN.next;x.strokeStyle=nx?'#ffc65a':'#e8f4ea';x.lineWidth=nx?3.5:2;x.strokeRect(q[0]-5,q[1]-5,10,10)}
  const mk=(e,co)=>{const q=toS(e.p.x,e.p.z);let ux=q[0]-cx,uy=q[1]-cy;const l=Math.hypot(ux,uy);if(l>R){ux*=R/l;uy*=R/l}x.save();x.translate(cx+ux,cy+uy);x.strokeStyle=x.fillStyle=co;x.lineWidth=3;if(e.D.air){x.beginPath();x.moveTo(-8,5);x.lineTo(0,-8);x.lineTo(8,5);x.stroke();x.rotate(Math.atan2(e.f.x,-e.f.z)-ps);seg(x,0,-8,0,-22)}else{x.strokeRect(-6,-6,12,12);if(e.type!=='ural'){x.beginPath();x.arc(0,0,2.5,0,6.283);x.fill()}}x.restore()};
  if(S.mode==='dogfight'){for(const e of enemies)if(e.state==='alive')mk(e,e===lockTgt?'#ffd84a':'#ff5440');for(const e of allies)mk(e,'#58e07a');x.fillStyle='#fff';for(const m of missiles){const q=toS(m.p.x,m.p.z);x.fillRect(q[0]-2,q[1]-2,4,4)}}
  for(const w of MS.wps){const q=toS(w.p.x,w.p.z);let ux=q[0]-cx,uy=q[1]-cy;const l=Math.hypot(ux,uy);if(l>R){ux*=R/l;uy*=R/l}x.strokeStyle='#fff';x.lineWidth=2.4;x.beginPath();x.arc(cx+ux,cy+uy,8,0,6.283);x.stroke();x.beginPath();x.arc(cx+ux,cy+uy,2,0,6.283);x.stroke()}
  x.strokeStyle='#fff';x.lineWidth=3;seg(x,cx,cy-13,cx,cy+14,cx-13,cy-1,cx+13,cy-1,cx-6,cy+12,cx+6,cy+12);
  x.shadowColor='#000';x.shadowBlur=5;const tt=(s,u,v,f,al)=>dspT(x,s,u,v,f,al,'#eaf6ec');tt(Math.round(P.v*1.944)+' G',14,60,19,'left');if(hsiTgt){const b=((Math.atan2(hsiTgt.x-P.x,-(hsiTgt.z-P.z))*57.3)%360+360)%360,s=hsiRange/Math.max(P.v,40);tt(`${String(Math.round(b)).padStart(3,'0')}°/${(hsiRange/1852).toFixed(1)}`,498,60,20,'right');tt(`${Math.floor(s/60)}:${String(Math.floor(s%60)).padStart(2,'0')}`,498,84,19,'right')}
  tt('SCL '+rg,14,425,18,'left');tt('HSEL '+String(Math.round(((ps*57.3)%360+360)%360)).padStart(3,'0'),14,450,18,'left');const et=Math.floor(etT);tt(`${Math.floor(et/60)}:${String(et%60).padStart(2,'0')} ET`,498,450,18,'right');tt('TCN',88,17,18);tt('*SA'.slice(1),172,17,18);tt('WYPT',256,17,18);tt('SLEW',340,17,18);tt('MENU',256,496,18);x.shadowBlur=0;SCR.mpcd.t.needsUpdate=true}
/* up-front control display */
function drawUF(){const q=SCR.ufcd,x=q.x,W=q.w,Hh=q.h,g='#9dffb4';x.fillStyle='#020403';x.fillRect(0,0,W,Hh);x.strokeStyle='rgba(157,255,180,.5)';x.lineWidth=1.6;x.strokeRect(6,6,W-12,46);for(let i=0;i<4;i++){const y=62+i*56;x.strokeRect(6,y,W/2-10,48);x.strokeRect(W/2+4,y,W/2-10,48)}for(const s of [0,1])x.strokeRect(6+s*(W/2-2),Hh-76,W/2-10,68);
  const lk=lockTgt&&lockTgt.state==='alive',[a]=nearAp(P.x,P.z);dspT(x,lk?`TGT ${(lockTgt.p.distanceTo(PP)/1852).toFixed(1)}  ${Math.round(lockTgt.p.y*3.281/100)*100}`:`${a.code} ${(Math.hypot(P.x-a.x,P.z-a.z)/1852).toFixed(1)} NM`,W-18,31,25,'right',g);dspT(x,lk?'A/A':'WYPT',18,31,25,'left');
  const agl=Math.max(0,(P.y-Math.max(H(P.x,P.z),0))*3.281),L=[['RALT',agl<5000?String(Math.round(agl/10)*10):'----'],['BALT',String(Math.round(P.y*3.281/10)*10)],['TCN',(17+a.code.charCodeAt(0)%80)+'X'],['ILS',a.code],['XP','3 / C'],['D/L','ON'],['FLR',String(flrN)],['CLK',new Date().toTimeString().slice(0,5)]];L.forEach(([n,v],i)=>{const u=i%2?W/2+4:6,y=62+(i>>1)*56+25;dspT(x,n,u+10,y,18,'left','rgba(157,255,180,.75)');dspT(x,v,u+W/2-20,y,22,'right',g)});
  [['1','251.000',S.mode==='dogfight'?'STRIKE':'TOWER'],['2','305.500','RAVEN']].forEach(([n,f,t],i)=>{const u=6+i*(W/2-2);dspT(x,n,u+12,Hh-42,30,'left',g);dspT(x,f,u+W/2-20,Hh-54,22,'right');dspT(x,t,u+W/2-20,Hh-28,16,'right','rgba(157,255,180,.75)')});q.t.needsUpdate=true}
/* engine and fuel display */
function drawEFD(){const q=SCR.efd,x=q.x,W=q.w,Hh=q.h,g='#a9ffc0',E=ENG();x.fillStyle='#020403';x.fillRect(0,0,W,Hh);x.strokeStyle=g;x.lineWidth=2;const hot=E.egt>900,row=(n,l,r,y,co)=>{dspT(x,n,146,y,18,'center','rgba(169,255,192,.75)');dspT(x,l,96,y,25,'right',co||g);dspT(x,r,196,y,25,'left',co||g)};
  const j=Math.sin(performance.now()/700)*.4,d=hull<60?6:0;row('RPM',String(Math.round(E.rpm-d+j)),String(Math.round(E.rpm)),34);row('TEMP',String(Math.round(E.egt+(hull<30?120:0))),String(Math.round(E.egt+4)),74,hot?'#ff8a5a':0);row('FF',String(Math.round(E.ff/100)),String(Math.round(E.ff/100)),114);row('OIL',String(Math.round(E.oil-d*2)),String(Math.round(E.oil)),154);
  [[76,E.noz],[216,E.noz+1]].forEach(([u,n])=>{const y=262,R=52;x.strokeStyle=g;x.lineWidth=2;x.beginPath();x.arc(u,y,R,Math.PI*.9,Math.PI*2.1);x.stroke();for(let i=0;i<=5;i++){const a=-108+i*43.2,[a1,b1]=P2(u,y,R,a),[a2,b2]=P2(u,y,R-9,a);seg(x,a1,b1,a2,b2)}const [a,b]=P2(u,y,R-5,-108+clamp(n,0,100)*2.16);x.lineWidth=4;seg(x,u,y,a,b);dspT(x,String(Math.round(n)),u,y+26,20,'center',g)});dspT(x,'NOZ',146,300,18,'center','rgba(169,255,192,.75)');
  x.lineWidth=1.6;x.strokeStyle='rgba(169,255,192,.5)';seg(x,292,14,292,Hh-14);dspT(x,'FUEL',382,30,18,'center','rgba(169,255,192,.75)');const lo=fuel<1200;dspT(x,(Math.round(fuel/10)*10).toLocaleString('en-US'),382,66,38,'center',lo?'#ffb14a':g);const bx=(u,f,n)=>{x.strokeStyle=g;x.lineWidth=2;x.strokeRect(u,110,34,130);x.fillStyle='rgba(120,255,160,.5)';const h=126*clamp(f,0,1);x.fillRect(u+2,238-h,30,h);dspT(x,n,u+17,256,16,'center','rgba(169,255,192,.75)')};bx(318,fuel/7200*1.6-.6,'WING');bx(365,fuel/7200*1.15,'FWD');bx(412,fuel/7200*1.15,'AFT');
  dspT(x,'BINGO',382,300,18,'center','rgba(169,255,192,.75)');dspT(x,'1,200',382,330,27,'center',g);const mn=fuel/Math.max(1,E.ff*2/60);dspT(x,'TIME '+Math.floor(mn/60)+':'+String(Math.floor(mn%60)).padStart(2,'0'),382,374,20);dspT(x,boostVis>.3?'AB':'',146,360,26,'center','#ffd24a');q.t.needsUpdate=true}
/* round threat display: who is around you and who is shooting */
function drawRWR(){const x=SCR.rwr.x,c=160;x.fillStyle='#010302';x.fillRect(0,0,320,320);x.strokeStyle=DGd;x.lineWidth=2;for(const r of [48,146]){x.beginPath();x.arc(c,c,r,0,6.283);x.stroke()}for(let a=0;a<360;a+=30){const [a1,b1]=P2(c,c,146,a),[a2,b2]=P2(c,c,a%90?138:130,a);seg(x,a1,b1,a2,b2)}x.strokeStyle=DG;seg(x,c-9,c,c+9,c,c,c-9,c,c+9);
  const put=(p,s,k,b)=>{const an=Math.atan2(p.x-P.x,-(p.z-P.z))-P.psi,d=Math.hypot(p.x-P.x,p.z-P.z),r=clamp(34+d/9000*92,38,126),u=c+Math.sin(an)*r,v=c-Math.cos(an)*r;if(b&&Math.floor(performance.now()/160)%2)return;dspT(x,s,u,v,27,'center',DG);if(k){x.beginPath();x.moveTo(u,v-23);x.lineTo(u+23,v);x.lineTo(u,v+23);x.lineTo(u-23,v);x.closePath();x.stroke()}};
  if(S.mode==='dogfight'){for(const e of enemies){if(e.state!=='alive'||e.type==='ural')continue;if(e.p.distanceToSquared(PP)>144e6)continue;put(e.p,{su57:'57',ace:'57',tu22:'22',pantsir:'22S',radartruck:'S'}[e.type]||'U',e.D.air&&e.p.distanceToSquared(PP)<9e6)}for(const m of missiles)if(m.tgt===ME)put(m.p,'M',true,true)}SCR.rwr.t.needsUpdate=true}
/* one display each time, so no single frame gets the whole load */
let mfdN=0;function drawMFD(){const dg=S.mode==='dogfight',L=[dg?drawFCR:drawADI,drawSA,dg?drawSMS:drawFCS,drawRWR,drawEFD,drawUF],n=mfdN++;if(n<1){L.forEach(f=>f());return}L[n%6]()}

/* ---------- camera lens: bloom, flare, grade ---------- */
const GRADE={uniforms:{uCin:{value:0},tBlm:{value:null},uBlm:{value:1},uUw:{value:0},uW:{value:0},tDiffuse:{value:null},uSun:{value:new THREE.Vector2(.5,.5)},uVis:{value:0},uRay:{value:0},uBlur:{value:0},uAsp:{value:1},uT:{value:0},uHdr:{value:0},uExp:{value:1},uG:{value:0},uRed:{value:0},uWet:{value:0},uSto:{value:0},uFla:{value:0},uHz:{value:[0,1,2].map(()=>new THREE.Vector4(0,0,.1,0))},uSw:{value:[0,1].map(()=>new THREE.Vector4(0,0,0,0))}},
  vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
  fragmentShader:`uniform sampler2D tDiffuse,tBlm;uniform float uBlm;uniform vec2 uSun;uniform float uVis,uRay,uBlur,uAsp,uT,uUw,uW,uHdr,uExp,uG,uRed,uWet,uSto,uFla,uCin;uniform vec4 uHz[3],uSw[2];varying vec2 vUv;
  float hz(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);vec4 h=fract(sin(vec4(dot(i,vec2(12.98,78.23)),dot(i+vec2(1.0,0.0),vec2(12.98,78.23)),dot(i+vec2(0.0,1.0),vec2(12.98,78.23)),dot(i+1.0,vec2(12.98,78.23))))*43758.5);return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y);}
  ${GL_TONE}
  void main(){
    vec2 uv=vUv;if(uUw>0.5)uv+=vec2(sin(uv.y*36.0+uW*2.1),cos(uv.x*29.0+uW*1.7))*0.0028;
    for(int i=0;i<3;i++){vec4 h=uHz[i];if(h.w>0.0002){vec2 q=(uv-h.xy)*vec2(uAsp,1.0)/h.z;float k=exp(-dot(q,q)*1.6)*h.w;if(k>0.0001){vec2 n=uv*vec2(uAsp,1.0)/h.z*2.2+vec2(0.0,uW*7.0);uv+=(vec2(hz(n),hz(n+17.0))-0.5+(vec2(hz(n*2.3+5.0),hz(n*2.3+31.0))-0.5)*0.5)*k;}}}
    for(int i=0;i<2;i++){vec4 h=uSw[i];if(h.w>0.0002){vec2 q=(uv-h.xy)*vec2(uAsp,1.0);float l=length(q),k=(l-h.z)/(0.012+h.z*0.16);uv-=q/max(l,1e-4)*exp(-k*k)*h.w*vec2(1.0/uAsp,1.0);}}
    /* raindrops that land, bend the picture and are blown outwards */
    if(uWet>0.02){for(int L=0;L<2;L++){float N=L==0?9.0:17.0,rate=L==0?0.9:1.5;vec2 g=(uv-0.5)*vec2(uAsp,1.0)*N,id=floor(g);float h1=fract(sin(dot(id,vec2(41.3,289.1))+float(L)*7.0)*43758.5),tt=uW*rate+h1*9.0,ph=fract(tt);vec2 rnd=fract(sin(vec2(dot(id,vec2(127.1,311.7)),dot(id,vec2(269.5,183.3)))+floor(tt)*17.0)*43758.5);
      if(rnd.x<0.30*uWet){vec2 cdir=normalize(id+0.5+1e-3),ctr=id+0.35+0.3*rnd.yx+cdir*ph*ph*0.42;vec2 q=g-ctr;float al=dot(q,cdir);q-=cdir*al*(0.35+0.4*ph);float rr=(0.10+0.13*rnd.y)*(1.0-0.45*ph),k=smoothstep(rr,rr*0.25,length(q));uv-=(g-ctr)/N*vec2(1.0/uAsp,1.0)*k*0.85*(1.0-ph);}}}
    vec2 d=uv-0.5;float r2=dot(d,d);
    vec3 c=vec3(texture2D(tDiffuse,uv+d*r2*0.0012).r,texture2D(tDiffuse,uv).g,texture2D(tDiffuse,uv-d*r2*0.0012).b);
    /* a pixel whose sums went wrong is empty: fill it from its neighbours */
    if(!(min(c.r,min(c.g,c.b))>1e-6)){vec2 o=vec2(0.0030,0.0030*uAsp);vec3 s0=max(texture2D(tDiffuse,uv+vec2(o.x,0.0)).rgb,0.0),s1=max(texture2D(tDiffuse,uv-vec2(o.x,0.0)).rgb,0.0),s2=max(texture2D(tDiffuse,uv+vec2(0.0,o.y)).rgb,0.0),s3=max(texture2D(tDiffuse,uv-vec2(0.0,o.y)).rgb,0.0);c=(s0+s1+s2+s3)*0.25;}
    c+=texture2D(tBlm,uv).rgb*uBlm;
    if(uBlur>0.01){vec3 b=c;float jt=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);for(int i=1;i<11;i++)b+=texture2D(tDiffuse,uv-d*(float(i)-jt)*0.0036*uBlur).rgb;c=mix(c,b/11.0,smoothstep(0.34,0.80,length(d))*min(uBlur*1.3,0.85));}
    if(uRay>0.01){vec2 st=(uSun-uv)/28.0;vec2 sp=uv;float acc=0.0;
      for(int i=0;i<28;i++){sp+=st;vec3 q=texture2D(tDiffuse,clamp(sp,0.001,0.999)).rgb;acc+=(uHdr>0.5?smoothstep(1.0,5.0,dot(q,vec3(0.3,0.59,0.11))*uExp):smoothstep(0.5,0.95,dot(q,vec3(0.3,0.59,0.11))))*(1.0-float(i)/28.0);}
      c+=vec3(1.0,0.9,0.74)*acc/28.0*uRay*0.10;}
    /* very bright lights leave a faint horizontal streak, as in a wide-screen lens */
    if(uCin>0.01){vec3 st=vec3(0.0);for(int i=-7;i<8;i++){float k=float(i);st+=max(texture2D(tBlm,uv+vec2(k*0.026+0.004,0.0)).rgb-1.1,0.0)*(1.0-abs(k)/8.0);}c+=st*vec3(0.30,0.50,1.0)*0.030*uCin;}
    c*=1.0+uFla*0.12;if(uHdr>0.5)c=scTone(c*uExp);
    c=LinearTosRGB(vec4(c,1.0)).rgb;
    if(uSto>0.01){float l=dot(c,vec3(0.3,0.59,0.11));c=mix(c,vec3(l)*vec3(0.95,0.995,1.05),0.42*uSto);c=mix(c,c*c*(3.0-2.0*c),0.45*uSto);}
    if(uCin>0.01){float l=dot(c,vec3(0.3,0.59,0.11));c=mix(c,c*mix(vec3(0.92,1.0,1.07),vec3(1.06,1.005,0.92),smoothstep(0.12,0.75,l)),0.6*uCin);c=mix(c,c*c*(3.0-2.0*c),0.28*uCin);c*=1.0-0.26*uCin*smoothstep(0.35,1.05,length(d*vec2(uAsp,1.0)));c+=(fract(sin(dot(uv*vec2(917.1,1377.7)+uT*1.7,vec2(12.9898,78.233)))*43758.5453)-0.5)*0.026*uCin*(1.0-l*0.6);}
    if(uUw>0.5)c=mix(c,c*vec3(0.72,0.95,1.02),0.6);
    c*=1.0-(0.09+uUw*0.4)*smoothstep(0.45,1.1,length(d*vec2(uAsp,1.0)*0.85));
    if(uG>0.01){float l=dot(c,vec3(0.3,0.59,0.11));c=mix(c,vec3(l),min(uG*1.1,0.85));c*=1.0-min(uG*1.15,0.97)*smoothstep(0.62-uG*0.50,1.05-uG*0.42,length(d*vec2(uAsp,1.0)*1.25));}
    if(uRed>0.01)c=mix(c,vec3(dot(c,vec3(0.4,0.5,0.1)))*vec3(1.25,0.30,0.24),uRed*0.72);
    c+=(fract(sin(dot(uv*vec2(1733.1,977.7)+uT,vec2(12.9898,78.233)))*43758.5453)-0.5)*0.009;
    gl_FragColor=vec4(c,1.0);
  }`};
/* ---------- temporal super-resolution ----------
   The world is drawn smaller than the screen, each frame shifted by a fraction of a pixel. The frames before it are moved to where things are now and added up,
   so the finished picture has more detail than any single frame, and leaves and wires stop flickering. Its size can change at any moment without rebuilding anything.
   The depth picture also gives soft shadows in corners and hollows (AO). Depth 0 to .25 belongs to the cockpit, .25 to 1 to the world. */
const TAA={on:false,q:.67,qm:.86,tier:0,
  /* how many pixels of the world are drawn: about 1.9 million, whatever the screen. Going much lower saves next to nothing and looks cheap, so there is a floor */
  base(){return clamp(Math.sqrt((S.q==='ultra'?1.9e6:1.35e6)/(innerWidth*innerHeight*maxPR()**2)),.5,1)},lim(film){const b=this.base();return [Math.max(.5,b*.93),Math.min(this.qm,b*(film?1.15:1.2))]},rt:null,h:[],ao:null,n:0,f:0,w:0,hh:0,reset:true,vp:new THREE.Matrix4(),cvp:new THREE.Matrix4(),pos:new THREE.Vector3(),dir:new THREE.Vector3(),J:[],obj:[],
  init(){if(this.mAo)return;const hal=(i,b)=>{let f=1,r=0;while(i>0){f/=b;r+=f*(i%b);i=Math.floor(i/b)}return r};for(let i=1;i<=24;i++)this.J.push([hal(i,2)-.5,hal(i,3)-.5]);
    const vs='varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.0,1.0);}',mk=(u,f)=>new THREE.ShaderMaterial({uniforms:u,depthTest:false,depthWrite:false,vertexShader:vs,fragmentShader:f});
    const U=this.u={tC:{value:null},tD:{value:null},tH:{value:null},tA:{value:null},uI:{value:new THREE.Vector2()},uB:{value:new THREE.Vector2()},uO:{value:new THREE.Vector2()},uJ:{value:new THREE.Vector2()},uInv:{value:new THREE.Matrix4()},uPrev:{value:new THREE.Matrix4()},uCI:{value:new THREE.Matrix4()},uCP:{value:new THREE.Matrix4()},uCam:{value:new THREE.Vector3()},uCkc:{value:new THREE.Vector3()},uReset:{value:1},uFilm:{value:0},uFr:{value:0},uAo:{value:1},uFl2:{value:1},uMb:{value:0},uSr:AU.uStorm,
      uMv:{value:Array.from({length:6},()=>new THREE.Matrix4())},uMs:{value:Array.from({length:6},()=>new THREE.Vector4(0,0,0,0))}};
    const GL=`precision highp float;precision highp int;uniform sampler2D tC,tD,tH,tA;uniform vec2 uI,uB,uO,uJ;uniform mat4 uInv,uPrev,uCI,uCP,uMv[6];uniform vec4 uMs[6];uniform vec3 uCam,uCkc;uniform float uReset,uFilm,uFr,uAo,uFl2,uMb,uSr;varying vec2 vUv;
      float dAt(ivec2 q){return texelFetch(tD,clamp(q,ivec2(0),ivec2(uI)-1),0).r;}
      /* place in the world (or in the cockpit) of a pixel of the small picture */
      vec3 wAt(vec2 px,float d){vec4 v=uInv*vec4(px/uI*2.0-1.0,(d-0.25)/0.75*2.0-1.0,1.0);return v.xyz/v.w;}
      vec3 kAt(vec2 px,float d){vec4 v=uCI*vec4(px/uI*2.0-1.0,d*4.0*2.0-1.0,1.0);return v.xyz/v.w;}`;
    this.mAo=mk(U,GL+`
      void main(){vec2 px=floor(gl_FragCoord.xy)*2.0+1.0;ivec2 I=ivec2(px);float d=dAt(I);if(d>0.99999||d<0.25){gl_FragColor=vec4(1.0);return;}
        vec2 c=vec2(I)+0.5;vec3 p=wAt(c,d);float z=distance(p,uCam);if(z>900.0){gl_FragColor=vec4(1.0);return;}
        /* the surface direction from the neighbours that are closest in depth */
        float dl=dAt(I-ivec2(2,0)),dr=dAt(I+ivec2(2,0)),db=dAt(I-ivec2(0,2)),dt=dAt(I+ivec2(0,2));
        vec3 ex=abs(dl-d)<abs(dr-d)?p-wAt(c-vec2(2.0,0.0),dl):wAt(c+vec2(2.0,0.0),dr)-p,ey=abs(db-d)<abs(dt-d)?p-wAt(c-vec2(0.0,2.0),db):wAt(c+vec2(0.0,2.0),dt)-p;vec3 n=normalize(cross(ex,ey));if(dot(n,uCam-p)<0.0)n=-n;
        float R=clamp(z*0.055,0.35,14.0),rp=clamp(R/z*uI.y*0.9,4.0,90.0),o=0.0,w=0.0,a=fract(52.9829189*fract(dot(gl_FragCoord.xy+uFr*5.588238,vec2(0.06711056,0.00583715))))*6.2831853;
        for(int i=0;i<12;i++){float t=(float(i)+0.5)/12.0,r=sqrt(t)*rp;float th=a+float(i)*2.3999632;ivec2 q=I+ivec2(vec2(cos(th),sin(th))*r);float e=dAt(q);if(e<0.25)continue;vec3 v=wAt(vec2(q)+0.5,e)-p;float l=length(v),k=max(0.0,dot(n,v)/max(l,1e-3)-0.10);o+=k*smoothstep(R*2.0,R*0.35,l);w+=1.0;}
        float ao=1.0-clamp(o/max(w,1.0)*2.3,0.0,0.82);gl_FragColor=vec4(mix(ao,1.0,smoothstep(350.0,900.0,z)));}`);
    this.mR=mk(U,GL+`
      vec3 tm(vec3 c){c=clamp(c,0.0,400.0);return c/(1.0+max(c.r,max(c.g,c.b)));}vec3 it(vec3 c){return c/max(1.0-max(c.r,max(c.g,c.b)),0.0024);}
      vec3 yc(vec3 c){return vec3(dot(c,vec3(0.25,0.5,0.25)),dot(c,vec3(0.5,0.0,-0.5)),dot(c,vec3(-0.25,0.5,-0.25)));}vec3 cy(vec3 c){return vec3(c.x+c.y-c.z,c.x+c.z,c.x-c.y-c.z);}
      vec3 hist(vec2 uv){vec2 s=uv*uO,b=floor(s-0.5)+0.5,f=s-b,w0=f*(-0.5+f*(1.0-0.5*f)),w1=1.0+f*f*(-2.5+1.5*f),w2=f*(0.5+f*(2.0-1.5*f)),w3=f*f*(-0.5+0.5*f),wm=w1+w2;vec2 t0=(b-1.0)/uO,t3=(b+2.0)/uO,t1=(b+w2/wm)/uO;
        vec4 r=vec4(texture2D(tH,vec2(t1.x,t0.y)).rgb,1.0)*(wm.x*w0.y)+vec4(texture2D(tH,vec2(t0.x,t1.y)).rgb,1.0)*(w0.x*wm.y)+vec4(texture2D(tH,t1).rgb,1.0)*(wm.x*wm.y)+vec4(texture2D(tH,vec2(t3.x,t1.y)).rgb,1.0)*(w3.x*wm.y)+vec4(texture2D(tH,vec2(t1.x,t3.y)).rgb,1.0)*(wm.x*w3.y);return max(r.rgb/r.a,0.0);}
      void main(){vec2 u=vUv*uI,c0=floor(u-uJ)+0.5;ivec2 I=ivec2(c0);vec3 s=vec3(0.0),m1=vec3(0.0),m2=vec3(0.0);float ws=0.0,wx=0.0,dn=2.0,re=0.0;ivec2 Q=I;
        float gs=mix(2.6,1.6,clamp((uO.x/uI.x-1.0),0.0,1.0));
        for(int j=-1;j<2;j++)for(int i=-1;i<2;i++){ivec2 q=clamp(I+ivec2(i,j),ivec2(0),ivec2(uI)-1);vec4 C=texelFetch(tC,q,0);if(!(dot(C.rgb,vec3(1.0))<1e5))C.rgb=vec3(0.0);
          if(uAo>0.5)C.rgb*=mix(1.0,texture2D(tA,(vec2(q)+0.5)/uB).r,0.80);vec3 k=yc(tm(C.rgb));vec2 dd=vec2(q)+0.5+uJ-u;float w=exp(-gs*dot(dd,dd));s+=k*w;ws+=w;wx=max(wx,w);m1+=k;m2+=k*k;re+=(1.0-clamp(C.a,0.0,1.0))*w;float d=dAt(q);if(d<dn){dn=d;Q=q;}}
        s/=ws;re/=ws;m1/=9.0;m2=sqrt(max(m2/9.0-m1*m1,0.0));
        /* where was this point one frame ago? */
        vec2 cq=vec2(Q)+0.5;vec4 pc;float zz=1e5;
        if(dn<0.25){vec3 k=kAt(cq,dn);pc=uCP*vec4(k,1.0);zz=distance(k,uCkc);}
        else if(dn>0.999999){vec4 a=uInv*vec4(cq/uI*2.0-1.0,1.0,1.0);pc=uPrev*vec4(normalize(a.xyz/a.w-uCam)*30000.0+uCam,1.0);}
        else{vec3 p=wAt(cq,dn);zz=distance(p,uCam);if(abs(p.y)<0.4&&uCam.y>0.5&&uSr<0.5)p=uCam+normalize(p-uCam)*max(zz,2600.0);else for(int i=0;i<6;i++){if(uMs[i].w<=0.0)break;if(distance(p,uMs[i].xyz)<uMs[i].w){p=(uMv[i]*vec4(p,1.0)).xyz;break;}}pc=uPrev*vec4(p,1.0);}
        vec2 mo=pc.xy/pc.w*0.5+0.5-(cq+uJ)/uI,pu=vUv+mo;float sp=length(mo*uO);
        vec3 h=s;float a=1.0;
        if(uReset<0.5&&pc.w>0.0&&pu.x>0.0&&pu.x<1.0&&pu.y>0.0&&pu.y<1.0){h=yc(tm(hist(pu)));float g=mix(1.35,0.95,clamp(sp/24.0,0.0,1.0));vec3 lo=m1-m2*g,hi=m1+m2*g,ce=(lo+hi)*0.5,ex=(hi-lo)*0.5+1e-4,v=h-ce,av=abs(v/ex);float mx=max(av.x,max(av.y,av.z));if(mx>1.0)h=ce+v/mx;
          a=clamp(0.022+0.13*wx*wx+min(sp*0.0016,0.05),0.0,1.0);a=max(a,min(re*1.15,0.88));}
        s=mix(s,m1,clamp((sp-10.0)/50.0,0.0,0.55)*(1.0-smoothstep(0.0,0.4,re)));
        /* films: the distance of every pixel for the lens blur, added up over the frames like the colour, so that outlines stay smooth */
        float fa=1.0;if(uFilm>0.5){float lo=1.0,hi=0.0,ci=1.0;for(int j=-1;j<2;j++)for(int i=-1;i<2;i++){ivec2 q=clamp(I+ivec2(i,j),ivec2(0),ivec2(uI)-1);float d=dAt(q),z=d<0.25?distance(kAt(vec2(q)+0.5,d),uCkc):d>0.999999?1e5:distance(wAt(vec2(q)+0.5,d),uCam),f=z/(z+200.0);lo=min(lo,f);hi=max(hi,f);if(i==0&&j==0)ci=f;}
          fa=a<0.999?mix(clamp(texture2D(tH,pu).a,lo,hi),ci,max(a,0.10)):ci;}
        vec3 o=it(cy(mix(h,s,a)));gl_FragColor=vec4(max(o,0.0),fa);}`);
    /* the finished picture gets back the crispness that adding up frames takes away */
    this.mS=mk(U,GL+`
      vec2 mot(vec2 uv,out float z,bool wide){vec2 cq=floor(uv*uI-uJ)+0.5;float d=dAt(ivec2(cq));if(wide){vec2 b=cq;for(int i=0;i<8;i++){vec2 o=i<4?vec2(i==0?1:i==1?-1:0,i==2?1:i==3?-1:0):vec2(i<6?1:-1,(i==4||i==6)?1:-1);float e=dAt(ivec2(cq+o));if(e<d){d=e;b=cq+o;}}cq=b;}vec4 pc;z=1e5;if(d<0.25){vec3 k=kAt(cq,d);pc=uCP*vec4(k,1.0);z=distance(k,uCkc);}
        else if(d>0.999999){vec4 a=uInv*vec4(cq/uI*2.0-1.0,1.0,1.0);pc=uPrev*vec4(normalize(a.xyz/a.w-uCam)*30000.0+uCam,1.0);}
        else{vec3 p=wAt(cq,d);z=distance(p,uCam);if(abs(p.y)<0.4&&uCam.y>0.5&&uSr<0.5)p=uCam+normalize(p-uCam)*max(z,2600.0);else for(int i=0;i<6;i++){if(uMs[i].w<=0.0)break;if(distance(p,uMs[i].xyz)<uMs[i].w){p=(uMv[i]*vec4(p,1.0)).xyz;break;}}pc=uPrev*vec4(p,1.0);}
        return pc.w>0.0?(cq+uJ)/uI-(pc.xy/pc.w*0.5+0.5):vec2(0.0);}
      void main(){ivec2 q=ivec2(gl_FragCoord.xy),M=ivec2(uO)-1;vec4 c=texelFetch(tH,q,0);float z;vec2 mo=uMb>0.0?mot(vUv,z,true)*uMb:vec2(0.0);float l=length(mo*uO);if(l>uO.y*0.05){mo*=uO.y*0.05/l;l=uO.y*0.05;}
        if(l>1.6){float n=l<8.0?6.0:l<24.0?9.0:13.0,j=fract(52.9829189*fract(dot(gl_FragCoord.xy+uFr*5.588238,vec2(0.06711056,0.00583715))))-0.5,w=1.0;vec3 s=c.rgb;
          for(float i=0.0;i<n;i++){float t=(i+0.5+j)/n-0.5;vec2 uv=vUv+mo*t;if(uv.x<0.0||uv.x>1.0||uv.y<0.0||uv.y>1.0)continue;float z2;vec2 m2=mot(uv,z2,false)*uMb;
            /* something sharp in front does not smear over what is behind it */
            float k=z2<z*0.8?smoothstep(0.15,0.8,length(m2*uO)/l):1.0;vec3 g=texture2D(tH,uv).rgb;s+=min(g,vec3(60.0))*k;w+=k;}
          gl_FragColor=vec4(s/w,c.a);return;}
        vec3 n=texelFetch(tH,clamp(q+ivec2(0,1),ivec2(0),M),0).rgb,s=texelFetch(tH,clamp(q-ivec2(0,1),ivec2(0),M),0).rgb,e=texelFetch(tH,clamp(q+ivec2(1,0),ivec2(0),M),0).rgb,w=texelFetch(tH,clamp(q-ivec2(1,0),ivec2(0),M),0).rgb;
        vec3 mn=min(c.rgb,min(min(n,s),min(e,w))),mx=max(c.rgb,max(max(n,s),max(e,w)));vec3 r=c.rgb+(c.rgb*4.0-n-s-e-w)*uFl2;gl_FragColor=vec4(clamp(r,mn*0.92,mx*1.06),c.a);}`)},
  size(W,Hh){this.init();const o={format:THREE.RGBAFormat,type:THREE.HalfFloatType,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,stencilBuffer:false},qm=Math.min(1,Math.max(.86,this.base()*1.4)),bw=Math.ceil(W*qm),bh=Math.ceil(Hh*qm);if(this.w===W&&this.hh===Hh&&this.rt&&this.qm===qm)return;this.qm=qm;this.w=W;this.hh=Hh;
    for(const t of [this.rt,this.ao,...this.h])if(t)t.dispose();this.rt=new THREE.WebGLRenderTarget(bw,bh,Object.assign({},o,{minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter}));this.rt.texture.generateMipmaps=false;this.rt.depthTexture=new THREE.DepthTexture(bw,bh);this.rt.depthTexture.type=THREE.UnsignedIntType;
    this.ao=new THREE.WebGLRenderTarget(Math.ceil(bw/2),Math.ceil(bh/2),{format:THREE.RGBAFormat,depthBuffer:false,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter});this.h=[0,1].map(()=>new THREE.WebGLRenderTarget(W,Hh,Object.assign({depthBuffer:false},o)));this.h.forEach(t=>t.texture.generateMipmaps=false);this.reset=true},
  /* everything that moves by itself and is close enough to notice: where it was one frame ago */
  movers(){const u=this.u,L=[];const add=(g,r)=>{if(!g||!g.visible||!g.parent)return;const d=g.position.distanceToSquared(camera.position);if(d<9e5)L.push([d,g,r])};add(jet.g,11);for(const w of LIFE.movers)add(w.g,10);if(FILM.on)for(const n in FILM.cast)add(FILM.cast[n].g,FILM.cast[n].type==='tu22'?24:12);else{for(const e of enemies)if(e.state==='alive'||e.state==='dying')add(e.g,e.type==='tu22'?24:12);for(const e of allies)add(e.g,12);if(EJ.on&&EJ.g)add(EJ.g,9)}
    L.sort((a,b)=>a[0]-b[0]);for(let i=0;i<6;i++){const q=L[i],s=u.uMs.value[i];if(!q){s.w=0;continue}const g=q[1],k=g.userData;g.updateMatrixWorld();if(!k.pm||k.pf!==this.n-1)k.pm=g.matrixWorld.clone();s.set(g.position.x,g.position.y,g.position.z,q[2]);u.uMv.value[i].copy(g.matrixWorld).invert().premultiply(k.pm)}
    for(let i=0;i<L.length;i++){const g=L[i][1],k=g.userData;if(!k.pm)k.pm=new THREE.Matrix4();k.pm.copy(g.matrixWorld);k.pf=this.n}},
  draw(rr,out){this.init();const u=this.u,W=out.width,Hh=out.height;this.size(Math.floor(W),Math.floor(Hh));const w=Math.min(this.rt.width,Math.round(this.w*this.q)),h=Math.min(this.rt.height,Math.round(this.hh*this.q)),gl=rr.getContext(),ckv=inCk();this.n++;
    const j=this.J[this.n%24],jx=RM&&state==='pause'?0:j[0],jy=RM&&state==='pause'?0:j[1];
    camera.updateMatrixWorld();camera.matrixWorldInverse.copy(camera.matrixWorld).invert();const P0=camera.projectionMatrix,vp=_mA.multiplyMatrices(P0,camera.matrixWorldInverse),_f=_hz2.set(-camera.matrixWorld.elements[8],-camera.matrixWorld.elements[9],-camera.matrixWorld.elements[10]);
    /* a cut or a jump of the camera: nothing from before fits any more */
    if(this.pos.distanceTo(camera.position)>12+Math.max(P.v,60)*.09||this.dir.dot(_f)<.93||ckv!==this.ck)this.reset=true;this.ck=ckv;
    const save=[P0.elements[8],P0.elements[9]],sav2=[ckCam.projectionMatrix.elements[8],ckCam.projectionMatrix.elements[9]];P0.elements[8]+=2*jx/w;P0.elements[9]+=2*jy/h;camera.projectionMatrixInverse.copy(P0).invert();u.uInv.value.multiplyMatrices(camera.matrixWorld,camera.projectionMatrixInverse);
    u.uI.value.set(w,h);u.uB.value.set(this.rt.width,this.rt.height);u.uO.value.set(this.w,this.hh);u.uJ.value.set(jx,jy);u.uCam.value.copy(camera.position);u.uFr.value=AU.uFr.value=this.n%64;u.uPrev.value.copy(this.vp);this.movers();
    const rs=AU.uRes.value.clone(),fz=AU.uFz.value,t=this.rt;AU.uRes.value.set(w,h);AU.uFz.value=0;AU.uSt.value=1;AU.uMip.value=Math.log2(this.q)-.45;t.viewport.set(0,0,w,h);t.scissor.set(0,0,w,h);t.scissorTest=true;
    const ac=rr.autoClear;rr.autoClear=false;rr.setRenderTarget(t);rr.clear(true,true,false);gl.depthRange(.25,1);rr.render(scene,camera);
    if(ckv){ckCam.updateMatrixWorld();ckCam.matrixWorldInverse.copy(ckCam.matrixWorld).invert();const C0=ckCam.projectionMatrix;_mB.multiplyMatrices(C0,ckCam.matrixWorldInverse);C0.elements[8]+=2*jx/w;C0.elements[9]+=2*jy/h;ckCam.projectionMatrixInverse.copy(C0).invert();u.uCI.value.multiplyMatrices(ckCam.matrixWorld,ckCam.projectionMatrixInverse);u.uCP.value.copy(this.cvp);u.uCkc.value.copy(ckCam.position);gl.depthRange(0,.25);rr.setRenderTarget(t);rr.render(ck,ckCam);C0.elements[8]=sav2[0];C0.elements[9]=sav2[1];ckCam.projectionMatrixInverse.copy(C0).invert();this.cvp.copy(_mB)}
    gl.depthRange(0,1);rr.autoClear=ac;P0.elements[8]=save[0];P0.elements[9]=save[1];camera.projectionMatrixInverse.copy(P0).invert();AU.uRes.value.copy(rs);AU.uFz.value=fz;AU.uSt.value=AU.uMip.value=0;
    u.tC.value=t.texture;u.tD.value=t.depthTexture;u.uAo.value=S.q==='ultra'||S.q==='high'?1:0;
    if(u.uAo.value){this.ao.viewport.set(0,0,Math.ceil(w/2),Math.ceil(h/2));u.tA.value=null;quadPass(this.mAo,this.ao);u.tA.value=this.ao.texture}
    const a=this.h[this.f],b=this.h[this.f^=1];u.tH.value=a.texture;u.uReset.value=this.reset?1:0;u.uFilm.value=fz;quadPass(this.mR,b);const rst=this.reset;this.reset=false;this.vp.copy(vp);this.pos.copy(camera.position);this.dir.copy(_f);
    u.tH.value=b.texture;u.uFl2.value=.20;u.uMb.value=RM||rst||state==='pause'||state==='photo'||state==='menu'?0:clamp(.0075/Math.max(this.dt||.0167,.004),.1,.9);quadPass(this.mS,out);u.tH.value=null}};
const _mA=new THREE.Matrix4(),_mB=new THREE.Matrix4();
let HDR=false,composer=null,bloom=null,grade=null,flareVis=0,ckPass=null,dofPass=null;
/* with the HDR chain the picture is tone mapped once, at the very end; otherwise each material does it */
function setTone(){const t=HDR?THREE.NoToneMapping:THREE.CustomToneMapping;if(renderer.toneMapping!==t){renderer.toneMapping=t;[scene,ck].forEach(s=>s.traverse(o=>{if(o.material)[].concat(o.material).forEach(m=>m.needsUpdate=true)}))}}
function buildPost(){
  if(composer){composer.renderTarget1.dispose();composer.renderTarget2.dispose();composer=null}
  HDR=false;setTone();if(S.q==='fast'||!THREE.EffectComposer||!THREE.UnrealBloomPass||!THREE.ShaderPass)return;
  try{
    const pr=renderer.getPixelRatio(),w=innerWidth,h=innerHeight,hdr=!!AU.uRT.value,o={format:THREE.RGBAFormat,type:hdr?THREE.HalfFloatType:THREE.UnsignedByteType,stencilBuffer:true};HDR=hdr;
    TAA.on=hdr&&renderer.capabilities.isWebGL2;TAA.reset=true;if(TAA.on)o.stencilBuffer=o.depthBuffer=false;
    const rt=!TAA.on&&renderer.capabilities.isWebGL2&&THREE.WebGLMultisampleRenderTarget?new THREE.WebGLMultisampleRenderTarget(w*pr,h*pr,o):new THREE.WebGLRenderTarget(w*pr,h*pr,o);
    composer=new THREE.EffectComposer(renderer,rt);composer.setPixelRatio(pr);composer.setSize(w,h);
    {const w0=new THREE.RenderPass(scene,camera),r0=w0.render;w0.render=function(rr,wb,rb,...a){if(TAA.on){TAA.dt=a[0];TAA.draw(rr,rb)}else r0.call(this,rr,wb,rb,...a)};composer.addPass(w0)}
    ckPass=new THREE.RenderPass(ck,ckCam);ckPass.clear=false;ckPass.clearDepth=true;ckPass.enabled=false;composer.addPass(ckPass);dofPass=new THREE.ShaderPass(DOF);dofPass.enabled=false;composer.addPass(dofPass);
    bloom=new THREE.UnrealBloomPass(new THREE.Vector2(w,h),hdr?.10:.42,hdr?.75:.55,hdr?2.2:.82);
    if(hdr)[bloom.renderTargetBright,...bloom.renderTargetsHorizontal,...bloom.renderTargetsVertical].forEach(t=>t.texture.type=THREE.HalfFloatType);
    bloom.materialHighPassFilter.fragmentShader=bloom.materialHighPassFilter.fragmentShader.replace('vec4 texel = texture2D( tDiffuse, vUv );','vec4 texel = texture2D( tDiffuse, vUv );texel.rgb=clamp(texel.rgb,0.0,60.0);if(!(dot(texel.rgb,vec3(1.0))<1e4))texel=vec4(0.0);');composer.addPass(bloom);
    /* the glow is added in the last step instead of being drawn over the multisampled picture, which would smooth everything a second time */
    {const q=bloom.fsQuad,d0=q.render;q.render=function(rr){if(this.material===bloom.materialCopy&&!bloom.old)return;d0.call(this,rr)}}
    grade=new THREE.ShaderPass(GRADE);grade.uniforms.tBlm.value=bloom.renderTargetsHorizontal[0].texture;composer.addPass(grade);setTone();
  }catch(e){console.warn('Post effects off:',e);composer=null;HDR=false;setTone()}
}
const sunP=new THREE.Vector3(),sunWp=new THREE.Vector3();
let sunOn=0;
/* where the hot air behind the engines and the shock waves are in the picture */
const SWV=[],_hz=new THREE.Vector3(),_hz2=new THREE.Vector3();
function heatHaze(u,dt){
  const f=1/Math.tan(camera.fov*Math.PI/360)*.5,on=!RM&&jet.g.visible&&!inCk()&&state!=='over'&&P.y>0,k=(state==='menu'?0:.10+.55*AC.eng+.7*boostVis)*.0040;
  for(let i=0;i<3;i++){const h=u.uHz.value[i];if(!on||k<.0004){h.w=0;continue}_hz.set(0,-.2,[9.5,15,24][i]).applyMatrix4(jet.g.matrixWorld);const d=_hz.distanceTo(camera.position);_hz.project(camera);h.set(_hz.x*.5+.5,_hz.y*.5+.5,[1.1,1.7,2.9][i]*f/Math.max(d,4),_hz.z<1?k*[1,.8,.5][i]*clamp(30/d,0,1.2):0)}
  for(let i=0;i<2;i++){const h=u.uSw.value[i],w=SWV[i];if(!w){h.w=0;continue}w.t+=dt;if(w.t>.55){SWV.splice(i,1);h.w=0;continue}const q=w.t/.55;_hz.set(w.x,w.y,w.z);const d=_hz.distanceTo(camera.position);_hz.project(camera);h.set(_hz.x*.5+.5,_hz.y*.5+.5,(8+200*w.s*(1-Math.pow(1-q,2)))*.5*f*2/Math.max(d,20),_hz.z<1?.022*(1-q)*(1-q)*clamp(500/d,0,1.4)*w.s:0)}}
function sunVisible(){
  if(camera.position.y<0){sunOn=0;return 0}
  sunWp.copy(camera.position).addScaledVector(sunDir,8000);sunP.copy(sunWp).project(camera);
  sunOn=sunP.z>1?0:1-sstep(1,1.8,Math.max(Math.abs(sunP.x),Math.abs(sunP.y)));
  if(sunP.z>1||Math.abs(sunP.x)>1.3||Math.abs(sunP.y)>1.3)return 0;
  for(let t=40;t<5000;t*=1.55){if(H(camera.position.x+sunDir.x*t,camera.position.z+sunDir.z*t)>camera.position.y+sunDir.y*t)return 0}
  return 1-sstep(.85,1.3,Math.max(Math.abs(sunP.x),Math.abs(sunP.y)));
}

/* ---------- storm: rain, lightning that lights the clouds from inside, thunder that arrives late, gusts ---------- */
const WX={on:false,wet:0,a:0,t:2,I:0,age:9,x:0,z:0,gl:0,g1:0,g2:0,rain:null,bolts:[],
  init(){const u=this.u={uC:{value:new THREE.Vector3()},uRel:{value:new THREE.Vector3()},uT:{value:0},uA:{value:0},uL:{value:1}},mk=(N,B,W,A,X)=>{const g=new THREE.InstancedBufferGeometry(),b=new THREE.PlaneGeometry(1,1,1,3),sd=new Float32Array(N*4);for(let i=0;i<N*4;i++)sd[i]=Math.random();g.index=b.index;g.setAttribute('position',b.attributes.position);g.setAttribute('sd',new THREE.InstancedBufferAttribute(sd,4));g.instanceCount=N;const mt=new THREE.ShaderMaterial({uniforms:u,side:THREE.DoubleSide,vertexShader:`attribute vec4 sd;uniform vec3 uC,uRel;uniform float uT;varying float vA,vX,vY;
      /* a drop falls eight metres a second and is seen as the streak it draws while the shutter is open */
      void main(){vec3 B=vec3(${B}),w=vec3(4.6,-8.6-2.4*sd.w,1.8),p=mod(sd.xyz*B+w*uT-uC,B)-B*0.5+uC,r=w-uRel;vec3 q=p+r*(${X}+0.004*sd.x),V=cameraPosition-p;float d=length(V);vec3 R=normalize(cross(r,V)+1e-6);vec3 P=mix(p,q,position.y+0.5)+R*position.x*max(${W},d*0.0017);
      vX=position.x*2.0;vY=position.y+0.5;float L=length(q-p);vA=smoothstep(0.7,2.2,d)*smoothstep(B.x*0.5,B.x*0.30,d)*(0.55+0.45*sd.w)*clamp(1.3/(1.0+L*0.34),0.22,1.0);gl_Position=projectionMatrix*viewMatrix*vec4(P,1.0);}`,
      fragmentShader:`uniform float uA,uL;varying float vA,vX,vY;void main(){float e=1.0-vX*vX,k=smoothstep(0.0,0.25,vY)*smoothstep(1.0,0.7,vY)*(0.82+0.18*sin(vY*37.0));gl_FragColor=vec4(vec3(0.86,0.94,1.04)*uL,uA*vA*e*k*${A});}`});mt.userData.soft=1;flash(mt);const m=new THREE.Mesh(g,mt);m.frustumCulled=false;m.renderOrder=8;m.layers.set(1);scene.add(m);return m};
    this.rain=new THREE.Group();this.rain.L=[mk(2600,'26.0,20.0,26.0','0.0022','0.95','0.0080'),mk(9000,'96.0,60.0,96.0','0.0060','0.70','0.0090')];this.rain.visible=false;
    /* real strikes, photographed by NASA: a tall picture that always faces you */
    const A=window.SCA.storm;if(A){const tx=new THREE.TextureLoader().load(A.img);tx.anisotropy=4;tx.minFilter=THREE.LinearMipmapLinearFilter;this.meta=A.bolts;for(let i=0;i<4;i++){const m=new THREE.Mesh(new THREE.PlaneGeometry(1,1),flash(new THREE.ShaderMaterial({uniforms:{tB:{value:tx},uB:{value:new THREE.Vector4()},uI:{value:0},uG:{value:1},uFg:{value:1},uFx:AU.uFx},side:THREE.DoubleSide,vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
      fragmentShader:`uniform sampler2D tB;uniform vec4 uB;uniform float uI,uG,uFg,uFx;varying vec2 vUv;void main(){vec2 p=vec2(mix(uB.x,uB.y,vUv.x),1.0-mix(uB.w,uB.z,vUv.y));float c=texture2D(tB,p).r,g=texture2D(tB,p,2.6).r*0.5+texture2D(tB,p,4.6).r*0.5,ed=smoothstep(0.0,0.06,vUv.x)*smoothstep(1.0,0.94,vUv.x)*smoothstep(1.0,0.90,vUv.y);
        /* the channel grows down from the cloud, then everything lights up at once */
        float r=smoothstep(0.0,0.05,vUv.y-(1.0-uG));c=c*c*(1.6-0.6*c);vec3 o=(vec3(0.94,0.96,1.10)*c*42.0+vec3(0.40,0.44,1.0)*g*3.4)*ed*r*uI*uFx;float a=clamp(max(c*3.0,g*1.6)*ed*r*min(uI*3.0,1.0),0.0,1.0);if(a<0.003)discard;gl_FragColor=vec4(o*uFg/max(a,0.02),a);}`})));m.visible=false;m.frustumCulled=false;m.renderOrder=7;scene.add(m);this.bolts.push({m,t:9})}}},
  /* k: which strike; none = lightning inside the cloud only */
  strike(x,z,inside){
    this.x=x;this.z=z;this.age=0;const gy=Math.max(H(x,z),0),top=AU.uBase.value+140,d=Math.hypot(x-camera.position.x,z-camera.position.z);
    /* three to five return strokes run down the same channel within half a second */
    this.st=[[0,1]];let t=0;const n=2+(Math.random()*3|0);for(let i=0;i<n;i++){t+=rand(.045,.13);this.st.push([t,rand(.35,1)])}this.end=t;
    if(!inside&&this.bolts.length){const b=this.bolts[(this.bi=((this.bi||0)+1)%this.bolts.length)],k=d>5200&&Math.random()<.4?5:Math.random()*5|0,q=this.meta[k],h=(top-gy)*rand(1.02,1.12),w=h*q.a,fl=Math.random()<.5?-1:1;b.t=0;b.x=x;b.z=z;b.y=gy;b.h=h;b.w=w;b.f=fl>0?q.f:1-q.f;b.fl=fl;const u=b.m.material.uniforms;fl>0?u.uB.value.set(q.u0,q.u1,q.v0,q.v1):u.uB.value.set(q.u1,q.u0,q.v0,q.v1);b.m.visible=true}
    const near=d<1500,mid=d<4200;AUD.at(inside?'thF':near?(Math.random()<.5?'thA':'thB'):mid?(Math.random()<.5?'thC':'thD'):Math.random()<.5?'thE':'thF',{x,y:gy+500,z},{g:near?1.5:1.35,ref:near?1500:3400,air:2600,lag:1,max:16,rate:rand(.92,1.06)});
    if(!inside&&state==='play'&&!CIN.on&&Math.hypot(x-P.x,z-P.z)<420&&P.y<top){this.gl=1.5;shake=Math.max(shake,1);lockT=0;GP.rumble(1,1,350);feed('Lightning, instruments out',true)}},
  update(dt,raw){
    const S2=TODS[S.tod],on=!!(S2&&S2.storm);if(on!==this.on){this.on=on;this.t=2}if(!this.rain)this.init();
    const cy=camera.position.y,k=on&&cy>0&&cy<AU.uBase.value+500?1:0;this.a+=(k-this.a)*(1-Math.exp(-raw*1.5));const u=this.u;this.rain.visible=this.a>.02&&!KC.on;this.rain.L.forEach(m=>m.visible=this.rain.visible);
    if(this.rain.visible){u.uC.value.copy(camera.position);u.uT.value=(u.uT.value+dt)%1e4;const f=state==='play'&&!CIN.on?1:0;u.uRel.value.copy(PV).multiplyScalar(f);u.uA.value=.60*this.a*(inCk()?.8:1);u.uL.value=.62+this.I*1.2}
    /* above the clouds the sky is clear again */
    if(on){const q=1-sstep(AU.uTop.value-900,AU.uTop.value+250,cy);AU.uStorm.value=q;AU.uFogD.value=lerp(.8,S2.haze,q);sunLight.intensity=this.sun*lerp(1,.22,q)}
    this.wet+=((on&&cy>0&&k?1:0)-this.wet)*(1-Math.exp(-raw*.8));if(this.gl>0)this.gl-=raw;
    if(on&&state!=='pause'&&(this.t-=dt)<=0){this.t=rand(2.6,8.5);const nr=Math.random()<.34&&state==='play',a=nr?P.psi+rand(-.5,.5):rand(0,6.283),r=nr?rand(700,1900):rand(2200,7500);this.strike(camera.position.x+Math.sin(a)*r,camera.position.z-Math.cos(a)*r,!nr&&Math.random()<.38)}
    this.age+=dt;const t=this.age;let I=0;if(this.st)for(const [s,k] of this.st)if(t>=s)I=Math.max(I,k*Math.exp(-(t-s)/(s===this.end?.11:.032)));this.I=I<.004?0:I;
    for(const b of this.bolts){if(!b.m.visible)continue;b.t+=dt;const s=t<b.t+.02?this.I:0,u=b.m.material.uniforms,dx=camera.position.x-b.x,dz=camera.position.z-b.z,dd=Math.hypot(dx,dz);u.uG.value=clamp(b.t/.022,0,1.1);u.uI.value=Math.max(s,b.t<.9?.05*Math.exp(-b.t*6):0);u.uFg.value=Math.exp(-dd/7000);if(b.t>1||!on){b.m.visible=false;continue}
      const yw=Math.atan2(dx,dz),c=Math.cos(yw),q=Math.sin(yw),o=(.5-b.f)*b.w;b.m.rotation.set(0,yw,0);b.m.scale.set(b.w,b.h,1);b.m.position.set(b.x+c*o,b.y+b.h/2,b.z-q*o)}
    AU.uFl.value.set(this.x,this.z,0,this.I);if(!on)AU.uFl.value.w=this.I=0;
    if(on&&state==='play'&&!onGround&&P.y>0){this.g1+=(rand(-1,1)-this.g1)*Math.min(1,dt*3);this.g2+=(rand(-1,1)-this.g2)*Math.min(1,dt*3);AC.p+=this.g1*dt*3.2;AC.w+=this.g2*dt*.55;shake=Math.max(shake,.05+.10*Math.abs(this.g1))}}};

/* ---------- white water: drops that fly like real ones, and foam that spreads, tears open and dissolves ---------- */
const SEA=(()=>{
  const T={value:0},b=new THREE.PlaneGeometry(1,1),mk=(N,K)=>{const g=new THREE.InstancedBufferGeometry(),A={};g.index=b.index;g.setAttribute('position',b.attributes.position);for(const k of K){A[k]=new Float32Array(N*4);g.setAttribute(k,new THREE.InstancedBufferAttribute(A[k],4).setUsage(THREE.DynamicDrawUsage))}g.instanceCount=N;return {g,A,N,K,i:0,lo:1e9,hi:-1}};
  /* four pictures of flying water: two torn clumps, a sheet with threads, fine mist */
  const tex=(()=>{const c=document.createElement('canvas');c.width=c.height=512;const x=c.getContext('2d');let s=77;const r=()=>(s=(s*16807)%2147483647)/2147483647,gs=()=>(r()+r()+r()-1.5)*.62;x.fillStyle='#000';x.fillRect(0,0,512,512);x.globalCompositeOperation='lighter';
    for(let k=0;k<4;k++){const X=(k&1)*256+128,Y=(k>>1)*256+128;x.save();x.beginPath();x.rect(X-126,Y-126,252,252);x.clip();const fog=(px,py,R,a)=>{const g=x.createRadialGradient(px,py,0,px,py,R);g.addColorStop(0,`rgba(255,255,255,${a})`);g.addColorStop(.5,`rgba(255,255,255,${a*.4})`);g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.fillRect(px-R,py-R,R*2,R*2)};
      if(k<3){for(let i=0;i<26;i++)fog(X+gs()*120,Y+gs()*120,14+r()*34,.10+r()*.10);for(let i=0;i<(k===2?80:46);i++){let px=X+gs()*150,py=Y+gs()*150,a=r()*6.28,w=1+r()*3;x.strokeStyle=`rgba(255,255,255,${.25+r()*.5})`;x.lineCap='round';x.beginPath();x.moveTo(px,py);for(let j=0;j<5;j++){a+=(r()-.5)*1.1;px+=Math.cos(a)*(4+r()*9);py+=Math.sin(a)*(4+r()*9);x.lineTo(px,py)}x.lineWidth=w*(k===2?.45:.6);x.stroke()}
        for(let i=0;i<520;i++){const q=gs(),t=gs();x.fillStyle=`rgba(255,255,255,${.3+r()*.7})`;x.beginPath();x.arc(X+q*190,Y+t*190,.5+Math.pow(r(),5)*4.6,0,6.3);x.fill()}}
      else{for(let i=0;i<46;i++)fog(X+gs()*130,Y+gs()*130,18+r()*44,.07+r()*.06);for(let i=0;i<700;i++){x.fillStyle=`rgba(255,255,255,${.12+r()*.3})`;x.beginPath();x.arc(X+gs()*170,Y+gs()*170,.4+r()*.9,0,6.3);x.fill()}}x.restore()}
    const t=new THREE.CanvasTexture(c);t.anisotropy=2;return t})();
  /* white water in the sun: every drop knows which side of the splash it belongs to, so the whole plume gets a bright and a shady side */
  const WHITE=`vec3 whiteL(vec3 p,vec3 n,float thin){float d=dot(n,uSunDir),w=max(d*0.62+0.38,0.0),fs=pow(max(dot(normalize(p-cameraPosition),uSunDir),0.0),5.0);return uSunCol*(0.80*w*w+fs*thin*1.1+0.05)*step(0.0,uSunDir.y)*cloudShadow(p)+skyCol(normalize(vec3(n.x*0.5,1.0,n.z*0.5)),0.0)*(0.62+0.40*n.y)*1.05+vec3(0.5,0.56,0.66)*uFl.w*0.6;}\n`;
  const D=mk(5200,['iP','iV','iS']),F=mk(620,['iF','iG','iH']);D.A.iV.fill(0);
  const dm=new THREE.ShaderMaterial({uniforms:Object.assign({},AU,{uT2:T,tDr:{value:tex}}),vertexShader:`attribute vec4 iP,iV,iS;uniform float uT2;varying vec2 vU;varying float vA,vE,vB,vF;varying vec3 vW,vN;
    void main(){vF=iS.w>1.6?0.20:0.62;vN=normalize(iV.xyz*vec3(1.0,0.45,1.0)+vec3(0.0,2.2,0.0));vB=0.70+0.46*fract(iS.z*17.31);float t=uT2-iP.w,L=iV.w;if(L<=0.0||t<0.0||t>L){gl_Position=vec4(2.0,2.0,2.0,1.0);return;}float k=iS.w,e=exp(-k*t),u=t/L;vec3 p=iP.xyz+iV.xyz*(1.0-e)/k,v=iV.xyz*e;p.y-=9.81*(t/k-(1.0-e)/(k*k));v.y-=9.81*(1.0-e)/k;
      vec3 V=normalize(cameraPosition-p),d=v-V*dot(v,V);float sp=length(d),sd=iS.z,ca=cos(sd*40.0),sa=sin(sd*40.0);vec3 a=normalize(mix(vec3(0.0,1.0,0.0)-V*V.y+1e-4,d/max(sp,1e-3),smoothstep(0.5,3.0,sp))),r=normalize(cross(a,V));float s=iS.x*(0.5+1.4*sqrt(u)),st=1.0+min(sp*0.05,1.5);
      vec2 q=position.xy;vW=p+(a*q.y*st+r*q.x)*s;vec2 h=vec2(ca*q.x-sa*q.y,sa*q.x+ca*q.y)*0.98;h=st>1.35?q*vec2(sd>0.5?1.0:-1.0,1.0):h*0.72;float n=floor(fract(sd*7.13)*3.0)+0.0;if(k>1.6)n=3.0;vU=(h+0.5+vec2(mod(n,2.0),1.0-floor(n/2.0)))*0.5;
      vA=iS.y*smoothstep(0.0,0.05,u)*smoothstep(-0.7,0.3,p.y);vE=u;gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.0);}`,
    fragmentShader:GL_SKY+WHITE+`uniform sampler2D tDr;varying vec2 vU;varying float vA,vE,vB,vF;varying vec3 vW,vN;void main(){float x=texture2D(tDr,vU).r,a=smoothstep(vE*vF,vE*vF+0.42,x)*(1.0-smoothstep(0.6,1.0,vE))*vA;if(a<0.006)discard;gl_FragColor=vec4(applyAtmo(whiteL(vW,normalize(vN),1.0-x*0.6)*vB*(0.72+0.28*smoothstep(0.0,2.5,vW.y)),vW),a);
      #include <tonemapping_fragment>
      #include <encodings_fragment>
    }`});
  const fm=new THREE.ShaderMaterial({uniforms:Object.assign({},AU,{uT2:T}),vertexShader:`attribute vec4 iF,iG,iH;uniform float uT2;varying vec2 vQ;varying float vE,vK,vO,vS,vR;varying vec3 vW;
    void main(){float t=uT2-iG.x,L=iG.y;if(L<=0.0||t<0.0||t>L){gl_Position=vec4(2.0,2.0,2.0,1.0);return;}vE=t/L;vK=iG.z;vO=iH.x;vS=iH.z;float r=mix(iF.z,iF.w,vK>0.5?pow(vE,0.75):1.0-exp(-vE*3.2)),c=cos(iG.w),s=sin(iG.w);vR=r;vQ=position.xy*2.0;vec2 q=vQ*r*vec2(1.0,iH.y);
      vW=vec3(iF.x+c*q.x-s*q.y,0.03,iF.y+s*q.x+c*q.y);gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.0);gl_Position.z-=0.00006*gl_Position.w*min(gl_Position.w*0.02,8.0);}`,
    fragmentShader:GL_SKY+WHITE+`varying vec2 vQ;varying float vE,vK,vO,vS,vR;varying vec3 vW;void main(){float d=length(vQ);if(d>1.0)discard;vec2 p=vW.xz+vS*37.0;float n=n2(p*0.42)*0.45+n2(p*1.25)*0.33+n2(p*3.7)*0.22,lace=1.0-abs(n2(p*0.95+n*1.5)*2.0-1.0),a;
        if(vK>0.5){float w=(0.05+0.10*(1.0-vE))*(1.0+1.2/max(vR,1.0)),x=(d-0.90)/w;a=exp(-x*x)*smoothstep(0.34,0.70,n+0.16*(1.0-vE))*(1.0-vE)*(1.0-vE);}
        else{float body=(1.0-smoothstep(0.35,1.0,d+(n-0.5)*0.7)),th=mix(0.10,0.96,pow(vE,0.6));a=body*smoothstep(th,th+0.24,n*0.55+lace*0.40+0.14*n2(p*6.3))*(1.0-smoothstep(0.55,1.0,vE))*smoothstep(0.16+0.36*vE,0.52+0.30*vE,n2(p*2.7+5.0)*0.6+n2(p*8.3)*0.4);}
        a*=vO;if(a<0.01)discard;gl_FragColor=vec4(applyAtmo(whiteL(vW,vec3(0.0,1.0,0.0),0.0)*0.90,vW),min(a,0.95));
        #include <tonemapping_fragment>
        #include <encodings_fragment>
      }`,side:THREE.DoubleSide});
  dm.userData.soft=fm.userData.soft=1;flash(dm);flash(fm);const M=[new THREE.Mesh(F.g,fm),new THREE.Mesh(D.g,dm)];M.forEach((m,i)=>{m.frustumCulled=false;m.renderOrder=3+i*2;m.layers.set(1);m.visible=false;scene.add(m)});
  const put=(q,v)=>{const i=q.i=(q.i+1)%q.N;let j=0;for(const k of q.K){const a=q.A[k];for(let c=0;c<4;c++)a[i*4+c]=v[j++]}q.lo=Math.min(q.lo,i);q.hi=Math.max(q.hi,i)};let last=-99;
  return {T,drop(x,y,z,vx,vy,vz,size,op,life,k){last=Math.max(last,T.value+life);put(D,[x,y,z,T.value,vx,vy,vz,life,size,op,Math.random(),k||.35])},
    foam(x,z,r0,r1,life,op,ring,asp,rot){last=Math.max(last,T.value+life);put(F,[x,z,r0,r1,T.value,life,ring?1:0,rot==null?rand(0,6.28):rot,op,asp||1,Math.random(),0])},
    /* something heavy hits the water: a ring of torn sheets, then the hole closes and throws a column up */
    hit(x,z,s,dx,dz){dx=dx||0;dz=dz||0;const n=clamp(60*s,24,260)|0;for(let i=0;i<n;i++){const a=rand(0,6.283),c=Math.cos(a),q=Math.sin(a),r=rand(1.5,6.5)*Math.sqrt(s),u=rand(3,10.5)*Math.sqrt(s);this.drop(x+c*s*1.1,rand(0,.5),z+q*s*1.1,c*r+dx*rand(.05,.28),u,q*r+dz*rand(.05,.28),rand(.7,2.2)*Math.sqrt(s),rand(.5,.95),rand(1.1,2.4)*Math.pow(s,.25),rand(.25,.7))}
      this.jet(x,z,s,.22*Math.sqrt(s));for(let i=0;i<8*Math.sqrt(s);i++)this.drop(x+rand(-2,2)*s,rand(.5,2),z+rand(-2,2)*s,rand(-3,3)+dx*.1,rand(2,6)*Math.sqrt(s),rand(-3,3)+dz*.1,rand(3,6)*Math.sqrt(s),.42,rand(2,3.6),2.4);
      this.foam(x,z,s*1.2,s*5.5,9+s*2,.95);this.foam(x+dx*.12,z+dz*.12,s,s*4,8+s*2,.8);this.foam(x,z,s,s*22,5+s*.6,.75,1);this.foam(x,z,s*.5,s*13,4.5+s*.6,.6,1)},
    J:[],jet(x,z,s,t){this.J.push([t,x,z,s])},
    update(dt){T.value+=dt;for(let i=this.J.length-1;i>=0;i--){const j=this.J[i];if((j[0]-=dt)<=0){this.J.splice(i,1);const s=Math.sqrt(j[3]);for(let k=0;k<40*s;k++){const a=rand(0,6.283),r=rand(0,1.6)*s;this.drop(j[1]+rand(-.6,.6)*s,rand(0,1.5),j[2]+rand(-.6,.6)*s,Math.cos(a)*r,rand(4,10.5)*s,Math.sin(a)*r,rand(.6,1.5)*s,rand(.4,.8),rand(1.5,2.6),.3)}}}
      /* the card resets the count once it has taken the new drops; until then the range only grows */for(const q of [D,F])if(q.hi>=0){for(const k of q.K){const a=q.g.attributes[k],r=a.updateRange;let l=q.lo*4,h=(q.hi+1)*4;if(r.count>0){l=Math.min(l,r.offset);h=Math.max(h,r.offset+r.count)}r.offset=l;r.count=h-l;a.needsUpdate=true}q.lo=1e9;q.hi=-1}M.forEach(m=>m.visible=T.value<last+.1)}}})();

/* ---------- life on and above the lakes: humpback whales, boats, gulls and balloons ---------- */
const LIFE=(()=>{const A=window.SCA.life;if(!A)return {update(){},reset(){},on:false,W:[],movers:[]};
  /* open, deep water, found by a survey of the whole map: half width in steps of 125 m, x, z */
  const LK=[[13,1375,1625],[12,1000,-7750],[10,4625,-32000],[10,6000,-27125],[10,5750,-9625],[10,-12750,750],[9,-8500,-33375],[9,-8375,-32125],[9,10125,-7625],[9,-11375,875],[9,9750,1750],[8,1125,-40625],[8,5375,-31000],[8,5625,9000],[7,-8625,-35000],[7,5625,-26000],[7,5625,-21875],[7,-10250,875],[7,-125,1500],[7,-8625,11875],[6,5750,-30000],[6,6000,-28250],[6,6875,-9375],[6,4625,-9125],[6,-375,-8875],[6,2250,-8125],[6,-8625,-7125],[6,2625,1000],[6,8750,1250],[6,10750,2125],[6,875,2875],[6,5125,9875],[5,12625,-27375],[5,-3625,-26125],[5,9250,-8125],[5,10750,-6875],[5,-8500,12750]];
  const deep=(x,z,r,h)=>{for(const [a,b] of [[0,0],[r,0],[-r,0],[0,r],[0,-r]])if(Hq(x+a,z+b,3)>(h||-6))return false;return true},near=()=>{let b=null,d=1e9;for(const l of LK){const q=Math.hypot(l[1]-P.x,l[2]-P.z)-l[0]*125;if(q<d){d=q;b=l}}return [b,d]};
  const tx={},geo={},TX=n=>tx[n]||(tx[n]=natTx(A[n].col,true)),GEO=(n,k)=>geo[n+k]||(geo[n+k]=(()=>{const g=natGeo(A[n],[k]);g.clearGroups();return g})()),std=(n,o)=>new THREE.MeshStandardMaterial(Object.assign({map:TX(n),roughness:.6,metalness:0,side:THREE.DoubleSide,envMapIntensity:.95},o));
  /* the whale: its back and tail bend while it swims */
  const wt=natTx(A.whale.nrm,false),WHL=[0,1,2].map(i=>{const u={uBd:{value:new THREE.Vector3()}},m=patch(std('whale',{normalMap:wt,normalScale:new THREE.Vector2(1.3,1.3),roughness:.30,color:new THREE.Color(1.55,1.62,1.72),side:THREE.FrontSide}),false),pc=m.onBeforeCompile;
    m.customProgramCacheKey=()=>'sc-whale';m.onBeforeCompile=sh=>{pc(sh);Object.assign(sh.uniforms,u);const B=`float bk=position.z>0.0?uBd.x:uBd.y,ba=bk*position.z,bs=sin(ba),bc=cos(ba);`;
      sh.vertexShader='uniform vec3 uBd;\n'+sh.vertexShader.replace('#include <beginnormal_vertex>',B+'vec3 objectNormal=vec3(normal.x,normal.y*bc+normal.z*bs,normal.z*bc-normal.y*bs);').replace('#include <begin_vertex>',`vec2 ce=abs(bk)<1e-4?vec2(position.z,0.0):vec2(bs/bk,(1.0-bc)/bk);vec3 transformed=vec3(position.x,ce.y+position.y*bc,ce.x-position.y*bs);transformed.x+=uBd.z*position.z*position.z*0.01*step(0.0,position.z);`)};
    const g=new THREE.Group(),b=new THREE.Mesh(GEO('whale','body'),m);b.frustumCulled=false;b.castShadow=true;g.rotation.order='YXZ';g.add(b);g.visible=false;scene.add(g);const s=1-.13*i;g.scale.setScalar(s);return {g,u:u.uBd.value,m,s,st:'',t:0,x:0,z:0,psi:0,ac:0}});
  const _a=new THREE.Vector3(),_b=new THREE.Vector3(),mist=(x,y,z,vx,vy,vz,s0,s1,l,a)=>SEA.drop(x,y,z,vx,vy,vz,s1*.55,a,l,2.2);
  function breach(w,x,z,psi){Object.assign(w,{st:'breach',t:0,x,z,psi,rd:Math.random()<.5?-1:1,done:0,ac:0,v:rand(13.6,15.2)});w.g.visible=true;SEA.foam(x,z,2,7,7,.8);}
  function surface(w,x,z,psi){Object.assign(w,{st:'roll',t:0,x,z,psi,done:0,ac:0});w.g.visible=true}
  const drip=(w,n,sp)=>{for(let i=0;i<n;i++){_a.set(rand(-1.4,1.4),rand(-1.3,1.2),rand(-7,8)).multiplyScalar(w.s).applyQuaternion(w.g.quaternion).add(w.g.position);if(_a.y>.2)SEA.drop(_a.x,_a.y,_a.z,(w.vx||0)*.8+rand(-1,1)*sp,(w.vy||0)*.8+rand(-.5,1)*sp,(w.vz||0)*.8+rand(-1,1)*sp,rand(.16,.46),rand(.5,.9),rand(.7,1.5),.3)}};
  function impact(w){const p=w.g.position,dx=Math.sin(w.psi),dz=-Math.cos(w.psi),k=w.s;
    for(let i=0;i<620;i++){const s=rand(-6.5,7.5)*k,sd=Math.random()<.5?-1:1,o=rand(4.5,15)*k,u=rand(3.5,14.5)*k*(1-Math.abs(s)*.05);SEA.drop(p.x+dx*s-dz*sd*1.2,rand(0,.8),p.z+dz*s+dx*sd*1.2,-dz*sd*o+dx*rand(-1,4),u,dx*sd*o+dz*rand(-1,4),(Math.random()<.25?rand(2,3.6):rand(.7,2))*k,rand(.45,.85),rand(1.5,2.9),rand(.25,.6))}
    for(let i=0;i<34;i++){const s=rand(-6,7)*k,sd=rand(-1,1);mist(p.x+dx*s-dz*sd*4,rand(.5,2.5),p.z+dz*s+dx*sd*4,-dz*sd*rand(3,8),rand(2,7),dx*sd*rand(3,8),rand(2,3.5),rand(7,12),rand(1.6,3.2),rand(.22,.42))}
    for(const s of [-5,0,5])SEA.foam(p.x+dx*s,p.z+dz*s,5*k,17*k,rand(15,20),.95);SEA.foam(p.x,p.z,5,46,9,.9,1);SEA.foam(p.x,p.z,3,30,7,.7,1);SEA.jet(p.x-dx*2,p.z-dz*2,3.2*k,.34);SEA.jet(p.x+dx*3,p.z+dz*3,2.2*k,.46);
    AUD.at('splB',p,{g:1.5,ref:190,lag:1,rate:.62});AUD.at('splA',p,{g:1.5,ref:190,lag:1,rate:.55});AUD.at('crash',p,{g:.9,cut:420,ref:210,lag:1,rate:.8})}
  function updWhale(w,dt){if(!w.st)return;const g=w.g,o=g.position,dx=Math.sin(w.psi),dz=-Math.cos(w.psi),t=w.t+=dt;let y,pt,rl=0,ox=o.x,oy=o.y,oz=o.z;
    if(w.st==='breach'){const G=7.6,q=t/2.86;if(!w.done){y=-8.8*w.s+w.v*t-G*t*t/2;const a=Math.min(q,1);pt=1.38-1.24*Math.pow(a,2.1);rl=w.rd*2.5*Math.pow(a,1.6);w.d=t*4.6;w.u.set(.030*Math.cos(t*3.4)-.012,.035*a,0);if(q>.6&&y<1.1*w.s){w.done=1;w.y0=y;w.t1=t;w.pt=pt;w.rl=rl;impact(w)}}
      else{const s=t-w.t1;y=w.y0-9.5*(1-Math.exp(-s*.55))-s*.5;pt=w.pt-.35*Math.min(1,s);rl=w.rl+w.rd*.3*s;w.d+=dt*2.2*Math.exp(-s);w.u.set(-.02*Math.exp(-s),.02,0);if(s>3){w.st='';g.visible=false;return}}
      o.set(w.x+dx*w.d,y,w.z+dz*w.d);g.rotation.set(pt,-w.psi,rl);if(dt>0){w.vx=(o.x-ox)/dt;w.vy=(o.y-oy)/dt;w.vz=(o.z-oz)/dt}
      /* the sea is torn up around the body while it shoots out, and runs off it in the air */
      if(!w.done&&dt>0){w.ac+=dt*(t<1.5?620:0);const sp=Math.max(Math.sin(pt),.25),al=clamp(-y/sp,-7,7);for(;w.ac>=1;w.ac--){const a=rand(0,6.283),c=Math.cos(a),s=Math.sin(a),r=1.9*w.s;SEA.drop(o.x+dx*al*Math.cos(pt)+c*r,rand(-.2,.5),o.z+dz*al*Math.cos(pt)+s*r,c*rand(1,4.6)+dx*2,rand(2,8.5),s*rand(1,4.6)+dz*2,rand(.5,1.7),rand(.4,.85),rand(.8,1.7),.45)}
        if(!w.sn&&y>-5){w.sn=1;SEA.foam(o.x,o.z,3,11,12,.95);SEA.foam(o.x,o.z,2,24,6,.7,1);AUD.at('splA',o,{g:1,ref:150,lag:1,rate:.7});AUD.at('blow',o,{g:.9,ref:120,lag:1,rate:.75})}drip(w,Math.min(9,Math.round(dt*420)),1.2)}
      if(w.done)w.sn=0}
    else{/* rolling at the surface: the blow, the long back, then the tail goes up and it dives */const D=10.5,q=t/D;if(q>=1){w.st='';g.visible=false;return}const up=sstep(0,.18,q)*(1-sstep(.60,.80,q)),fl=sstep(.58,.74,q)*(1-sstep(.86,1,q));y=(-5.2+3.75*up+.15*Math.sin(t*1.6))*1;pt=.10*Math.cos(q*3.1)-.72*sstep(.55,.78,q);y+=fl*.9-sstep(.86,1,q)*7;w.d=t*2.7;w.u.set(.030*Math.sin(t*1.5)*(1-fl)+.075*fl,.01,0);o.set(w.x+dx*w.d,y*w.s,w.z+dz*w.d);g.rotation.set(pt,-w.psi,0);if(dt>0){w.vx=dx*2.7;w.vy=(o.y-oy)/dt;w.vz=dz*2.7}
      if(q>.17&&w.done<1){w.done=1;_a.set(0,1.75,-4.6).multiplyScalar(w.s).applyQuaternion(g.quaternion).add(o);const y0=Math.max(_a.y,.3);for(let i=0;i<90;i++)SEA.drop(_a.x,y0,_a.z,rand(-1,1),rand(6,15),rand(-1,1),rand(.5,1.7),rand(.35,.7),rand(1.4,3),rand(1.7,2.6));for(let i=0;i<12;i++)mist(_a.x,y0+rand(0,1.5),_a.z,rand(-.6,.6),rand(4,9),rand(-.6,.6),rand(.5,1),rand(2.4,4.2),rand(1.8,3.4),rand(.16,.32));AUD.at('blow',o,{g:1.2,ref:130,lag:1})}
      if(dt>0&&up>.4&&(w.ac-=dt)<=0){w.ac=.38;SEA.foam(o.x-dx*3,o.z-dz*3,1.6,4.5,6,.55)}if(fl>.4)drip(w,3,.3);if(fl>.9&&w.done<2){w.done=2;_a.set(0,0,7.5).applyQuaternion(g.quaternion).add(o);SEA.foam(_a.x,_a.z,1.5,8,11,.8)}}}
  /* boats: they follow circles on open water */
  const lamp=()=>{const s=sprite(new THREE.Color(1.6,1.45,1.1),3.2);s.visible=false;return s},BT=[];for(let i=0;i<8;i++){const n=i%5<3?'sailboat':'fisher',m=patch(std(n,{roughness:n==='fisher'?.55:.42,envMapIntensity:1.05}),false),g=new THREE.Group(),b=new THREE.Group(),N0=new THREE.Mesh(GEO(n,'body'),m),F0=new THREE.Mesh(GEO(n,'far'),m),l=lamp();[N0,F0].forEach(q=>{q.castShadow=true;q.position.y=n==='fisher'?1.13:-.12;b.add(q)});l.position.set(0,n==='fisher'?5.2:15.6,0);b.add(l);g.add(b);g.visible=false;g.rotation.order='YXZ';scene.add(g);BT.push({n,g,b,N0,F0,l,k:-1,hx:0,hv:0,ac:0})}
  const SP=[];LK.forEach((l,i)=>{if(l[0]<5)return;const n=l[0]>8?3:l[0]>5?2:1;for(let j=0;j<n;j++){const f=(i*7+j*3)%5,R=l[0]*125*(.24+.17*j);SP.push({x:l[1],z:l[2],R,a:i*2.1+j*2.4,n:f<3?'sailboat':'fisher',v:f<3?3.4:4.4,d:(i+j)&1?1:-1,ok:-1})}});
  let bk=0;function updBoats(dt,far){const T=AU.uTime.value;if((bk-=dt)<=0){bk=1.1;const c=camera.position;for(const s of SP)s.D=Math.hypot(s.x-c.x,s.z-c.z);for(const n of ['sailboat','fisher']){const L=SP.filter(s=>s.n===n&&s.D<5200&&(s.ok<0?(s.ok=[0,1,2,3,4,5,6,7].every(i=>Hq(s.x+Math.cos(i*.785)*s.R,s.z+Math.sin(i*.785)*s.R,3)<-3)?1:0):s.ok)).sort((a,b)=>a.D-b.D),B=BT.filter(b=>b.n===n);
      const w=L.slice(0,WX.on&&n==='sailboat'?0:B.length);for(const b of B)if(b.s&&!w.includes(b.s)){b.s=null;b.g.visible=false}for(const s of w)if(!B.some(b=>b.s===s)){const b=B.find(b=>!b.s);if(b){b.s=s;b.g.visible=true}}}}
    for(const b of BT){const s=b.s;if(!s)continue;const a=s.a+s.d*T*s.v/s.R,x=s.x+Math.cos(a)*s.R,z=s.z+Math.sin(a)*s.R,vx=-Math.sin(a)*s.d,vz=Math.cos(a)*s.d,g=b.g,d=g.position.distanceTo(camera.position),r=WX.on?4.2:1;g.position.set(x,(.10*Math.sin(T*1.15+s.a)+.05*Math.sin(T*2.3))*r,z);
      /* a jet that comes by low pushes the sails over */
      const pd=Math.hypot(P.x-x,P.y-8,P.z-z);if(pd<130&&P.v>70&&dt>0&&state==='play')b.hv+=dt*(1-pd/130)*P.v*.028*Math.sign((P.x-x)*-vz+(P.z-z)*vx||1);b.hv+=(-b.hx*3.4-b.hv*.9)*dt;b.hx=clamp(b.hx+b.hv*dt,-1.1,1.1);
      g.rotation.set((.018*Math.sin(T*1.3+s.a*3)+.01*Math.sin(T*2.1))*r,Math.atan2(-vx,-vz),0);b.b.rotation.z=(b.n==='sailboat'?.17:0)+.02*Math.sin(T*.9+s.a)*r+b.hx;const nr=d<420;b.N0.visible=nr;b.F0.visible=!nr;b.l.visible=AU.uNight.value>.5||WX.on;if(d<1500&&dt>0&&(b.ac-=dt)<=0){b.ac=.42;const L=b.n==='sailboat'?4.6:4;SEA.foam(x-vx*L,z-vz*L,.7,b.n==='sailboat'?2.6:4.2,b.n==='sailboat'?7:10,.62);if(b.n==='fisher')for(const q of [-1,1])SEA.foam(x+vx*3.4-vz*q*1.2,z+vz*3.4+vx*q*1.2,.5,2.4,3.6,.55)}}}
  /* gulls: eight poses of a real wing beat, blended on the graphics chip */
  const GB=A.gulls,GL=(()=>{const raw=atob(GB.bin),B=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)B[i]=raw.charCodeAt(i);const n=GB.n,f=GB.f,p=new Int16Array(B.buffer.slice(0,n*f*6)),u=new Uint16Array(B.buffer.slice(n*f*6,n*f*6+n*4)),ix=new Uint16Array(B.buffer.slice(n*f*6+n*4,n*f*6+n*4+GB.i*2)),d=new Float32Array(n*f*4);for(let i=0;i<n*f;i++)for(let c=0;c<3;c++)d[i*4+c]=p[i*3+c]*GB.q/32767;
    const t=new THREE.DataTexture(d,n,f,THREE.RGBAFormat,THREE.FloatType);t.minFilter=t.magFilter=THREE.NearestFilter;t.needsUpdate=true;const N=48,g=new THREE.InstancedBufferGeometry(),id=new Float32Array(n);for(let i=0;i<n;i++)id[i]=(i+.5)/n;g.setIndex(new THREE.BufferAttribute(ix,1));g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(n*3),3));g.setAttribute('vid',new THREE.BufferAttribute(id,1));g.setAttribute('uv',new THREE.BufferAttribute(u,2,true));const a=new Float32Array(N*4),b=new Float32Array(N*4);g.setAttribute('iP',new THREE.InstancedBufferAttribute(a,4).setUsage(THREE.DynamicDrawUsage));g.setAttribute('iR',new THREE.InstancedBufferAttribute(b,4).setUsage(THREE.DynamicDrawUsage));g.instanceCount=N;
    const m=new THREE.ShaderMaterial({uniforms:Object.assign({},AU,{tPs:{value:t},tG:{value:TX('gulls')}}),side:THREE.DoubleSide,vertexShader:`attribute vec4 iP,iR;attribute float vid;uniform sampler2D tPs;varying vec2 vUv;varying vec3 vW;void main(){vUv=uv;float f=fract(iP.w)*${f}.0,a=floor(f),k=f-a;vec3 p0=texture2D(tPs,vec2(vid,(a+0.5)/${f}.0)).xyz,p1=texture2D(tPs,vec2(vid,(mod(a+1.0,${f}.0)+0.5)/${f}.0)).xyz,p=mix(p0,p1,k)*iR.w;
      float cb=cos(iR.y),sb=sin(iR.y),cp=cos(iR.z),sp=sin(iR.z),ch=cos(iR.x),sh=sin(iR.x);p=vec3(p.x*cb-p.y*sb,p.x*sb+p.y*cb,p.z);p=vec3(p.x,p.y*cp-p.z*sp,p.y*sp+p.z*cp);p=vec3(p.x*ch+p.z*sh,p.y,-p.x*sh+p.z*ch);vW=p+iP.xyz;gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.0);}`,
      fragmentShader:GL_SKY+`uniform sampler2D tG;varying vec2 vUv;varying vec3 vW;void main(){vec3 n=normalize(cross(dFdx(vW),dFdy(vW))),V=normalize(cameraPosition-vW);if(dot(n,V)<0.0)n=-n;vec3 t=pow(texture2D(tG,vUv).rgb,vec3(2.2));float l=dot(n,uSunDir);vec3 c=t*(uSunCol*(max(l,0.0)*0.85+max(-l,0.0)*0.22)*step(0.0,uSunDir.y)*cloudShadow(vW)+mix(uGnd,skyCol(vec3(0.0,1.0,0.0),0.0),0.55+0.45*n.y)*0.95);gl_FragColor=vec4(applyAtmo(c,vW),0.4);
        #include <tonemapping_fragment>
        #include <encodings_fragment>
      }`});const o=new THREE.Mesh(g,m);o.frustumCulled=false;o.visible=false;scene.add(o);return {o,g,a,b,N,B:Array.from({length:N},(_,i)=>({x:0,y:0,z:0,vx:0,vy:0,vz:0,ph:Math.random(),r:rand(7,38),w:rand(.22,.5)*(Math.random()<.5?-1:1),h:rand(5,26),a:rand(0,6.28),pn:0,off:0,s:rand(.9,1.15)}))}})();
  /* three flocks: two behind fishing boats, one over the nearest open water */
  const FL=[0,1,2].map(i=>({x:0,y:0,z:0,on:false,snd:rand(4,10)}));let fk=0;
  function updGulls(dt){const c=camera.position;if((fk-=dt)<=0){fk=1.3;const fb=BT.filter(b=>b.s&&b.n==='fisher').sort((a,b)=>a.g.position.distanceToSquared(c)-b.g.position.distanceToSquared(c)),n=near();FL.forEach((f,i)=>{const day=AU.uNight.value<.5&&!WX.on;if(i<2){f.b=day?fb[i]:null;f.on=!!f.b}else{f.on=day&&n[1]<2600;if(f.on&&f.k!==n[0]){f.k=n[0];const a=Math.random()*6.28;f.x=n[0][1]+Math.cos(a)*n[0][0]*70;f.z=n[0][2]+Math.sin(a)*n[0][0]*70}}})}
    let any=false;const K=GL.N/3;FL.forEach((f,i)=>{if(f.b){f.x=f.b.g.position.x;f.z=f.b.g.position.z}const d=Math.hypot(f.x-c.x,c.y,f.z-c.z),v=f.on&&d<2200;any=any||v;let ev=0;for(let j=0;j<K;j++){const q=i*K+j,b=GL.B[q];if(!v){GL.a[q*4+1]=-500;b.new=1;continue}
        b.a+=b.w*dt;const tx=f.x+Math.cos(b.a)*b.r,tz=f.z+Math.sin(b.a)*b.r,ty=b.h+Math.sin(b.a*2.3+b.ph*9)*3;if(b.new){b.new=0;b.x=tx;b.y=ty;b.z=tz}
        const px=b.x-P.x,py=b.y-P.y,pz=b.z-P.z,pd=Math.hypot(px,py,pz);if(pd<230&&P.v>55&&state==='play'&&!onGround){const k=(1-pd/230)*dt*70/pd;b.vx+=px*k;b.vz+=pz*k;b.vy+=(Math.abs(py)+22)*k*.55;b.pn=Math.min(1,b.pn+dt*3);ev=1;
          if(pd<5&&!b.hit&&!CIN.on&&!KC.on&&!pDying){b.hit=1;b.y=-900;for(let e=0;e<16;e++)SEA.drop(P.x+rand(-1,1),P.y+rand(-1,1),P.z+rand(-1,1),PV.x*.5+rand(-6,6),PV.y*.5+rand(-4,6),PV.z*.5+rand(-6,6),rand(.3,.8),.8,rand(.6,1.4),2.6);AUD.play('thud1',{g:.9,rate:.8});feed('Bird strike',true);hitPlayer(4,PP,'bird')}}
        else b.pn=Math.max(0,b.pn-dt*.16);if(b.hit&&b.pn<=0&&d>900){b.hit=0;b.new=1}
        const k=dt*(1.1-.95*b.pn),dr=Math.exp(-dt*(.9-.5*b.pn));b.vx=(b.vx+(tx-b.x)*k)*dr;b.vy=(b.vy+(ty-b.y)*k)*dr;b.vz=(b.vz+(tz-b.z)*k)*dr;const sp=Math.hypot(b.vx,b.vz)||1,m=lerp(13,21,b.pn);if(sp>m){b.vx*=m/sp;b.vz*=m/sp}b.vy=clamp(b.vy,-7,9);if(!b.hit){b.x+=b.vx*dt;b.y=Math.max(1.2,b.y+b.vy*dt);b.z+=b.vz*dt}
        const hd=Math.atan2(-b.vx,-b.vz);let dh=hd-(b.hd==null?hd:b.hd);dh=Math.atan2(Math.sin(dh),Math.cos(dh));b.hd=hd;b.bk=lerp(b.bk||0,clamp(dt>0?dh/dt*.55:0,-1,1),Math.min(1,dt*4));/* they flap when they climb and glide when they can */const w=clamp(.35+b.vy*.35+b.pn*1.5+.5*Math.sin(b.a*3+b.ph*20),.02,2.6);b.ph+=dt*w*2.1;const gl=w<.12?.06:0;
        GL.a[q*4]=b.x;GL.a[q*4+1]=b.y;GL.a[q*4+2]=b.z;GL.a[q*4+3]=b.ph%1000;GL.b[q*4]=hd;GL.b[q*4+1]=b.bk;GL.b[q*4+2]=clamp(b.vy*.05,-.35,.5)+gl;GL.b[q*4+3]=b.s}
      if(v&&dt>0){f.snd-=dt*(ev?6:1);if(f.snd<=0&&d<900){f.snd=rand(8,17);AUD.at('gulls',{x:f.x,y:14,z:f.z},{g:.9,ref:90,max:4})}}});
    GL.o.visible=any;if(any){GL.g.attributes.iP.needsUpdate=true;GL.g.attributes.iR.needsUpdate=true}}
  /* balloons: up on calm mornings and evenings; at night they stand on the meadow and glow */
  const FLM2=()=>{const s=sprite(new THREE.Color(3.4,1.7,.55),5.2);s.scale.set(2.2,6.4,1);return s},BL=[];for(let i=0;i<6;i++){const n='balloon'+(i%3+1),m=patch(std(n,{roughness:.62,emissiveMap:TX(n),emissive:new THREE.Color(1,.62,.34),emissiveIntensity:0}),false),pc=m.onBeforeCompile,g=new THREE.Group(),N0=new THREE.Mesh(GEO(n,'body'),m),F0=new THREE.Mesh(GEO(n,'far'),m),f=FLM2();m.customProgramCacheKey=()=>'sc-balloon';m.onBeforeCompile=sh=>{pc(sh);sh.vertexShader='varying float vLy;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvLy=position.y;');sh.fragmentShader='varying float vLy;\n'+sh.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance*=vLy<4.6?0.12:0.30+1.9*exp(-(vLy-4.6)*0.115);')};N0.castShadow=F0.castShadow=true;f.position.y=4.9;g.add(N0,F0,f);g.visible=false;scene.add(g);BL.push({g,N0,F0,f,m,t:rand(0,9),on:0,sx:0,sz:0,vx:0,vz:0,ph:rand(0,6),cell:null,gl:0})}
  const gy=new Map(),high=(x,z)=>{const k=x+','+z;let v=gy.get(k);if(v===undefined){v=Math.max(0,H(x,z));for(let i=0;i<8;i++)v=Math.max(v,H(x+Math.cos(i*.785)*160,z+Math.sin(i*.785)*160));gy.set(k,v)}return v};let ck2=0,MEAD=null;
  /* the open grass on the quiet side of the runway */
  function meadow(){const a=AIRPORTS[0],u=420,v=-a.s*205;return {x:a.x+a.dx*u+a.px*v,z:a.z+a.dz*u+a.pz*v,s:0}}
  function updBalloons(dt){const nt=AU.uNight.value>.5,ok=!WX.on&&S.q!=='fast'&&(state==='menu'||RUN.kind==='free'||RUN.kind==='race'),T=AU.uTime.value,c=camera.position;if((ck2-=dt)<=0){ck2=1.7;const want=[];if(ok){if(nt){MEAD=MEAD||meadow();if(MEAD)for(let i=0;i<3;i++)want.push({id:'n'+i,x:MEAD.x+Math.cos(i*2.09+.4)*30,z:MEAD.z+Math.sin(i*2.09+.4)*30,n:1})}
        else{const z0=Math.round(c.z/5200);for(let k=z0-2;k<=z0+1;k++)for(let j=0;j<2;j++){const r=Math.sin(k*91.7+j*47.3)*43758.5,f=r-Math.floor(r),q=f*7.3%1;if(q<.25)continue;const z=Math.round(k*5200+f*2600+j*900),x=Math.round(route(z)+(f<.5?-1:1)*(1150+q*1500)+j*340);want.push({id:k+'/'+j,x,z,al:230+q*330+j*70})}}}
      want.forEach(w=>w.D=Math.hypot(w.x-c.x,w.z-c.z));want.sort((a,b)=>a.D-b.D);const W=want.filter(w=>w.D<9000).slice(0,BL.length);for(const b of BL)if(b.w&&!W.some(w=>w.id===b.w.id)){b.w=null;b.g.visible=false}for(const w of W)if(!BL.some(b=>b.w&&b.w.id===w.id)){const b=BL.find(b=>!b.w);if(b){b.w=w;b.g.visible=true;b.y0=w.n?H(w.x,w.z):high(w.x,w.z)+w.al;b.g.rotation.y=rand(0,6.28)}}}
    for(const b of BL){const w=b.w;if(!w)continue;const g=b.g;if((b.t-=dt)<=0){b.on=b.on?0:1;b.t=b.on?rand(1.2,3.6):rand(w.n?1.5:5,w.n?6:15);if(b.on&&g.position.distanceTo(c)<900)AUD.at('blow',g.position,{g:.5,ref:60,rate:.6,lag:1})}b.gl+=((b.on?1:0)-b.gl)*Math.min(1,dt*9);const fk=b.gl*(.82+.18*Math.sin(T*47+b.ph)+.1*Math.sin(T*83));
      const x=w.n?w.x:w.x+Math.sin(T*.011+b.ph)*130,z=w.n?w.z:w.z+Math.cos(T*.009+b.ph)*110,y=w.n?b.y0:b.y0+Math.sin(T*.05+b.ph)*16,pd=Math.hypot(P.x-x,P.y-y-16,P.z-z);
      if(pd<190&&P.v>60&&state==='play'&&dt>0){const k=dt*(1-pd/190)*P.v*.010;b.vx+=k*(z-P.z)/pd;b.vz-=k*(x-P.x)/pd;if(pd<15&&!onGround&&!CIN.on&&!KC.on){SYS.why='You flew into a balloon';hitPlayer(200,PP,'ram')}}b.vx+=(-b.sx*1.1-b.vx*.35)*dt;b.vz+=(-b.sz*1.1-b.vz*.35)*dt;b.sx+=b.vx*dt;b.sz+=b.vz*dt;
      g.position.set(x,y,z);g.rotation.x=b.sx+.012*Math.sin(T*.6+b.ph);g.rotation.z=b.sz+.012*Math.cos(T*.5+b.ph);const d=g.position.distanceTo(c);b.N0.visible=d<700;b.F0.visible=d>=700;b.f.visible=fk>.03&&d<2600;b.f.material.opacity=Math.min(1,fk);b.m.emissiveIntensity=fk*(nt?1.05:.30)+(nt?.05:0)}}
  /* a jet that races just above the lake tears a white trail out of it */
  let wa=0,fa=0;function wash(dt){if(state!=='play'||dt<=0||P.y>26||P.y<0||P.v<80||onGround||CIN.on)return;if(Hq(P.x,P.z,3)>-1.5)return;const k=(1-P.y/26)*clamp(P.v/220,.4,1.4);wa+=dt*850*k*k;const s=PV.length()||1,dx=PV.x/s,dz=PV.z/s;for(;wa>=1;wa--){const b=rand(2,7)+Math.random()*P.v*dt,o=rand(-1,1),sd=Math.sign(o),fi=Math.random()<.45;SEA.drop(P.x-dx*b-dz*o*3,rand(0,.4),P.z-dz*b+dx*o*3,-dz*(o*2.5+sd*3.4)*k+dx*P.v*rand(.06,.2),(fi?rand(5,15):rand(3,11))*k,dx*(o*2.5+sd*3.4)*k+dz*P.v*rand(.06,.2),fi?rand(2,4.4):rand(.6,1.9),(fi?rand(.14,.32):rand(.35,.75))*Math.min(1,k*1.2),fi?rand(1.8,3.4):rand(1,2.2),fi?2.1:rand(.4,1))}
    if((fa-=P.v*dt)<=0){fa=9;SEA.foam(P.x-dx*10,P.z-dz*10,2.2,5.5+4*k,rand(5,8),.8*Math.min(1,k*1.3),0,1.7,Math.atan2(dz,dx)+1.57)}}
  let tw=3,LKN=null,lt=0,sg=1;
  return {on:true,W:WHL,BT,BL,FL,GL,LK,deep,breach,surface,meadow,movers:WHL,reset(){tw=rand(2,5);for(const w of WHL){w.st='';w.g.visible=false}for(const b of GL.B)b.hit=0},
    update(dt){SEA.update(dt);if(state==='menu'&&!this.force){}updBoats(dt);updGulls(dt);updBalloons(dt);wash(dt);for(const w of WHL)updWhale(w,dt);
      if((lt-=dt)<=0){lt=.7;LKN=near()}
      if(camera.position.y<-1&&state==='play'&&LKN&&LKN[1]<1500&&(sg-=dt)<=0){sg=rand(9,16);AUD.play('song',{g:.85,rate:rand(.88,1.05)})}
      if(state==='play'&&!CIN.on&&!KC.on&&!FILM.on&&!EJ.on&&LKN&&LKN[1]<2600&&P.y<1700&&(tw-=dt)<=0){/* one of them comes up where the pilot is about to look */const w=WHL.find(w=>!w.st);tw=.25;if(w){const v=Math.hypot(PV.x,PV.z);for(let i=0;i<5;i++){const lead=v>60?v*rand(2.6,4.6):rand(120,420),h=v>60?Math.atan2(PV.x,-PV.z):rand(0,6.28),sd=rand(55,60+lead*.36)*(Math.random()<.5?-1:1),x=P.x+Math.sin(h)*lead+Math.cos(h)*sd,z=P.z-Math.cos(h)*lead+Math.sin(h)*sd;if(!deep(x,z,34,-7))continue;const a=h+rand(-1.9,1.9);if(Math.random()<.68){breach(w,x,z,a);const w2=WHL.find(q=>!q.st);if(w2&&Math.random()<.22){breach(w2,x+rand(-26,26),z+rand(20,34),a+rand(-.5,.5));w2.t=-rand(.4,1.1)}}else surface(w,x,z,a);tw=rand(6,14);break}}}}}})();

/* ---------- game state ---------- */
const P={x:route(0),y:120,z:0,psi:0,gam:0,phi:0,v:125};
let state='menu',gatesN=0,topSpd=0,startZ=0,overT=0,popT=0,orbit=0,lastBeep=0,warnTxt='',hudT=0,crashP=new THREE.Vector3();
const keys={};let sx=0,sy=0,drag=null,tBoost=false,tFire=false;

/* ---------- input devices: keyboard, mouse, controller, touch ---------- */
let DEV=TOUCH?'touch':'kb';
/* mouse flying: the mouse moves an aim point and the jet's computer flies towards it */
const MA={d:new THREE.Vector3(0,0,-1),dx:0,dy:0,lock:false,kb:0,use:false,cmd:{pc:0,nc:1},wheel:0};
const _sh=new THREE.Vector3(),_sr=new THREE.Vector3(),_se=new THREE.Vector3(),_su=new THREE.Vector3(),_sl=new THREE.Vector3();
/* roll and pull needed to bring the jet onto direction D: work out the acceleration that bends the path there, add gravity, and point the lift that way */
function steer(D,nose,gmax){
  const v=Math.max(AC.v,70),g=9.81;_sh.set(...AC.V).multiplyScalar(1/Math.max(AC.v,1));_sr.copy(_sh).lerp(_se.set(...AC.F),nose).normalize();const c=clamp(_sr.dot(D),-1,1),off=Math.acos(c);
  _se.copy(D).addScaledVector(_sr,-c);_se.addScaledVector(_sh,-_se.dot(_sh));const l=_se.length();if(l>1e-4)_se.divideScalar(l);else _se.set(0,off>1?1:0,0);
  const rate=Math.min(off*2.1,gmax*g/v);_su.set(0,1,0).addScaledVector(_sh,-_sh.y);const ul=_su.length();_sl.copy(_se).multiplyScalar(rate*v/g).add(_su);
  let push=null;if(off<.62&&ul>.2){_su.divideScalar(ul);const u=_sl.dot(_su);if(u<.22){push=u;_sl.addScaledVector(_su,.22-u)}}
  const G=Math.min(_sl.length(),gmax);_sl.normalize();_su.set(...AC.U);_su.addScaledVector(_sh,-_su.dot(_sh)).normalize();_se.crossVectors(_sh,_su);const er=Math.atan2(_sl.dot(_se),_sl.dot(_su));
  MA.cmd.pc=er*3.6*clamp(G*1.4,0,1);MA.cmd.nc=clamp(G*Math.max(Math.cos(er),-.1),-1.5,gmax);if(push!==null&&Math.abs(er)<.6)MA.cmd.nc=clamp(push,-1.4,gmax);return off}
const GP={x:0,y:0,rx:0,ry:0,acc:0,brk:0,yaw:0,gun:false,look:false,b:[],on:false,blocked:false,
  /* the connected controllers; [] when the browser has none, or blocks them (a page shown inside another page,
     such as a preview frame, may not be allowed to read controllers and then throws a SecurityError) */
  pads(){if(this.blocked||!navigator.getGamepads)return [];try{return [...navigator.getGamepads()]}catch(e){this.blocked=true;return []}},
  rumble(s,w,ms){if(DEV!=='pad')return;const p=this.pads().find(q=>q);const a=p&&p.vibrationActuator;if(a&&a.playEffect)a.playEffect('dual-rumble',{duration:ms,strongMagnitude:Math.min(1,s),weakMagnitude:Math.min(1,w)}).catch(()=>{})},
  poll(){
    const p=this.pads().find(q=>q&&q.connected);if(!p){if(this.on){this.on=false;this.x=this.y=this.rx=this.ry=this.acc=this.brk=this.yaw=0;this.gun=this.look=this.ej=false}return}
    const dz=v=>Math.abs(v)<.14?0:Math.sign(v)*Math.pow((Math.abs(v)-.14)/.86,1.35),B=i=>!!(p.buttons[i]&&p.buttons[i].value>.4),A=i=>p.buttons[i]?p.buttons[i].value:0,hit=i=>B(i)&&!this.b[i];
    this.on=true;this.x=dz(p.axes[0]||0);this.y=dz(p.axes[1]||0);this.rx=dz(p.axes[2]||0);this.ry=dz(p.axes[3]||0);this.acc=A(7);this.brk=A(6);this.yaw=(B(5)?1:0)-(B(4)?1:0);this.gun=B(0);this.look=B(3);this.ej=B(10)&&B(11);
    if(Math.abs(this.x)+Math.abs(this.y)>.3||p.buttons.some((q,i)=>B(i)))setDev('pad');
    if(state==='photo'){if(hit(0))PHOTO.shot=true;if(hit(1)||hit(9))PHOTO.off()}else if(state==='play'){if(CIN.on&&(hit(0)||hit(9)))CIN.skip();else{if(hit(1))launchMissile();tMis=B(1);if(hit(10))switchWeapon();if(hit(2))launchFlares();if(hit(14)||hit(15)||hit(11))nextTarget();if(hit(12))setView(view==='cockpit'?'chase':'cockpit');if(hit(13))setGear(!gearDown);if(hit(8)){if(SYS.fire)SYS.use();else SQ.cycle()}if(EJ.on&&hit(0))EJ.skip=true;if(hit(9))pause(true)}}
    else{const up=hit(12)||this.y<-.5&&!this.ny,dn=hit(13)||this.y>.5&&!this.ny,lf=hit(14)||this.x<-.5&&!this.ny,rt=hit(15)||this.x>.5&&!this.ny;this.ny=Math.abs(this.y)>.4||Math.abs(this.x)>.4;if(up)UI.move(-1);if(dn)UI.move(1);if(lf)UI.side(-1);if(rt)UI.side(1);if(hit(0))UI.ok();if(hit(1)||state==='pause'&&hit(9))UI.back()}
    this.b=p.buttons.map((q,i)=>B(i))}};
function setDev(d){if(DEV!==d){DEV=d;document.body.dataset.dev=d}}
const KEY={kb:{fast:'Shift',slow:'Q',gun:'Space',mis:'E',flr:'F',wpn:'R',look:'V',next:'Tab',gear:'G',view:'C',up:'W',dn:'S',ext:'H',ej:'J',o1:'1',o2:'2',o3:'3',o4:'4',lf:'A',rt:'D'},mouse:{fast:'Shift',slow:'Q',gun:'Left click',mis:'Right click',flr:'F',wpn:'R',look:'V',next:'Tab',gear:'G',view:'C',up:'Mouse',dn:'Mouse',ext:'H',ej:'J',o1:'1',o2:'2',o3:'3',o4:'4',lf:'Mouse',rt:'Mouse'},pad:{fast:'RT',slow:'LT',gun:'A',mis:'B',flr:'X',wpn:'L3',look:'Y',next:'D-pad',gear:'D-pad down',view:'D-pad up',up:'Left stick',dn:'Left stick',ext:'Back',ej:'L3 + R3',o1:'Back',lf:'Left stick',rt:'Left stick'},touch:{fast:'Speed',slow:'Brake',gun:'Gun',mis:'Missile',flr:'Flares',wpn:'Weapon',look:'',next:'',gear:'Gear',view:'',up:'Drag',dn:'Drag',ext:'Fire',ej:'Eject',o1:'Squad',lf:'Drag',rt:'Drag'}};
const K=k=>(KEY[DEV==='kb'&&MA.lock?'mouse':DEV]||KEY.kb)[k];

/* ---------- radio, messages, hints ---------- */
const FEED=[];function feed(t,bad,pts){FEED.unshift({t,bad:!!bad,pts:pts||0,a:0});if(FEED.length>4)FEED.pop()}
function pop(t,bad){feed(t,bad)}
const CALLS={kill:[['Wren',['Nice one, One.']],['Moose',['Lovely shot.']],['Rook',['Good hit.','He\u2019s going down.','That one\u2019s done.','Nice shooting.','Got him. Keep moving.']],['Stella',['Target is off my screen.','Confirmed, one down.','I see the smoke from here.']]],gnd:[['Stella',['Good hit on the ground.','Vehicle destroyed.']],['Rook',['Direct hit.','That one won\u2019t drive again.']]],
  missile:[['Wren',['Missile inbound! Break!']],['Moose',['Flares, One! Flares!']],['Rook',['Missile! Break, break!','He\u2019s fired at you. Flares!']],['Stella',['Missile launch. It\u2019s on you.']]],sam:[['Stella',['Launch from the ground. Get low.']],['Rook',['SAM coming up! Drop behind the hill!']]],hurt:[['Rook',['You\u2019re trailing smoke. Careful.']],['Stella',['You\u2019ve taken damage. Stay sharp.']],['Wren',['You\u2019re hit, One. Talk to me.']]],
  /* your own emergencies */
  fire:[['Rook',['One, you\u2019re burning! Put it out!']],['Wren',['One, your tail is on fire!']],['Moose',['You\u2019re on fire, One! Get it out!']],['Stella',['Ibex One, I read an engine fire. Use the extinguisher.']]],
  fireout:[['Rook',['Fire\u2019s out. Easy on her now.']],['Stella',['The fire is out. Fly her gently.']]],
  eject:[['Rook',['Get out of there, One! Eject!']],['Wren',['Eject, One! Eject!']],['Moose',['Bail out, One! Bail out!']],['Stella',['Ibex One, eject. Eject now!']]],
  chute:[['Rook',['One\u2019s out! Good chute, good chute!']],['Wren',['I see your parachute, One. Hang on.']],['Stella',['Parachute in sight. Rescue is on the way.']]],
  /* the squadron: answers to orders 1 to 4, kills, hits */
  atk:[['Rook',['On it.','Rolling in on your target.']],['Wren',['He\u2019s mine.','Going in.']],['Moose',['With pleasure.','Stand back, One.']]],
  cov:[['Rook',['I\u2019ve got your tail.']],['Wren',['Right behind you, One.']],['Moose',['Nobody\u2019s touching you, One.']]],
  form:[['Rook',['Coming back to you.']],['Wren',['Forming up.']],['Moose',['Grand. Sliding back in.']]],
  free:[['Rook',['Weapons free, copy.']],['Wren',['Finally.']],['Moose',['About time!']]],
  wk:[['Rook',['Got one.','That one was mine.']],['Wren',['Splash one.','One less.']],['Moose',['Down he goes!','Ha! Got him.']]],
  whit:[['Rook',['I\u2019m losing fuel. Heading home, One. Sorry.']],['Wren',['Engine\u2019s gone. I have to break off.']],['Moose',['She\u2019s shaking apart. I\u2019m going home.']]],
  wout:[['Stella',['Rook is out. I see a good chute.']],['Stella',['Wren is out. I see a good chute.']],['Stella',['Moose is out. I see a good chute.']]],
  /* the aircraft itself */
  jet:[['Jet',['Fuel leak.','Flight controls.','Hydraulics.','Left engine out.','Right engine out.','Engine fire. Left.','Engine fire. Right.','Eject. Eject.','Pull up. Pull up.']]]};
let barkT=0;function radio(k,e){if(k==='fox'||S.mode==='race'||S.mode==='free')return;if(k==='kill'&&e&&!e.D.air)k='gnd';const now=performance.now();if(MS.q.length||MS.line||now<barkT)return;const L=CALLS[k],o=L.filter(q=>q[0]==='Stella'||allies.some(a=>a.name===q[0]&&a.state==='alive'&&!a.home));if(!o.length)return;const w=k==='wk'?o.find(q=>q[0]===e.name)||o[0]:o[(Math.random()*o.length)|0];barkT=now+(k==='kill'||k==='gnd'?9000:14000);MS.say(w[0],w[1][(Math.random()*w[1].length)|0])}

/* ---------- cut scenes ----------
   A scene is a list of shots (js/scenes.js). Each shot puts its actors in place, lets them fly, and has one camera. The player's jet is an actor too;
   the real fight waits, unseen, until the scene is over. */
const FILM=(()=>{
  const V=(x,y,z)=>new THREE.Vector3(x,y,z),E=new THREE.Euler(0,0,0,'YXZ'),QX=new THREE.Quaternion(),X1=V(1,0,0),ez=k=>k*k*(3-2*k),mix=(a,b,k)=>a+(b-a)*k;
  const F={on:false,L:null,i:-1,t:0,s:0,sh:null,o:null,cast:{},pit:false,blk:0,fin:0,wait:0,fd:30,ap:0,tc:null,hid:[],rig:null,look:V(0,0,0),fresh:true,seen:{},total:0,T:0,cap:null,title:null,dark:0};
  const me={me:true,type:'me',g:jet.g,p:V(0,0,0),f:V(0,0,-1),vel:V(0,0,0),up:V(0,1,0),D:{air:1}};
  const G=(x,z)=>Math.max(H(x,z),0);
  /* actors */
  function make(type){const D=UDEF[type]||{air:type==='msl'?1:0},g=type==='msl'?(()=>{const o=new THREE.Mesh(misGeo,misMat),s=sprite(new THREE.Color(1,.7,.35),4);s.position.z=2;o.add(s);return o})():UDEF[type]?unitMesh(type):PPL.person(type);scene.add(g);
    return {type,D,g,p:V(0,0,0),f:V(0,0,-1),vel:V(0,0,0),up:V(0,1,0),lift:type==='pbomber'?3.3:type==='pjet'?2.5:type==='fuel'?.1:0}}
  const get=n=>n==='me'?me:F.cast[n];
  /* o: x z and y or agl, psi heading, gam climb, phi bank (all where the actor is when the shot begins), v speed; then what it does: tr turn rate, gt climb to reach, pt bank to reach, rr roll rate, a acceleration,
     n load (vapour), ab afterburner, con contrail, burn, smoke; pass:[x,y,z,t] = be at this point t seconds into the shot */
  function put(a,o,pre){Object.assign(a,{gam:0,phi:0,psi:0,v:0,tr:undefined,gt:undefined,pt:undefined,rr:0,a:0,n:1,ab:0,aoa:2.2,con:0,burn:0,smoke:0,gear:0,road:null,pk:2,gk:1.3,tw:null,ct:null,mt:null,fd:undefined,flown:false,to:null,m:0,mr:0,ground:false,hide:false,dish:0,nz:0},o);
    if(o.pass){const [x,y,z,t]=o.pass,c=Math.cos(a.gam),T=t+(pre||0);a.p.set(x-Math.sin(a.psi)*c*a.v*T,y-Math.sin(a.gam)*a.v*T,z+Math.cos(a.psi)*c*a.v*T)}else{const gy=G(o.x,o.z);a.p.set(o.x,o.y!==undefined?o.y:gy+(o.agl||0),o.z)}
    a.dir=a.psi;if(a.ground)a.p.y=H(a.p.x,a.p.z)+GEAR.H;a.g.visible=!a.hide;pose(a,0)}
  function pose(a,dt){const sp=Math.sin(a.psi),cp=Math.cos(a.psi),c=Math.cos(a.gam);
    if(!a.D.air&&!a.me){if(UDEF[a.type]){if(a.road)a.p.x=roadX(a.p.z)+(a.road.o||0);placeGround(a);if(a.g.userData.near){const n=a.p.distanceToSquared(camera.position)<4e4||a.near;a.g.userData.near.visible=n;a.g.userData.far.visible=!n}if(a.g.userData.dish)a.g.userData.dish.rotation.y+=dt*a.dish}else{a.p.y=a.y!==undefined?a.y:H(a.p.x,a.p.z);a.g.position.copy(a.p);a.g.rotation.set(0,-a.psi,0);const k=a.g.children[0];if(k&&k.morphTargetInfluences)a.g.children.forEach(q=>{if(q.morphTargetInfluences)q.morphTargetInfluences[0]=a.m})}return}
    a.f.set(sp*c,Math.sin(a.gam),-cp*c);a.vel.copy(a.f).multiplyScalar(a.v);
    E.set(a.type==='chuter'?Math.sin(F.s*1.3)*.10:a.gam,-a.psi,a.type==='chuter'?Math.cos(F.s*1.1)*.10:-a.phi);a.g.quaternion.setFromEuler(E);if(a.type!=='msl'&&a.type!=='chuter')a.g.quaternion.multiply(QX.setFromAxisAngle(X1,(a.ground?0:a.aoa+(a.n-1)*.9)*D2R));a.g.position.copy(a.p);a.up.set(0,1,0).applyQuaternion(a.g.quaternion);a.g.updateMatrixWorld()}
  function fly(a,dt){if(a.g.userData.spin){a.g.userData.spin(dt);a.g.userData.near.visible=true;a.g.userData.far.visible=false}
    if(a.D.air||a.me){if(a.to){const T=get(a.to)||a.to,d=_t.copy(T.p||T).sub(a.p),l=d.length();d.divideScalar(l||1);a.f.lerp(d,1-Math.exp(-dt*(a.hk||2.6))).normalize();a.psi=Math.atan2(a.f.x,-a.f.z);a.gam=Math.asin(clamp(a.f.y,-1,1));if(l<a.v*dt*1.6+(a.hitR||9)&&!a.done){a.done=true;a.g.visible=false;if(a.boom!==0)fireball(a.p,a.boom||1,a.vel.clone().multiplyScalar(.2));if(a.hit)a.hit(F)}}
      else{if(a.rr)a.phi+=a.rr*dt;else if(a.pt!==undefined)a.phi+=(a.pt-a.phi)*(1-Math.exp(-dt*a.pk));if(!a.ground)a.psi+=(a.tr!==undefined?a.tr:9.81*Math.tan(clamp(a.phi,-1.32,1.32))/Math.max(a.v,60)*.9)*dt;if(a.gt!==undefined)a.gam+=(a.gt-a.gam)*(1-Math.exp(-dt*a.gk))}
      a.v=Math.max(0,a.v+a.a*dt);if(a.done)a.v=0;const c=Math.cos(a.gam);a.p.x+=Math.sin(a.psi)*c*a.v*dt;a.p.y+=Math.sin(a.gam)*a.v*dt;a.p.z-=Math.cos(a.psi)*c*a.v*dt;if(a.ground)a.p.y=H(a.p.x,a.p.z)+GEAR.H}
    else{if(a.v){a.psi+=(a.tr||0)*dt;a.p.x+=Math.sin(a.psi)*a.v*dt;a.p.z-=Math.cos(a.psi)*a.v*dt;if(a.road)a.dir=Math.atan2(roadX(a.p.z-4*Math.cos(a.psi))-roadX(a.p.z),4)*(Math.cos(a.psi)>0?1:-1)+(Math.cos(a.psi)>0?0:Math.PI);else a.dir=a.psi}if(a.mr)a.m=clamp(a.m+a.mr*dt,0,1)}
    pose(a,dt);if(!a.g.visible||a.hide)return;
    /* trails */
    const w=a.type==='tu22'?[-9,9]:a.type==='su57'||a.type==='ace'?[-5.4,5.4]:[-6.2,6.2];
    if((a.D.air&&a.type!=='msl'&&!a.D.heli)||a.me){if(a.n>3){if(!a.tw)a.tw=w.map(x=>[x,RIB.make({w0:.14,w1:1.1,tg:.6,life:1.7,a:.6,sh:1,rise:-.2,turb:.6,step:7})]);for(const [x,t] of a.tw){_t.set(x,0,3.4).applyMatrix4(a.g.matrixWorld);RIB.emit(t,_t.x,_t.y,_t.z,clamp((a.n-3)/2.4,.15,1))}}
      if(a.con){if(!a.ct)a.ct=RIB.make({w0:.5,w1:4.6,tg:2.2,life:7,a:.34,sh:1,rise:0,turb:.5,step:16});_t.set(0,0,8).applyMatrix4(a.g.matrixWorld);RIB.emit(a.ct,_t.x,_t.y,_t.z,a.con)}
      if(a.burn)burnEmit(a.g,a.vel,a.burn*110,dt,true);if(a.smoke){_t.set(0,0,7).applyMatrix4(a.g.matrixWorld);smokeOn(a.g,_t,a.smoke,false)}
      if(a.p.y<14&&a.v>90&&H(a.p.x,a.p.z)<0&&dt>0){spCol.copy(sunLight.color).multiplyScalar(.55).addScalar(.45).multiplyScalar(AU.uDayK.value);if(!F.sp||F.sp.length!==2)F.sp=[-1,1];for(const sd of F.sp){const q=rand(6,30);emit(sprayP,false,a.p.x-a.f.x*q-a.f.z*sd*rand(2,5),.2,a.p.z-a.f.z*q+a.f.x*sd*rand(2,5),-a.f.z*sd*rand(3,9)-a.f.x*14,rand(4,12)*(1-a.p.y/16),a.f.x*sd*rand(3,9)-a.f.z*14,rand(.7,1.9),rand(.5,1.0),.26)}}}
    if(a.type==='msl'&&!a.done){if(!a.mt)a.mt=RIB.make({w0:.7,w1:6,tg:1.8,life:6,a:.92,sh:.95,heat:1,rise:.5,turb:1.2,step:9});RIB.emit(a.mt,a.p.x,a.p.y,a.p.z,1)}
    if(a.dust&&a.v>3&&Math.random()<dt*14)pEmit(SMOKE,a.p.x+rand(-1,1),a.p.y+.5,a.p.z+rand(-1,1),rand(-1,1),rand(.5,2),rand(-1,1),1.2,rand(4,8),rand(1.4,2.6),0,.40,.5);
    /* a jet going past the camera */
    if((a.D.air||a.me)&&a.type!=='msl'&&!a.D.heli&&dt>0){const d=a.p.distanceTo(camera.position);if(!F.fresh&&a.fd!==undefined&&d>a.fd&&a.fd<260&&!a.flown&&a.v>60){a.flown=true;AUD.at(a.type==='tu22'?'fly2':Math.random()<.5?'fly1':'fly3',a.p,{g:.95,ref:300,lag:0,rate:rand(.94,1.06)})}a.fd=d;if(d<150&&a.v>90)F.sk=Math.max(F.sk,(1-d/150)*.9)}}
  /* start one shot */
  function setup(){const sh=F.sh=F.L[F.i],pre=sh.pre||0;F.t=0;F.s=0;F.fresh=true;F.sk=0;RIB.clear();F.pit=!!sh.pit;F.ap=0;F.title=sh.title||F.title&&F.title.k&&F.title||null;F.cap=sh.cap||null;F.capT=0;if(sh.title)F.titT=0;
    const C=sh.cast||{};for(const n in F.cast)if(!C[n]&&!sh.stay){scene.remove(F.cast[n].g);delete F.cast[n]}
    for(const n in C){if(n==='me')continue;const [ty,o]=C[n];if(!F.cast[n]||F.cast[n].type!==ty){if(F.cast[n])scene.remove(F.cast[n].g);F.cast[n]=make(ty)}put(F.cast[n],o,pre)}
    F.meOn=!!C.me;if(C.me)put(me,C.me,pre);jet.g.visible=F.meOn;me.fd=undefined;PPL.ck.visible=F.pit&&sh.pilot!==false;PPL.hd.forEach(h=>h.rotation.set(0,0,0));
    TSC.want=TSC.k=sh.slow||1;AUD.slow(sh.slow?Math.max(.45,sh.slow):1);if(sh.mus)AUD.music(sh.mus);if(sh.start)sh.start(F);for(const q of sh.on||[])q.done=false;for(const q of sh.say||[])q.done=false;
    if(pre)for(let k=0;k<pre*30;k++){for(const n in F.cast)fly(F.cast[n],1/30);if(F.meOn)fly(me,1/30);RIB.update(1/30);if(FX.ok)fbUpdate(SMK,1/30)}F.tc=sh.pre2?V(sh.pre2[0],0,sh.pre2[1]):null}
  function camNow(){const sh=F.sh,c=sh.cam(F,clamp(F.t/sh.d,0,1),F.t,F.s);return c}
  /* a cut: when the next place has to be loaded first, the screen is black for a moment */
  /* where a shot takes place, before it is set up */
  function place(sh){if(sh.pre2)return sh.pre2;const C=sh.cast||{},L=[C.me,...Object.keys(C).filter(k=>k!=='me').map(k=>C[k][1])];for(const o of L)if(o){if(o.pass)return [o.pass[0],o.pass[2]];if(o.x!==undefined&&o.z!==undefined)return [o.road?roadX(o.z):o.x,o.z]}return null}
  function next(){F.i++;if(F.i>=F.L.length){end();return}
    TLC.want([...F.L.slice(F.i+1).map(place).filter(Boolean),...(F.save?[[F.save.x,F.save.z]]:[])]);
    setup();const c=camNow();camera.position.copy(F.pit?_t.copy(c.p).applyMatrix4(jet.g.matrixWorld):c.p);const tx=Math.round(camera.position.x/TS),tz=Math.round(camera.position.z/TS),far=Math.max(Math.abs(tx-tileC[0]),Math.abs(tz-tileC[1]))>1||chunks.some(q=>q.ph>=0&&Math.abs(q.ti-tx)<2&&Math.abs(q.tj-tz)<2);if(far&&!F.sh.sky){F.wait=3;F.dark=1}}
  F.play=(L,o)=>{if(F.on)end();o=o||{};F.o=o;F.L=L;F.i=-1;F.T=0;F.total=L.reduce((a,s)=>a+s.d,0);F.on=CIN.on=true;CIN.k='film';CIN.t=0;CIN.dur=1e9;KC.on=false;F.fin=0;F.title=null;F.dark=o.cold?1:0;
    F.save={x:P.x,y:P.y,z:P.z,psi:P.psi,gam:P.gam,phi:P.phi,v:P.v,g:gearT,gd:gearDown,on:onGround,hull};scene.traverse(q=>q.material&&[].concat(q.material).forEach(keepA));ck.traverse(q=>q.material&&[].concat(q.material).forEach(keepA));
    F.hid=[];for(const l of [enemies,allies])for(const e of l){F.hid.push([e.g,e.g.visible]);e.g.visible=false}for(const m of missiles)scene.remove(m.o);missiles.length=bullets.length=FLRS.length=SALV.length=0;lockT=0;lockOK=false;MSLD=1e9;tFire=tBoost=tBrake=tMis=false;Object.keys(keys).forEach(k=>keys[k]=false);shake=0;next()};
  function end(skip){if(!F.on)return;const o=F.o,s=F.save;if(skip===true)MS.cut();for(const n in F.cast){scene.remove(F.cast[n].g)}F.cast={};F.on=CIN.on=false;F.pit=false;F.tc=null;PPL.ck.visible=false;PPL.hd.forEach(h=>h.rotation.set(0,0,0));RIB.clear();TSC.want=TSC.k=1;AUD.slow(1);AU.uFz.value=0;F.title=F.cap=null;
    for(const [g,v] of F.hid)g.visible=v;F.hid=[];jet.g.visible=true;jet.g.updateMatrixWorld();
    if(o.keep&&F.meOn&&!me.ground){P.psi=me.psi;P.gam=clamp(me.gam,-.1,.25);P.phi=0;P.x=me.p.x;P.z=me.p.z;P.y=Math.max(me.p.y,G(me.p.x,me.p.z)+160);P.v=clamp(me.v,150,240);setGearNow(false);onGround=false}
    else{Object.assign(P,{x:s.x,y:s.y,z:s.z,psi:s.psi,gam:s.gam,phi:s.on?0:s.phi*.3,v:s.v});gearT=s.g;gearDown=s.gd;onGround=s.on;thrT=s.on?0:thrT}
    FLT.set(AC,P.psi,P.gam,P.phi,P.v);AC.eng=onGround?.2:.85;AC.ab=0;boostVis=0;CT.hold=P.v;dirV.set(Math.sin(P.psi)*Math.cos(P.gam),Math.sin(P.gam),-Math.cos(P.psi)*Math.cos(P.gam));PP.set(P.x,P.y,P.z);jet.g.position.copy(PP);if(onGround)jet.g.rotation.set(0,-P.psi,0);else jet.g.quaternion.set(...AC.q);jet.g.updateMatrixWorld();noseD.set(0,0,-1).applyQuaternion(jet.g.quaternion);MA.d.copy(noseD);CM.fresh=true;gLoad=1;vapour=0;shake=0;camera.near=1;
    camera.up.set(0,1,0);camera.position.copy(PP).addScaledVector(dirV,-34);camera.position.y+=6;if(Math.max(Math.abs(Math.round(PP.x/TS)-tileC[0]),Math.abs(Math.round(PP.z/TS)-tileC[1]))>1)snapTerrain(true);if(ckNight.n)ckScr.intensity=.030;if(!o.soft)F.blk=.5;if(o.then)o.then()}
  F.end=end;
  /* actors, once per frame, in place of the flight model */
  F.drive=dt=>{if(F.wait)dt=0;F.s+=dt;for(const n in F.cast)fly(F.cast[n],dt);
    if(F.meOn){fly(me,dt);boostVis=me.ab;AC.eng=clamp(.35+me.v/420+me.ab*.4,0,1);if(me.thr!==undefined)AC.eng=me.thr;P.x=me.p.x;P.y=me.p.y;P.z=me.p.z;P.psi=me.psi;P.gam=me.gam;P.phi=me.phi;P.the=me.gam+me.aoa*D2R;P.v=me.v;gearT=me.gear;gearDown=me.gear>.5;onGround=me.ground;gLoad=me.n;dirV.copy(me.f);noseD.set(0,0,-1).applyQuaternion(jet.g.quaternion);AC.al=me.aoa;AC.nz=me.n;AC.q=jet.g.quaternion.toArray()
      const kx=clamp((me.rr||((me.pt===undefined?me.phi:me.pt)-me.phi)*2)*.5,-1,1);STK.x+=(kx-STK.x)*(1-Math.exp(-dt*6));STK.y+=(clamp((me.n-1)/6,-.4,1)-STK.y)*(1-Math.exp(-dt*6));if(me.ground)wheelRot+=me.v*dt}
    else{boostVis=0;gLoad=1}};
  F.cam=(dt,raw)=>{const sh=F.sh,cp=camera.position;CIN.t+=raw;if(!F.wait)TLC.step(1.8);
    if(F.wait){if(--F.wait===1)snapTerrain(true);if(F.wait===0){F.t=0;F.dark=1}camera.up.set(0,1,0);return true}
    F.t+=raw;F.T+=raw;F.dark=Math.max(0,F.dark-raw*(sh.fade||3.2));for(const q of sh.on||[])if(!q.done&&F.t>=q[0]){q.done=true;q[1](F)}for(const q of sh.say||[])if(!q.done&&F.t>=q[0]){q.done=true;MS.say(q[1],q[2],Object.assign({d:1+q[2].length*.044,film:1},q[3]))}
    if(F.t>=sh.d){next();if(!F.on)return false;if(F.wait)return true;return F.cam(0,0)}
    const s2=F.sh,u=clamp(F.t/s2.d,0,1);if(s2.act)s2.act(F,u,F.t);const c=camNow(),w=F.T;let fov=c.f||46;camera.near=s2.near||1;
    /* the operator follows a little late, and nobody holds a camera perfectly still */
    if(F.fresh||!s2.lag)F.look.copy(c.l||F.look);else F.look.lerp(c.l,1-Math.exp(-raw*s2.lag));
    if(F.fresh&&!F.pit)clearView(c.p,F.look);
    if(!F.pit&&!s2.free){const g=G(c.p.x,c.p.z)+(s2.low||.7);if(c.p.y<g)c.p.y=g}
    const C=F.pit?ckCam:camera;C.position.copy(c.p);if(c.q)C.quaternion.copy(c.q);else{C.up.copy(c.up||_cu.set(0,1,0));C.lookAt(F.look);C.up.set(0,1,0)}
    const hh=(s2.hh===undefined?.22:s2.hh)*D2R*fov/40;if(!RM){C.rotateX(hh*(Math.sin(w*1.9)*.5+Math.sin(w*4.3+1)*.3+Math.sin(w*9.1)*.12));C.rotateY(hh*(Math.sin(w*1.4+2)*.6+Math.sin(w*3.7)*.3+Math.sin(w*8.3+1)*.12));F.sk=Math.max(0,F.sk-raw*2.2);const k=(F.sk+(s2.vib||0))*fov*.00026;C.rotateX(k*(Math.sin(w*71)*.6+Math.sin(w*113+1)*.4));C.rotateY(k*(Math.sin(w*63+2)*.6+Math.sin(w*97)*.4))}
    if(c.r)C.rotateZ(c.r);camera.fov=fov;camera.updateProjectionMatrix();
    if(F.pit){C.updateMatrix();camera.position.copy(ckCam.position).applyMatrix4(jet.g.matrixWorld);camera.quaternion.copy(jet.g.quaternion).multiply(ckCam.quaternion);const ey=ckCam.position.distanceTo(EYE)<.2;if(ey)hudPl.position.set(ckCam.position.x,ckCam.position.y,ckCam.position.z-.68);else hudPl.position.set(0,.89,-4.60);ckUpd(dt);if(ckNight.n){ckScr.intensity=ey?.03:.20;ckAmb.intensity=ey?.006:.035}}
    /* focus */
    const fo=s2.focus===undefined?null:typeof s2.focus==='function'?s2.focus(F,u,F.t):s2.focus,fd=typeof fo==='number'?fo:fo?(get(fo)||{p:F.look}).p.distanceTo(camera.position):cp.distanceTo(F.pit?_t.copy(F.look).applyMatrix4(jet.g.matrixWorld):F.look);F.fd=F.fresh?fd:F.fd+(fd-F.fd)*(1-Math.exp(-raw*(s2.pull||5)));F.ap=(s2.ap||0)*.5;AU.uFz.value=F.ap>0?1:0;
    F.foc=s2.lit?get(s2.lit).p:F.meOn&&!s2.litL?me.p:F.look;F.fresh=false;return true};
  F.fadeOut=()=>{if(!F.on)return 0;const s=F.sh;return s.out?clamp(1-(s.d-F.t)/s.out,0,1):0};
  /* camera rigs. Offsets are [right, up, back] in the actor's own axes for ride, [ahead, right, up] on the level for lev */
  const lv=(a,o)=>V(a.p.x+Math.sin(a.psi)*o[0]+Math.cos(a.psi)*o[1],a.p.y+o[2],a.p.z-Math.cos(a.psi)*o[0]+Math.sin(a.psi)*o[1]),l3=(a,b,k)=>b?[mix(a[0],b[0],k),mix(a[1],b[1],k),mix(a[2],b[2],k)]:a,fv=(f,k)=>Array.isArray(f)?mix(f[0],f[1],k):f||46,es=(e,u)=>e==='lin'?u:e==='out'?1-(1-u)*(1-u):ez(u);
  F.k={
    ride:(n,p,l,o={})=>(f,u)=>{const a=get(n),k=es(o.e,u),q=l3(p,o.p2,k),m=l3(l,o.l2,k);return {p:V(...q).applyMatrix4(a.g.matrixWorld),l:V(...m).applyMatrix4(a.g.matrixWorld),up:o.level?undefined:V(0,1,0).applyQuaternion(a.g.quaternion),f:fv(o.f,k),r:o.r?fv(o.r,k):0}},
    lev:(n,p,l,o={})=>(f,u)=>{const a=get(n),k=es(o.e,u);return {p:lv(a,l3(p,o.p2,k)),l:lv(get(o.on||n),l3(l,o.l2,k)),f:fv(o.f,k),r:o.r?fv(o.r,k):0}},
    /* tripod: a fixed point in the world, following an actor */
    trip:(p,n,o={})=>(f,u,t)=>{const k=es(o.e,u),q=o.p2?l3(p,o.p2,k):p,a=n?get(n):null;return {p:V(...q),l:a?lv(a,o.l||[0,0,0]):V(...l3(o.l,o.l2,k)),f:fv(o.f,k),r:o.r?fv(o.r,k):0}},
    /* inside the cockpit: metres in the jet's own axes */
    pit:(p,l,o={})=>(f,u)=>{const k=es(o.e,u);return {p:V(...l3(p,o.p2,k)),l:V(...l3(l,o.l2,k)),f:fv(o.f,k),r:o.r?fv(o.r,k):0}},
    /* the last shot of an opening: ends exactly where the camera flies during the game */
    hand:(p,l,o={})=>(f,u)=>{const a=me,k=ez(clamp((u-(o.t||.25))/(1-(o.t||.25)),0,1)),u0=clamp(u/(o.t||.25),0,1),q=l3(p,o.p2,u0),R=o.sw===undefined?1:o.sw,h=o.g?[-36,0,6]:[-34.6,0,6],an=mix(Math.atan2(q[1],q[0]),Math.PI*R,k),ra=mix(Math.hypot(q[0],q[1]),Math.abs(h[0]),k),y=mix(q[2],h[2],k),e=l3(l,[30,0,2],k);
      return {p:lv(a,[Math.cos(an)*ra,Math.sin(an)*ra,y]),l:lv(a,e),f:mix(fv(o.f||42,0),o.g?60:66,k)}}};
  F.dust=(x,y,z)=>pEmit(SMOKE,x,y,z,rand(-9,9),rand(.4,1.6),rand(-9,9),1.6,rand(5,9),rand(1.2,2.4),0,.62,.22);F.get=get;F.G=G;F.H=H;F.route=route;F.roadX=roadX;F.V=V;F.fire=(x,y,z,s,v)=>fireball(V(x,y,z),s||1,v||V(0,0,0));F.wreck=(x,z,I)=>{if(FX.ok)addWreck({x,y:G(x,z),z},I||1.4)};F.snd=(n,o)=>AUD.play(n,o);F.at=(n,p,o)=>AUD.at(n,p,o);F.music=(n,o)=>AUD.music(n,o);F.say=(a,b)=>MS.say(a,b);F.head=(y,x)=>PPL.hd.forEach(h=>h.rotation.set(x||0,y||0,0));F.bolt=(x,z)=>WX.strike(x,z);F.flash=k=>{WX.I=Math.max(WX.I,k)};F.flak=p=>flakBurst(p);F.ap1=AIRPORTS;F.apr=(i,u,v)=>MS.apron(i,u,v);F.sun=sunDir;F.lead=me;F.splash=(x,z)=>splash(x,z,200,true,0,-1);F.breakUp=n=>{const a=get(n);breakUp(a.g,a.vel);a.g.visible=false;a.hide=true};F.rand=rand;
  /* scouting: level ground beside the road, or a low bank beside the river, near a given place */
  F.spot=(z0,o)=>{o=o||{};let b=null,bs=1e9;for(let z=z0-(o.r||700);z<=z0+(o.r||700);z+=22)for(const s of o.side?[o.side]:[-1,1])for(const d of o.river?[24,30,37,45]:[18,24,31]){const x=(o.river?route(z):roadX(z))+s*d,h=H(x,z);if(h<(o.river?1.2:3)||h>(o.river?7:140))continue;let m=0;for(let i=-2;i<3;i++)for(let j=-2;j<3;j++)m=Math.max(m,Math.abs(H(x+i*7,z+j*7)-h));const c=o.river?h*.5+Math.abs(z-z0)*.002:m+Math.abs(z-z0)*.0015;if(c<bs){bs=c;b=[x,z,h,s]}}return b||[roadX(z0)+20,z0,G(roadX(z0)+20,z0),1]};
  /* no film crew leaves a branch in front of the lens */
  const clr=(x,z,R)=>{let n=0;eachTree(x,z,R,(X,Y,Z,d,i)=>{if(d[i+3]>.01){d[i+3]=1e-3;n++}});return n};
  function clearView(p,l){let n=0;if(p.y<G(p.x,p.z)+34){n+=clr(p.x,p.z,8);const d=Math.min(p.distanceTo(l),75),k=Math.ceil(d/5);for(let i=1;i<=k;i++){_t.copy(l).sub(p).normalize().multiplyScalar(i*5).add(p);if(_t.y<G(_t.x,_t.z)+17)n+=clr(_t.x,_t.z,4.5)}}
    for(const q in F.cast){const a=F.cast[q];if(!a.D.air&&!a.hide)n+=clr(a.p.x,a.p.z,UDEF[a.type]?9:4)}if(n){for(const ch of chunks)if(ch.ready&&ch.fo.b)ch.fo.b.needsUpdate=true;treeDirty=TSH.dirty=TSL.dirty=true}}
  F.peak=(x,z,r)=>{let b=[x,z,-1e9];for(let i=0;i<=16;i++)for(let j=0;j<=16;j++){const X=x+(i/8-1)*r,Z=z+(j/8-1)*r,h=H(X,Z);if(h>b[2])b=[X,Z,h]}return b};
  F.spawn=(n,ty,o)=>{if(F.cast[n])scene.remove(F.cast[n].g);const a=F.cast[n]=make(ty);put(a,o,0);return a};F.char=n=>get(n).g.traverse(q=>{if(q.isMesh&&!q.material.transparent)q.material=burntM});F.slow=k=>{TSC.want=k;AUD.slow(Math.max(.45,k))};
  F.now=()=>({x:P.x,y:P.y,z:P.z,psi:P.psi,v:P.v,on:onGround});
  /* the player's jet on its way to the place where the game will hand over, reached after d seconds */
  F.home=(d,o)=>onGround?Object.assign({x:P.x,z:P.z,psi:P.psi,ground:true,gear:1,v:0,thr:.55},o):Object.assign({pass:[P.x,P.y,P.z,d],psi:P.psi,v:P.v},o);
  F.scene=(id,part)=>{const S1=window.SCScenes&&window.SCScenes[id];return S1&&S1[part]?S1[part](F):null};
  return F})();
/* blending that leaves the picture's fourth channel alone: it carries the distance, for the focus of the lens */
function keepA(m){if(!m||m.userData.ka||!m.transparent)return;m.userData.ka=1;const add=m.blending===THREE.AdditiveBlending;if(!add&&m.blending!==THREE.NormalBlending){if(m.blending===THREE.CustomBlending&&m.blendSrcAlpha===null){m.blendSrcAlpha=THREE.ZeroFactor;m.blendDstAlpha=THREE.OneFactor}return}
  const pm=m.premultipliedAlpha;m.blending=THREE.CustomBlending;m.blendEquation=THREE.AddEquation;m.blendSrc=pm?THREE.OneFactor:THREE.SrcAlphaFactor;m.blendDst=add?THREE.OneFactor:THREE.OneMinusSrcAlphaFactor;m.blendSrcAlpha=THREE.ZeroFactor;m.blendDstAlpha=THREE.OneFactor}
/* lens blur: every point spreads as far as its distance from the plane in focus says; bright lights become discs */
const DOF={uniforms:{tDiffuse:{value:null},uB:{value:0},uFd:{value:30},uAsp:{value:1.78},uH:{value:1080},uGY:{value:0},uInv:{value:new THREE.Matrix4()},uCam:{value:new THREE.Vector3()}},vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.0,1.0);}',
  fragmentShader:`uniform sampler2D tDiffuse;uniform float uB,uFd,uAsp,uH,uGY;uniform mat4 uInv;uniform vec3 uCam;varying vec2 vUv;
  float zAt(vec2 uv,float a){if(a<0.992){a=max(a,0.0);return 200.0*a/(1.0-a);}vec4 v=uInv*vec4(uv*2.0-1.0,1.0,1.0);vec3 rd=normalize(v.xyz/v.w-uCam);return rd.y<-1e-4?min((uCam.y-uGY)/-rd.y,1e5):1e5;}
  float coc(float d){return clamp(uB*abs(1.0-uFd/max(d,0.03)),0.0,uB*1.7);}
  void main(){vec4 c0=texture2D(tDiffuse,vUv);float z0=zAt(vUv,c0.a),px=1.0/uH;
    /* at an outline the nearer thing decides: beside something sharp the picture stays as it is (those pixels are already a smooth mixture of both sides), beside something blurred it is blurred */
    for(int i=0;i<8;i++){float th=float(i)*0.7854;vec2 uv=vUv+vec2(cos(th)/uAsp,sin(th))*px*3.0;z0=min(z0,zAt(uv,texture2D(tDiffuse,uv).a));}
    float k0=coc(z0);vec3 acc=min(max(c0.rgb,0.0),40.0);float w=1.0,R=uB*1.25;
    float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715))))*0.7;
    for(int i=0;i<30;i++){float r=sqrt((float(i)+0.5)/30.0)*R,th=float(i)*2.39996+j;vec2 uv=vUv+vec2(cos(th)/uAsp,sin(th))*r;vec4 s=texture2D(tDiffuse,uv);float z=zAt(uv,s.a),k=coc(z);if(z>z0)k=min(k,k0*2.0);float m=smoothstep(r-1.5*px,r+1.5*px,k);acc+=mix(acc/w,min(max(s.rgb,0.0),40.0),m);w+=1.0;}
    gl_FragColor=vec4(mix(min(max(c0.rgb,0.0),40.0),acc/w,smoothstep(0.7*px,2.6*px,k0)),1.0);}`};

/* ---------- missions: a script per part, run step by step (js/missions.js) ---------- */
const MS={def:null,ph:0,gen:null,wait:null,t:0,q:[],line:null,obj:null,hintO:null,wps:[],timer:null,deaths:0,done:false,fin:null,shown:0,
  /* what scripts can use */
  say(w,t,o){const l=Object.assign({w,t,a:0,d:1.35+t.length*.055},o||{});l.k=w+'|'+t.replace(/^Wave \d+/,'Wave');const vl=AUD.vol.voice>0?AUD.voiceLen(l.k):0;if(vl)l.d=vl+.34;AUD.voiceReady(l.k);this.q.push(l);return ()=>!!l.end},
  /* the lines of a cut scene go with it when it is skipped */
  cut(){this.q=this.q.filter(l=>!l.film);if(this.line&&this.line.film){this.line.end=true;this.line=null;AUD.voiceStop()}},
  objective(t,list,o){this.obj=Object.assign({t,list:list||null,a:0},o||{});AUD.play('clack',{g:.4,ui:1,rate:.9})},
  hint(t,until,max){this.hintO={t,until,m:max||14,a:0}},
  way(p,label){this.wps=p?[{p:p.isVector3?p:new THREE.Vector3(p.x,p.y!==undefined?p.y:ground(p.x,p.z)+200,p.z),l:label||''}]:[]},
  apron(i,u,v){const a=AIRPORTS[i];return{x:a.x+a.dx*u+a.px*v*a.s,z:a.z+a.dz*u+a.pz*v*a.s}},apH:i=>AIRPORTS[i].h,flak(l){FLAK.src=l},
  unit:spawnUnit,dead:l=>()=>l.every(e=>e.state!=='alive'),left:l=>l.filter(e=>e.state==='alive').length,last(l){this.fin=l},
  near(x,z,r){return ()=>Math.hypot(P.x-x,P.z-z)<r},air:()=>!onGround&&P.y-ground(P.x,P.z)>12,
  /* a cut scene in the middle of a mission: yield m.film('name') waits until it is over. Each plays once per attempt at the mission */
  get cine(){return S.cine!==false},film(n){if(S.cine===false||RUN.seen[n]||pDying)return ()=>true;RUN.seen[n]=1;const L=FILM.scene(this.def.id,n);if(!L)return ()=>true;FILM.play(L,{soft:L.soft});return ()=>!FILM.on},
  music:(n,o)=>AUD.music(n,o),fail(r){endRun(r,false)},clock(s,l){this.timer=s?{s,l}:null},
  /* a pilot on the ground beside a smoke signal; the returned function takes him away again */
  man(x,z){const c=putMan(x,z);return ()=>{scene.remove(c.g);const i=CHU.indexOf(c);if(i>=0)CHU.splice(i,1)}},
  /* how far to turn to face p, -pi..pi; what the bonus goals count; quiet orders for the squadron */
  bearing(p){const a=Math.atan2(p.x-P.x,-(p.z-P.z))-P.psi;return Math.atan2(Math.sin(a),Math.cos(a))},stat(k,v){ST[k]=v},order(k){SQ.ord=k;for(const e of allies)if(e.sq){e.ord=k;e.tgt=null;e.form=k==='form'}},get touch(){return TOUCH},spot:(z,o)=>FILM.spot(z,o),
  route,roadX,ground,get px(){return P.x},get pz(){return P.z},get py(){return P.y},get v(){return P.v},get gear(){return gearDown},get ph0(){return this.ph},key:k=>K(k),rnd,squad:(...n)=>SQ.call(n),get orders(){return ST.ord||0},get ordered(){return SQ.ord},get view(){return view},get burning(){return !!SYS.fire},fire(s){SYS.ignite(s||1,true)},get flaresUsed(){return ST.flr||0},
  /* a practice missile: it chases you like a real one but does no harm */
  practice(){const c=Math.cos(P.psi),k=Math.sin(P.psi),p=new THREE.Vector3(P.x+k*2900+c*900,P.y+260,P.z-c*2900+k*900),f=PP.clone().sub(p).normalize(),m=addMissile(p,f,260,ME,'e');m.sim=1;AUD.at('mis',p,{g:.8,ref:500});return {over:()=>!missiles.includes(m),hit:()=>!!m.hitMe}},
  heal(n){hull=Math.min(100,hull+n);SYS.reset();SQ.lost={};if(hull>50)hitPlayer.w=0;misN=4;spN=SPW[spw()].max;jet.mis.forEach(m=>m.visible=true);flrN=8},
  start(def,ph){this.def=def;this.ph=ph;this.wings=this.air2=null;this.t=0;this.q.length=0;this.line=null;this.obj=null;this.hintO=null;this.wps=[];this.timer=null;this.done=false;this.fin=null;this.wait=null;this.gen=def.parts?def.parts[ph].run(this):def.run(this)},
  stop(){this.gen=null;this.def=null;this.q.length=0;this.line=null;AUD.voiceStop();this.obj=null;this.hintO=null;this.wps=[];this.timer=null;this.fin=null},
  kill(e,own){if(this.fin&&this.fin.includes(e)&&this.fin.every(q=>q.state!=='alive')){const w=this.fin;this.fin=null;if(own!=='gnd'&&e.D.air)KC.go(e)}},
  step(dt){
    /* radio */
    if(this.line){const l=this.line;l.a+=dt;if(l.a>l.d){l.end=true;this.line=null;AUD.play('sqout',{g:.16,ui:1});this.gap=.28}}else if((this.gap=(this.gap||0)-dt)<=0&&this.q.length){this.line=this.q.shift();AUD.play('sqin',{g:.2,ui:1});AUD.voice(this.line.k,.13);AUD.duck(this.line.d+.3)}
    if(this.obj){this.obj.a+=dt;if(this.obj.list&&!this.left(this.obj.list)&&(this.obj.z=(this.obj.z||0)+dt)>2.2)this.obj=null}if(this.hintO){const h=this.hintO;h.a+=dt;if(h.a>h.m||h.until&&h.until()&&h.a>1){this.hintO=null}}
    if(!this.gen||state!=='play'||pDying||FILM.on)return;if(!CIN.on)this.t+=dt;
    if(this.timer&&!CIN.on&&(this.timer.s-=dt)<=0)this.timer.s=0;
    if(typeof this.wait==='number'){if((this.wait-=dt)>0)return}else if(typeof this.wait==='function'&&!this.wait())return;
    const r=this.gen.next();if(!r.done){this.wait=r.value;return}
    if(this.def.parts&&this.ph<this.def.parts.length-1){this.ph++;this.wait=null;this.gen=this.def.parts[this.ph].run(this);RUN.part=this.ph;RUN.save=snap()}else{this.gen=null;const L=S.cine===false||!this.def.id?null:FILM.scene(this.def.id,'end');if(L){this.obj=null;this.wps=[];this.hintO=null;FILM.play(L,{keep:true,then:win})}else win()}}};
/* what is kept when you start again from the last checkpoint */
const RUN={kind:'free',id:null,part:0,t0:0,deaths:0,save:null,splits:[],best:null,dl:null,dlT:0,wave:0,medal:'',seen:{}};
const snap=()=>({score,kills,st:Object.assign({},ST),t:RUN.clock});

/* ---------- cameras for the opening shot and the last kill ---------- */
const CIN={on:false,t:0,dur:0,k:'',a:0,c:new THREE.Vector3(),q:new THREE.Vector3(),bars:0,
  go(k,d){this.on=true;this.t=0;this.k=k;this.dur=d;if(k==='air'){this.c.copy(PP).addScaledVector(PV,2.1);const s=Math.random()<.5?-1:1;this.c.x+=Math.cos(P.psi)*13*s;this.c.z+=Math.sin(P.psi)*13*s;this.c.y+=2.5;this.c.y=Math.max(this.c.y,ground(this.c.x,this.c.z)+4);AUD.play('fly1',{g:.7,from:1.6})}},
  skip(){if(this.k==='film'){if(FILM.on&&this.t>.5)FILM.end(true);return}if(this.on&&this.t>.35){this.on=false;CM.fresh=true;MA.d.copy(noseD)}},
  cam(dt,raw){if(this.k==='film')return FILM.cam(dt,raw);this.t+=dt;if(this.t>=this.dur){this.on=false;CM.fresh=true;MA.d.copy(noseD);return false}const u=this.t/this.dur,F=_cu.set(Math.sin(P.psi),0,-Math.cos(P.psi)),R=_cx.set(Math.cos(P.psi),0,Math.sin(P.psi)),c=camera.position;
    if(this.k==='runway'){if(u<.5){const k=sstep(0,.5,u);c.copy(PP).addScaledVector(F,12-3*k).addScaledVector(R,7.5-3*k);c.y=P.y-1.1+k*.7;look.copy(PP).addScaledVector(F,1);look.y+=.3;camera.fov=38}else{const k=sstep(.5,1,u);c.copy(PP).addScaledVector(F,-15-9*k).addScaledVector(R,-9*(1-k));c.y=P.y+.6+5.4*k;look.copy(PP).addScaledVector(F,18+12*k);look.y+=2.4;camera.fov=48+12*k}}
    else{if(u<.62){c.copy(this.c);look.copy(PP);camera.fov=clamp(64-c.distanceTo(PP)*.12,20,60)}else{const k=(u-.62)/.38;c.copy(PP).addScaledVector(F,17-4*k).addScaledVector(R,-11+3*k);c.y+=2.2;look.copy(PP).addScaledVector(F,-2);camera.fov=46}}
    camera.up.set(0,1,0);camera.lookAt(look);camera.updateProjectionMatrix();return true}};
const KC={on:false,t:0,dur:2.7,e:null,c:new THREE.Vector3(),l:new THREE.Vector3(),v:new THREE.Vector3(),
  go(e){if(RM||pDying||state!=='play'||e.p.distanceTo(PP)>9000)return;this.on=true;this.t=0;this.e=e;this.l.copy(e.p);this.v.copy(e.vel).multiplyScalar(.72);const s=_v.set(-e.f.z,0,e.f.x).normalize().multiplyScalar(Math.random()<.5?-1:1),r=e.type==='tu22'?80:40;this.c.copy(e.p).addScaledVector(s,r).addScaledVector(e.f,r*.75);this.c.y=Math.max(this.c.y+6,ground(this.c.x,this.c.z)+8);TSC.want=.34;AUD.slow(.5)},
  cam(dt,raw){this.t+=raw;if(this.t>this.dur){this.on=false;this.e=null;TSC.want=1;AUD.slow(1);CM.fresh=true;MA.d.copy(noseD);return false}this.c.addScaledVector(this.v,dt);this.v.multiplyScalar(Math.exp(-dt*.25));this.c.y=Math.max(this.c.y,ground(this.c.x,this.c.z)+6);if(this.e&&this.e.state!=='dead')this.l.lerp(this.e.p,1-Math.exp(-raw*14));else this.l.addScaledVector(this.v,dt*.6);
    camera.position.copy(this.c);camera.up.set(0,1,0);camera.lookAt(this.l);camera.fov=44-6*this.t/this.dur;camera.updateProjectionMatrix();return true}};
const TSC={k:1,want:1};

/* ---------- start, end, results ---------- */
const TIPS=['Speed is height you have not used yet. Climb when it is quiet.','A missile that sees your side has to turn harder. Fly across it, not away from it.','Bombers are heavy. Come from below and in front, away from the tail gun.','Hard turns eat speed. Ease off, let the jet breathe, then pull again.','Missile trucks cannot see through mountains.','Wait for the solid tone before you fire.','Close in before you use the gun. Under 800 metres, almost every shell counts.'];
function setGearNow(d){gearDown=d;gearT=d?1:0;$('gearbtn').classList.toggle('down',d)}
function resetShip(){LIFE.reset();SYS.why='';
  hull=100;pDying=false;ammo=900;misN=4;misReload=0;wpn=0;spN=SPW[spw()].max;spT=0;tMis=false;flrN=8;flrT=flrCd=0;hitPlayer.w=0;hurtT=0;gMax=1;fuel=7200;tFireOn=false;crashFollow=null;jet.mis.forEach(m=>m.visible=true);jet.g.visible=true;inWater=false;dripT=0;camOff=6.5;STK.x=STK.y=0;FX2.g=FX2.red=0;FX2.sup=false;stallT=0;wheelRot=0;landedHere=false;shake=0;FEED.length=0;
  SYS.reset();SYS.pan=0;EJ.clear();KC.on=false;TSC.k=TSC.want=1;AUD.slow(1);MSLD=1e9;Object.keys(keys).forEach(k=>keys[k]=false);sx=sy=0;tBoost=tFire=tBrake=false}
function placeAir(o){onGround=false;setGearNow(false);P.x=o.x;P.z=o.z;P.psi=o.psi||0;P.gam=0;P.phi=0;P.v=o.v||215;let g=0;for(let d=0;d<=(o.river?0:1500);d+=150)g=Math.max(g,ground(P.x+Math.sin(P.psi)*d,P.z-Math.cos(P.psi)*d));P.y=o.y!==undefined?Math.max(o.y,g+60):g+(o.agl||150);CT.hold=P.v;AC.eng=.85;AC.ab=0;FLT.set(AC,P.psi,0,0,P.v);
  dirV.set(Math.sin(P.psi),0,-Math.cos(P.psi));PP.set(P.x,P.y,P.z);PV.copy(dirV).multiplyScalar(P.v);jet.g.position.copy(PP);jet.g.quaternion.set(...AC.q);noseD.copy(dirV);MA.d.copy(dirV);camera.position.copy(PP).addScaledVector(dirV,-30);camera.position.y+=6;CM.fresh=true}
const MISS=window.SCMissions||[];
/* everything heavy happens behind the loading picture */
function begin(kind,o){if(!warmDraw.two){warmDraw.two=1;warmDraw()}
  o=o||{};AUD.init();const M=kind==='mission'?MISS.find(m=>m.id===o.id):null,tod=o.tod||(M&&M.tod)||(kind==='race'?'morning':kind==='endless'?(S.endTod||'golden'):S.tod0||'golden');
  if(kind!=='mission'||!o.keep){RUN.deaths=0;RUN.save=null;RUN.seen={}}Object.assign(RUN,{won:false,kind,id:o.id||null,part:o.part||0,splits:[],dl:null,wave:0,medal:'',out:false});if(!o.keep)RUN.ej=0;SQ.lost={};SQ.ord='free';AUD.hush();
  $('loadT').textContent=M?M.name:kind==='race'?'Air race':kind==='endless'?'Endless':'Free flight';$('loadmsg').textContent=TIPS[(Math.random()*TIPS.length)|0];$('load').hidden=false;$('load').classList.add('mid');state='load';show(null);document.body.classList.remove('playing');lockPointer();
  setTimeout(()=>{
    const re=S.tod!==tod;S.tod=tod;FILM.end();clearGates();clearCombat();MS.stop();resetShip();S.mode=kind==='mission'||kind==='endless'?'dogfight':kind;
    const st=M?M.parts[RUN.part].at||M.at:kind==='free'?{runway:0}:kind==='race'?{x:route(900),z:900,agl:90,v:190,psi:Math.atan(-routeD(900))}:{x:2100,z:-6200,y:1500,v:225,psi:0};
    if(st.runway!==undefined)placeOnRunway(AIRPORTS[st.runway]);else if(st.river!==undefined){const z=st.river;let g=0;for(let k=0;k<6;k++)g=Math.max(g,ground(route(z-k*120),z-k*120));placeAir({x:route(z),z,psi:Math.atan(-routeD(z)),y:g+st.agl,v:st.v,river:1})}else placeAir(st);
    if(re){setTOD();if(S.q==='fast')buildTerrain()}snapTerrain(true);MM.cx=1e9;
    const s=RUN.save;score=s?s.score:0;kills=s?s.kills:0;for(const k in ST)delete ST[k];Object.assign(ST,s?s.st:{gunk:0,gunh:0,rk:0,rkh:0,flr:0,seen:0,shots:0,hits:0,kills:0,gnd:0,msl:0,mslHit:0,dmg:0,evaded:0});RUN.clock=s?s.t:0;topSpd=0;gatesN=0;landings=0;etT=0;overT=0;
    state='play';show(null);document.body.classList.toggle('dfm',S.mode==='dogfight');document.body.classList.toggle('frm',kind!=='race');PP.set(P.x,P.y,P.z);
    if(kind==='race')setupRace();
    if(kind==='mission'){MS.start(M,RUN.part);const L=S.cine===false||RUN.part||RUN.deaths?null:FILM.scene(M.id,'open');if(L)FILM.play(L,{cold:true,soft:true});else if(!RUN.part||!RUN.deaths)CIN.go(st.runway!==undefined?'runway':'air',st.runway!==undefined?6.4:5.4)}else if(kind==='endless'){MS.start(window.SCEndless,0);CIN.go('air',4.6)}else if(kind==='race'){MS.start(window.SCRace,0);CIN.go('air',4.2)}else{MS.start(window.SCFree,0);CIN.go('runway',5.6)}
    last=performance.now();let n=0;const go=()=>{if(++n<3)return requestAnimationFrame(go);$('load').hidden=true};requestAnimationFrame(go);
  },60)}
const restart=()=>RUN.kind==='mission'?begin('mission',{id:RUN.id,part:RUN.part,keep:true}):begin(RUN.kind,{tod:S.tod});
function endRun(reason,crash){
  if(state!=='play')return;RUN.why=reason;RUN.won=false;RUN.deaths++;KC.on=false;FILM.end();CIN.on=false;TSC.want=1;AUD.slow(1);MS.gen=null;MS.q.length=0;MS.line=null;AUD.voiceStop();MS.obj=null;MS.hintO=null;MS.timer=null;MS.wps=[];MSLD=1e9;
  if(crash){crashP.set(P.x,P.y,P.z);{let cx=P.x-dirV.x*105,cz=P.z-dirV.z*105;cx+=(route(cz)-cx)*.22;camera.position.set(cx,Math.max(P.y+24,Math.max(H(cx,cz),0)+14),cz)}
    if(P.y<0){for(let i=0;i<70;i++)emit(bubP,true,P.x+rand(-4,4),P.y+rand(-2,2),P.z+rand(-4,4),rand(-6,6),rand(2,9),rand(-6,6),rand(.5,1.6),rand(1.2,2.6),.9);AUD.play('boom2',{g:.8,cut:500});jet.g.visible=false}
    else{fireball(crashP,1.3,PV);crashFollow=breakUp(jet.g,PV.clone());if(FX.ok)addWreck(crashP,1.5)}
    state='crashed'}
  else state='timeup';
  GP.rumble(1,1,600);AUD.music('');overT=crash?(RUN.kind==='race'?1.6:3.1):1.6}
function win(){if(state!=='play'||MS.done)return;MS.done=true;RUN.won=true;RUN.doneT=S.cine!==false&&RUN.kind==='mission'?2.6:0;AUD.music('win',{once:true,cut:true});MS.obj=null;MS.wps=[];MS.hintO=null}
function rankOf(){const M=MISS.find(m=>m.id===RUN.id);let s=100-Math.min(28,ST.dmg*.16)-clamp((RUN.clock-M.par)/M.par*50,0,28)-RUN.deaths*11+(RUN.ej||0)*5-(ST.lost||0)*2;if(ST.msl>3)s+=clamp((ST.mslHit/ST.msl-.55)*14,-6,6);return s>=93?'S':s>=80?'A':s>=64?'B':'C'}
const RACE={gold:64,silver:76,bronze:95},mmss=t=>Math.floor(t/60)+':'+(t%60<10?'0':'')+(t%60).toFixed(1);
function showOver(){
  if(document.pointerLockElement)document.exitPointerLock();state='over';const R=RUN,M=R.kind==='mission'?MISS.find(m=>m.id===R.id):null,rows=[];let title='',sub='',mark='';S.prog=S.prog||{};
  if(M){if(R.won){const g=rankOf(),o=S.prog[M.id],rk='CBAS';title='Mission complete';sub=M.name;mark=g;if(!o||rk.indexOf(g)>rk.indexOf(o.g)||g===o.g&&score>o.s)S.prog[M.id]={g,s:score,t:R.clock,b:o&&o.b||0};
      rows.push(['Time',mmss(R.clock)],['Aircraft shot down',ST.kills-ST.gnd]);if(ST.gnd)rows.push(['Vehicles destroyed',ST.gnd]);rows.push(['Missiles on target',ST.mslHit+' of '+ST.msl],['Damage taken',Math.round(ST.dmg)+'%']);if(R.deaths)rows.push(['Jets lost',R.deaths]);if(ST.lost)rows.push(['Wingmen lost',ST.lost]);rows.push(['Score',score.toLocaleString('en')])}
    else{title=R.out?'You got out':'Mission failed';sub=R.why;if(R.out)rows.push(['Jets lost',R.deaths],['Shot down',ST.kills||0])}}
  else if(R.kind==='race'){if(R.won){title=mmss(R.clock);mark=R.medal;sub=R.newBest?'New best time':'Best time '+mmss(S.raceBest);rows.push(['Gold',mmss(RACE.gold)],['Silver',mmss(RACE.silver)],['Bronze',mmss(RACE.bronze)],['Gates missed',R.miss])}else{title='Race over';sub=R.why}}
  else if(R.kind==='endless'){const nb=R.wave>(S.endWave||0)||R.wave===S.endWave&&score>(S.endBest||0);if(nb){S.endWave=R.wave;S.endBest=score}title='Wave '+R.wave;sub=nb?'Your best run so far':'Best: wave '+S.endWave+', '+(S.endBest||0).toLocaleString('en')+' points';rows.push(['Shot down',kills],['Time in the air',mmss(R.clock)],['Score',score.toLocaleString('en')])}
  else{title='Flight over';sub=R.why;rows.push(['Landings',landings],['Top speed',Math.round(topSpd)+' km/h'])}
  saveS();$('overT').textContent=title;$('overS').textContent=sub;$('oMark').textContent=mark;$('oMark').hidden=!mark;$('oMark').dataset.m=mark;$('oRows').innerHTML='';for(const [a,b] of rows){const r=document.createElement('div'),x=document.createElement('span'),y=document.createElement('b');x.textContent=a;y.textContent=b;r.append(x,y);$('oRows').append(r)}
  const nx=M&&R.won?MISS[MISS.indexOf(M)+1]:null;$('oBon').innerHTML='';if(M&&R.won&&M.bonus){const st=Object.assign({t:R.clock,deaths:R.deaths,hull,mis:misN},ST),w0=wings();let b=0;M.bonus.forEach(([t,f],i)=>{const ok=!!f(st);if(ok)b|=1<<i;const l=document.createElement('li');l.textContent=t;l.className=ok?'ok':(S.prog[M.id]&&(S.prog[M.id].b>>i&1))?'had':'';$('oBon').append(l)});const pr=S.prog[M.id];pr.b=(pr.b||0)|b;const w1=wings(),un=PAINTS.find(q=>q.n>w0&&q.n<=w1);if(un){const l=document.createElement('li');l.className='new';l.textContent='New paint in the hangar: '+un.name;$('oBon').append(l)}saveS()}
  $('next').hidden=!nx;if(nx)$('next').textContent='Next: '+nx.name;$('again').textContent=M&&!R.won&&R.part?'Try again from the last checkpoint':M&&R.won?'Fly it again':'Try again';show('over');UI.focus(nx?'next':'again')}
const nextMission=()=>{const i=MISS.findIndex(m=>m.id===RUN.id);UI.pick(MISS[i+1].id);toMenu('missions')};
function toMenu(to){
  if(document.pointerLockElement)document.exitPointerLock();FILM.end();clearGates();clearCombat();MS.stop();resetShip();RUN.kind='menu';document.body.classList.remove('dfm','frm');state='menu';S.mode='free';const t0=S.tod;S.tod=S.tod0||'golden';placeOnRunway(AIRPORTS[0]);if(t0!==S.tod){setTOD();if(S.q==='fast')buildTerrain()}AUD.music('menu',{g:.9});show(typeof to==='string'?to:'menu');UI.refresh();UI.focus()}
function pause(on){if(on&&state==='play'&&!MS.done){state='pause';if(document.pointerLockElement)document.exitPointerLock();AUD.hush();AUD.quiet(true);$('pauseO').textContent=MS.obj?MS.obj.t:'';show('pause');UI.focus('resume')}else if(!on&&state==='pause'){state='play';AUD.quiet(false);show(null);lockPointer();if(MS.line)AUD.voice(MS.line.k,.05,MS.line.a-.1)}}
function lockPointer(){if(TOUCH||!S.mouse||!canvas.requestPointerLock||document.pointerLockElement)return;try{const p=canvas.requestPointerLock();if(p&&p.catch)p.catch(()=>{})}catch(e){}}
document.addEventListener('pointerlockchange',()=>{const l=document.pointerLockElement===canvas;if(MA.lock&&!l&&state==='play'&&!MS.done){MA.lock=false;pause(true)}MA.lock=l;MA.d.copy(noseD);MA.dx=MA.dy=0});

/* ---------- air race: the same twenty gates every time, so times can be compared ---------- */
function setupRace(){const r=Math.random;let s=77;Math.random=()=>(s=(s*16807)%2147483647)/2147483647;let z=-250;for(let i=0;i<20;i++){makeGate(z);z-=rand(690,820)}Math.random=r;RUN.miss=0;RUN.pen=0;gates.forEach((g,i)=>g.i=i)}
function raceStep(dt){
  if(CIN.on||MS.done)return;let next=null;
  for(const g of gates){if(g.done)continue;const rx=P.x-g.c.x,rz=P.z-g.c.z,sd=rx*g.n.x+rz*g.n.z;
    if(g.sd!==null&&g.sd!==undefined&&g.sd>0&&sd<=0){g.done=true;gatesN++;const off=rx*g.lat.x+rz*g.lat.z,ok=Math.abs(off)<GW-1&&P.y<g.top&&(P.y>g.base||g.base<=.5);
      if(!ok){RUN.miss++;RUN.clock+=4;feed(P.y>=g.top?'Too high, 4 seconds added':'Gate missed, 4 seconds added',true);AUD.play('hit2',{g:.5,ui:1,rate:.6})}else AUD.play('clack',{g:.7,ui:1,rate:1.5});
      RUN.splits.push(RUN.clock);const b=S.raceSplits&&S.raceSplits[g.i];RUN.dl=b?RUN.clock-b:null;RUN.dlT=2.4;g.pyl.forEach(p=>{p.body.material=pylMat;p.cap.material=pylMat;p.bc.visible=false})}
    else if(Math.abs(sd)<14)g.pyl.forEach(p=>{const dx=P.x-p.p.position.x,dz=P.z-p.p.position.z;if(!p.hit&&dx*dx+dz*dz<36&&P.y<p.p.position.y+GH+1){p.hit=1;RUN.clock+=2;feed('Pylon hit, 2 seconds added',true);AUD.play('thud2',{g:.8});shake=Math.max(shake,.5)}});
    g.sd=sd;if(!g.done&&!next)next=g}
  gates.forEach(g=>{const nx=g===next;g.pyl.forEach(p=>{if(!g.done){p.body.material=nx?pylNext:pylMat;p.cap.material=p.body.material;p.bc.visible=nx}if(p.hit)p.p.scale.y=Math.max(.15,p.p.scale.y-dt*2)})});
  RUN.next=next;if(next){const i=gates.indexOf(next);MS.wps=[{p:_rw.set(next.c.x,next.base+GH*.5,next.c.z),l:''}]}
  if(!next){const t=RUN.clock;RUN.medal=t<=RACE.gold?'Gold':t<=RACE.silver?'Silver':t<=RACE.bronze?'Bronze':'';RUN.newBest=!S.raceBest||t<S.raceBest;if(RUN.newBest){S.raceBest=t;S.raceSplits=RUN.splits.slice();saveS()}win()}}
const _rw=new THREE.Vector3();

/* ---------- in-flight display, drawn over the picture ---------- */
const ov=$('ov'),ovx=ov.getContext('2d');
const HC={g:'#a9f3c1',w:'#f4f3ec',r:'#ff6b4a',b:'#93cfff',y:'#ffc65a',d:'rgba(8,12,10,.62)'},MONO='"B612 Mono",ui-monospace,Menlo,monospace',NUM='"B612",sans-serif',SANS='"Sofia Sans Condensed","Arial Narrow",sans-serif',BIG='"Sofia Sans Extra Condensed","Arial Narrow",sans-serif';
let hu=1,hW=0,hH=0;const _hp=new THREE.Vector3();
function hT(t,x,y,s,col,al,font,w){const c=ovx;c.font=(w||700)+' '+(s*hu).toFixed(1)+'px '+(font||MONO);c.textAlign=al||'left';if(s>=36){c.shadowColor='rgba(0,0,0,.55)';c.shadowBlur=16*hu;c.fillStyle=col||HC.g;c.fillText(t,x,y);c.shadowBlur=0;c.shadowColor='transparent';return}c.lineJoin='round';c.lineWidth=2.6*hu;c.strokeStyle='rgba(8,12,10,.5)';c.strokeText(t,x,y);c.fillStyle=col||HC.g;c.fillText(t,x,y)}
function hS(col,w,fn){const c=ovx;c.beginPath();fn(c);c.lineCap='butt';c.lineWidth=(w+2)*hu;c.strokeStyle='rgba(8,12,10,.40)';c.stroke();c.lineWidth=w*hu;c.strokeStyle=col;c.stroke()}
/* world point to screen; on = in front of the camera and inside the picture */
function hP(p,o){_hp.copy(p).project(camera);const b=_hp.z>1;o.x=(_hp.x*.5+.5)*hW;o.y=(-_hp.y*.5+.5)*hH;if(b){o.x=hW-o.x;o.y=hH-o.y}o.b=b;o.on=!b&&o.x>8&&o.x<hW-8&&o.y>8&&o.y<hH-8;o.a=Math.atan2(o.y-hH/2,o.x-hW/2);if(b&&Math.hypot(o.x-hW/2,o.y-hH/2)<4)o.a=Math.PI/2;return o}
const hO={},km=d=>d<950?Math.round(d/10)*10+' m':(d/1000).toFixed(1)+' km';
function edgeArrow(a,col,txt){const rx=Math.min(hW*.40,430*hu),ry=Math.min(hH*.36,290*hu),x=hW/2+Math.cos(a)*rx,y=hH/2+Math.sin(a)*ry;ovx.save();ovx.translate(x,y);ovx.rotate(a);hS(col,2.4,c=>{c.moveTo(-7*hu,-9*hu);c.lineTo(6*hu,0);c.lineTo(-7*hu,9*hu)});ovx.restore();if(txt)hT(txt,x-Math.cos(a)*30*hu,y-Math.sin(a)*22*hu+4*hu,11.5,col,'center')}
function keycap(t,x,y){const c=ovx;c.font='700 '+13*hu+'px '+SANS;const w=Math.max(24*hu,c.measureText(t).width+14*hu),h=22*hu;c.fillStyle='rgba(244,243,236,.94)';c.fillRect(x,y-h*.72,w,h);c.fillStyle='#14181a';c.textAlign='center';c.fillText(t,x+w/2,y+1.5*hu);return w}
const SIL=(()=>{const p=new Path2D();const L=[[0,-50],[3,-42],[4.5,-30],[6,-20],[9,-14],[13,-6],[36,10],[37,16],[14,14],[13,24],[24,33],[24,38],[9,37],[7,42],[-7,42],[-9,37],[-24,38],[-24,33],[-13,24],[-14,14],[-37,16],[-36,10],[-13,-6],[-9,-14],[-6,-20],[-4.5,-30],[-3,-42]];L.forEach(([x,y],i)=>i?p.lineTo(x,y):p.moveTo(x,y));p.closePath();return p})();
let vig=null;function vignette(a){if(a<=.01)return;if(!vig){vig=document.createElement('canvas');vig.width=vig.height=256;const x=vig.getContext('2d'),g=x.createRadialGradient(128,128,70,128,128,180);g.addColorStop(0,'rgba(150,12,4,0)');g.addColorStop(1,'rgba(150,12,4,1)');x.fillStyle=g;x.fillRect(0,0,256,256)}ovx.globalAlpha=Math.min(1,a);ovx.drawImage(vig,0,0,hW,hH);ovx.globalAlpha=1}
/* stress narrows the view with every heartbeat; a fire fills the cockpit with smoke */
let tun=null,smo=null;function stress(now){const p=SYS.pan;if(p>.3){if(!tun){tun=document.createElement('canvas');tun.width=tun.height=256;const x=tun.getContext('2d'),g=x.createRadialGradient(128,128,58,128,128,182);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(.62,'rgba(0,0,0,.55)');g.addColorStop(1,'rgba(0,0,0,1)');x.fillStyle=g;x.fillRect(0,0,256,256)}
    const b=Math.pow(.5+.5*Math.sin(now/1000*6.283*1.22*SYS.hbr),6),k=1+.10*(1-b);ovx.globalAlpha=clamp((p-.3)*.95,0,.72)*(.72+.28*b);ovx.drawImage(tun,hW/2-hW*k*.62,hH/2-hH*k*.62,hW*k*1.24,hH*k*1.24);ovx.globalAlpha=1}
  if(SYS.fire&&!SYS.sim&&inCk()){SYS.sm=Math.min(1,(SYS.sm||0)+.004)}else SYS.sm=Math.max(0,(SYS.sm||0)-.006);if(SYS.sm>.01&&inCk()){if(!smo){smo=document.createElement('canvas');smo.width=smo.height=256;const x=smo.getContext('2d');for(let i=0;i<46;i++){const a=i*2.4,d=8*Math.sqrt(i)*1.6,X=128+Math.cos(a)*d,Y=128+Math.sin(a)*d,q=26+(i*37%22),g=x.createRadialGradient(X,Y,0,X,Y,q),v=70+(i*53%40);g.addColorStop(0,'rgba('+v+','+v+','+(v+2)+',.16)');g.addColorStop(1,'rgba('+v+','+v+','+v+',0)');x.fillStyle=g;x.fillRect(0,0,256,256)}}
    for(let i=0;i<4;i++){const t=now/9000+i*.27,f=t%1,S2=hW*(.8+.5*f);ovx.globalAlpha=SYS.sm*.85*Math.sin(f*Math.PI);ovx.drawImage(smo,hW*(.1+.27*i)-S2/2+Math.sin(t*5)*40,hH*(1.05-.85*f)-S2/2,S2,S2)}ovx.globalAlpha=1}}
/* what is broken, what to do about it, and the squadron */
function emergency(c,u,W,Hh,cx,now,dt,ckv,mob){
  if(EJ.hold>0){const k=clamp(EJ.hold/EJ.need(),0,1);hS('rgba(244,243,236,.35)',5,q=>q.arc(cx,Hh*.5,52*u,0,6.283));hS(HC.y,6,q=>q.arc(cx,Hh*.5,52*u,-1.5708,-1.5708+6.283*k))}
  const bl=Math.floor(now/170)%2,cap=(k,t,y,s,col)=>{c.font='700 '+s*u+'px '+SANS;const tw=c.measureText(t).width;c.font='700 '+13*u+'px '+SANS;const kw=k?Math.max(24*u,c.measureText(k).width+14*u):0,x=cx-(tw+kw+12*u)/2;if(k)keycap(k,x,y);hT(t,x+kw+12*u,y,s,col,'left',SANS)};
  const plate=(w,y0,y1)=>{c.fillStyle='rgba(8,12,10,.52)';c.fillRect(cx-w*u/2,Hh*.33+y0*u,w*u,(y1-y0)*u)};
  if(pDying&&pDyT>.3){plate(300,-66,70);if(bl)hT('EJECT',cx,Hh*.33,72,HC.r,'center',BIG);if(!mob)cap(K('ej'),'Hold to eject',Hh*.33+36*u,22,HC.w);const w=170*u;c.fillStyle='rgba(8,12,10,.55)';c.fillRect(cx-w/2,Hh*.33+52*u,w,5*u);c.fillStyle=HC.r;c.fillRect(cx-w/2,Hh*.33+52*u,w*clamp(pDyT/8,0,1),5*u)}
  else if(SYS.fire){plate(SYS.bot>0||SYS.ext>0?300:400,SYS.ext>0?-26:-68,SYS.ext>0?12:20);if(SYS.ext>0)hT('Extinguisher on',cx,Hh*.33,22,HC.y,'center',SANS);else{if(bl)hT('FIRE',cx,Hh*.33-28*u,40,HC.r,'center',BIG);if(!mob){if(SYS.bot>0)cap(K('ext'),'Fire extinguisher',Hh*.33+4*u,20,HC.w);else cap(K('ej'),'The bottle is empty. Hold to eject',Hh*.33+4*u,20,HC.w)}}}
  else if(hull<30&&!mob)cap(K('ej'),'Hold to eject',Hh*.33,16,HC.w);
  let y=Hh-(mob?0:200)*u;if(!mob)for(const q of SYS.L){hT(q.t,W-34*u,y,15,q.bad?(bl||q.a>4?HC.r:HC.w):HC.y,'right',SANS);y-=20*u}
  const L=allies.filter(a=>a.sq),dn=Object.keys(SQ.lost);if(!mob&&(L.length||dn.length)&&S.mode==='dogfight'){if(SQ.show>0)SQ.show-=dt;if(SQ.fl>0)SQ.fl-=dt;const mm=ckv?0:178+16;let y=Hh-34*u-mm;const rows=SQM.map(m=>[m.n,L.find(a=>a.name===m.n),SQ.lost[m.n]]).filter(r=>r[1]||r[2]).reverse();
    for(const [n,e,lost] of rows){const st=lost&&(!e||e.state!=='alive')?'Down':e?SQ.text(e):'',bad=st==='Down'||st==='Heading home';hT(n,34*u,y,15.5,bad?'rgba(244,243,236,.45)':HC.b,'left',SANS);hT(st,88*u,y,14.5,bad?HC.r:st==='Damaged'?HC.y:'rgba(244,243,236,.86)','left',SANS,500);y-=20*u}
    if(SQ.alive().length){const O=[['o1','Attack my target','atk'],['o2','Cover me','cov'],['o3','Form up','form'],['o4','Fight freely','free']],pad=!K('o2');if(SQ.show>0&&!pad){y-=6*u;for(const [k,t,o] of O.slice().reverse()){const w=keycap(K(k),34*u,y);hT(t,34*u+w+10*u,y,15,SQ.ord===o?HC.y:HC.w,'left',SANS);y-=27*u}}else hT((pad?K('o1')+'  ':'')+O.find(o=>o[2]===SQ.ord)[1],34*u,y-4*u,14.5,SQ.fl>0?HC.y:'rgba(244,243,236,.62)','left',SANS,500)}}
  if(mob){const e=pDying||hull<30,f=!!SYS.fire,q=SQ.alive().length>0;if(e!==emergency.e){emergency.e=e;$('ejbtn').classList.toggle('on',e)}if(f!==emergency.f){emergency.f=f;$('extbtn').classList.toggle('on',f)}if(q!==emergency.q){emergency.q=q;$('sqbtn').classList.toggle('on',q)}}}
function wrap(t,w){const out=[];let l='';for(const q of t.split(' ')){const n=l?l+' '+q:q;if(ovx.measureText(n).width>w&&l){out.push(l);l=q}else l=n}out.push(l);return out}
/* what is written over a cut scene: wide-screen bars, place and time, the title, the radio and how to skip */
function filmText(dt,W,Hh,u){const c=ovx,F=FILM,bar=Math.max(Hh*.05,(Hh-W/2.39)/2),dk=Math.max(F.dark,F.fadeOut());CIN.bars=1;
  if(dk>.004){c.globalAlpha=Math.min(1,dk);c.fillStyle='#000';c.fillRect(0,0,W,Hh);c.globalAlpha=1}
  if(F.cap&&!F.wait){F.capT+=dt;const a=clamp(F.capT/.5-.5,0,1)*clamp((F.sh.d-F.t)/.35,0,1);c.globalAlpha=a;hT(F.cap[0],44*u,Hh-bar-44*u,36,HC.w,'left',BIG);hT(F.cap[1],45*u,Hh-bar-20*u,18,HC.w,'left',SANS,500);c.globalAlpha=1}
  if(F.title&&!F.wait){const t=(F.titT=(F.titT||0)+dt)-(F.title.w||0),a=clamp(t/.35-.6,0,1)*clamp((F.title.d||3)-t,0,.5)*2;if(a>0){c.globalAlpha=Math.min(1,a);c.save();c.translate(W/2,Hh*(F.title.y||.52));const k=1+t*.012;c.scale(k,k);hT(F.title.t,0,0,F.title.s||118,HC.w,'center',BIG);if(F.title.b)hT(F.title.b,0,38*u,22,HC.w,'center',SANS,500);c.restore();c.globalAlpha=1}}
  c.fillStyle='#000';c.fillRect(0,0,W,bar);c.fillRect(0,Hh-bar,W,bar);subs(bar>64*u?Hh-bar*.5+7*u:Hh-bar-16*u);
  if(!TOUCH){c.globalAlpha=.55;hT('Space to skip',W-30*u,bar>64*u?bar*.5+5*u:bar+24*u,14,HC.w,'right',SANS,500);c.globalAlpha=1}}
function drawOverlay(dt){
  ov.style.opacity=WX.gl>0?(Math.random()<.5?.15:.75):SYS.av&&!EJ.on&&!FILM.on&&state==='play'&&Math.sin(performance.now()/410)+Math.sin(performance.now()/173)>1.25?(Math.random()<.5?.2:.7):1;
  const W=innerWidth,Hh=innerHeight,dpr=Math.min(2,window.devicePixelRatio||1),c=ovx;if(ov.width!==Math.round(W*dpr)||ov.height!==Math.round(Hh*dpr)){ov.width=Math.round(W*dpr);ov.height=Math.round(Hh*dpr)}
  c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,W,Hh);hW=W;hH=Hh;hu=clamp(Math.min(W/1380,Hh/800),.60,1.5);const u=hu,cx=W/2,cy=Hh/2,now=performance.now(),fight=S.mode==='dogfight',cine=CIN.on||KC.on||EJ.on,ckv=view==='cockpit',mob=TOUCH;
  if(hurtT>0)hurtT-=dt;if(hitT>0)hitT-=dt;
  if(state==='crashed'||state==='timeup'){vignette(.35);if(overT<(state==='crashed'?2.5:1.3)){hT(RUN.why||'',cx,Hh*.45,46,HC.w,'center',BIG);if(!mob)hT(RUN.kind==='mission'&&RUN.part?'Space to try again from the last checkpoint':'Space to try again',cx,Hh*.45+34*u,17,HC.w,'center',SANS,500)}}
  if(document.body.classList.contains('cine')!==(cine||MS.done))document.body.classList.toggle('cine',cine||MS.done);
  if(state!=='play'){CIN.bars=0;return}
  if(!FILM.on&&FILM.blk>0){c.globalAlpha=Math.min(1,FILM.blk*2.4);c.fillStyle='#000';c.fillRect(0,0,W,Hh);c.globalAlpha=1;FILM.blk-=dt}
  if(FILM.on){filmText(dt,W,Hh,u);return}
  if(EJ.on){EJ.hud(c,u,W,Hh);return}
  /* letterbox for the opening shot and the last kill */
  CIN.bars+=((cine||MS.done?1:0)-CIN.bars)*(1-Math.exp(-dt*9));if(CIN.bars>.01){const h=Hh*.105*CIN.bars;c.fillStyle='#000';c.fillRect(0,0,W,h);c.fillRect(0,Hh-h,W,h)}
  if(CIN.on){const a=clamp(CIN.t/.5,0,1)*clamp((CIN.dur-CIN.t)/.5,0,1),M=RUN.kind==='mission'?MISS.find(m=>m.id===RUN.id):null,ti=M?M.name:RUN.kind==='race'?'Air race':RUN.kind==='endless'?'Endless':'Free flight',s2=M?M.place+', '+M.clock:RUN.kind==='race'?'Twenty gates, gold under '+mmss(RACE.gold):RUN.kind==='endless'?'How long can you last?':'Valle Alta air base';
    c.globalAlpha=a;hT(ti,44*u,Hh*.895-34*u-Hh*.03,64,HC.w,'left',BIG);hT(s2,46*u,Hh*.895-8*u-Hh*.03,21,HC.w,'left',SANS,500);c.globalAlpha=.75*a;if(!mob)hT('Space to skip',W-44*u,Hh*.895+34*u,15,HC.w,'right',SANS,500);c.globalAlpha=1;subs(Hh*.895+30*u);return}
  if(MS.done){RUN.doneT+=dt;if(RUN.doneT>.9){c.globalAlpha=clamp((RUN.doneT-.9)*2,0,1);hT(RUN.kind==='race'?'Finish':'Mission complete',cx,Hh*.44,76,HC.w,'center',BIG);if(RUN.kind==='race')hT(mmss(RUN.clock)+(RUN.medal?'  '+RUN.medal:''),cx,Hh*.44+42*u,28,HC.y,'center',SANS);c.globalAlpha=1}subs(Hh*.86);return}
  if(KC.on){subs(Hh*.895+30*u);return}
  stress(now);vignette(Math.max(hull<38?(.30+.12*Math.sin(now/260))*(1-hull/38)+.1:0,hurtT>0?Math.min(.8,hurtT*1.1):0));
  /* ---- marks on the world ---- */
  const lk=lockTgt,near=enemies.filter(e=>e.state==='alive'||e.state==='dying').map(e=>[e,e.p.distanceTo(PP)]).sort((a,b)=>b[1]-a[1]);
  for(const [e,d] of near){const q=hP(_rw.copy(e.p).setY(e.p.y+(e.D.air?0:3)),hO),sel=e===lk;if(!q.on){if(sel&&e.state==='alive')edgeArrow(q.a,HC.r,km(d));continue}if(d>16000)continue;
    /* from the pilot's seat the head-up glass already marks what is inside it */
    if(ckv&&e.D.air&&e.state==='alive'){const h=hudPt(e.p);if(h&&h[0]>16&&h[0]<496&&h[1]>16&&h[1]<420)continue}
    if(e.state==='dying'){hT('Hit',q.x,q.y-16*u,13,HC.y,'center',SANS);continue}
    const s=clamp((e.D.r*1.5)/d*(hH/(2*Math.tan(camera.fov*Math.PI/360))),sel?15*u:8*u,90*u),col=HC.r;
    if(e.D.air){if(sel)hS(col,2,k=>{for(const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,1]]){k.moveTo(q.x+a*s,q.y+b*s*.55);k.lineTo(q.x+a*s,q.y+b*s);k.lineTo(q.x+a*s*.55,q.y+b*s)}});else hS(col,1.5,k=>k.rect(q.x-s*.8,q.y-s*.8,s*1.6,s*1.6))}
    else hS(col,sel?2.2:1.5,k=>{const h=s*1.1;k.moveTo(q.x-h,q.y+h*.8);k.lineTo(q.x,q.y-h);k.lineTo(q.x+h,q.y+h*.8);k.closePath()});
    if(sel){hT(e.name,q.x+s+8*u,q.y-s+9*u,14,col,'left',SANS);hT(km(d),q.x+s+8*u,q.y-s+25*u,12,col);if(e.hp0>150){const w=62*u,x0=q.x+s+8*u,y0=q.y-s+32*u;c.fillStyle='rgba(8,12,10,.5)';c.fillRect(x0,y0,w,4*u);c.fillStyle=col;c.fillRect(x0,y0,w*clamp(e.hp/e.hp0,0,1),4*u)}
      if(e.hide&&d<2600)hT('Too low for missiles',q.x,q.y+s+20*u,13,HC.y,'center',SANS);
      if(!e.hide&&misN>0&&d<(e.D.air?4000:4600)){if(lockOK){hS(col,2.6,k=>k.arc(q.x,q.y,s*1.75,0,6.283));hT('LOCK',q.x,q.y+s*1.75+17*u,14,col,'center')}else if(lockT>.03){const r=s*1.75+(1-clamp(lockT/.8,0,1))*54*u;hS(HC.y,1.8,k=>{for(let i=0;i<4;i++){const a=i*1.5708+.3+lockT*2;k.moveTo(q.x+Math.cos(a)*r,q.y+Math.sin(a)*r);k.arc(q.x,q.y,r,a,a+.95)}})}}
    }else if(d<7000)hT(km(d),q.x,q.y+s+12*u,10.5,col,'center')}
  /* quad missiles: one ring per target; rockets: a cross where they land */
  if(wpn&&spw()==='quad'){let n=0;for(const e of enemies){if(e.state!=='alive'||e.ql<.03)continue;const q=hP(e.p,hO);if(!q.on)continue;const on=e.ql>=1,rr=(on?24:24+(1-e.ql)*46)*u;hS(on?HC.r:HC.y,on?2.6:1.7,k=>{k.moveTo(q.x,q.y-rr);k.lineTo(q.x+rr,q.y);k.lineTo(q.x,q.y+rr);k.lineTo(q.x-rr,q.y);k.closePath()});if(on)n++}if(n)hT(n+(n>1?' targets locked':' target locked'),cx,cy+126*u,15,HC.r,'center',SANS)}
  if(wpn&&spw()==='rocket'&&!onGround&&rocketAim(_rw)){const q=hP(_rw,hO);if(q.on)hS(spN?HC.y:HC.r,2.2,k=>{k.arc(q.x,q.y,15*u,0,6.283);for(const [i,j] of [[1,0],[-1,0],[0,1],[0,-1]]){k.moveTo(q.x+i*9*u,q.y+j*9*u);k.lineTo(q.x+i*24*u,q.y+j*24*u)}})}
  for(const a of allies){if(a.state!=='alive')continue;const d=a.p.distanceTo(PP);if(d<60)continue;const q=hP(a.p,hO);if(!q.on)continue;hS(HC.b,1.8,k=>{k.moveTo(q.x-7*u,q.y-15*u);k.lineTo(q.x,q.y-9*u);k.lineTo(q.x+7*u,q.y-15*u)});if(d<5000)hT(a.name,q.x,q.y-20*u,12.5,HC.b,'center',SANS)}
  const wps=RUN.kind==='free'&&!onGround?AIRPORTS.map(a=>({p:new THREE.Vector3(a.x,a.y+30,a.z),l:a.name})):MS.wps;
  for(const w of wps){const d=w.p.distanceTo(PP);if(RUN.kind==='free'&&d<1500)continue;const q=hP(w.p,hO);if(q.on){hS(HC.w,2,k=>{k.moveTo(q.x-8*u,q.y-22*u);k.lineTo(q.x+8*u,q.y-22*u);k.lineTo(q.x,q.y-10*u);k.closePath()});hT((w.l?w.l+'  ':'')+km(d),q.x,q.y-29*u,13,HC.w,'center',SANS)}else if(RUN.kind!=='free')edgeArrow(q.a,HC.w,km(d))}
  /* ---- sight, aim point, lead point ---- */
  if(!pDying&&!onGround){
    const b=hP(_rw.copy(PP).addScaledVector(noseD,900),{});
    if(!ckv&&b.on)hS(hitT>0?HC.y:HC.g,1.8,k=>{k.moveTo(b.x-18*u,b.y);k.lineTo(b.x-7*u,b.y);k.lineTo(b.x-3.5*u,b.y+5*u);k.lineTo(b.x,b.y);k.lineTo(b.x+3.5*u,b.y+5*u);k.lineTo(b.x+7*u,b.y);k.lineTo(b.x+18*u,b.y)});
    if(MA.use){const q=hP(_rw.copy(PP).addScaledVector(MA.d,900),hO);if(!q.b)hS(HC.w,1.6,k=>k.arc(q.x,q.y,13*u,0,6.283))}
    if(fight&&lk&&lk.state==='alive'){const d=lk.p.distanceTo(PP);if(d<1700){leadDir(lk,LEAD);const q=hP(_rw.copy(PP).addScaledVector(LEAD,900),hO);if(q.on){const on=noseD.angleTo(LEAD)<.03;hS(on?HC.y:HC.r,2,k=>{k.arc(q.x,q.y,9*u,0,6.283);k.moveTo(q.x+1.6*u,q.y);k.arc(q.x,q.y,1.6*u,0,6.283)});if(!ckv)hS('rgba(255,107,74,.5)',1,k=>{const p=hP(lk.p,{});k.moveTo(p.x,p.y);k.lineTo(q.x,q.y)})}}}
    if(hitT>0&&b.on)hS(HC.w,2,k=>{for(const [i,j] of [[-1,-1],[1,-1],[1,1],[-1,1]]){k.moveTo(b.x+i*12*u,b.y+j*12*u);k.lineTo(b.x+i*21*u,b.y+j*21*u)}})}
  /* ---- missiles on their way to you ---- */
  let live=0;for(const m of missiles){if(m.tgt!==ME)continue;live++;const d=m.p.distanceTo(PP),q=hP(m.p,hO),r=clamp(d/11,70,190)*u,bl=Math.floor(now/110)%2;if(q.on)hS(HC.r,2,k=>{k.moveTo(q.x-8*u,q.y+6*u);k.lineTo(q.x,q.y-8*u);k.lineTo(q.x+8*u,q.y+6*u);k.closePath()});if(bl||d>1400)hS(HC.r,5,k=>k.arc(cx,cy,r,q.a-.30,q.a+.30));hT(km(d),cx+Math.cos(q.a)*(r+24*u),cy+Math.sin(q.a)*(r+20*u)+4*u,12,HC.r,'center')}
  if(live&&Math.floor(now/160)%2){hT('MISSILE',cx,cy-112*u,30,HC.r,'center',MONO)}
  if(hurtT>0&&hurtD){const q=hP(hurtD,hO);hS(HC.r,3.5,k=>k.arc(cx,cy,104*u,q.a-.45,q.a+.45))}
  const wn=warnTxt;if(wn&&!live&&Math.floor(now/230)%3)hT(wn,cx,cy-112*u,26,wn==='STALL'?HC.y:HC.r,'center',MONO);
  /* ---- speed, height, heading ---- */
  if(!ckv){
    const dx=Math.min(286*u,W*.33),y0=Hh*.47,kmh=P.v*3.6,al=Math.max(0,P.y),agl=Math.max(0,P.y-ground(P.x,P.z)-(onGround?GEAR.H:0)),tape=(x,s,v,st,every)=>{const hh=74*u,px=11*u/st*1;c.save();c.beginPath();c.rect(x-14*u,y0-hh,28*u,hh*2);c.clip();hS(HC.g,1.3,k=>{for(let n=Math.floor((v-hh/px)/st);n<=(v+hh/px)/st+1;n++){if(n<0)continue;const y=y0-(n*st-v)*px;k.moveTo(x,y);k.lineTo(x+s*(n%every?5:10)*u,y)}});c.restore()};
    tape(cx-dx,1,kmh,20,5);tape(cx+dx,-1,al,20,5);
    hT(String(Math.round(kmh)),cx-dx-12*u,y0+9*u,29,HC.g,'right');hT('km/h',cx-dx-12*u,y0+27*u,11.5,HC.g,'right');hT(String(Math.round(al)),cx+dx+12*u,y0+9*u,29,HC.g,'left');hT('m',cx+dx+12*u,y0+27*u,11.5,HC.g,'left');
    const L=[];if(AC.M>.9)L.push('M '+AC.M.toFixed(2));if(Math.abs(gLoad-1)>1.2)L.push('G '+gLoad.toFixed(1));if(boostVis>.4)L.push('AB');else if(slowK2)L.push('BRAKE');if(gearT>.01)L.push(gearT>.99?'GEAR':'GEAR...');L.forEach((t,i)=>hT(t,cx-dx-12*u,y0+(50+i*18)*u,14,t[0]==='G'&&gLoad>7?HC.y:HC.g,'right'));
    if(agl<900&&!onGround){const lo=agl<60;hT('above ground '+Math.round(agl)+' m',cx+dx+12*u,y0+50*u,12.5,lo?HC.y:HC.g,'left',SANS)}
    if(MS.def&&MS.def.id==='radar'&&RUN.part===0){const sn=enemies.some(e=>e.type==='pantsir'&&e.state==='alive'&&e.seen);hT(sn?'They see you':'Hidden',cx+dx+12*u,y0+70*u,15,sn?HC.r:HC.g,'left',SANS)}
    const hd=((P.psi*57.29578)%360+360)%360,ty=30*u,hw=Math.min(170*u,W*.22);c.save();c.beginPath();c.rect(cx-hw,0,hw*2,60*u);c.clip();hS(HC.g,1.3,k=>{for(let n=Math.floor((hd-40)/5);n<=(hd+40)/5+1;n++){const x=cx+(n*5-hd)*4.6*u;k.moveTo(x,ty);k.lineTo(x,ty+(n%2?4:8)*u)}});
    for(let n=Math.floor((hd-40)/30);n<=(hd+40)/30+1;n++){const v=((n*30)%360+360)%360,x=cx+(n*30-hd)*4.6*u;hT({0:'N',90:'E',180:'S',270:'W'}[v]||String(v),x,ty-6*u,12.5,HC.g,'center')}c.restore();hS(HC.g,1.6,k=>{k.moveTo(cx-5*u,ty+20*u);k.lineTo(cx,ty+12*u);k.lineTo(cx+5*u,ty+20*u)})}
  /* ---- weapons and damage, bottom right ---- */
  if(!mob||fight){const x0=W-(mob?16:34)*u-(mob?0:0),y0=mob?96*u:Hh-34*u;if(!ckv||mob){const sx0=x0-40*u,sy0=y0-(mob?0:48*u),col=hull<30?HC.r:hull<62?HC.y:HC.g;c.save();c.translate(sx0,sy0);c.scale(u*.98,u*.98);c.lineWidth=5;c.strokeStyle='rgba(8,12,10,.45)';c.stroke(SIL);c.fillStyle=hull<30&&Math.floor(now/250)%2?'rgba(255,107,74,.35)':'rgba(8,12,10,.28)';c.fill(SIL);c.lineWidth=2;c.strokeStyle=col;c.stroke(SIL);c.restore();if(fight&&hull<99.5)hT(Math.ceil(hull)+'%',sx0,sy0+6*u,14,col,'center')
      if(fight&&!mob){const x1=x0-100*u;let y=y0-4*u;const row=(k,l,v,col2)=>{const w=(()=>{c.font='700 '+13*u+'px '+SANS;return Math.max(24*u,c.measureText(k).width+14*u)})();keycap(k,x1-w,y-4*u);hT(l,x1-w-12*u,y,15,col2,'right',SANS);if(v!==null)hT(v,x1-w-106*u,y,15,col2,'right');y-=30*u};
        row(K('flr'),'Flares',String(flrN),flrN?HC.g:HC.r);row(K('gun'),'Gun',String(ammo),ammo>150?HC.g:HC.r);const off='rgba(169,243,193,.48)';row(wpn?K('mis'):K('wpn'),SPW[spw()].name,String(spN),wpn?(spN?HC.g:HC.r):off);const yy=y;row(wpn?K('wpn'):K('mis'),'Missiles',null,wpn?off:misN?HC.g:HC.r);const kn=wpn?K('wpn'):K('mis'),kw=Math.max(24*u,(c.font='700 '+13*u+'px '+SANS,c.measureText(kn).width+14*u));
        for(let i=0;i<4;i++){const mx=x1-kw-116*u-i*13*u,on=i<misN,k=on?1:i===misN?misReload/6.5:0;c.fillStyle='rgba(8,12,10,.45)';c.fillRect(mx-3*u,yy-15*u,7*u,19*u);c.fillStyle=on?HC.g:'rgba(169,243,193,.45)';const h=17*u*k;c.fillRect(mx-2*u,yy+3*u-h,5*u,h)}}}}
  if(mob&&fight&&(drawOverlay.t=(drawOverlay.t||0)-dt)<=0){drawOverlay.t=.2;$('misbtn').textContent=wpn?(spw()==='quad'?'Quad ':'Rockets ')+spN:'Missile '+misN;$('wpnbtn').textContent=wpn?'Missiles':spw()==='quad'?'Quad':'Rockets';$('flrbtn').textContent='Flares '+flrN;$('firebtn').textContent='Gun '+ammo}
  emergency(c,u,W,Hh,cx,now,dt,ckv,mob);
  /* ---- objective, clock, score ---- */
  const o=MS.obj;let ox=(mob?18:34)*u,oy=(mob?196:42)*u;if(mob)oy=Hh-26*u;if(o&&RUN.kind!=='race'){const f=clamp(1-o.a/2.5,0,1);hT(o.t,ox,oy,19,f>0&&Math.floor(now/200)%2?HC.y:HC.w,'left',SANS);if(o.list){const n=MS.left(o.list);if(o.n!==undefined&&n<o.n)o.fl=1.4;o.n=n;if(o.fl>0)o.fl-=dt;hT(n+' of '+o.list.length+' left',ox,oy+(mob?-20:21)*u,15.5,o.fl>0?HC.y:HC.w,'left',SANS,500)}
    if(o.a<3.4&&!mob){c.globalAlpha=clamp(o.a*3,0,1)*clamp((3.4-o.a)*2,0,1);hT(o.t,cx,Hh*.225,38,HC.w,'center',BIG);c.globalAlpha=1}}
  if(RUN.kind==='race'){const n=gates.length;hT(mmss(RUN.clock),cx,96*u,44,HC.w,'center',NUM);hT('Gate '+Math.min(n,gatesN+1)+' of '+n,cx,118*u,16,HC.w,'center',SANS,500);if(RUN.dlT>0&&RUN.dl!==null){RUN.dlT-=dt;hT((RUN.dl<=0?'\u2212':'+')+Math.abs(RUN.dl).toFixed(2),cx,146*u,22,RUN.dl<=0?HC.g:HC.r,'center',NUM)}hT('Gold '+mmss(RACE.gold),ox,oy,17,RUN.clock<=RACE.gold?HC.y:'rgba(244,243,236,.55)','left',SANS);hT(S.raceBest?'Best '+mmss(S.raceBest):'No best time yet',ox,oy+21*u,15.5,HC.w,'left',SANS,500)}
  else if(fight&&!mob)hT(score.toLocaleString('en'),W-34*u,42*u,22,HC.w,'right',NUM);
  /* ---- what just happened ---- */
  let fy=Hh*.285;for(let i=0;i<FEED.length;i++){const f=FEED[i];f.a+=dt;if(f.a>2.8){FEED.splice(i,1);i--;continue}c.globalAlpha=clamp((2.8-f.a)*2.2,0,1)*(i?.7:1);const z=i?17:21+6*Math.max(0,1-f.a*7);hT(f.t+(f.pts?'  +'+f.pts:''),cx,fy,z,f.bad?HC.r:HC.w,'center',SANS);fy-=(i?22:29)*u}c.globalAlpha=1;
  /* ---- key help, radio ---- */
  const h=MS.hintO&&K(MS.hintO.t[0])?MS.hintO:null;if(h){c.globalAlpha=clamp(h.a*3,0,1);const hy=Hh*(ckv?.2:.71),k=K(h.t[0]);c.font='700 '+17*u+'px '+SANS;const tw=c.measureText(h.t[1]).width;c.font='700 '+13*u+'px '+SANS;const kw=k?Math.max(24*u,c.measureText(k).width+14*u):0;if(k)keycap(k,cx-(tw+kw+12*u)/2,hy);hT(h.t[1],cx-(tw+kw+12*u)/2+kw+12*u,hy,17,HC.w,'left',SANS);c.globalAlpha=1}
  if(S.mouse&&!MA.lock&&!mob&&DEV!=='pad'&&!h&&RUN.clock>1.5&&RUN.clock<16)hT('Click to steer with the mouse',cx,Hh*(ckv?.2:.71),16,HC.w,'center',SANS,500);
  subs(Hh-(mob?64:44)*u)}
function subs(y){const l=MS.line;if(!l||state==='pause')return;const c=ovx,u=hu,col={Stella:'#9fd6ff',Tower:'#d8e6a8','Red Kite':'#ff8d72',Wren:'#ffd59a',Moose:'#b9f0c8','Angel Six':'#ffffff'}[l.w]||HC.b;c.font='500 '+20*u+'px '+SANS;const L=wrap(l.t,Math.min(760*u,hW*.62));c.font='700 '+20*u+'px '+SANS;const nw=c.measureText(l.w+'  ').width;c.font='500 '+20*u+'px '+SANS;const w0=nw+c.measureText(L[0]).width,x=hW/2-w0/2;let yy=y-(L.length-1)*24*u;hT(l.w,x,yy,20,col,'left',SANS);L.forEach((t,i)=>{i?hT(t,hW/2,yy,20,HC.w,'center',SANS,500):hT(t,x+nw,yy,20,HC.w,'left',SANS,500);yy+=24*u})}

/* ---------- update ---------- */
const look=new THREE.Vector3(),dirV=new THREE.Vector3(),proj=new THREE.Vector3(),tipW=new THREE.Vector3();
const CM={f:new THREE.Vector3(0,0,-1),u:new THREE.Vector3(0,1,0),d:34,s:0,fresh:true,lk:0,ox:0,oy:0},_cu=new THREE.Vector3(),_cx=new THREE.Vector3();
const CT={hold:205};let slowK2=false,vapour=0,boostVis=0,shake=0,inWater=false,dripT=0,camOff=6.5;
const cs={x:0,y:0};
/* the jet flies itself during cut-scenes and after a mission: straight on, and over the mountains */
/* light, reflections and displays inside the cockpit */
function ckUpd(dt){
    ckCam.fov=camera.fov;ckCam.aspect=camera.aspect;ckCam.updateProjectionMatrix();
    ckSun.position.copy(sunDir).applyQuaternion(qInv.copy(jet.g.quaternion).invert()).multiplyScalar(2.6);{const y=ckSun.position.y/2.6,u=CKU,on=sstep(-.06,.10,y);ckSun.userData.k=on;u.uSd.value.copy(ckSun.position).normalize();ckSun.position.add(CKC);u.uJ.value.setFromMatrix4(jet.g.matrixWorld)}ckSun.color.copy(sunLight.color);ckShade+=(sunShade(P.x,P.y,P.z)-ckShade)*(1-Math.exp(-dt*5));ckSun.intensity=sunLight.intensity*.8*ckShade*ckSun.userData.k;ckSun.castShadow=ckSun.intensity>.01;ckSun.shadow.autoUpdate=false;ckSun.shadow.needsUpdate=(ckShT^=1)===1||CM.fresh;CKU.uSc.value.copy(sunLight.color).multiplyScalar(sunLight.intensity*ckShade);ckAmb.intensity=ckNight.n?.006:.10+.05*ckSun.intensity;
    updInstruments(dt);if((hudTk-=dt)<=0){hudTk=.04;drawHUD()}if((mfdTk-=dt)<=0){mfdTk=.034;drawMFD()}}
const _au=new THREE.Vector3();function autoDir(){if(Math.abs(P.x-route(P.z))<190&&P.y<330){const z=P.z-P.v*1.6;let g=0;for(let k=1;k<6;k++)g=Math.max(g,ground(route(P.z-P.v*k*.5),P.z-P.v*k*.5));_au.set(route(z),P.y+clamp(g+75-P.y,-40,120),z).sub(PP);if(Math.cos(P.psi)>.2)return _au.normalize()}let g=0;for(const d of [200,500,900,1500,2300])g=Math.max(g,ground(P.x+Math.sin(P.psi)*d,P.z-Math.cos(P.psi)*d)-d*.12);const up=clamp((g+(CIN.on?60:240)-P.y)/500,-.06,.6);return _au.set(Math.sin(P.psi),up,-Math.cos(P.psi)).normalize()}
function update(dt,raw){
  const play=state==='play',fly=play||state==='timeup'||state==='over'&&jet.g.visible,auto=fly&&(!play||CIN.on||KC.on||MS.done||EJ.on);if(play)EJ.poll(raw);SYS.step(dt,raw);
  GP.poll();let ix=0,iy=0;MA.use=false;
  if(play&&!auto){
    const kx=(keys.ArrowRight||keys.KeyD?1:0)-(keys.ArrowLeft||keys.KeyA?1:0)+sx,ky=((keys.ArrowUp||keys.KeyW?1:0)-(keys.ArrowDown||keys.KeyS?1:0)+sy)*(S.inv?-1:1);
    ix=clamp(kx+GP.x,-1,1);iy=clamp(ky+GP.y*(S.inv?-1:1),-1,1);if(ix||iy)MA.kb=.3;else if(MA.kb>0)MA.kb-=dt;
    if(MA.lock){const s=.00115*(S.sens||1)*(camera.fov/62);if(MA.dx||MA.dy){if(MA.kb<=0){camera.updateMatrixWorld();_cu.setFromMatrixColumn(camera.matrixWorld,1);_cx.setFromMatrixColumn(camera.matrixWorld,0);MA.d.applyAxisAngle(_cu,-MA.dx*s*1.7).applyAxisAngle(_cx,-MA.dy*s*1.7*(S.inv?-1:1)).normalize();const a=MA.d.angleTo(dirV);if(a>1.25){_ax.crossVectors(dirV,MA.d).normalize();MA.d.copy(dirV).applyAxisAngle(_ax,1.25)}}}MA.use=MA.kb<=0&&P.y>-1}
    MA.dx=MA.dy=0;if(!MA.use)MA.d.copy(dirV).lerp(noseD,.6).normalize();
    if(pDying){const t=performance.now()/1000+(SYS.dy||0);ix=clamp(ix*.25+.40*(SYS.sg||1)+.36*Math.sin(t*1.7),-1,1);iy=clamp(iy*.25-.10+.30*Math.sin(t*1.15),-1,1);MA.use=false}
    if(MA.use&&onGround){const dy=Math.atan2(Math.sin(Math.atan2(MA.d.x,-MA.d.z)-P.psi),Math.cos(Math.atan2(MA.d.x,-MA.d.z)-P.psi));ix=clamp(dy*3,-1,1);iy=clamp((Math.asin(clamp(MA.d.y,-1,1))-.035)*8,0,1);MA.use=true}
  }
  const boosting=play&&!auto&&!pDying&&P.y>-1&&!!(keys.ShiftLeft||keys.ShiftRight||tBoost||GP.acc>.3);slowK2=play&&!auto&&!!(keys.KeyQ||keys.KeyB||tBrake||GP.brk>.3);
  boostVis+=((boosting&&AC.eng>.5?1:0)-boostVis)*(1-Math.exp(-dt*6));
  const FM=play,phys=fly&&(P.y>=0||onGround);
  if(FILM.on)FILM.drive(dt);
  else if(EJ.on)EJ.step(dt,raw);
  else if(fly){
    if(phys)flyPhys(dt,ix,iy,boosting,FM,auto);
    else{if(MA.use){const D=MA.d,dp=Math.atan2(Math.sin(Math.atan2(D.x,-D.z)-P.psi),Math.cos(Math.atan2(D.x,-D.z)-P.psi));ix=clamp(dp*2,-1,1);iy=clamp((Math.asin(D.y)-P.gam)*3,-1,1)}moveStick(dt,ix,iy);
      P.phi+=(ix*1.2-P.phi)*(1-Math.exp(-dt*4.5));P.psi+=Math.sin(P.phi)*dt*.95;P.gam+=(iy*.6-P.gam)*(1-Math.exp(-dt*2.6));P.v+=(84-P.v)*(1-Math.exp(-dt*1.6))}
    dirV.set(Math.sin(P.psi)*Math.cos(P.gam),Math.sin(P.gam),-Math.cos(P.psi)*Math.cos(P.gam));
    P.x+=dirV.x*P.v*dt;P.y+=dirV.y*P.v*dt;P.z+=dirV.z*P.v*dt;
    if(FM){
      const g0=H(P.x,P.z);
      if(onGround){const [sf,ap]=surfAt(P.x,P.z);P.y=g0+GEAR.H;
        if(sf===0&&P.v>6)endRun('You ran off the airfield',true);
        else{if(sf===1&&P.v>4)shake=Math.max(shake,.05+P.v*.002);wheelRot+=P.v*dt;
          if(P.v<1.5&&sf===2&&!landedHere){landedHere=true;landings++;hull=100;SYS.reset();feed('Stopped at '+ap.name)}}}
      else if(P.y>-.3){const clr=gearT>.97?GEAR.H:GEAR.belly;
        if(P.y<g0+clr){const [sf]=surfAt(P.x,P.z),vsp=P.v*Math.sin(P.gam);
          if(auto){P.y=g0+clr+1;P.gam=Math.max(P.gam,.06)}
          else if(gearT>.97&&sf>0&&vsp>-5.5&&Math.abs(P.phi)<.42&&P.gam>-.18){onGround=true;P.y=g0+GEAR.H;P.gam=0;touchdown(vsp)}
          else endRun(pDying?SYS.why||'You were shot down':gearT<.97&&sf>0?'You landed with the wheels up':sf>0?'You hit the runway too hard':'You flew into the ground',true)}}
    }
    const nowIn=P.y<0;
    if(nowIn!==inWater){splash(P.x,P.z,P.v,nowIn,dirV.x,dirV.z);AUD.play('crash',{g:.6,cut:nowIn?700:5000});if(nowIn){P.v*=.72;shake=Math.max(shake,.45)}else dripT=1.2;inWater=nowIn}
    if(!nowIn&&P.y<8&&H(P.x,P.z)<0&&Math.random()<1-P.y/8){spCol.copy(sunLight.color).multiplyScalar(.55).addScalar(.45).multiplyScalar(AU.uDayK.value);for(let i=0;i<2;i++)emit(sprayP,false,P.x-dirV.x*9+rand(-2,2),.3,P.z-dirV.z*9+rand(-2,2),rand(-3,3)-dirV.x*20,rand(4,11)*(1-P.y/9),rand(-3,3)-dirV.z*20,rand(1.5,3.5),rand(.6,1.1),.6)}
    if(nowIn){const nz=tipW.set(0,0,8).applyMatrix4(jet.g.matrixWorld);for(let i=0;i<2;i++)emit(bubP,true,nz.x+rand(-.6,.6),nz.y+rand(-.6,.6),nz.z+rand(-.6,.6),rand(-1,1),rand(1,3),rand(-1,1),rand(.25,.7),rand(1,2),.85)}
    if(dripT>0){dripT-=dt;spCol.copy(sunLight.color).multiplyScalar(.55).addScalar(.45).multiplyScalar(AU.uDayK.value);emit(sprayP,false,P.x+rand(-5,5),P.y+rand(-1,1),P.z+rand(-3,3),dirV.x*P.v*.5,rand(-2,2),dirV.z*P.v*.5,rand(.8,2),.5,.5*dripT)}
    jet.g.position.set(P.x,P.y,P.z);
    if(phys)jet.g.quaternion.set(...AC.q);else{P.the=P.gam+iy*.05;jet.g.rotation.set(P.the,-P.psi,-P.phi)}noseD.set(0,0,-1).applyQuaternion(jet.g.quaternion);
    gLoad+=((phys?AC.nz:1)-gLoad)*(1-Math.exp(-dt*12));
    /* blood leaves the head slowly in a hard pull, and comes back when you let go */
    const gm=auto?0:inCk()?.58:.30;FX2.g+=(clamp((gLoad-6.2)/1.3,0,1)*gm-FX2.g)*(1-Math.exp(-dt/(gLoad>6.2?3.4:.7)));FX2.red+=(clamp((-gLoad-1.6)/1.2,0,1)*gm-FX2.red)*(1-Math.exp(-dt/1.4));
  }
  updGear(dt);thrT=onGround?thrT:AC.eng;
  const kk=1-Math.exp(-dt*8);cs.x+=(STK.x-cs.x)*kk;cs.y+=(STK.y-cs.y)*kk;
  jet.ail[0].rotation.x=-cs.x*.45;jet.ail[1].rotation.x=cs.x*.45;jet.stab[0].rotation.x=-cs.y*.3-cs.x*.12;jet.stab[1].rotation.x=-cs.y*.3+cs.x*.12;
  const bed=H(P.x,P.z),gH=Math.max(bed,0),agl=P.y-gH,bagl=P.y-bed;
  PP.set(P.x,P.y,P.z);PV.copy(dirV).multiplyScalar(state==='menu'||state==='crashed'?0:P.v);
  let firing=false;
  if(play&&jet.g.visible&&!EJ.on){
    if(pDying){const nr=pDyT<1.4||view==='cockpit';burnEmit(jet.g,PV,nr?120:36,dt,nr);if((pDyT-=dt)<=0)endRun(SYS.why||'You were shot down',true)}
    else if(SYS.fire&&!SYS.sim)burnEmit(jet.g,PV,SYS.ext>0?6:view==='cockpit'?40:13,dt,false);
    else if(hull<62){_t.set(0,0,7.6).applyMatrix4(jet.g.matrixWorld);smokeOn(jet.g,_t,.8,false)}
    firing=!pDying&&!auto&&S.mode!=='race'&&!onGround&&!!(keys.Space||tFire||GP.gun)&&ammo>0&&P.y>-1;tFireOn=firing;if(stkTrig)stkTrig.position.z=firing?-.022:-.03;
    etT+=dt;fuel=Math.max(1400,fuel-dt*(.4+thrT*1.6+boostVis*5));
    if(firing){gunAcc+=dt*50;jet.g.updateMatrixWorld();_se.copy(noseD);
      /* the gun computer trims the last bit of aim for you */
      if(lockTgt&&lockTgt.state==='alive'&&lockTgt.p.distanceTo(PP)<1600){leadDir(lockTgt,LEAD);const a=LEAD.angleTo(noseD);const w=lockTgt.D.air?.055:.075;if(a<w)_se.lerp(LEAD,.9*(1-a/(w*1.5))).normalize()}
      while(gunAcc>=1&&ammo>0){gunAcc--;ammo--;ST.shots++;_t.copy(GUN.at).applyMatrix4(jet.g.matrixWorld);fireBullet(_t,_se,1050,PV,'p',.0032);
        /* several shells leave within one frame: spread them along the line instead of stacking them */
        const b=bullets[bullets.length-1];b.p.addScaledVector(b.v,dt*gunAcc*.9*clamp(1-gunAcc,0,1)+dt*Math.random()*.3).addScaledVector(PV,-dt*.2);b.tr=ST.shots%3===0}shake=Math.max(shake,.10);if((GP.rt=(GP.rt||0)-dt)<=0){GP.rt=.1;GP.rumble(.15,.45,110)}}else gunAcc=0;
    if(S.mode==='dogfight'&&!auto)updLock(dt);else MSLD=1e9;updFlares(dt);
    if(misN<4&&(misReload+=dt)>6.5){misReload=0;misN++;const m=jet.mis.find(q=>!q.visible);if(m)m.visible=true;if(misN===1)AUD.play('clack',{g:.5,ui:1})}
    if(ammo<=0&&!firing){ammo=900;feed('Gun reloaded')}
  }else tFireOn=false;
  GUN.update(firing,dt);if(!FILM.on){updUnits(dt);updFlak(dt);updSpecial(dt)}updBullets(dt);if(!FILM.on)updMissiles(dt);updDebris(dt);updFrag(dt);updShock(dt);RIB.update(dt);WX.update(dt,raw);pUpdate(FIRE,dt,true);pUpdate(SMOKE,dt,false);if(FX.ok){updWrecks(dt);updBlasts(dt);fbUpdate(SMK,dt);fbUpdate(FLM,dt);fbUpdate(BOOM,dt)}updFireLights();
  boomL*=Math.exp(-dt*(boomL>9?6:2.2));boomLight.intensity=boomL*AU.uFx.value*1.1;if(hitFlash>0)hitFlash-=dt;
  if(play){
    topSpd=Math.max(topSpd,P.v*3.6);if(!CIN.on&&!MS.done&&!EJ.on)RUN.clock+=dt;
    if(!auto&&P.y<bed+2.2&&state==='play'&&P.y<0)endRun('You hit the riverbed',true);
    if(RUN.kind==='race')raceStep(dt);
    /* far outside the play area the mission is lost */
    const tooLow=!onGround&&!(gearT>.9&&onAirport(P.x,P.z,700))&&(P.y<0?bagl<7:pullUp());
    warnTxt=pDying||auto?'':stallT>.4?'STALL':tooLow?'PULL UP':'';
    if(warnTxt&&(lockBeep2-=dt)<=0){lockBeep2=warnTxt==='STALL'?.34:.5;if(warnTxt==='STALL')AUD.tone(420,.17,'square',.05);else{AUD.tone(760,.12,'square',.05);AUD.tone(560,.16,'square',.05,.13);AUD.warn('Jet|Pull up. Pull up.')}}
  }
  MS.step(raw);if(MS.done&&play){if(RUN.doneT>4.4)showOver()}
  if((state==='crashed'||state==='timeup')&&(overT-=dt)<=0)showOver();
  /* jet effects */
  if(jet.g.visible){
    const cold=state==='menu',thr2=cold?.05:.35+boostVis*.65;
    jet.flame.scale.set(1,1,1.2+boostVis*7.5);jet.flameMat.uniforms.uI.value=cold?0:.25+boostVis*1.2;jet.flameMat.uniforms.uT.value=performance.now()/1000;
    jet.disc.material.color.setRGB(.5+thr2*2.5,.2+thr2*1.2,.06+thr2*.4).multiplyScalar(AU.uFx.value*(cold?.35:1.6));
    jet.glow.material.opacity=boostVis*(AU.uNight.value>.5?.75:.20);jet.glow.scale.setScalar(3.4+boostVis*2.6);jet.flame.visible=jet.glow.visible=P.y>-.5;
    jet.strobe.visible=(performance.now()%1300)<80;
    const vt=play&&P.y<5000?clamp((Math.abs(gLoad)-3)/2.6,0,1.2):0;updVapour(dt);
    vapour+=(vt-vapour)*(1-Math.exp(-dt*4));jet.g.updateMatrixWorld();
    updTrail(trails[0],tipW.copy(jet.tipL).applyMatrix4(jet.g.matrixWorld),vapour);updTrail(trails[1],tipW.copy(jet.tipR).applyMatrix4(jet.g.matrixWorld),vapour);
  }
  updFx(dt);

  /* camera */
  let done=false;if(play&&CIN.on)done=CIN.cam(dt,raw);else if(play&&EJ.on)done=EJ.cam(dt,raw);else if(play&&KC.on)done=KC.cam(dt,raw);
  if(!done){
  const fovT=baseFov+boostVis*(inCk()?2:4)+clamp((P.v-120)/230,0,1)*(play?(inCk()?3:15):0)+(inCk()?1:0);camera.fov+=(fovT-camera.fov)*(1-Math.exp(-dt*(CM.fresh?90:3)));camera.updateProjectionMatrix();
  if(state==='menu'){
    /* the jet on the runway, seen from low down, with the mountains behind it */
    orbit+=dt*.05;const a=UI.shot,k=Math.sin(orbit*1.3),F=_cu.set(Math.sin(P.psi),0,-Math.cos(P.psi)),R=_cx.set(Math.cos(P.psi),0,Math.sin(P.psi));camera.fov=40;camera.updateProjectionMatrix();
    camera.position.copy(PP).addScaledVector(F,-15.6+k*1.1).addScaledVector(R,9.0+k*1.7);camera.position.y=P.y-1.35+.25*Math.sin(orbit);look.copy(PP).addScaledVector(F,9).addScaledVector(R,-1.2-6.6*Math.min(1,innerWidth/innerHeight/1.6));look.y+=1.5;camera.up.set(0,1,0);camera.lookAt(look);
  }else if(state==='over'&&jet.g.visible||state==='timeup'||play&&MS.done){
    orbit+=dt*.16;const r=play||state==='timeup'?34:27;_t.set(P.x+Math.sin(orbit-P.psi)*r,P.y+3.5+Math.sin(orbit*.7)*4,P.z+Math.cos(orbit-P.psi)*r);if(CM.end)camera.position.copy(_t);else{camera.position.lerp(_t,1-Math.exp(-dt*3));camera.position.addScaledVector(PV,dt);if(camera.position.distanceTo(_t)<2)CM.end=true}
    camera.position.y=Math.max(camera.position.y,ground(camera.position.x,camera.position.z)+3);camera.up.set(0,1,0);camera.lookAt(P.x,P.y,P.z);
  }else if(state==='crashed'||state==='over'){
    if(crashFollow){const p=crashFollow.o.position;_t.copy(camera.position).sub(p);const dl=_t.length();_t.multiplyScalar(clamp(dl,85,135)/Math.max(dl,1)).add(p);_t.y=Math.max(_t.y,p.y+10,H(_t.x,_t.z)+6);
      camera.position.lerp(_t,1-Math.exp(-dt*2));camera.lookAt(p)}else camera.lookAt(crashP);
  }else if(view==='cockpit'){
    jet.g.updateMatrixWorld();CM.end=false;let hy=0,hx=0;
    if(lookAtTgt()){_t.copy(lockTgt.p).sub(PP).applyQuaternion(qInv.copy(jet.g.quaternion).invert());hy=clamp(-Math.atan2(_t.x,-_t.z),-1.9,1.9);hx=clamp(Math.atan2(_t.y,Math.hypot(_t.x,_t.z)),-.4,1.1)}else if(MA.use&&!onGround){_t.copy(MA.d).applyQuaternion(qInv.copy(jet.g.quaternion).invert());hy=clamp(-Math.atan2(_t.x,-_t.z),-.7,.7)*.75;hx=clamp(Math.atan2(_t.y,-_t.z),-.3,.6)*.75}
    hy-=GP.rx*1.3;hx+=GP.ry*-.7;const hk=1-Math.exp(-dt*7);CM.ox+=(hy-CM.ox)*hk;CM.oy+=(hx-CM.oy)*hk;
    headE.set(-.125-cs.y*.035-Math.max(0,gLoad-1)*.004+CM.oy,-cs.x*.17+CM.ox,-cs.x*.035);headQ.setFromEuler(headE);
    ckCam.position.copy(EYE);ckCam.position.y+=.042*gearT-cs.y*.015-Math.max(0,gLoad-1)*.005;ckCam.quaternion.copy(headQ);/* the head-up picture is focused far away: it moves with the eye */hudPl.position.set(ckCam.position.x,ckCam.position.y,ckCam.position.z-.68);
    camera.position.copy(ckCam.position).applyMatrix4(jet.g.matrixWorld);camera.quaternion.copy(jet.g.quaternion).multiply(headQ);
    if(!RM&&(boostVis>.05||tFireOn)){const k=boostVis*.004+(tFireOn?.0016:0);ckCam.position.x+=rand(-k,k);ckCam.position.y+=rand(-k,k)}
    ckUpd(dt);
  }else{
    CM.end=false;camOff+=((P.y<-1?2.2:6)-camOff)*(1-Math.exp(-dt*3));
    /* the camera flies behind the jet: it follows the flight path with a short delay, goes round with loops, stays level in rolls,
       drops back when the engines push and closes in when you brake. With the mouse it looks where you aim, with V it looks at the target */
    if(CM.fresh){CM.f.copy(dirV);CM.u.set(0,1,0);CM.fresh=false;CM.lk=0}
    look.copy(dirV).multiplyScalar(.62).addScaledVector(noseD,.38).normalize();let rt=5.5;if(MA.use){look.lerp(MA.d,onGround?.35:.72).normalize();rt=11}
    const lt=lookAtTgt();if(lt){_t.copy(lockTgt.p).sub(PP).normalize();look.copy(_t);rt=6}else if(Math.abs(GP.rx)+Math.abs(GP.ry)>.1){look.applyAxisAngle(CM.u,-GP.rx*2.4);_t.crossVectors(look,CM.u).normalize();look.applyAxisAngle(_t,-GP.ry*.9)}
    CM.f.lerp(look,1-Math.exp(-dt*rt));if(CM.f.lengthSq()<.02)CM.f.copy(look);CM.f.normalize();
    CM.u.addScaledVector(CM.f,-CM.u.dot(CM.f));if(CM.u.lengthSq()<1e-4)CM.u.set(0,1,0).addScaledVector(CM.f,-CM.f.y);CM.u.normalize();
    const sg=MA.use||lt||_cu.set(0,1,0).applyQuaternion(jet.g.quaternion).y>.4||CM.u.y>=0?1:-1;_cu.set(0,sg,0).addScaledVector(CM.f,-sg*CM.f.y);const ul=_cu.length();
    if(ul>.04){_cu.divideScalar(ul);const an=Math.atan2(_cx.crossVectors(CM.u,_cu).dot(CM.f),clamp(CM.u.dot(_cu),-1,1));CM.u.applyAxisAngle(CM.f,an*(1-Math.exp(-dt*3.4*sstep(.04,.6,ul))))}
    CM.d+=((30+clamp(FX2.acc*.62,-5,8)+clamp(P.v/340,0,1.2)*7-CM.d))*(1-Math.exp(-dt*2.4));CM.s+=((MA.use?0:gLoad-1)*.32-CM.s)*(1-Math.exp(-dt*4));
    camera.position.set(P.x,P.y,P.z).addScaledVector(CM.f,-CM.d).addScaledVector(CM.u,camOff+CM.s);
    {/* over ridges and treetops the camera starts to rise before it gets there, and never jumps */const x=camera.position.x,z=camera.position.z,y=camera.position.y,g0=H(x,z)+3,ga=Math.max(H(lerp(x,P.x,.3),lerp(z,P.z,.3)),H(lerp(x,P.x,.6),lerp(z,P.z,.6)))+3.5,need=clamp(Math.max(g0-y,ga-lerp(y,P.y,.45)),0,60);CM.gl=CM.gl||0;CM.gl+=(need-CM.gl)*(1-Math.exp(-dt*(need>CM.gl?9:2.2)));if(CM.gl<.004)CM.gl=0;camera.position.y=Math.max(y+CM.gl,g0-1.8)}
    camera.position.y=P.y<0?Math.min(camera.position.y,-.9):Math.max(camera.position.y,1.2);
    camera.up.copy(CM.u);look.set(P.x,P.y,P.z).addScaledVector(CM.f,30).addScaledVector(CM.u,2);if(camera.position.distanceToSquared(look)>1)camera.lookAt(look);camera.up.set(0,1,0);
    if(!lt)camera.rotateZ(-.27*Math.sin(P.phi)*sg*(MA.use?.45:1));
  }}
  if(!play&&state!=='pause')CM.fresh=true;
  /* shaking: hits, explosions, buffet, rough ground, afterburner */
  if(shake>0){if(!RM&&raw>0&&!KC.on){const k=Math.min(shake,1.1)*(inCk()?.010:.016),w=performance.now()/1000;camera.rotateX(k*(Math.sin(w*67)*.6+Math.sin(w*103+1)*.4));camera.rotateY(k*(Math.sin(w*59+2)*.6+Math.sin(w*97)*.4));camera.rotateZ(k*.6*Math.sin(w*47+4))}shake=Math.max(0,shake-raw*Math.max(.7,shake*3.2))}
  jet.pit.visible=!inCk()&&!EJ.on;camera.updateMatrixWorld();
  if(Math.abs(camera.position.y-SKYL.alt)>Math.max(250,SKYL.alt*.25))drawSky(Math.max(50,camera.position.y));
  sky.position.copy(camera.position);trU.uView.value.set(innerWidth,innerHeight);
  drawOverlay(raw);

  /* world streaming */
  updTiles(dt);updTrees();updGrass();updTreeShadow();updLamps();updAirports();if(play)updMinimap();
  water.position.set(Math.round(camera.position.x/200)*200,0,Math.round(camera.position.z/200)*200);
  if(!simpleWater){water.material.uniforms.time.value+=dt*.6;water.material.uniforms.eye.value.copy(camera.position)}
  AU.uTime.value+=dt;
  const camUnder=camera.position.y<0;AU.uUnder.value=camUnder?1:0;
  if(underside){underside.visible=camUnder;underside.position.set(water.position.x,0,water.position.z)}
  updWaterFx(dt);updCars(dt);LIFE.update(dt);
  sunLight.position.copy(jet.g.position).addScaledVector(sunDir,400);sunLight.target.position.copy(jet.g.position);
  if(FILM.on&&FILM.foc){sunLight.position.copy(FILM.foc).addScaledVector(sunDir,400);sunLight.target.position.copy(FILM.foc)}
  if(KC.on){sunLight.position.copy(KC.l).addScaledVector(sunDir,400);sunLight.target.position.copy(KC.l)}

  /* sound */
  const li=AUD.lis;li.p=camera.position;_sr.setFromMatrixColumn(camera.matrixWorld,0);li.r.x=_sr.x;li.r.y=_sr.y;li.r.z=_sr.z;
  {let d=1e9,ho=null;const L=FILM.on?Object.values(FILM.cast):allies;for(const a of L)if(a.type==='seahawk'&&a.g.visible){const q=a.p.distanceTo(camera.position);if(q<d){d=q;ho=a}}AUD.hd=ho?clamp(55/(d+18),0,1)*(state==='play'?1:0):0;AUD.hc=clamp(12000*Math.exp(-d/420),350,12000)}
  AUD.frame({br:SYS.br,brr:SYS.brr,hb:SYS.hb,hbr:SYS.hbr,flap:EJ.on&&EJ.sep?.35+.65*EJ.o:0,rot:AUD.hd,rotc:AUD.hc,on:EJ.on&&!FILM.on?.0:!fly||state==='over'||FILM.on&&!FILM.meOn?0:FILM.on&&!FILM.pit?clamp(75/Math.max(1,camera.position.distanceTo(PP)),.04,1):1,ck:inCk(),eng:clamp(AC.eng,0,1),ab:boostVis,v:P.v,q:AC.qb,buf:play?AC.buf:0,under:camUnder,gun:firing,aa:play?aaGun:0,rain:WX.a,seek:play&&!auto&&lockTgt&&S.mode==='dogfight'&&misN>0?(lockOK?1:lockT>.05?.35:0):0},raw);AUD.musicFrame(raw);
}
let lockBeep2=0;const inCk=()=>FILM.pit||view==='cockpit'&&(state==='play'||state==='pause')&&!CIN.on&&!KC.on&&!MS.done&&!EJ.on;
const lookAtTgt=()=>(keys.KeyV||GP.look)&&lockTgt&&state==='play'&&!pDying;
/* warns when the path you are on ends in a mountain within the next seconds */
function pullUp(){if(P.v<60)return false;const t0=2.1;for(let k=1;k<=4;k++){const t=t0*k/4;if(P.y+PV.y*t<ground(P.x+PV.x*t,P.z+PV.z*t)+3)return true}return false}

/* ---------- menus: one list at a time, driven by mouse, arrow keys or controller ---------- */
const OPT={tod:['golden','morning','midday','storm','night'],diff:['cadet','pilot','ace'],mouse:[true,false],sens:[.4,.55,.7,.85,1,1.2,1.45,1.75,2.1,2.6],fly:['real','easy'],inv:[false,true],cine:[true,false],fps:['steady','max'],view:['chase','cockpit'],q:['ultra','high','fast'],music:[0,.1,.2,.3,.4,.5,.6,.7,.8,.9,1],sfx:[0,.1,.2,.3,.4,.5,.6,.7,.8,.9,1],voice:[0,.1,.2,.3,.4,.5,.6,.7,.8,.9,1],fs:[false,true],paint:PAINTS.map(p=>p.id),spw:['quad','rocket']};
const OTX={tod:{golden:'Evening',morning:'Morning',midday:'Midday',storm:'Storm',night:'Night'},diff:{cadet:'Cadet',pilot:'Pilot',ace:'Ace'},mouse:{true:'On',false:'Off'},fly:{real:'Real jet',easy:'Easy'},inv:{false:'Climb',true:'Dive'},cine:{true:'On',false:'Off'},fps:{steady:'Steady 60',max:'As fast as it goes'},view:{chase:'Behind the jet',cockpit:'Cockpit'},q:{ultra:'Ultra',high:'High',fast:'Fast'},fs:{true:'On',false:'Off'},paint:Object.fromEntries(PAINTS.map(p=>[p.id,p.name])),spw:{quad:'Quad missiles',rocket:'Rockets'}};
const isFS=()=>!!(document.fullscreenElement||document.webkitFullscreenElement);
const UI={cur:'menu',from:[],shot:0,sel:null,setup:'free',
  items(){return [...$(this.cur).querySelectorAll('.f')].filter(b=>!b.hidden&&!b.disabled&&b.offsetParent)},
  mark(e){document.querySelectorAll('.cur').forEach(b=>b!==e&&b.classList.remove('cur'));this.el=e;if(!e)return;e.classList.add('cur');if(document.activeElement!==e)e.focus({preventScroll:true});const d=e.dataset.d||'';if(this.cur==='menu')$('mdesc').textContent=d;if(this.cur==='settings')$('sdesc').textContent=d;if(e.classList.contains('mis')){const id=e.id.slice(3);if(this.sel!==id){this.sel=id;this.refresh()}}},
  focus(id){const e=id?$(id):null,L=this.items();this.mark(e&&!e.hidden?e:L.find(b=>b.classList.contains('on'))||L[0])},
  move(d){const L=this.items(),i=L.indexOf(this.el);if(!L.length)return;const n=L[(Math.max(i,d<0?0:-1)+d+L.length)%L.length];this.mark(n);n.scrollIntoView({block:'nearest'});AUD.play('click',{g:.16,ui:1,rate:1.15})},
  side(d){const e=this.el;if(e&&e.dataset.set)this.step(e.dataset.set,d);else if(this.cur==='missions'){e&&e.classList.contains('mis')?d>0&&!$('bGo').disabled&&this.focus('bGo'):d<0&&this.focus()}else this.move(d)},
  ok(){if(this.el)this.el.click()},
  open(id){this.from.push([this.cur,this.el&&this.el.id]);show(id);this.refresh();this.focus();AUD.play('clack',{g:.3,ui:1})},
  back(){if(this.cur==='pause'){pause(false);return}if(this.cur==='menu'||this.cur==='over')return;const f=this.from.pop()||['menu'];show(f[0]);this.refresh();this.focus(f[1]);AUD.play('clack',{g:.25,ui:1,rate:.85})},
  val(k){return k==='fps'?S.fps||'steady':k==='voice'?(S.voice===undefined?.8:S.voice):k==='cine'?S.cine!==false:k==='fs'?isFS():k==='paint'?S.paint||'fleet':k==='spw'?spw():k==='tod'?(this.setup==='endless'?S.endTod||'golden':S.tod0||'golden'):S[k]},
  step(k,d){const L=OPT[k];let i=L.indexOf(this.val(k));if(i<0)i=0;i=k==='music'||k==='sfx'||k==='voice'||k==='sens'?clamp(i+d,0,L.length-1):(i+d+L.length)%L.length;const v=L[i];AUD.play('click',{g:.3,ui:1});
    if(k==='fs')toggleFS();else if(k==='tod'){if(this.setup==='endless')S.endTod=v;else{S.tod0=v;if(state==='menu'){S.tod=v;setTimeout(()=>{setTOD();if(S.q==='fast')buildTerrain()},20)}}}else{S[k]=v;if(k==='paint')applyPaint();if(k==='view')setView(v);if(k==='music'){AUD.vol.music=v*.85}if(k==='sfx'){AUD.vol.sfx=v*1.1;AUD.setVol()}if(k==='voice'){AUD.vol.voice=v*2.6;AUD.setVol();AUD.voice('Rook|Morning, One. I\u2019m on your right.')}if(k==='q'){document.body.style.cursor='wait';setTimeout(()=>{applyQuality();document.body.style.cursor=''},30)}}
    saveS();this.refresh()},
  pick(id){this.sel=id;S.last=id;saveS()},
  open1(i){return i<2||S.all||!!(S.prog&&(S.prog[MISS[i].id]||S.prog[MISS[i-1].id]))},
  nextId(){const p=S.prog||{},m=MISS.find((m,i)=>!p[m.id]&&this.open1(i));return m?m.id:null},
  refresh(){
    const p=S.prog||{},nid=this.nextId(),nm=MISS.find(m=>m.id===nid);$('mgo').textContent=nm?(nid===MISS[0].id?'Start':'Continue'):'Fly again';$('mgo').dataset.d=nm?'Mission '+(MISS.indexOf(nm)+1)+': '+nm.name:'All missions are done. Go for the S grades.';
    document.querySelectorAll('[data-set]').forEach(b=>{const k=b.dataset.set,v=this.val(k);b.lastElementChild.textContent='';const t=document.createElement('span');t.textContent=OTX[k]?OTX[k][v]:k==='sens'?OPT.sens.indexOf(v)+1:Math.round(v*10);b.lastElementChild.append(t)});
    if(this.cur==='missions'){if(!this.sel)this.sel=nid||MISS[0].id;const L=$('mlist');if(!L.children.length)MISS.forEach((m,i)=>{const b=document.createElement('button');b.className='f mis';b.id='mi_'+m.id;b.append(document.createElement('i'),document.createElement('span'),document.createElement('em'));b.children[0].textContent=i+1;b.children[1].textContent=m.name;b.addEventListener('click',()=>{UI.sel=m.id;UI.refresh();if(!$('bGo').disabled)UI.focus('bGo')});L.append(b)});
      MISS.forEach((m,i)=>{const b=L.children[i];b.classList.toggle('on',m.id===this.sel);b.classList.toggle('lock',!this.open1(i));b.children[2].textContent=p[m.id]?p[m.id].g:''});
      const i=MISS.findIndex(m=>m.id===this.sel),m=MISS[i],op=this.open1(i);$('bT').textContent=m.name;$('bW').textContent=m.place+', '+m.clock;$('bP').textContent=m.brief;$('bG').innerHTML='';m.goals.forEach(g=>{const l=document.createElement('li');l.textContent=g;$('bG').append(l)});$('bB').innerHTML='';(m.bonus||[]).forEach(([t],k)=>{const l=document.createElement('li');l.textContent=t;if(p[m.id]&&(p[m.id].b>>k&1))l.className='ok';$('bB').append(l)});$('bGo').disabled=!op;$('bGo').textContent=op?'Fly mission':'Finish mission '+i+' first';CHART.show(m)}
    if(this.cur==='hangar'){const w=wings(),p2=PAINTS.find(q=>q.id===(S.paint||'fleet')),lk=w<p2.n&&!S.all;$('hW').textContent=w+' of '+MISS.length*3+' wings earned';$('hP').textContent=lk?p2.name+' unlocks at '+p2.n+' wings. Earn them with the bonus goals in each mission.':p2.name+' is on your jet.';$('hS').textContent=SPW[spw()].d}
    if(this.cur==='setup'){const e=this.setup==='endless';$('suT').textContent=e?'Endless':'Free flight';$('suGo').textContent=e?'Start':'Take off';$('suD').textContent=e?'Enemies keep coming and get better with every wave. Between waves you are patched up and rearmed.'+(S.endWave?' Your best is wave '+S.endWave+'.':''):'Start on the runway at Valle Alta. Lago Nord, the other airfield, is twenty kilometres north by the lake.'}
  }};
function show(id){['menu','missions','setup','hangar','settings','controls','credits','pause','over'].forEach(s=>$(s).hidden=s!==id);if(id)UI.cur=id;if(id==='pause')ov.style.visibility='hidden';else if(!id||id==='menu')ov.style.visibility='';document.body.classList.toggle('playing',id===null)}
document.addEventListener('focusin',e=>{const b=e.target.closest&&e.target.closest('.f');if(b&&b!==UI.el&&state!=='play')UI.mark(b)});
document.addEventListener('mouseover',e=>{const b=e.target.closest&&e.target.closest('.f');if(b&&!b.disabled&&b!==UI.el&&!b.classList.contains('mis')&&state!=='play')UI.mark(b)});
document.querySelectorAll('[data-back]').forEach(b=>b.addEventListener('click',()=>UI.back()));
/* the arrow on the left lowers, the one on the right raises. A click on the name only selects a volume or speed, and switches everything else on to its next choice; so do Enter and the controller */
const clickStep=(b,e)=>{const k=b.dataset.set,sl=k==='music'||k==='sfx'||k==='voice'||k==='sens';if(!e.detail)return 1;const q=b.lastElementChild.getBoundingClientRect();if(e.clientX<q.left-12)return sl?0:1;return e.clientX<q.left+q.width/2?-1:1};
document.querySelectorAll('[data-set]').forEach(b=>b.addEventListener('click',e=>{const d=clickStep(b,e);if(d)UI.step(b.dataset.set,d);else UI.mark(b)}));
[['mgo',()=>{const n=UI.nextId();if(n)begin('mission',{id:n});else UI.open('missions')}],['mmis',()=>{UI.sel=null;UI.open('missions');UI.focus('mi_'+UI.sel)}],['mend',()=>{UI.setup='endless';UI.open('setup');UI.focus('suGo')}],['mrace',()=>begin('race')],['mfree',()=>{UI.setup='free';UI.open('setup');UI.focus('suGo')}],['mhan',()=>UI.open('hangar')],['pphoto',()=>PHOTO.on()],['mset',()=>UI.open('settings')],['mkey',()=>UI.open('controls')],['mcre',()=>UI.open('credits')],
 ['bGo',()=>{UI.pick(UI.sel);begin('mission',{id:UI.sel})}],['suGo',()=>begin(UI.setup)],['resume',()=>pause(false)],['prest',()=>{AUD.quiet(false);begin(RUN.kind,{id:RUN.id})}],['pset',()=>UI.open('settings')],['pkey',()=>UI.open('controls')],['quit',()=>{AUD.quiet(false);toMenu()}],['next',nextMission],['again',()=>RUN.won&&RUN.kind==='mission'?begin('mission',{id:RUN.id}):restart()],['tomenu',()=>toMenu()]].forEach(([i,f])=>$(i).addEventListener('click',()=>{AUD.init();AUD.play('clack',{g:.4,ui:1});UI.from.length=0===0&&['resume','prest','quit','next','again','tomenu','bGo','suGo','mgo','mrace'].includes(i)?0:UI.from.length;f()}));
{const R=[['','Keyboard and mouse','Controller'],['Steer','<kbd>Mouse</kbd> or <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> or arrows','Left stick'],['Faster, afterburner','<kbd>Shift</kbd>','<kbd>RT</kbd>'],['Slower, air and wheel brake','<kbd>Q</kbd>','<kbd>LT</kbd>'],['Gun','<kbd>Space</kbd> or <kbd>Left click</kbd>','<kbd>A</kbd>'],['Missile','<kbd>E</kbd> or <kbd>Right click</kbd>','<kbd>B</kbd>'],['Flares','<kbd>F</kbd>','<kbd>X</kbd>'],['Switch weapon','<kbd>R</kbd>','<kbd>L3</kbd>'],['Next target','<kbd>Tab</kbd>','<kbd>D-pad left</kbd>'],['Squadron: attack, cover, form up, fight freely','<kbd>1</kbd><kbd>2</kbd><kbd>3</kbd><kbd>4</kbd>','<kbd>Back</kbd>'],['Fire extinguisher','<kbd>H</kbd>','<kbd>Back</kbd>'],['Eject','hold <kbd>J</kbd>','hold <kbd>L3</kbd><kbd>R3</kbd>'],['Look at the target','hold <kbd>V</kbd>','hold <kbd>Y</kbd>'],['Rudder','<kbd>Z</kbd><kbd>X</kbd>','<kbd>LB</kbd><kbd>RB</kbd>'],['Landing gear','<kbd>G</kbd>','<kbd>D-pad down</kbd>'],['Cockpit or outside','<kbd>C</kbd>','<kbd>D-pad up</kbd>'],['Pause','<kbd>Esc</kbd> or <kbd>P</kbd>','<kbd>Start</kbd>']];$('ktab').innerHTML=R.map((r,i)=>r.map(t=>`<span${i?'':' class="h"'}>${t}</span>`).join('')).join('')}

/* ---------- photo mode: time stands still and the camera is yours ---------- */
const PHOTO={a:0,e:.2,d:30,f:50,r:0,drag:null,shot:false,hide:0,
  on(){state='photo';this.q=TAA.q;TAA.q=TAA.qm;show(null);document.body.classList.remove('playing');document.body.classList.add('photo');const v=_t.copy(camera.position).sub(PP);this.d=clamp(v.length(),12,120);this.a=Math.atan2(v.x,v.z);this.e=Math.asin(clamp(v.y/Math.max(v.length(),1),-1,1));this.f=50;this.r=0;this.hide=0;jet.pit.visible=true},
  off(){if(this.q){TAA.q=this.q;this.q=0}document.body.classList.remove('photo');state='pause';show('pause');UI.focus('pphoto')},
  step(dt){const k=keys,s=dt*1.1;this.a+=((k.ArrowRight||k.KeyD?1:0)-(k.ArrowLeft||k.KeyA?1:0)+GP.x)*s;this.e=clamp(this.e+((k.ArrowUp||k.KeyW?1:0)-(k.ArrowDown||k.KeyS?1:0)-GP.y)*s,-1.4,1.45);this.r+=((k.KeyE?1:0)-(k.KeyQ?1:0)+GP.yaw)*s*.7;this.d=clamp(this.d*Math.exp(((k.KeyX?1:0)-(k.KeyZ?1:0)+GP.brk-GP.acc)*dt*1.4),9,900);
    camera.position.set(PP.x+Math.sin(this.a)*Math.cos(this.e)*this.d,PP.y+Math.sin(this.e)*this.d,PP.z+Math.cos(this.a)*Math.cos(this.e)*this.d);camera.position.y=Math.max(camera.position.y,ground(camera.position.x,camera.position.z)+2);camera.up.set(0,1,0);camera.lookAt(PP);camera.rotateZ(this.r);camera.fov=this.f;camera.updateProjectionMatrix();camera.updateMatrixWorld();
    sky.position.copy(camera.position);updTiles(0);updTrees();updGrass();updTreeShadow();water.position.set(Math.round(camera.position.x/200)*200,0,Math.round(camera.position.z/200)*200);if(water.material.uniforms&&water.material.uniforms.eye)water.material.uniforms.eye.value.copy(camera.position);
    const dpr=Math.min(2,devicePixelRatio||1);ovx.setTransform(dpr,0,0,dpr,0,0);ovx.clearRect(0,0,innerWidth,innerHeight);this.hide+=dt;ov.style.opacity=1;if(this.hide<7||this.msg>0){this.msg=(this.msg||0)-dt;hT(this.msg>0?'Saved to your downloads':'Drag to look, wheel to move closer, Shift and wheel to zoom, Q and E to tilt, Space to save, Esc to go back',innerWidth/2,innerHeight-34*hu,16,HC.w,'center',SANS,500)}},
  save(){canvas.toBlob(b=>{if(!b)return;const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='sky-canyon-'+new Date().toISOString().slice(0,19).replace(/[:T]/g,'-')+'.png';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000)});this.msg=2.2;AUD.play('clack',{g:.6,ui:1})}};
canvas.addEventListener('pointerdown',e=>{if(state==='photo'){PHOTO.drag=[e.clientX,e.clientY];try{canvas.setPointerCapture(e.pointerId)}catch(_){}}});
canvas.addEventListener('pointermove',e=>{if(state==='photo'&&PHOTO.drag){PHOTO.a-=(e.clientX-PHOTO.drag[0])*.005;PHOTO.e=clamp(PHOTO.e+(e.clientY-PHOTO.drag[1])*.005,-1.4,1.45);PHOTO.drag=[e.clientX,e.clientY]}});
canvas.addEventListener('pointerup',()=>PHOTO.drag=null);
addEventListener('wheel',e=>{if(state!=='photo')return;const k=Math.exp(Math.sign(e.deltaY||e.deltaX)*.09);if(e.shiftKey)PHOTO.f=clamp(PHOTO.f*k,12,95);else PHOTO.d=clamp(PHOTO.d*k,9,900)},{passive:true});

/* ---------- the mission chart: a paper aviation map drawn from the game's own mountains ---------- */
const CHART=(()=>{
  const X0=-17000,Z0=-25500,KM=34,N=KM*20+1,ST=50,h=new Float32Array(N*N),PX=1360,cv=document.createElement('canvas');cv.width=cv.height=PX;let row=0,pr=0,im=null,cur=null,ready=false;const x2=cv.getContext('2d');
  function step(){
    if(ready)return;const t0=performance.now();
    while(performance.now()-t0<5){
      if(row<N){const z=Z0+row*ST;for(let i=0;i<N;i++)h[row*N+i]=Hq(X0+i*ST,z,3,true);row++;continue}
      if(pr<PX){if(!im)im=x2.createImageData(PX,PX);const d=im.data,s=(N-1)/PX,gy=pr*s,j=Math.min(N-2,gy|0),ty=gy-j;
        for(let i=0;i<PX;i++){const gx=i*s,k=Math.min(N-2,gx|0),tx=gx-k,o=j*N+k,a=h[o],b=h[o+1],c=h[o+N],e=h[o+N+1],y=(a+(b-a)*tx)*(1-ty)+(c+(e-c)*tx)*ty,dx=((b-a)*(1-ty)+(e-c)*ty)/ST,dz=((c-a)*(1-tx)+(e-b)*tx)/ST,g=Math.hypot(dx,dz),q=(pr*PX+i)*4;let r,G,B;
          if(y<.5){const t=clamp(-y/12,0,1);r=172-18*t;G=205-14*t;B=208-8*t;const w=1-clamp((.5-y)/2.2,0,1);r-=62*w;G-=62*w;B-=52*w}
          else{const t=clamp(y/1500,0,1);if(t<.25){const u=t/.25;r=lerp(214,232,u);G=lerp(221,224,u);B=lerp(190,192,u)}else if(t<.62){const u=(t-.25)/.37;r=lerp(232,213,u);G=lerp(224,194,u);B=lerp(192,156,u)}else{const u=(t-.62)/.38;r=lerp(213,240,u);G=lerp(194,237,u);B=lerp(156,228,u)}
            const f=y<900&&g<.72?clamp(pn((X0+i*ST*s)*.0011,(Z0+pr*ST*s)*.0011)*2.2+.55,0,1)*clamp((y-14)/60,0,1):0;r-=34*f;G-=16*f;B-=36*f;const sh=clamp(1+(-dx*.62-dz*.62)*.62,.62,1.13);r*=sh;G*=sh;B*=sh;
            const cl=(iv,w)=>{const m=y/iv-Math.round(y/iv);return clamp(w-Math.abs(m)*iv/Math.max(g*ST*s,.6),0,1)},l=Math.max(cl(100,.75)*.26,cl(500,1.1)*.58);r=lerp(r,122,l);G=lerp(G,84,l);B=lerp(B,52,l)}
          d[q]=r;d[q+1]=G;d[q+2]=B;d[q+3]=255}pr++;continue}
      x2.putImageData(im,0,0);im=null;roads();ready=true;if(cur)show(cur);return}}
  const m2=(x,z)=>[(x-X0)/(ST*(N-1))*PX,(z-Z0)/(ST*(N-1))*PX];
  function roads(){const c=x2,line=(L,col,w)=>{c.strokeStyle=col;c.lineWidth=w;c.lineJoin='round';c.beginPath();L.forEach((p,i)=>{const q=m2(p[0],p[1]);i?c.lineTo(...q):c.moveTo(...q)});c.stroke()},A=[];for(let z=Z0;z<Z0+KM*1000;z+=120)A.push([roadX(z),z]);line(A,'#7d2f22',3.4);line(A,'#e8c9a0',1.4);
    for(const a of AIRPORTS){line([a.r0,a.r1],'#7d2f22',1.6);line([[a.x-a.dx*a.L,a.z-a.dz*a.L],[a.x+a.dx*a.L,a.z+a.dz*a.L]],'#1b2a4a',7);line([[a.x-a.dx*a.L*.96,a.z-a.dz*a.L*.96],[a.x+a.dx*a.L*.96,a.z+a.dz*a.L*.96]],'#f5f1e4',2)}
    c.strokeStyle='rgba(27,42,74,.20)';c.lineWidth=1;c.beginPath();for(let k=0;k<=KM;k+=5){const a=m2(X0+k*1000,Z0),b=m2(X0,Z0+k*1000);c.moveTo(a[0],0);c.lineTo(a[0],PX);c.moveTo(0,b[1]);c.lineTo(PX,b[1])}c.stroke()}
  function show(m){cur=m;const el=$('chart'),dpr=Math.min(2,devicePixelRatio||1),W=Math.round(el.clientWidth*dpr),Hh=Math.round(el.clientHeight*dpr);if(!W||!Hh)return;if(el.width!==W||el.height!==Hh){el.width=W;el.height=Hh}const c=el.getContext('2d');c.fillStyle='#e6e2d2';c.fillRect(0,0,W,Hh);if(!ready)return;
    const M=m.map,pts=[M.from].concat(M.route||[],M.foe||[],M.bomb||[],(M.sam||[]).map(z=>[roadX(z),z]),(M.mark||[]).map(q=>[q[0],q[1]]),M.tgt||[],M.convoy?M.convoy.map(z=>[roadX(z),z]):[]);let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9;for(const [x,z] of pts){x0=Math.min(x0,x);x1=Math.max(x1,x);z0=Math.min(z0,z);z1=Math.max(z1,z)}
    const cx=(x0+x1)/2,cz=(z0+z1)/2,span=Math.max((z1-z0)*1.32,(x1-x0)*1.5*Hh/W,9500),k=Hh/span,P2=(x,z)=>[W/2+(x-cx)*k,Hh/2+(z-cz)*k],sc=ST*(N-1)/PX*k,o=P2(X0,Z0);c.imageSmoothingQuality='high';c.drawImage(cv,o[0],o[1],PX*sc,PX*sc);
    const u=dpr*clamp(Hh/dpr/820,.7,1.3),pen=(L,col,w,dash)=>{c.strokeStyle=col;c.lineWidth=w*u;c.lineCap='round';c.lineJoin='round';c.setLineDash(dash?dash.map(v=>v*u):[]);c.beginPath();L.forEach((p,i)=>i?c.lineTo(...p):c.moveTo(...p));c.stroke();c.setLineDash([])};
    const lab=(t,x,y,s,col,al,fnt)=>{c.font=`700 ${s*u}px ${fnt||'"B612",sans-serif'}`;c.textAlign=al||'left';c.lineWidth=4*u;c.strokeStyle='rgba(240,236,220,.85)';c.lineJoin='round';c.strokeText(t,x,y);c.fillStyle=col;c.fillText(t,x,y)};
    for(const a of AIRPORTS){const p=P2(a.x,a.z);lab(a.name,p[0]+16*u,p[1]-4*u,15,'#1b2a4a');lab(a.y+' m',p[0]+16*u,p[1]+13*u,11.5,'#1b2a4a')}
    const red='#b3231c',blue='#1746a0';
    /* the route in blue pencil, curved through its points */
    if(M.route){const R=M.route.map(p=>P2(...p)),L=[];for(let i=0;i<R.length-1;i++){const a=R[Math.max(0,i-1)],b=R[i],d=R[i+1],e=R[Math.min(R.length-1,i+2)];for(let t=0;t<1;t+=.08){const f=(q)=>.5*((2*b[q])+(-a[q]+d[q])*t+(2*a[q]-5*b[q]+4*d[q]-e[q])*t*t+(-a[q]+3*b[q]-3*d[q]+e[q])*t*t*t);L.push([f(0),f(1)])}}L.push(R[R.length-1]);pen(L,blue,3.4,[13,9]);const n=L.length,a=L[n-1],b=L[n-4],an=Math.atan2(a[1]-b[1],a[0]-b[0]);pen([[a[0]-Math.cos(an-.5)*17*u,a[1]-Math.sin(an-.5)*17*u],a,[a[0]-Math.cos(an+.5)*17*u,a[1]-Math.sin(an+.5)*17*u]],blue,3.4)}
    {const p=P2(...M.from);c.strokeStyle=blue;c.lineWidth=3.4*u;c.beginPath();c.arc(p[0],p[1],9*u,0,6.283);c.stroke()}
    for(const z of M.sam||[]){const p=P2(roadX(z),z);c.beginPath();c.arc(p[0],p[1],2300*k,0,6.283);c.fillStyle='rgba(179,35,28,.10)';c.fill();c.strokeStyle='rgba(179,35,28,.75)';c.lineWidth=2*u;c.setLineDash([7*u,6*u]);c.stroke();c.setLineDash([]);const s=8*u;pen([[p[0]-s,p[1]+s*.8],[p[0],p[1]-s],[p[0]+s,p[1]+s*.8],[p[0]-s,p[1]+s*.8]],red,3)}
    for(const q of M.tgt||[]){const p=P2(roadX(q[1]),q[1]),s=10*u;pen([[p[0]-s,p[1]-s],[p[0]+s,p[1]+s]],red,4);pen([[p[0]+s,p[1]-s],[p[0]-s,p[1]+s]],red,4);lab('Radar',p[0]+17*u,p[1]+5*u,14,red)}
    for(const q of M.mark||[]){const p=P2(q[0],q[1]),s=11*u;pen([[p[0]-s,p[1]-s],[p[0]+s,p[1]+s]],red,4.4);pen([[p[0]+s,p[1]-s],[p[0]-s,p[1]+s]],red,4.4);lab(q[2],p[0]+18*u,p[1]+22*u,14,red)}
    const jetm=(p,a)=>{c.save();c.translate(...p);c.rotate(a);c.scale(u*.42,u*.42);c.fillStyle=red;c.fill(SIL);c.restore()};
    for(const q of M.foe||[])jetm(P2(...q),Math.PI);
    if(M.bomb){const a=P2(...M.bomb[0]),b=P2(...M.bomb[1]);pen([a,b],red,3.2,[13,9]);const an=Math.atan2(b[1]-a[1],b[0]-a[0]);pen([[b[0]-Math.cos(an-.5)*17*u,b[1]-Math.sin(an-.5)*17*u],b,[b[0]-Math.cos(an+.5)*17*u,b[1]-Math.sin(an+.5)*17*u]],red,3.4);lab('Bombers',a[0]+16*u,a[1]+22*u,14,red)}
    if(M.convoy){const L=[];for(let z=M.convoy[0];z<=M.convoy[1];z+=100)L.push(P2(roadX(z)+0,z));pen(L,red,4.5);const b=L[L.length-1],a=L[L.length-6],an=Math.atan2(b[1]-a[1],b[0]-a[0]);pen([[b[0]-Math.cos(an-.55)*18*u,b[1]-Math.sin(an-.55)*18*u],b,[b[0]-Math.cos(an+.55)*18*u,b[1]-Math.sin(an+.55)*18*u]],red,4.5);lab('Convoy',L[0][0]+18*u,L[0][1]+2*u,14,red);lab('Bridge',b[0]+16*u,b[1]+14*u,14,'#1b2a4a')}
    /* scale and north */
    const bx=W-34*u,by=Hh-34*u,L5=5000*k;pen([[bx-L5,by-6*u],[bx-L5,by],[bx,by],[bx,by-6*u]],'#1b2a4a',2.4);lab('5 km',bx-L5/2,by-9*u,13,'#1b2a4a','center');pen([[bx-6*u,40*u],[bx-6*u,84*u]],'#1b2a4a',2.4);pen([[bx-14*u,54*u],[bx-6*u,38*u],[bx+2*u,54*u]],'#1b2a4a',2.4);lab('N',bx-6*u,102*u,14,'#1b2a4a','center')}
  return {step,show,get ready(){return ready}}})();
addEventListener('resize',()=>{if(UI.cur==='missions'&&state==='menu')UI.refresh()});

/* ---------- input ---------- */
const GK=['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','KeyW','KeyA','KeyS','KeyD','ShiftLeft','ShiftRight','KeyF','KeyE','KeyQ','KeyG','KeyB','KeyV','KeyZ','KeyX','KeyR','Tab','KeyH','KeyJ','Digit1','Digit2','Digit3','Digit4'];
addEventListener('keydown',e=>{
  if(e.metaKey||e.ctrlKey||e.altKey)return;setDev('kb');
  if(state==='play'){
    if(GK.includes(e.code))e.preventDefault();
    if(CIN.on){if(!e.repeat&&['Space','Enter','Escape'].includes(e.code))CIN.skip();return}
    if(EJ.on){if(!e.repeat&&(e.code==='Space'||e.code==='Enter'))EJ.skip=true;else if(!e.repeat&&(e.code==='KeyP'||e.code==='Escape')){pause(true);return}keys[e.code]=true;return}
    if(!e.repeat){if(e.code==='KeyP'||e.code==='Escape'){pause(true);return}if(e.code==='KeyC'){setView(view==='cockpit'?'chase':'cockpit');return}if(e.code==='KeyG'){setGear(!gearDown);return}if(e.code==='KeyE'){tMis=true;launchMissile();return}if(e.code==='KeyR'){switchWeapon();return}if(e.code==='KeyF'){launchFlares();return}if(e.code==='KeyH'){SYS.use();return}if(/^Digit[1-4]$/.test(e.code)){SQ.order(+e.code[5]-1);return}if(e.code==='Tab'){nextTarget();return}if(e.code==='KeyK'){toggleFS();return}}
    keys[e.code]=true;return}
  if(state==='crashed'||state==='timeup'){if(!e.repeat&&(e.code==='Space'||e.code==='Enter')&&overT<(state==='crashed'?2.5:1.3)){e.preventDefault();restart()}return}
  if(state==='load')return;
  if(state==='photo'){if(['Space','Enter'].includes(e.code)){e.preventDefault();if(!e.repeat)PHOTO.shot=true}else if(e.code==='Escape'||e.code==='KeyP')PHOTO.off();else keys[e.code]=true;return}
  if(e.code==='ArrowUp'||e.code==='KeyW'){e.preventDefault();UI.move(-1)}else if(e.code==='ArrowDown'||e.code==='KeyS'){e.preventDefault();UI.move(1)}else if(e.code==='ArrowLeft'||e.code==='KeyA'){e.preventDefault();UI.side(-1)}else if(e.code==='ArrowRight'||e.code==='KeyD'){e.preventDefault();UI.side(1)}
  else if(e.code==='Escape'||e.code==='KeyP'&&state==='pause'){if(!e.repeat)UI.back()}else if(e.code==='KeyK'&&!e.repeat)toggleFS()});
addEventListener('keyup',e=>{keys[e.code]=false;if(e.code==='KeyE')tMis=false});
addEventListener('blur',()=>{Object.keys(keys).forEach(k=>keys[k]=false);tFire=tMis=false;pause(true)});
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause(true)});
/* mouse: moves the aim point, left button gun, right button missile, wheel sets the speed to hold */
addEventListener('mousemove',e=>{if(MA.lock&&state==='play'){MA.dx+=clamp(e.movementX,-160,160);MA.dy+=clamp(e.movementY,-160,160)}});
canvas.addEventListener('mousedown',e=>{if(TOUCH)return;AUD.init();if(state!=='play')return;if(CIN.on){CIN.skip();return}if(S.mouse&&!MA.lock){lockPointer();return}if(e.button===0)tFire=true;else if(e.button===2){tMis=true;launchMissile()}else if(e.button===1){e.preventDefault();nextTarget()}});
addEventListener('mouseup',e=>{if(TOUCH)return;if(e.button===0)tFire=false;if(e.button===2)tMis=false});addEventListener('contextmenu',e=>{if(state==='play')e.preventDefault()});
addEventListener('wheel',e=>{if(state==='play'&&!onGround)CT.hold=clamp(CT.hold-Math.sign(e.deltaY)*7,85,300)},{passive:true});
/* touch: drag to steer, buttons for the rest */
const stick=$('stick');
canvas.addEventListener('pointerdown',e=>{if(e.pointerType!=='touch')return;setDev('touch');AUD.init();if(state==='play'&&CIN.on){CIN.skip();return}if((state==='crashed'||state==='timeup')&&overT<1.5){restart();return}drag={id:e.pointerId,x:e.clientX,y:e.clientY};try{canvas.setPointerCapture(e.pointerId)}catch(_){}
  stick.style.display='block';stick.style.left=e.clientX+'px';stick.style.top=e.clientY+'px';stick.firstChild.style.transform=''});
canvas.addEventListener('pointermove',e=>{if(!drag||e.pointerId!==drag.id)return;const dx=clamp((e.clientX-drag.x)/50,-1,1),dy=clamp((e.clientY-drag.y)/50,-1,1);sx=dx;sy=-dy;stick.firstChild.style.transform='translate('+dx*36+'px,'+dy*36+'px)'});
const endDrag=e=>{if(drag&&e.pointerId===drag.id){drag=null;sx=sy=0;stick.style.display='none'}};
canvas.addEventListener('pointerup',endDrag);canvas.addEventListener('pointercancel',endDrag);
for(const [id,on,off] of [['firebtn',()=>tFire=true,()=>tFire=false],['boost',()=>tBoost=true,()=>tBoost=false],['brkbtn',()=>tBrake=true,()=>tBrake=false],['misbtn',()=>{tMis=true;launchMissile()},()=>tMis=false],['wpnbtn',switchWeapon],['flrbtn',launchFlares],['gearbtn',()=>setGear(!gearDown)],['ejbtn',()=>{EJ.btn=true;if(EJ.on)EJ.skip=true},()=>EJ.btn=false],['extbtn',()=>SYS.use()],['sqbtn',()=>SQ.cycle()],['pausebtn',()=>pause(true)],['viewbtn',()=>setView(view==='cockpit'?'chase':'cockpit')]]){const b=$(id);b.addEventListener('pointerdown',e=>{e.preventDefault();on();try{b.setPointerCapture(e.pointerId)}catch(_){}});if(off)['pointerup','pointercancel','lostpointercapture'].forEach(k=>b.addEventListener(k,off));b.addEventListener('contextmenu',e=>e.preventDefault())}
function toggleFS(){const de=document.documentElement,rq=de.requestFullscreen||de.webkitRequestFullscreen;if(isFS()){(document.exitFullscreen||document.webkitExitFullscreen).call(document);return}if(!rq)return;try{const p=rq.call(de,{navigationUI:'hide'});if(p&&p.then)p.then(()=>{try{screen.orientation.lock('landscape').catch(()=>{})}catch(e){}},()=>{})}catch(e){}}
for(const k of ['fullscreenchange','webkitfullscreenchange'])document.addEventListener(k,()=>{setTimeout(resize,60);UI.refresh()});

/* ---------- quality, resize, loop ---------- */
/* automatic resolution: drops the render size a little when frames take too long, and restores it when there is room */
/* the finished picture has every pixel the screen has (very large screens a few less); only the world behind it is drawn smaller, see TAA */
const maxPR=()=>Math.min(window.devicePixelRatio||1,S.q==='ultra'?clamp(Math.sqrt(5.8e6/(innerWidth*innerHeight)),1,2):S.q==='high'?1.6:1.25);let autoS=1,aT=0,aN=0,aWait=0;
/* the screen's own rhythm. On a fast display every second refresh is used: sixty evenly spaced pictures look smoother than ninety uneven ones */
const PACE={i:16.67,a:[],l:0,n:0,div(){return S.fps==='max'?1:Math.max(1,Math.floor(16.67/this.i+.15))},
  tick(now){const d=now-this.l;this.l=now;if(d>2&&d<60){this.a.push(d);if(this.a.length>=48){this.a.sort((x,y)=>x-y);const m=this.a[6];if(Math.abs(m-this.i)>.25)this.i=m;this.a.length=0}}return ++this.n%this.div()===0},
  /* timer noise is taken out: a picture lasts a whole number of refreshes */
  snap(ms){const s=this.i*this.div(),k=Math.round(ms/s);return k>0&&k<4&&Math.abs(ms-k*s)<s*.35?k*s:ms}};
function autoRes(dt){
  if(TAA.on&&FILM.on!==autoRes.f){autoRes.f=FILM.on;TAA.q=TAA.base();aT=aN=0;autoRes.hold=2}
  if(state!=='play'||document.hidden||dt<=0||dt>=.05&&aN<5){aT=aN=0;return}
  /* one single late picture (a shader being prepared, say) is no reason to lower the sharpness */
  aT+=Math.min(dt,PACE.i*PACE.div()*.0016);aN++;if(aN<30)return;const ms=aT/aN*1000,goal=PACE.i*PACE.div();aT=aN=0;if(aWait>0){aWait--;return}
  if(TAA.on){/* small steps down as soon as pictures come late, small steps up when there is time. If the floor is not enough, distant things give way: clouds are drawn coarser, detailed trees end sooner */
    const [lo,hi]=TAA.lim(FILM.on),R=autoRes;
    if(ms>goal*1.07){const up=R.up>0;if(TAA.q<=lo+.001&&(R.low=(R.low||0)+1)>4&&TAA.tier<2){TAA.tier++;R.low=0;LODR[0]=[115,95,80][TAA.tier];LODR[1]=[310,240,180][TAA.tier];treeDirty=true;sizeClouds()}TAA.q=Math.max(lo,TAA.q*clamp(goal/ms,.92,.97));R.ok=0;R.hold=up?40:Math.max(R.hold||0,6);R.up=0}
    else if(ms<goal*1.02){R.low=0;R.up=Math.max(0,(R.up||0)-1);if((R.hold=(R.hold||0)-1)<=0&&TAA.q<hi&&++R.ok>2){TAA.q=Math.min(hi,TAA.q*1.05);R.ok=0;R.up=3}}return}
  let n=autoS;if(ms>20.5)n=Math.max(.55,autoS*clamp(Math.sqrt(17/ms),.65,.94));else if(ms<17.2&&autoS<1&&++autoRes.ok>2)n=Math.min(1,autoS*1.09);else if(ms>=17.2)autoRes.ok=0;
  if(n!==autoS){autoS=n;autoRes.ok=0;aWait=1;renderer.setPixelRatio(maxPR()*autoS);resize()}
}
autoRes.ok=0;
function applyQuality(){
  const hq=S.q!=='fast';autoS=1;TAA.q=TAA.base();TAA.tier=0;LODR[0]=115;LODR[1]=310;autoRes.hold=0;
  renderer.setPixelRatio(maxPR());
  sunLight.shadow.mapSize.set(hq?2048:1024,hq?2048:1024);if(sunLight.shadow.map){sunLight.shadow.map.dispose();sunLight.shadow.map=null}
  const ul=hq&&renderer.capabilities.isWebGL2;if(ul)genCloudNoise();AU.uVol.value=ul?1:0;
  setTOD();buildTerrain();buildWater();setTOD();resize();buildPost();
}
function resize(){const w=innerWidth,h=innerHeight;if(TAA.on&&!FILM.on){const [lo,hi]=TAA.lim();TAA.q=clamp(TAA.q,lo,hi)}renderer.setSize(w,h,false);camera.aspect=w/h;baseFov=w/h<.8?74:60;camera.updateProjectionMatrix();
  if(composer){composer.setPixelRatio(renderer.getPixelRatio());composer.setSize(w,h)}
  if(AU.uVol.value)sizeClouds();}
addEventListener('resize',resize);
let last=performance.now(),lastRaw=last;
function loop(now){
  requestAnimationFrame(loop);if(!PACE.tick(now))return;
  const raw=Math.min(.05,Math.max(0,PACE.snap(now-last)/1000));last=now;TSC.k+=(TSC.want-TSC.k)*(1-Math.exp(-raw*14));const dt=raw*TSC.k;
  if(state==='load')return;
  if(state==='photo'){GP.poll();PHOTO.step(raw);AUD.musicFrame(raw)}else if(state!=='pause')update(dt,raw);else{GP.poll();AUD.musicFrame(raw)}if(state!=='play')CHART.step();
  autoRes((now-lastRaw)/1000);lastRaw=now;
  if(AU.uVol.value&&cloudRT)renderClouds();
  if(composer){
    flareVis+=(sunVisible()-flareVis)*(1-Math.exp(-dt*8));
    const u=grade.uniforms;u.tBlm.value=bloom.renderTargetsHorizontal[0].texture;u.uHdr.value=HDR?1:0;u.uExp.value=renderer.toneMappingExposure;u.uSun.value.set(sunP.x*.5+.5,sunP.y*.5+.5);u.uVis.value=flareVis;u.uRay.value=sunOn*(sunDir.y<.5?1:.4);u.uCin.value=FILM.on||KC.on?1:0;u.uBlur.value=TAA.on||RM||FILM.on||state!=='play'&&state!=='photo'?0:clamp((P.v-235)/150,0,1)*.55+boostVis*.08;heatHaze(u,dt);u.uWet.value=RM||inCk()?0:WX.wet*.55;if(CKW.o){const w=CKW.o;w.visible=WX.wet>.03;CKW.uWa.value=WX.wet;const sv=clamp(P.v/200,.12,1.5);CKW.uWt.value+=dt*(.35+sv);CKW.uWv.value=1}u.uFla.value=WX.I;u.uSto.value+=((WX.on&&camera.position.y<AU.uBase.value+900?1:0)-u.uSto.value)*(1-Math.exp(-dt*1.2));u.uG.value=state==='play'?FX2.g:0;u.uRed.value=state==='play'?FX2.red:0;u.uAsp.value=camera.aspect;u.uT.value=(u.uT.value+1.37)%100;u.uUw.value=camera.position.y<0?1:0;u.uW.value=AU.uTime.value;
    if(inCk()&&mirRT&&(mirTk=(mirTk+1)%3)===0)renderMirror();
    dofPass.enabled=FILM.on&&FILM.ap>0;if(dofPass.enabled){const q=dofPass.uniforms;q.uB.value=FILM.ap;q.uFd.value=FILM.fd;q.uAsp.value=innerWidth/innerHeight;q.uH.value=innerHeight*composer._pixelRatio;q.uGY.value=Math.max(H(camera.position.x,camera.position.z),0);q.uInv.value.multiplyMatrices(camera.matrixWorld,camera.projectionMatrixInverse);q.uCam.value.copy(camera.position)}
    ckPass.enabled=inCk()&&!TAA.on;composer.render(dt);if(PHOTO.shot){PHOTO.shot=false;if(state==='photo')PHOTO.save()}
  }else{if(inCk()&&mirRT&&(mirTk=(mirTk+1)%6)===0)renderMirror();renderer.render(scene,camera);if(inCk()){renderer.autoClear=false;renderer.clearDepth();renderer.render(ck,ckCam);renderer.autoClear=true}}
}
function renderMirror(){
  mirCam.position.copy(camera.position);mirCam.quaternion.copy(jet.g.quaternion);mirCam.rotateY(Math.PI);mirCam.rotateX(-.05);mirCam.updateMatrixWorld();
  const hideW=water&&!simpleWater&&water.visible;if(hideW)water.visible=false;const su=renderer.shadowMap.autoUpdate;renderer.shadowMap.autoUpdate=false;
  AU.uRefl.value=1;renderer.setRenderTarget(mirRT);renderer.clear();renderer.render(scene,mirCam);renderer.setRenderTarget(null);AU.uRefl.value=0;
  renderer.shadowMap.autoUpdate=su;if(hideW)water.visible=true}
function boot(d){
  if(d&&typeof d==='object')['q','inv','prog','diff'].forEach(k=>{if(d[k]!==undefined)S[k]=d[k]});
  document.body.dataset.dev=DEV;setView(S.view||'chase');MS.onWave=n=>{RUN.wave=n};Object.defineProperties(MS,{psi:{get:()=>P.psi},me:{get:()=>PP}});
  if(document.fonts)['700 20px "B612 Mono"','700 20px "B612"','700 20px "Sofia Sans Condensed"','700 20px "Sofia Sans Extra Condensed"'].forEach(f=>document.fonts.load(f).catch(()=>{}));
  $('loadmsg').textContent='Carving the mountains';
  setTimeout(async()=>{if(!renderer.capabilities.isWebGL2){$('loadmsg').textContent='This game needs WebGL 2. Please update your browser.';return}
    await loadGround();await Promise.all(SP.map(sp=>new Promise(ok=>{const t0=performance.now(),w=()=>sp.leaf.image&&sp.leaf.image.complete||performance.now()-t0>4000?ok():setTimeout(w,30);w()})));genWeather();$('loadmsg').textContent='Planting the forests';setTimeout(()=>{
    S.tod=S.tod0||'golden';S.mode='free';{const a=AIRPORTS[0];camera.position.set(a.x,a.y+6,a.z+1174)}applyQuality();toMenu();warmUp();
    requestAnimationFrame(loop);let n=0;const go=()=>{if(++n<4)return requestAnimationFrame(go);$('load').hidden=true;UI.focus()};go();
  },30)},30);
}
/* prepare every aircraft and vehicle now, so the picture does not stop when one appears for the first time */
/* draw everything that is still hidden once, very small: only then has the graphics card really got it ready. Without this the picture stops for a moment when the first
   whale, balloon or lightning strike appears */
function warmDraw(){const back=[],set=(o,k,v)=>{if(o[k]!==v){back.push([o,k,o[k]]);o[k]=v}},rt=new THREE.WebGLRenderTarget(96,54,{format:THREE.RGBAFormat,type:THREE.HalfFloatType});rt.depthTexture=new THREE.DepthTexture(96,54);rt.depthTexture.type=THREE.UnsignedIntType;
  const open=(o,hid)=>{const h=hid||!o.visible;if(h){set(o,'visible',true);set(o,'frustumCulled',false);const g=o.geometry;if(g&&g.isInstancedBufferGeometry&&!(g.instanceCount>0))set(g,'instanceCount',1);if(o.isInstancedMesh&&!o.count)set(o,'count',1)}else if(o.geometry&&o.geometry.isInstancedBufferGeometry&&o.geometry.instanceCount===0)set(o.geometry,'instanceCount',1);for(const c of o.children)open(c,h)};
  const su=renderer.shadowMap.autoUpdate;try{for(const o of scene.children)open(o,false);for(const o of ck.children)open(o,false);if(water&&!simpleWater)set(water,'visible',false);renderer.setRenderTarget(rt);renderer.render(scene,camera);renderer.render(ck,ckCam);if(dofPass)quadPass(dofPass.material,rt)}catch(x){console.warn('warm-up',x)}
  renderer.setRenderTarget(null);renderer.shadowMap.autoUpdate=su;for(const [o,k,v] of back.reverse())o[k]=v;rt.dispose();rt.depthTexture.dispose()}
function warmUp(){ck.traverse(o=>{const m=o.material;if(m)['map','aoMap','emissiveMap'].forEach(k=>{if(m[k]&&m[k].image&&m[k].image.width)renderer.initTexture(m[k])})});renderer.compile(ck,ckCam);const L=['su57','ace','tu22','f18','ural','pantsir','radartruck'].map((t,i)=>{const g=unitMesh(t);g.position.copy(PP).add(_t.set(-30+i*10,14,-60));scene.add(g);g.traverse(o=>{if(o.isMesh){o.visible=true;const m=o.material;['map','roughnessMap','metalnessMap','aoMap','bumpMap'].forEach(k=>{if(m&&m[k]&&m[k].image)renderer.initTexture(m[k])})}});return g});['yellow','green','red','guard'].forEach((t,i)=>{const g=PPL.person(t);g.position.copy(PP).add(_t.set(i*2,2,-30));scene.add(g);L.push(g)});for(const k in PPL.T)if(PPL.T[k].image&&PPL.T[k].image.width)renderer.initTexture(PPL.T[k]);const b=new THREE.Mesh(misGeo,misMat);scene.add(b);b.position.copy(PP);renderer.compile(scene,camera);L.push(b);L.forEach(g=>{g.visible=false});warmDraw();L.forEach(g=>{g.visible=true;scene.remove(g)})}
/* the browser only lets sound start after the first click or key */
for(const k of ['pointerdown','keydown'])addEventListener(k,()=>{AUD.init();if(state==='menu'&&!AUD.song)AUD.music('menu',{g:.9})},{capture:true});
const hot=window.claude&&window.claude.hot;
if(hot&&hot.snapshot)hot.snapshot(()=>({q:S.q,inv:S.inv,prog:S.prog,diff:S.diff}));
if(hot&&hot.ready)hot.ready(boot);else boot((hot&&hot.data)||{});
}

if(!window.THREE){$('loadmsg').textContent='The 3D engine did not load. Check your connection and reload the page.'}
else{try{game()}catch(e){$('load').hidden=false;$('loadmsg').textContent='The game could not start: '+e.message;console.error(e)}}
}
