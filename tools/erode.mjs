// Grows a mountain range: land rises, rivers cut into it, hard rock layers hold cliffs, loose slopes slide.
// One core, about a minute:  tools/safe.sh node tools/erode.mjs assets-src/baked/range.bin
// Output: 1024 x 1024 heights (uint16, 0..65535 = 0..MAX m), 16 m apart. The tile repeats seamlessly in both directions.
import fs from 'fs';
const out=process.argv[2]||'assets-src/baked/range.bin',MAX=2000,L=16384;
let sd=20251;const rnd=()=>(sd=(Math.imul(sd,1664525)+1013904223)>>>0)/4294967296;
const smooth=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)};
/* repeating gradient noise, f cells across the tile */
function noise(f){const g=new Float32Array(f*f*2);for(let i=0;i<f*f;i++){const a=rnd()*6.2832;g[i*2]=Math.cos(a);g[i*2+1]=Math.sin(a)}
  return(u,v)=>{const x=u*f,y=v*f,i=Math.floor(x),j=Math.floor(y),a=x-i,b=y-j,s=a*a*a*(a*(a*6-15)+10),t=b*b*b*(b*(b*6-15)+10),G=(p,q)=>{const k=((((j+q)%f)+f)%f*f+(((i+p)%f)+f)%f)*2;return g[k]*(a-p)+g[k+1]*(b-q)};
    const A=G(0,0),B=G(1,0),C=G(0,1),D=G(1,1);return 1.5*(A+(B-A)*s+(C-A)*t+(A-B-C+D)*s*t)}}
const n3=noise(3),n5=noise(5),n9=noise(9),n17=noise(17),wa=noise(6),wb=noise(6),n40=noise(40),n90=noise(90),dip=noise(4);
const uplift=(u,v)=>{const p=u+wa(u,v)*.035,q=v+wb(u,v)*.035;return .10*smooth(-.5,.1,n5(p,q)+n9(p,q)*.5)+.9*smooth(-.14,.36,n3(p,q)*.62+n5(p,q)*.5+n9(p,q)*.26+n17(p,q)*.1)};
let N=128,h=null;
function up(h0,n){const m=n*2,o=new Float32Array(m*m);for(let j=0;j<m;j++)for(let i=0;i<m;i++){const x=i/2,y=j/2,a=Math.floor(x),b=Math.floor(y),fx=x-a,fy=y-b,g=(p,q)=>h0[((b+q)%n)*n+(a+p)%n];o[j*m+i]=(g(0,0)*(1-fx)+g(1,0)*fx)*(1-fy)+(g(0,1)*(1-fx)+g(1,1)*fx)*fy}return o}
for(const [n,steps] of [[128,220],[256,110],[512,60],[1024,34]]){
  const t0=performance.now(),C=L/n,M=n*n;if(h){h=up(h,N)}else h=new Float32Array(M);N=n;
  const U=new Float32Array(M),R=new Float32Array(M),hard=new Float32Array(M),rec=new Int32Array(M),A=new Float32Array(M),ord=new Int32Array(M),cnt=new Int32Array(M),dl=new Float32Array(M);
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){const k=j*n+i,u=i/n,v=j/n;U[k]=uplift(u,v);R[k]=n40(u,v)*.6+n90(u,v)*.5;hard[k]=dip(u,v)*160;h[k]+=(rnd()-.5)*C*.02+(steps===220?U[k]*60+(n17(u,v)+n40(u,v))*70*U[k]:n9(u*2,v*2)*C*.25*U[k])}
  const nb=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]],UD=17,KK=1/52,m=.45;
  for(let s=0;s<steps;s++){
    /* where each cell drains to */
    cnt.fill(0);
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){const k=j*n+i;let b=k,bs=0,bd=C;if(U[k]>.012)for(let q=0;q<8;q++){const e=nb[q],kk=((j+e[1]+n)%n)*n+(i+e[0]+n)%n,d=q<4?C:C*1.41421,sl=(h[k]-h[kk])/d*(.55+.9*rnd());if(sl>bs){bs=sl;b=kk;bd=d}}rec[k]=b;dl[k]=bd;if(b!==k)cnt[b]++;A[k]=C*C}
    /* upstream to downstream order */
    let w=0;for(let k=0;k<M;k++)if(cnt[k]===0)ord[w++]=k;for(let r=0;r<w;r++){const k=ord[r],b=rec[k];if(b!==k&&--cnt[b]===0)ord[w++]=b}
    for(let r=0;r<w;r++){const k=ord[r],b=rec[k];if(b!==k)A[b]+=A[k]}
    /* uplift, then river cutting solved from the bottom up; hard beds resist */
    for(let r=w-1;r>=0;r--){const k=ord[r],b=rec[k];if(U[k]<=.012){h[k]*=.9;continue}
      const hu=h[k]+U[k]*UD*(1+R[k]*.35);if(b===k){h[k]=hu;continue}
      const bed=(hu+hard[k])/190,f=bed-Math.floor(bed),res=f>.42&&f<.82&&hu>260?.3:1,F=KK*UD*res*Math.pow(A[k],m)/dl[k];h[k]=(hu+F*h[b])/(1+F)}
    /* slopes that are too steep slide; hard beds may stand as cliffs */
    for(let p=0;p<(n>300?3:2);p++)for(let j=0;j<n;j++)for(let i=0;i<n;i++){const k=j*n+i,bed=(h[k]+hard[k])/190,f=bed-Math.floor(bed),T=(f>.42&&f<.82&&h[k]>260?2.6:.82)*C;
      for(let q=0;q<4;q++){const e=nb[q],kk=((j+e[1]+n)%n)*n+(i+e[0]+n)%n,d=h[k]-h[kk]-T;if(d>0){h[k]-=d*.24;h[kk]+=d*.24}}}
  }
  let mx=0,me=0;for(let k=0;k<M;k++){mx=Math.max(mx,h[k]);me+=h[k]}console.log(n,'cells',steps,'steps',((performance.now()-t0)/1000).toFixed(1)+' s','max',mx.toFixed(0),'mean',(me/M).toFixed(0));
}
{const M=N*N,blur=(a,r)=>{for(const ax of [0,1]){const o=new Float32Array(M);for(let j=0;j<N;j++)for(let i=0;i<N;i++){let q=0;for(let t=-r;t<=r;t++)q+=ax?a[j*N+((i+t+N)%N)]:a[((j+t+N)%N)*N+i];o[j*N+i]=q/(2*r+1)}a=o}return a};
  const b1=blur(h,1),b4=blur(blur(h,3),3);for(let k=0;k<M;k++){const v=b4[k]-h[k],w=smooth(4,70,v)*.62;h[k]=(h[k]*.55+b1[k]*.45)*(1-w)+b4[k]*w}}
const o=new Uint16Array(N*N);for(let k=0;k<N*N;k++)o[k]=Math.min(65535,Math.max(0,Math.round(h[k]/MAX*65535)));fs.writeFileSync(out,Buffer.from(o.buffer));
if(process.argv[3]){const b=Buffer.alloc(N*N),C=L/N;for(let j=0;j<N;j++)for(let i=0;i<N;i++){const g=(p,q)=>h[((j+q+N)%N)*N+(i+p+N)%N],dx=(g(1,0)-g(-1,0))/(2*C),dz=(g(0,1)-g(0,-1))/(2*C),l=Math.hypot(dx,1,dz);b[j*N+i]=25+Math.max(0,(dx*.55+.5+dz*.67)/l)*220}fs.writeFileSync(process.argv[3],Buffer.concat([Buffer.from(`P5\n${N} ${N}\n255\n`),b]))}
