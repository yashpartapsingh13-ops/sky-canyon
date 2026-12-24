/* Sky canyon: the cut scenes. Every mission can have an "open" (before you take over), scenes in between, and an "end".
   A scene is a list of shots: d seconds long, cast = who is where and what they do, cam = one camera, ap = how strongly the lens blurs what is
   not in focus, slow = speed of time, say = radio lines, cap = place and time, title = the name of the mission. See FILM in js/game.js. */
(()=>{
const S='Stella',R='Rook',T='Tower',KITE='Red Kite',W='Wren',M2='Moose',A6='Angel Six',PI=Math.PI,ez=k=>{k=Math.max(0,Math.min(1,k));return k*k*(3-2*k)};
const EYE=[0,.89,-3.92];
/* close-up of the pilot. yaw: where he looks, first and then */
const face=(F,me,o)=>Object.assign({d:2.4,pit:true,cast:{me},ap:.011,focus:.72,hh:.16,cam:F.k.pit(o.p||[.27,1.0,-4.63],o.l||[.0,.875,-3.95],{p2:o.p2||[.22,.985,-4.60],f:o.f||[40,37],e:'lin'}),act:(f,u)=>f.head((o.y0||0)+((o.y1||0)-(o.y0||0))*ez((u-.25)/.4),(o.x0||0)+((o.x1||0)-(o.x0||0))*ez((u-.45)/.3))},o.s||{});
/* the last shot of an opening: from in front of the jet to behind it, with the title */
const hand=(F,name,n,o={})=>{const g=F.now().on,d=o.d||4.6;return {d,cast:{me:F.home(d,o.me)},cam:F.k.hand(o.p||(g?[15,7.5,-1.3]:[19,10,1.2]),o.l||[0,0,.3],{p2:o.p2||(g?[12.5,6,-1.0]:[15,9,2.0]),g,t:o.t||.42,sw:o.sw,f:g?40:44}),title:{t:name,b:'Mission '+(window.SCMissions.findIndex(m=>m.name===name)+1||n),d:3.3},hh:.12,say:o.say,on:[[.15,f=>{f.snd('boomfar',{g:.55,cut:420,ui:1});f.snd('thun3',{g:.25,cut:300,ui:1})}]].concat(o.on||[])}};
const X={};

/* ================================================================ First flight */
X.training={
 open(F){const k=F.k,q=F.now(),y={x:q.x-9,z:q.z-17};
  return [
  {d:4.8,cap:['Valle Alta air base','08:30'],mus:'low',ap:.010,focus:(f,u,t)=>t<1.5?'g':'me',pull:3,cast:{me:F.home(0,{thr:.3}),g:['green',{x:q.x+8.5,z:q.z-12,psi:PI+.4}],y:['yellow',{x:y.x,z:y.z,psi:PI-.35}]},cam:k.lev('me',[21,11.5,-1.0],[4,3.4,-.5],{p2:[23.5,10.0,-.7],f:[36,33],e:'lin'}),say:[[.7,R,'Morning, One. New jet, same sky. I\u2019ll talk you through it.']]},
  face(F,F.home(0,{thr:.3}),{y0:-.45,y1:.10,s:{d:2.3}}),
  hand(F,'First flight',1,{me:{thr:.6}})]},
 end(F){const k=F.k,q=F.now(),x=q.x,z=q.z,y=Math.max(q.y,F.G(x,z)+800),sp=Math.atan2(F.sun.x,-F.sun.z),J=(a,b,c)=>['f18',{x:x+a*Math.cos(sp)-c*Math.sin(sp),y:y+b,z:z+a*Math.sin(sp)+c*Math.cos(sp),psi:sp,v:205,pt:0}];
  return [
  {d:5.0,mus:'win',cast:{me:{x,y,z,psi:sp,v:205,gam:0},a:J(26,-1,22),b:J(-26,-1,24),c:J(54,-2,46)},ap:.003,focus:'me',cam:k.lev('me',[36,-26,13],[-10,8,-2],{p2:[24,-40,16],f:[44,40],e:'lin'}),say:[[.5,W,'One flies better than you do, Rook.'],[2.7,R,'One had a good teacher.']]},
  {d:3.4,cast:{me:{x,y,z:z-800,psi:sp,v:205,rr:0,gam:.02,pt:1.1,pk:1.2,n:3.4},a:['f18',{x:x+26*Math.cos(sp)-22*Math.sin(sp),y:y-1,z:z-800+26*Math.sin(sp)+22*Math.cos(sp),psi:sp,v:205,pt:1.1,pk:.9,n:3.2}]},cam:k.lev('me',[-38,-4,7],[14,0,0],{f:[48,42],e:'lin'}),out:.8}]}};

/* ================================================================ Four against eight */
X.sweep={
 open(F){const k=F.k,q=F.now(),J=(a,b,c)=>['f18',{x:q.x+a,y:q.y+b+500,z:q.z+c-300,psi:0,v:215,con:.8}],E=(a,b,c)=>['su57',{x:q.x-900+a,y:q.y+900+b,z:q.z-5200+c,psi:PI,v:215,con:1}];
  return [
  {d:4.6,cap:['Central valley','13:08'],mus:'low',sky:1,cast:{me:{x:q.x,y:q.y+500,z:q.z-300,psi:0,v:215,con:.8},a:J(34,-1,26),b:J(-34,-1,28),c:J(66,-3,54)},ap:.002,focus:'me',cam:k.lev('me',[46,-30,9],[-16,10,-1],{p2:[28,-48,13],f:[42,38],e:'lin'}),say:[[.5,S,'Eight contacts, high over the central valley. They\u2019re looking for you.']]},
  {d:3.7,mus:'strike',sky:1,cast:Object.fromEntries([0,1,2,3,4,5,6,7].map(i=>['e'+i,E((i%4)*62-93+(i>3?28:0),(i>3?26:0)-(i%4)*5,(i>3?-140:0)-Math.abs(i%4-1.5)*44)])),cam:k.lev('e1',[150,-42,-18],[-40,20,4],{p2:[104,-34,-13],f:[36,40],e:'lin'}),say:[[.4,W,'Eight against four. That\u2019s hardly fair on them.']]},
  hand(F,'Four against eight',5,{})]},
 end(F){const k=F.k,q=F.now(),x=q.x,z=q.z,y=Math.max(q.y,F.G(x,z)+900),h=Math.atan2(F.sun.x,-F.sun.z)+.5,J=(a,b,c,pt)=>['f18',{x:x+a*Math.cos(h)-c*Math.sin(h),y:y+b,z:z+a*Math.sin(h)+c*Math.cos(h),psi:h,v:210,pt:0,pk:1.6,n:1}],br=(f,n,p)=>{const a=f.get(n);a.pt=p;a.n=5;a.pk=3;a.gt=.35};
  return [
  {d:5.2,mus:'win',cast:{me:{x,y,z,psi:h,v:210,pt:0},a:J(24,-1,20),b:J(-24,-1,22),c:J(48,-2,42)},cam:k.lev('me',[86,-9,-9],[0,6,2],{p2:[70,-7,-12],f:[34,40],e:'lin'}),on:[[2.0,f=>br(f,'b',-1.25)],[2.6,f=>br(f,'a',1.25)],[3.1,f=>br(f,'c',1.25)],[3.6,f=>{const m=f.lead;m.gt=.9;m.n=5;m.ab=1}]],say:[[.5,S,'The sky is empty. I\u2019ve never seen it so empty.']]},
  {d:3.2,cast:{me:{x,y:y+300,z,psi:h,gam:.55,v:205,rr:2.2,tr:0,n:1.4,ab:1}},cam:k.lev('me',[-20,8,-6],[4,0,2],{p2:[-26,5,-9],f:[40,38],e:'lin'}),out:.7}]}};

/* ================================================================ Nobody left behind */
X.limp={
 open(F){const k=F.k,q=F.now(),c=[q.x+500,q.y+60,q.z+1000];
  return [
  {d:5.4,cap:['South of Lago Nord','18:33'],mus:'low',ap:.004,focus:'m',cast:{m:['f18',{x:c[0],y:c[1],z:c[2],psi:q.psi,v:125,smoke:1.1,phi:.09,pt:-.07,pk:.5}]},cam:k.lev('m',[13,15,1.6],[-1,0,.2],{p2:[4,17,3.2],f:[42,38],e:'lin'}),say:[[.4,M2,'One, I\u2019ve lost an engine and most of my sense of humour. I can\u2019t outrun anybody.']]},
  {d:2.8,mus:'strike',lag:6,cast:{a:['su57',{psi:q.psi+.1,v:240,gam:-.10,pass:[c[0]-500,c[1]+500,c[2]-1400,1.3],pt:.5,pk:.8,n:2}],b:['su57',{psi:q.psi+.1,v:240,gam:-.10,pass:[c[0]-455,c[1]+520,c[2]-1450,1.6],pt:.5,pk:.8,n:2}]},free:1,cam:k.trip([c[0]-490,c[1]+514,c[2]-1370],'a',{f:[30,50]})},
  hand(F,'Nobody left behind',8)]},
 end(F){const k=F.k,z=-1500,y=F.G(2400,z);
  return [
  {d:5.0,mus:'win',lag:7,fade:2.2,ap:.004,focus:'m',cast:{m:['f18',{psi:PI,v:82,gam:-.045,pass:[2400,y+26,z,2.6],smoke:1,phi:.05,pt:-.05,pk:.6,aoa:7}],me:{psi:PI,v:92,gam:-.03,pass:[2444,y+58,z-90,2.6],aoa:6,gear:0}},cam:k.trip([2372,y+2.0,z+44],'m',{f:[24,46]}),say:[[.5,M2,'I owe you one, One. I\u2019ll owe you two if the gear comes down.']]},
  {d:3.6,ap:.012,focus:(f,u,t)=>t<1.4?'r':'me',pull:3,cast:{me:{x:2400,z:-900,psi:PI,ground:true,gear:1,v:6,thr:.25},r:['red',{x:2408.5,z:-872,psi:-1.0,m:0}],g:['green',{x:2391,z:-868,psi:.8}]},cam:k.trip([2411.6,F.H(2412,-867)+1.5,-868.0],null,{l:[2403,F.H(2400,-885)+1.8,-885],l2:[2403,F.H(2400,-885)+1.8,-882],f:[34,31],e:'lin'}),on:[[.5,f=>{f.get('r').mr=2.2}]],out:.8}]}};

/* ================================================================ Angel Six */
X.rescue={
 open(F){const k=F.k,[x0,z0,h,s]=F.spot(-11800,{r:900}),X=z=>F.roadX(z);
  return [
  {d:4.0,cap:['Northern valley','13:22'],mus:'low',pre2:[x0,z0],ap:.003,focus:'c',cast:{c:['chuter',{x:x0+30,y:h+120,z:z0-60,psi:1.2,v:6.5,gam:-1.45}]},cam:k.lev('c',[7,8.5,-1.6],[0,0,2.6],{p2:[14,10,-3.4],f:[56,46],e:'lin'})},
  {d:4.6,ap:.011,focus:(f,u,t)=>t<2.6?'p':'a',pull:2.4,nocars:1,cast:{p:['guard',{x:x0,z:z0,psi:-.35*s}],a:['ural',{x:0,z:z0-150,psi:PI,v:13,road:{},dust:1,near:1}],b:['ural',{x:0,z:z0-186,psi:PI,v:13,road:{},dust:1,near:1}]},cam:k.trip([x0+2.2*s,h+1.6,z0+4.6],null,{l:[x0-2.5*s,h+1.4,z0-8],l2:[X(z0-60),h+1.4,z0-60],f:[42,34],e:'lin'}),say:[[.4,R,'One, it\u2019s Rook. I\u2019m down, I\u2019m fine, and I\u2019ve got company on the road.']]},
  hand(F,'Angel Six',10)]},
 end(F){const k=F.k,q=F.now(),z=Math.max(-12000,Math.min(q.z,-2500)),x=F.route(z),y=F.G(x,z)+85,sp=Math.atan2(F.sun.x,-F.sun.z);
  return [
  {d:5.0,mus:'win',ap:.003,focus:'h',cast:{h:['seahawk',{x,y,z,psi:PI-.1,v:62,aoa:-5}],me:{x:x+70,y:y+36,z:z-70,psi:PI-.1,v:84,aoa:7}},cam:k.lev('h',[21,-15,1.2],[0,1,0],{p2:[12,-19,3],f:[44,40],e:'lin'}),say:[[.5,S,'Ten minutes ago I\u2019d have bet against it. Come home, all of you.']]},
  {d:3.6,lag:6,cast:{h:['seahawk',{x,y,z:z+260,psi:PI-.1,v:62,aoa:-5}],me:{psi:PI-.1,v:190,pass:[x+34,y+26,z+330,1.7],pt:.9,pk:1,n:3}},cam:k.lev('h',[-30,9,5],[30,0,3],{f:[46,50],e:'lin'}),out:.7}]}};

/* ================================================================ Black canyon */
X.canyon={
 open(F){const k=F.k,z0=-12800,q=F.now(),X=z=>F.roadX(z),h=F.G(X(z0),z0),fu=i=>['fuel',{x:X(z0-i*20)+(i%2?6.5:-6.5),z:z0-i*20,psi:i%2?.12:PI+.1}];
  return [
  {d:6.2,nocars:1,cap:['River valley','03:05'],mus:'low',pre2:[X(z0),z0],ap:.007,focus:(f,u,t)=>t<2.4?'p':'b',pull:2,start:f=>{f.wreck(X(z0-9)+4.4,z0-9,.10);f.wreck(X(z0-31)-3.8,z0-31,.12);f.wreck(X(z0-66)+3,z0-66,.15)},cast:{a:fu(0),b:fu(1),c:fu(2),d:fu(3),p:['guard',{x:X(z0+3)+2.0,z:z0+3,psi:PI-.6}]},cam:k.trip([X(z0+15)-1.2,h+1.6,z0+15],null,{l:[X(z0-14)+.6,h+2.0,z0-14],p2:[X(z0+13)-.6,h+1.65,z0+13],f:[42,38],e:'lin'}),say:[[.4,S,'Their fuel dump is thirteen kilometres up the river. No lights, no radio, nobody above ninety metres.']]},
  {d:3.3,mus:'strike',ap:.003,focus:'me',cast:{me:{x:F.route(400),y:F.G(F.route(400),400)+44,z:400,psi:Math.atan2(F.route(100)-F.route(400),300),v:215,phi:.25,pt:-.2,n:1.6},w:['f18',{x:F.route(400)-34,y:F.G(F.route(400),400)+48,z:436,psi:Math.atan2(F.route(100)-F.route(400),300),v:215,phi:.2,pt:-.2}]},cam:k.lev('me',[-30,9,5],[16,-3,-1],{p2:[-26,5,3.6],f:[48,44],e:'lin'}),say:[[.5,W,'I love a quiet walk in the dark.']]},
  hand(F,'Black canyon',12)]},
 end(F){const k=F.k,z0=-12800,X=z=>F.roadX(z),h=F.G(X(z0),z0);
  return [
  {d:4.8,nocars:1,mus:'win',ap:.004,focus:40,pre2:[X(z0),z0],start:f=>{for(const n of ['a','b','c'])f.char(n);[0,20,40,60,80].forEach((d,i)=>f.wreck(X(z0-d)+(i%2?6.5:-6.5),z0-d,.7+i*.14))},on:[[1.3,f=>f.fire(X(z0-62)+4,h+4,z0-62,1.5)],[2.7,f=>f.fire(X(z0-84)-5,h+4,z0-84,1.2)]],cast:{a:['fuel',{x:X(z0)-6.5,z:z0,psi:PI+.3}],b:['fuel',{x:X(z0-20)+6.5,z:z0-20,psi:-.2}],c:['fuel',{x:X(z0-40)-6.5,z:z0-40,psi:PI-.2}]},cam:k.trip([X(z0+34)+1.5,h+1.7,z0+34],null,{l:[X(z0-24),h+4.5,z0-24],l2:[X(z0-24),h+7.5,z0-26],p2:[X(z0+31)+1.0,h+1.9,z0+31],f:[44,40],e:'lin'}),say:[[.6,S,'Good work. They\u2019ll be walking to the next war.']]},
  {d:3.4,cast:{me:{x:F.route(-4000)+40,y:F.G(F.route(-4000),-4000)+330,z:-4000,psi:PI,v:210,phi:.4,pt:-.2,pk:.7,n:2},w:['f18',{x:F.route(-4000)+82,y:F.G(F.route(-4000),-4000)+332,z:-4034,psi:PI,v:210,phi:.4,pt:-.2,pk:.6}]},cam:k.lev('me',[22,-18,3],[-4,0,0],{p2:[17,-21,5],f:[42,38],e:'lin'}),out:.7}]}};

/* ================================================================ after an ejection: the helicopter comes for you */
X._rescue={pick(F){const k=F.k,[x,z,h,s]=F.spot(F.now().z,{r:900}),psi=.4*s,rx=q=>F.roadX(q),px=x-8.5*s,hp=F.G(px,z);
  return [
  {d:4.6,cap:['Valley floor','Twenty minutes later'],mus:'low',pre2:[x,z],fade:1.6,lag:5,ap:.006,focus:'h',nocars:1,cast:{p:['guard',{x:px,z,psi:-.12*s}],h:['seahawk',{psi:PI+Math.atan2(rx(z-14)-rx(z-120),106),v:33,a:-4.6,gam:-.10,pass:[rx(z-15)+2*s,hp+13,z-15,4.6],aoa:3}]},cam:k.trip([px+1.9*s,hp+1.55,z+4.8],'h',{l:[0,0,-1.5],f:[34,50]}),say:[[.5,A6,'Ibex One, Angel Six. I see you. Stay where you are, we\u2019re coming down.']]},
  {d:4.0,ap:.007,focus:(f,u,t)=>t<1.6?'h':'p',pull:3,cast:{p:['guard',{x,z,psi:-psi}],h:['seahawk',{x:x-20*s,y:h+9,z:z-15,psi:PI+.5*s,v:0,aoa:1}]},cam:k.trip([x+7*s,h+1.4,z+8.5],null,{l:[x-9*s,h+4.6,z-9],p2:[x+5.6*s,h+1.5,z+9.5],f:[52,48],e:'lin'}),act:(f,u,t)=>{const a=f.get('h');a.p.y=h+9-u*2.4+Math.sin(t*1.7)*.12;a.phi=Math.sin(t*1.1)*.015;for(let i=0;i<2;i++)f.dust(x-20*s+f.rand(-11,11),h+.6,z-15+f.rand(-11,11))},vib:.25,out:.9}]}};

/* ================================================================ 1 Scramble */
X.scramble={
 open(F){const k=F.k,c=F.peak(1000,-5300,420),q=F.now(),y={x:q.x-9,z:q.z-17};
  return [
  {d:4.4,cap:['Northern pass','06:31'],mus:'low',lag:9,cast:{a:['su57',{psi:3.30,gam:-.05,v:235,pass:[c[0]+15,c[2]+50,c[1],2.35],pt:.5,pk:.6}],b:['su57',{psi:3.30,gam:-.05,v:235,pass:[c[0]+62,c[2]+72,c[1]-40,2.75],pt:.4,pk:.6}]},
   cam:k.trip([c[0],c[2]+19,c[1]],'a',{f:[26,54]}),say:[[.7,S,'Unknown aircraft, you are in closed airspace. Identify yourselves.']]},
  {d:3.0,ap:.007,focus:'a',pre2:[2400,-350],cast:{a:['su57',{x:2150,y:430,z:-2700,psi:3.2,v:215,phi:-.5,pt:.45,pk:1.1,n:1.6}],b:['su57',{x:2215,y:446,z:-2752,psi:3.2,v:215,phi:-.4,pt:.5,pk:1}]},
   cam:k.lev('a',[21,-11,.6],[-5,2,.4],{p2:[25,-5,2.4],f:[36,33],e:'lin'}),say:[[.9,S,'No answer. Tower, scramble the alert jet.']]},
  {d:3.8,cap:['Valle Alta air base','06:40'],ap:.010,fade:2.2,focus:(f,u,t)=>t<1.7?'y':'me',pull:4,cast:{me:F.home(0,{thr:.3}),y:['yellow',{x:y.x,z:y.z,psi:PI-.35}],g:['green',{x:q.x+8.5,z:q.z-13,psi:PI+.5}]},
   cam:k.lev('me',[25.5,-13.2,-1.0],[4,-4.6,-.7],{p2:[24,-11.0,-.75],f:[34,31]}),say:[[.6,T,'Ibex One, Valle Alta. The runway is yours.']]},
  face(F,F.home(0,{thr:.3}),{y0:.05,y1:.62,x1:-.05,s:{d:2.5}}),
  {d:2.2,ap:.006,focus:'me',cast:{me:F.home(0,{thr:.5})},cam:k.ride('me',[3.0,-.75,13.6],[-.1,-.15,6.5],{p2:[2.2,-.85,12.6],f:[40,36],e:'lin',level:1}),on:[[.7,f=>{f.lead.ab=.55;f.lead.thr=1;f.snd('abon',{g:.8})}],[1.0,f=>{f.lead.ab=1}]],vib:.4},
  {d:2.9,ap:.009,focus:'y',cast:{me:F.home(0,{thr:1,ab:0}),y:['yellow',{x:y.x+.4,z:y.z-6,psi:0}]},cam:k.lev('me',[28.6,-10.7,-1.25],[3,-3.0,-.7],{p2:[28.0,-10.1,-1.35],f:[36,33]}),on:[[.55,f=>{f.get('y').mr=2.6}],[1.15,f=>{f.lead.ab=1;f.snd('abon',{g:.9})}]],vib:.35},
  hand(F,'Scramble',1,{me:{thr:.75}})]},
 armed(F){const k=F.k,q=F.now(),x=q.x-300,z=q.z-2300,y=Math.max(q.y,F.G(x,z)+420);
  return [
  {d:2.9,mus:'fight',hh:.4,cast:{a:['su57',{x:x-9,y,z,psi:PI,v:215,n:1}],b:['su57',{x:x+13,y:y+4,z:z-9,psi:PI,v:215}]},cam:k.lev('a',[118,-7,-5],[0,-10,0],{p2:[62,-8,-6],f:[17,25],e:'lin'}),on:[[1.25,f=>{const a=f.get('a'),b=f.get('b');a.pt=1.25;a.n=5.5;a.pk=4;b.pt=-1.25;b.n=5.5;b.pk=4;a.gt=.1;b.gt=.12;f.slow(.45)}]],say:[[.3,S,'They\u2019re armed. Su-57s, two of them.']]},
  {d:2.3,pit:true,ap:.007,focus:.62,cast:{me:{x:q.x,y:q.y,z:q.z,psi:q.psi,v:220,pt:-.35,pk:.8},a:['su57',{x:q.x-90,y:q.y+70,z:q.z-900,psi:PI-.2,v:225,phi:.9,pt:.6,n:4}],b:['su57',{x:q.x+120,y:q.y+50,z:q.z-980,psi:PI+.2,v:225,phi:-.9,pt:-.6,n:4}]},cam:k.pit([.27,1.07,-3.46],[-.12,.93,-5.2],{p2:[.25,1.05,-3.50],f:48}),say:[[.15,R,'They\u2019re turning in on us. Weapons free, One.']]}]},
 more(F){const k=F.k,q=F.now(),x=q.x-500,z=q.z-2500,y=2500;
  return [{d:3.3,hh:.3,pre:1.6,cast:{a:['su57',{x,y,z,psi:2.9,v:240,gam:.04,con:1,phi:0}],b:['su57',{x:x+46,y:y+10,z:z-34,psi:2.9,v:240,gam:.04,con:1}]},cam:k.lev('a',[34,-15,-7],[-6,6,0],{p2:[27,-19,-4],f:[40,36]}),on:[[1.3,f=>{for(const n of ['a','b']){const a=f.get(n);a.rr=n==='a'?3.4:3.0;a.gt=-.75;a.gk=1.6;a.n=3.6}}],[2.2,f=>{f.get('a').rr=f.get('b').rr=0}]],say:[[.3,S,'Two more, high, straight at you. These ones know you\u2019re there.']]}]},
 end(F){const k=F.k,q=F.now(),x=q.x,z=q.z,y=Math.max(1250,F.G(x,z)+500),n={x,y,z,psi:PI-.25,v:200};
  return [
  {d:4.4,mus:'win',ap:.007,focus:(f,u,t)=>t<2.1?'r':'me',pull:3.2,cast:{me:{...n,pt:0},r:['f18',{x:x-21,y:y-1.5,z:z-5,psi:PI-.25,v:200}]},cam:k.lev('r',[13,10.5,1.8],[4.5,-10,.6],{p2:[11,13.5,2.6],f:[40,36],e:'lin'}),say:[[.4,R,'Scope\u2019s clean. Let\u2019s go home, One.']]},
  {d:6.0,mus:'ace',pre:2.2,ap:.004,focus:'k',cast:{me:{...n,con:1},r:['f18',{x:x-60,y:y-8,z:z+40,psi:PI-.25,v:200,con:1}],k:['ace',{x:x+900,y:y+1700,z:z-500,psi:PI-.6,v:190,phi:.55,tr:.05}]},cam:(f,u)=>{const a=f.get('k').p,m=f.lead.p,D=m.clone().sub(a).normalize(),sd=F.V(-D.z,0,D.x).normalize();return {p:a.clone().addScaledVector(D,-20+2*u).addScaledVector(sd,8-7*u).add(F.V(0,4.6,0)),l:a.clone().addScaledVector(D,9),f:48-4*u}},say:[[.5,S,'Wait. There was one more, very high. He never came down.'],[4.0,R,'What was he doing?']]},
  {d:3.2,ap:.006,focus:'k',cast:{k:['ace',{x:x+900,y:y+1700,z:z-500,psi:PI-.2,v:200,phi:.35,pt:.35}]},cam:k.lev('k',[15,-12,2.4],[-3,1,.6],{p2:[12,-13,3],f:[38,34],e:'lin'}),on:[[1.5,f=>{const a=f.get('k');a.rr=3.6;a.gt=-.6;a.n=4.5;f.slow(.55)}]],say:[[.2,S,'Watching. His tail is painted red.']],out:.7}]}};

/* ================================================================ 2 The runner */
X.runner={
 open(F){const k=F.k,[x,z,h]=F.spot(2600,{r:500}),w=F.route(900),q=F.now();
  return [
  {d:4.2,cap:['Radar station, south shore','19:01'],mus:'low',ap:.008,focus:'t',lag:6,cast:{t:['radartruck',{x,z,psi:.7,dish:1.1,near:1}],e:['su57',{psi:.02,v:265,pass:[x-9,h+34,z-4,2.2],pt:-.5,pk:.5}]},cam:(f,u,t)=>{const c=k.trip([x+10.5,h+1.5,z+12.5],null,{l:[x,h+4.4,z],l2:[x-1,h+5.4,z],p2:[x+9.4,h+1.4,z+12],f:[44,47]})(f,u);if(t>2.15)c.l.lerp(f.get('e').p,Math.min(1,(t-2.15)*1.4));return c},say:[[.5,S,'He came in under everything and photographed the whole station.']]},
  {d:3.2,lag:10,low:.9,cast:{e:['su57',{psi:-.02,v:215,pass:[w,7.5,900,1.9],pt:.12}]},cam:k.trip([w+12,1.4,880],'e',{f:[15,58]}),say:[[.6,S,'Now he\u2019s running home along the river, too low for a missile.']]},
  {d:2.6,cast:{me:{psi:q.psi,v:235,gam:-.12,pass:[q.x,q.y+70,q.z+500,1.5],phi:2.9,tr:0,rr:-2.1,n:3.4}},cam:k.lev('me',[13,-9,3.2],[-2,1,0],{p2:[9,-12,1.5],f:[44,40],e:'lin'}),slow:.75},
  hand(F,'The runner',2,{say:[[1.2,S,'He\u2019s right in front of you. Guns only.']]})]},
 end(F){const k=F.k,q=F.now(),z=Math.min(1200,q.z-200),x=F.route(z),sp=Math.atan2(F.sun.x,-F.sun.z);
  return [
  {d:4.0,mus:'win',lag:8,ap:.006,focus:'me',start:f=>{f.fire(x-20,1,z+10,.8);f.wreck(x-20,z+10,1.3)},cast:{me:{psi:.03,v:215,pass:[x+14,30,z,1.9],gt:0}},cam:k.trip([x+40,3,z-74],'me',{f:[30,46]}),on:[[1.75,f=>{f.lead.gt=1.15;f.lead.gk=1.8;f.lead.n=6.5;f.lead.ab=1;f.slow(.6)}]],say:[[.8,S,'He\u2019s in the river. Pictures and all.']]},
  {d:4.4,ap:.004,focus:'me',cast:{me:{x,y:820,z,psi:sp,gam:.22,gt:.08,v:210,phi:-.5,pt:.1,pk:.6}},cam:k.lev('me',[-22,-9,3.0],[5,0,1.4],{p2:[-26,5,3.6],f:[38,34],e:'lin'}),say:[[.7,S,'Nice flying, One. Come home.']],out:.6}]}};

/* ================================================================ 3 Under the radar */
X.radar={
 open(F){const k=F.k,[x,z,h]=F.spot(-2500,{r:900}),[xs,zs,hs]=F.spot(z>-2500?z-500:z+500,{r:320}),[xb,zr,hb]=F.spot(-2000,{r:700,river:1}),xr=F.route(zr);
  return [
  {d:4.0,cap:['Central valley','12:14'],mus:'low',ap:.011,focus:'t',cast:{t:['radartruck',{x,z,psi:.5,dish:.9,near:1}]},cam:k.trip([x+9.6,h+1.5,z+11.8],null,{l:[x,h+4.9,z],l2:[x,h+5.5,z],p2:[x+8.0,h+2.1,z+12],f:[44,39],e:'lin'}),say:[[.5,S,'They\u2019ve put a radar in the middle of our valley.']]},
  {d:3.2,lag:5,cast:{s:['pantsir',{x:xs,z:zs,psi:2.7,near:1}]},cam:(f,u,t)=>{const c=k.trip([xs+9,hs+1.2,zs+13],null,{l:[xs,hs+3,zs],p2:[xs+8.4,hs+1.3,zs+12.4],f:[44,50]})(f,u),m=f.get('m');if(m&&t>1.15)c.l.lerp(m.p,Math.min(.75,(t-1.15)*1.1));return c},on:[[1.0,f=>{f.spawn('m','msl',{x:xs,y:hs+4.4,z:zs-1,psi:2.6,gam:.9,v:35,a:150,to:f.V(xs+420,hs+1400,zs+900),hk:.5});f.snd('rocket',{g:.9});f.snd('mis',{g:.7});f.fire(xs,hs+2.2,zs,.22)}]],say:[[.3,S,'And missile trucks around it. Above ninety metres, they see you.']],vib:.25},
  {d:3.0,lag:9,cast:{me:{psi:.04,v:220,pass:[xr,20,zr,1.75],phi:.5,pt:-.45,pk:1.2,n:2.4}},cam:k.trip([xb,hb+2.0,zr],'me',{f:[24,56]})},
  {d:2.3,pit:true,pilot:false,hh:.3,cast:{me:{x:F.route(-1300),y:62,z:-1300,psi:.06,v:215,phi:.3,pt:-.12,n:1.4}},cam:k.pit(EYE,[0,.86,-6.5],{l2:[-.12,.85,-6.5],f:[60,56]}),vib:.3},
  hand(F,'Under the radar',3)]},
 crest(F){const k=F.k,q=F.now(),c=F.peak(q.x,q.z-3300,900);
  return [{d:3.7,mus:'fight',lag:5,cast:Object.fromEntries([-1,0,1].map(i=>['e'+(i+1),['su57',{psi:PI+.04,v:230,gam:.06,pass:[c[0]+i*42,c[2]+24+Math.abs(i)*7,c[1]-Math.abs(i)*26,1.15],gt:-.03,gk:1.2,n:1.5}]])),free:1,cam:k.trip([c[0]+8,c[2]+4,c[1]+150],'e1',{f:[26,52]}),on:[[1.5,f=>f.slow(.6)]],say:[[.3,S,'Three fighters from the north. They want their radar back.']]}]},
 end(F){const k=F.k,q=F.now(),[x,z,h]=F.spot(Math.max(-14000,Math.min(q.z,-1500)),{r:600});
  return [
  {d:4.2,mus:'win',lag:8,ap:.005,focus:'t',start:f=>{f.char('t');f.wreck(x-2,z-3,.8)},cast:{t:['radartruck',{x,z,psi:.5,near:1}],me:{psi:PI,v:190,pass:[x+6,h+27,z,2.5],phi:.35,pt:-.1}},cam:k.trip([x+9,h+1.5,z+24],null,{l:[x+1,h+7,z],l2:[x+2,h+9.5,z],p2:[x+7,h+1.7,z+22],f:[56,58],e:'lin'}),say:[[.5,S,'That was the last of them. The valley is ours again.']]},
  {d:3.6,cast:{me:{x:x+200,y:h+420,z:z+500,psi:PI-.4,gam:.2,v:215,phi:.3,rr:1.9,tr:0,n:1.6}},cam:k.lev('me',[17,-13,-2],[-2,0,0],{p2:[14,-15,2],f:[40,36],e:'lin'}),out:.6}]}};

/* ================================================================ 4 Road block */
X.convoy={
 open(F){const k=F.k,z0=-700,X0=z=>F.roadX(z),h=F.G(X0(z0),z0),mid=F.now(),tr=i=>['ural',{x:0,z:z0-14-i*27,psi:PI,v:15,road:{},dust:1,near:1}];
  return [
  {d:4.2,nocars:1,cap:['Valley road, going south','17:58'],mus:'low',ap:.012,low:.35,pull:7,focus:(f,u,t)=>{let b='p',d=1e9;for(const n of ['p','a','b','c']){const q=f.get(n);if(q){const z=q.p.z-z0;if(z<4&&-z<d){d=-z;b=n}}}return b},cast:{p:['pantsir',{x:0,z:z0-24,psi:PI,v:15,road:{},dust:1,near:1}],a:tr(1.6),b:tr(2.6),c:tr(3.6),d:tr(4.6)},cam:k.trip([X0(z0)+4.1,h+.62,z0+5],null,{l:[X0(z0-26),h+1.7,z0-26],l2:[X0(z0-22),h+1.9,z0-20],p2:[X0(z0)+4.4,h+.7,z0+4],f:[40,44],e:'lin'}),say:[[.5,S,'Eight trucks with fuel and ammunition, heading for Valle Alta.']],vib:.3},
  {d:3.2,nocars:1,cast:{p:['pantsir',{x:0,z:z0+40,psi:PI,v:15,road:{},dust:1}],a:tr(-1),b:tr(0),c:tr(1),d:tr(2),e:tr(3),g:tr(4),i:tr(5)},cam:k.lev('c',[-52,-20,35],[24,2,0],{p2:[-24,-22,29],f:[42,38],e:'lin'}),say:[[.5,S,'If they reach the bridge, the next attack starts tonight.']]},
  {d:2.9,slow:.7,cast:{me:{x:mid.x+100,y:mid.y+260,z:mid.z+900,psi:.02,v:215,phi:0,rr:2.6,tr:0,gt:-.35,gk:.9,n:3.6}},cam:k.lev('me',[5,-15,-3.6],[0,0,0],{p2:[12,-12,-2],f:[42,38],e:'lin'})},
  hand(F,'Road block',4)]},
 end(F){const k=F.k,q=F.now(),z=Math.max(-9000,Math.min(q.z,-1200)),x=z=>F.roadX(z),h=F.G(x(z),z),sp=Math.atan2(F.sun.x,-F.sun.z);
  return [
  {d:4.6,nocars:1,mus:'win',ap:.007,low:.5,focus:'a',start:f=>{for(const n of ['a','b','c'])f.char(n);[0,24,52].forEach((d,i)=>f.wreck(x(z-d)-2.5,z-d-2,.42+i*.2))},cast:{a:['ural',{x:0,z,psi:2.9,road:{},near:1}],b:['ural',{x:0,z:z-24,psi:2.5,road:{o:1.2},near:1}],c:['ural',{x:0,z:z-52,psi:3.4,road:{o:-1}}],me:{psi:.02,v:205,pass:[x(z)+9,h+40,z-20,2.9],pt:.3,pk:.4}},cam:k.trip([x(z)+7.8,h+1.0,z+19],null,{l:[x(z-14),h+3.6,z-14],l2:[x(z-14),h+7.5,z-16],p2:[x(z)+6.6,h+1.2,z+17],f:[46,50],e:'lin'}),say:[[.6,S,'Nothing is moving on that road any more. Good work, One.']]},
  {d:4.0,cast:{me:{x:x(z)+80,y:h+520,z:z-300,psi:sp-.25,gam:.05,v:205,phi:-.6,pt:.35,pk:.7,n:2}},ap:.004,focus:'me',cam:k.lev('me',[-22,9,3],[5,0,1.2],{p2:[-25,-4,3.8],f:[38,34],e:'lin'}),out:.6}]}};

/* ================================================================ 5 Night watch */
X.night={
 open(F){const k=F.k,q=F.now(),B=(i,dx,dz)=>['tu22',{x:2300+dx,y:1500+i*9,z:-3300+dz,psi:PI,v:112}];
  return [
  {d:4.6,cap:['North of the pass','02:09'],mus:'low',sky:1,pre2:[2400,-350],cast:{a:B(0,0,0),b:B(1,-62,-48),c:B(2,60,-52),d:B(3,4,-104)},cam:k.lev('a',[46,-27,-5],[-22,2,2],{p2:[38,-33,-1],f:[40,36],e:'lin'}),say:[[.6,S,'Four heavy bombers. Low, slow, and straight for Valle Alta.']]},
  {d:2.6,sky:1,pre2:[2400,-350],cast:{a:B(0,0,0),b:B(1,-62,-48),c:B(2,60,-52),d:B(3,4,-104)},cam:k.lev('d',[-44,-9,3],[60,2,0],{p2:[-38,-7,2.4],f:[42,40],e:'lin'}),vib:.2},
  {d:3.8,cap:['Valle Alta air base','02:15'],ap:.013,fade:2,focus:(f,u,t)=>t<1.6?'y':'me',pull:3.5,cast:{me:F.home(0,{thr:.4}),y:['yellow',{x:q.x-7,z:q.z-19,psi:PI-.2}]},cam:k.lev('me',[40,-10.5,-1.0],[4,-2.6,-.4],{p2:[38,-9.4,-.9],f:[21,19]}),say:[[.5,T,'Ibex One, you\u2019re the only one ready. Go, go.']]},
  face(F,F.home(0,{thr:.4}),{y0:.35,y1:-.05,s:{d:2.4}}),
  {d:2.6,ap:.010,focus:'y',cast:{me:F.home(0,{thr:1}),y:['yellow',{x:q.x-8.4,z:q.z-22.6,psi:0}]},cam:k.lev('me',[27.8,-10.6,-1.3],[3,-3,-.6],{p2:[27.2,-10.0,-1.4],f:[36,33]}),on:[[.4,f=>{f.get('y').mr=2.6}],[1.0,f=>{f.lead.ab=1;f.snd('abon',{g:.9})}]],vib:.35},
  hand(F,'Night watch',5,{me:{thr:.8}})]},
 second(F){const k=F.k,q=F.now(),d=F.sun,C=[q.x,Math.max(q.y,900),q.z-900],P=(r,a,b)=>[C[0]+d.x*r+a*-d.z,C[1]+d.y*r+b,C[2]+d.z*r+a*d.x],L=Math.hypot(d.x,d.z),h=Math.atan2(-d.z/L,-d.x/L);
  const at=(ty,r,a,b)=>{const p=P(r,a,b);return [ty,{x:p[0],y:p[1],z:p[2],psi:h,v:ty==='tu22'?105:118}]};
  return [{d:4.4,sky:1,slow:.62,cast:{a:at('tu22',430,-190,-6),b:at('tu22',470,-255,14),e:at('su57',400,-262,40),g:at('su57',410,-150,-34)},cam:k.trip(C,null,{l:P(430,0,0),l2:P(430,8,2),f:[17,15],e:'lin'}),say:[[.4,S,'Second pair, and this time they brought fighters.']]}]},
 end(F){const k=F.k,z=-1500,y=F.G(2400,z);
  return [
  {d:4.4,mus:'win',lag:9,fade:2.4,cast:{me:{psi:PI,v:205,pass:[2400,y+30,z,2.2],rr:0,tr:0,ab:1,gear:0}},cam:k.trip([2362,y+2.2,z+26],'me',{f:[26,58]}),on:[[1.7,f=>{f.lead.rr=5.2}],[2.95,f=>{f.lead.rr=0;f.lead.phi=0;f.lead.gt=.4}]],say:[[.4,T,'All four down. Everybody down here owes you a drink.']]},
  {d:4.2,ap:.012,focus:(f,u,t)=>t<1.5?'r':'me',pull:3,cast:{me:{x:2400,z:-900,psi:PI,ground:true,gear:1,v:6,thr:.25},r:['red',{x:2408.5,z:-872,psi:-1.0,m:0}],g:['green',{x:2391,z:-868,psi:.8}]},cam:k.trip([2411.6,F.H(2412,-867)+1.5,-868.0],null,{l:[2403,F.H(2400,-885)+1.8,-885],l2:[2403,F.H(2400,-885)+1.8,-882],f:[34,31],e:'lin'}),on:[[.7,f=>{f.get('r').mr=2.2}]],out:.8}]}};

/* ================================================================ 6 Thunderhead */
X.storm={
 open(F){const k=F.k,q=F.now(),[x,z,h]=F.spot(q.z,{r:900});
  return [
  {d:3.8,cap:['Radar station, north side','16:44'],mus:'low',lag:7,cast:{t:['radartruck',{x,z,psi:.6,dish:.9,near:1}]},cam:k.trip([x+11,h+1.5,z+13],null,{l:[x,h+4.4,z],l2:[x,h+5.6,z],f:[46,42]}),on:[[1.7,f=>{f.bolt(x-70,z-150);f.flash(1.6);f.fire(x,h+6,z,.22);f.get('t').dish=.05;f.snd('thun1',{g:1})}]],say:[[2.0,S,'Ibex One, Stella. Lightning just took my radar.']],vib:.2},
  {d:3.2,cast:{me:{x:q.x,y:Math.max(q.y+260,620),z:q.z+300,psi:q.psi,v:215,phi:.35,pt:-.3,pk:.8,n:1.8}},cam:k.ride('me',[6.6,1.5,6.2],[-2.5,.2,-8],{p2:[6.4,1.3,5.6],f:[60,56]}),on:[[1.2,f=>{const p=f.lead.p;f.bolt(p.x-420,p.z-900);f.flash(1)}]],vib:.7,say:[[.7,S,'I can\u2019t see a thing. You\u2019ll have to be my eyes.']]},
  face(F,{x:q.x,y:Math.max(q.y+260,620),z:q.z-200,psi:q.psi,v:215,phi:-.12,pt:.12},{y0:-.25,y1:.3,x0:.05,x1:.12,s:{d:2.5,vib:.5,on:[[1.0,f=>f.flash(1.2)]]}}),
  hand(F,'Thunderhead',6)]},
 ontop(F){const k=F.k,q=F.now(),x=q.x,z=q.z-300,top=4110;
  return [
  {d:4.4,sky:1,lag:6,cast:{me:{psi:q.psi,v:225,gam:.85,pass:[x,top+60,z,1.5],gt:.25,gk:.55,n:3.2,ab:1}},cam:k.trip([x+30,top+74,z-66],'me',{f:[50,40]}),on:[[1.1,f=>f.slow(.4)]],mus:'strike'},
  {d:3.6,sky:1,ap:.004,focus:'b',pre:1.5,cast:{a:['tu22',{x:x-170,y:4800,z:z-3000,psi:PI,v:120,con:1}],b:['tu22',{x,y:4770,z:z-2900,psi:PI,v:120,con:1}],c:['tu22',{x:x+170,y:4830,z:z-3000,psi:PI,v:120,con:1}],e:['su57',{x:x+60,y:4950,z:z-2950,psi:PI,v:120}]},cam:k.lev('b',[50,-27,3],[-26,14,3],{p2:[38,-33,7],f:[44,40],e:'lin'}),say:[[.3,S,'I can hear you clearly again. What do you see up there?']]}]},
 end(F){const k=F.k,q=F.now(),y=Math.max(q.y,4500),sp=Math.atan2(F.sun.x,-F.sun.z);
  return [
  {d:4.4,mus:'win',sky:1,ap:.004,focus:'me',cast:{me:{x:q.x,y,z:q.z,psi:sp+.3,v:205,phi:-.4,pt:.15,pk:.6}},cam:k.lev('me',[19,15,1.5],[0,0,.4],{p2:[-20,13,4],l2:[3,0,.6],f:[42,38]}),say:[[.6,S,'Nothing but sunshine up there, I bet. Come home, One.']]},
  {d:3.2,sky:1,cast:{me:{x:q.x,y:4330,z:q.z,psi:sp,v:215,phi:0,rr:2.8,tr:0,gt:-.6,gk:1.1}},cam:k.lev('me',[-26,-8,9],[24,0,-3],{f:[44,40],e:'lin'}),on:[[1.15,f=>{f.lead.rr=0}]],out:.8}]}};

/* ================================================================ 7 The raid */
X.raid={
 open(F){const k=F.k,A=(u,v)=>F.apr(1,u,v),H=F.ap1[1].h,b=A(-257,197),l=A(-150,234),b2=A(-243,199),hy=F.G(b.x,b.z),s=A(-170,212),q=F.now(),c=F.peak(q.x+Math.sin(q.psi)*-250,q.z+Math.cos(q.psi)*250,520),pb=u=>['pbomber',Object.assign(A(u,238),{psi:H-PI/2})];
  return [
  {d:4.6,cap:['Lago Nord','05:48'],mus:'low',ap:.007,focus:'b1',cast:{b1:pb(-215),b2:pb(-168),b3:pb(-121),b4:pb(-74),f1:['fuel',Object.assign(A(-155,226),{psi:1.2})],p:['pantsir',Object.assign(A(-300,250),{psi:H})]},cam:k.trip([b.x,hy+1.1,b.z],null,{l:[l.x,hy+3.4,l.z],l2:[l.x,hy+4.0,l.z],p2:[b2.x,hy+1.5,b2.z],f:[38,34],e:'lin'}),say:[[.6,S,'Their bombers are parked wing to wing, fuelled for the next attack.']]},
  {d:3.0,ap:.013,focus:(f,u,t)=>t<1.9?'s':'b1',pull:4,cast:{b1:pb(-215),b2:pb(-95),s:['guard',Object.assign({},s,{psi:H+.35})],r:['radartruck',Object.assign(A(-330,262),{psi:H+.4,dish:1})]},cam:(f,u)=>{const p=A(-166.0,209.4),e=A(-214,224);return k.trip([p.x,hy+1.55,p.z],null,{l:[s.x+(e.x-s.x)*.07,hy+1.65,s.z+(e.z-s.z)*.07],f:[33,29],e:'lin'})(f,u)},on:[[1.0,f=>{f.get('s').mr=1.5}],[.9,f=>{f.at('fly2',f.V(s.x+900,hy+200,s.z+900),{g:.5,ref:900})}]],say:[[.4,S,'And they\u2019re still asleep.']],out:.3},
  {d:3.0,lag:9,fade:2.6,cast:{me:{psi:q.psi,v:235,pass:[c[0]+12,c[2]+34,c[1],1.7],phi:-.4,pt:.35,pk:1.2,n:2.2}},cam:k.trip([c[0],c[2]+9,c[1]],'me',{f:[24,56]})},
  hand(F,'The raid',7,{say:[[.9,S,'One pass low, then make it count.']]})]},
 airborne(F){const k=F.k,A=(u,v)=>F.apr(1,u,v),H=F.ap1[1].h,c=A(330,34),hy=F.G(c.x,c.z),E=(u,v,y,t)=>{const p=A(u,v);return ['su57',{psi:H,v:105,a:16,gam:.05,gt:.16,gk:.7,x:p.x,z:p.z,y:hy+y}]};
  return [{d:4.4,mus:'fight',lag:6,start:f=>{for(const u of [-215,-95,45,165]){const p=A(u,238);f.wreck(p.x,p.z,2)}},cast:Object.assign({a:E(60,2,7),b:E(-60,-8,6),c:E(-190,6,5)},Object.fromEntries([-215,-95,45,165].map((u,i)=>['w'+i,['pbomber',Object.assign(A(u,238),{psi:H-PI/2})]]))),cam:k.trip([c.x,hy+1.3,c.z],'a',{f:[24,50]}),act:f=>{for(let i=0;i<4;i++)if(!f.get('w'+i).ch){f.get('w'+i).ch=1;f.char('w'+i)}},say:[[.4,S,'Three got off the ground before you hit the runway. They\u2019re angry.']]}]},
 end(F){const k=F.k,A=(u,v)=>F.apr(1,u,v),H=F.ap1[1].h,m=A(620,150),hy=F.G(m.x,m.z),far=A(3200,150),boom=(u,v,s)=>f=>{const p=A(u,v);f.fire(p.x,hy+4,p.z,s);f.wreck(p.x,p.z,2);f.at('boom1',f.V(p.x,hy,p.z),{g:.9,ref:900})},K=A(260,170);
  return [
  {d:4.8,mus:'win',slow:.55,ap:.004,focus:'me',start:f=>{for(const u of [-215,-95,45,165]){const p=A(u,238);f.wreck(p.x,p.z,2)}},cast:{me:{x:m.x,z:m.z,y:hy+75,psi:H,gam:.10,v:200,phi:.2,pt:-.12,n:1.4}},cam:k.lev('me',[24,-8,1.2],[-16,3,-1.4],{p2:[20,-11,2.2],f:[40,38],e:'lin'}),on:[[.5,boom(165,238,2.2)],[1.2,boom(45,232,2.6)],[2.0,boom(-95,238,2.2)],[2.7,boom(105,226,1.8)],[3.4,boom(-215,238,2.4)]],say:[[.8,S,'That\u2019s every aircraft on the field. Outstanding.']]},
  {d:6.8,mus:'ace',ap:.005,focus:'k',start:f=>{for(const u of [-95,45,165]){const p=A(u,238);f.wreck(p.x,p.z,2)}},cast:{k:['ace',{x:K.x,z:K.z,y:hy+70,psi:H+PI,v:112,phi:-.35,pt:-.3,aoa:6}]},cam:k.lev('k',[20,9,1.5],[-8,-2,.8],{p2:[13,14,3],f:[40,36],e:'lin'}),say:[[.5,KITE,'You burn aircraft that cannot fight back.'],[3.4,KITE,'Come again tomorrow. I will be in the air.']],out:.8}]}};

/* ================================================================ 8 Red Kite */
X.kite={
 open(F){const k=F.k,q=F.now(),d=F.sun,L=Math.hypot(d.x,d.z),C=[q.x,q.y+80,q.z-300],P=(r,a,b)=>[C[0]+d.x*r-a*d.z/L,C[1]+d.y*r+b,C[2]+d.z*r+a*d.x/L],h=Math.atan2(-d.z/L,-d.x/L),at=(r,a,b)=>{const p=P(r,a,b);return ['su57',{x:p[0],y:p[1],z:p[2],psi:h,v:120,n:1}]},n={x:q.x,y:q.y,z:q.z+1200,psi:q.psi,v:225};
  return [
  {d:4.8,cap:['Above Lago Nord','19:32'],mus:'low',cast:{a:at(470,-250,-4),b:at(490,-300,12),c:at(520,-345,-14),d:at(500,-395,6)},cam:k.trip(C,null,{l:P(480,0,0),l2:P(480,16,2),f:[17,15],e:'lin'}),say:[[.6,S,'Every attack started here, and every one was led by him.']]},
  face(F,{...n,phi:.12,pt:-.1},{y0:-.1,y1:.55,s:{d:2.7,say:[[.5,R,'Right beside you, One.']]}}),
  {d:3.4,ap:.005,focus:(f,u,t)=>t<1.4?'me':'r',pull:3,cast:{me:{...n,phi:0},r:['f18',{x:n.x+26,y:n.y+2,z:n.z+20,psi:n.psi,v:225}]},cam:k.lev('me',[12,-13,1.8],[-3,8,.6],{p2:[8,-15,2.8],f:[40,36],e:'lin'}),on:[[1.7,f=>{for(const a of [f.lead,f.get('r')]){a.pt=1.35;a.pk=4;a.n=6;a.gt=-.12}f.slow(.6)}]],say:[[.8,S,'Tonight we take the airfield back.']]},
  hand(F,'Red Kite',8)]},
 duel(F){const k=F.k,q=F.now(),d=F.sun,C=F.V(q.x,q.y+40,q.z),s=C.clone().addScaledVector(d,1180),h=q.psi,cx=q.x+Math.sin(h)*500,cz=q.z-Math.cos(h)*500,y=q.y+20;
  return [
  {d:3.0,mus:'ace',lag:7,cast:{k:['ace',{x:s.x,y:s.y,z:s.z,psi:Math.atan2(-d.x,d.z),gam:-Math.asin(d.y),v:430,rr:1.6,tr:0,n:1}]},cam:k.trip([C.x+8,C.y-5,C.z+4],'k',{f:[8,40]}),say:[[.3,S,'One contact, straight out of the sun, very fast.']]},
  {d:3.8,cast:{me:{psi:h,v:230,pass:[cx-Math.cos(h)*7,y,cz-Math.sin(h)*7,1.0],phi:-.25,pt:-.35},k:['ace',{psi:h+PI,v:240,pass:[cx+Math.cos(h)*7,y+3.5,cz+Math.sin(h)*7,1.0],phi:2.4,rr:.5,tr:0}]},cam:(f,u,t)=>{const c=k.trip([cx-Math.cos(h)*37-Math.sin(h)*5,y+4.5,cz-Math.sin(h)*37+Math.cos(h)*5],null,{l:[cx,y+1.6,cz],f:[46,38],e:'lin'})(f,u);return c},on:[[.74,f=>f.slow(.13)],[2.95,f=>{f.slow(1);f.snd('sonic',{g:.5});f.lead.pt=1.2;f.lead.n=6;const a=f.get('k');a.rr=0;a.pt=1.2;a.n=6}]],say:[[.2,KITE,'You fly well, for people who are about to lose an airfield.']]},
  {d:3.0,ap:.005,focus:'k',cast:{k:['ace',{x:cx,y:y+300,z:cz-900,psi:h+PI+.6,v:220,phi:1.2,pt:1.25,n:6.5}]},cam:k.lev('k',[-15,-9,4],[4,0,.4],{p2:[-9,-15,3],f:[42,38],e:'lin'}),slow:.7}]},
 end(F){const k=F.k,q=F.now(),x=q.x,z=q.z,y=Math.max(q.y,F.G(x,z)+900),sp=Math.atan2(F.sun.x,-F.sun.z);
  return [
  {d:4.2,mus:'win',slow:.7,pre:1.6,cast:{k:['ace',{x,y,z,psi:sp+1.2,v:170,gam:-.15,gt:-.75,gk:.6,phi:.4,rr:2.2,tr:.12,burn:1}]},cam:k.lev('k',[30,-26,8],[-10,0,-1],{p2:[14,-42,14],l2:[2,0,-1],f:[44,40],e:'lin'}),on:[[3.0,f=>{const a=f.get('k');f.fire(a.p.x,a.p.y,a.p.z,1.9,a.vel.clone().multiplyScalar(.5));f.at('boom1',a.p,{g:1,ref:500,lag:.1});f.breakUp('k')}]],say:[[.5,S,'Red Kite is down. Lago Nord is ours.']]},
  {d:5.0,ap:.004,focus:'me',cast:{me:{x:900,y:620,z:900,psi:sp,gam:.02,v:205,phi:-.25,pt:0},r:['f18',{x:900+Math.cos(sp)*24-Math.sin(sp)*12,y:622,z:900+Math.sin(sp)*24+Math.cos(sp)*12,psi:sp,v:205,phi:-.2,pt:.04}]},cam:k.lev('me',[-30,12,3.4],[30,8,2.5],{p2:[-40,14,6],f:[38,34],e:'lin'}),say:[[1.0,R,'Come on, One. I\u2019m buying.']],out:.5},
  {d:6.0,fade:1.6,ap:.011,focus:(f,u,t)=>t<2.2?'r':'me',pull:2.6,cast:{me:{x:2400,z:-896,psi:PI,ground:true,gear:1,v:4.2,thr:.2},r:['red',{x:2408.6,z:-868,psi:-1.0}],g:['green',{x:2411.5,z:-873,psi:-1.2}],y:['yellow',{x:2390.4,z:-869,psi:.9}]},cam:k.trip([2411.6,F.H(2412,-864)+1.5,-864.2],null,{l:[2404.0,F.H(2400,-882)+1.75,-882],l2:[2402.8,F.H(2400,-882)+1.75,-880],p2:[2411.2,F.H(2412,-864)+1.55,-864.8],f:[38,35],e:'lin'}),on:[[.9,f=>{f.get('r').mr=2}]],title:{t:'Sky canyon',d:3.6,w:2.2,y:.33},out:1.3}]}};
window.SCScenes=X;
})();
