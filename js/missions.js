/* Sky canyon: the missions. Each part is a script that runs step by step: "yield" waits for a number of seconds or until a function is true.
   If you go down you start again at the beginning of the part you were in. Distances in metres, north is -z. */
(()=>{
const S='Stella',R='Rook',T='Tower',KITE='Red Kite',W='Wren',M2='Moose',A6='Angel Six',PI=Math.PI;
/* waits until f is true, but never longer than s seconds: a lesson must not get stuck */
const upTo=(m,f,s)=>{const t0=m.t;return ()=>f()||m.t-t0>s};
/* a place on the valley road d metres ahead of the player, kept inside the valley */
const ahead=(m,d)=>{let z=m.pz-Math.cos(m.psi)*d;if(z<-15500)z=m.pz+d;if(z>-2500)z=m.pz-d;return Math.max(-15500,Math.min(-2500,z))};
/* a target drone: flies straight on and never shoots */
const drone=(m,x,z,y,psi,v)=>{const e=m.unit('su57',{name:'Drone',x,z,y,psi,v:v||165,alone:true,noMsl:true,sk:0,hp:60,goal:{x:x+Math.sin(psi)*60000,y,z:z-Math.cos(psi)*60000}});e.goal=Object.assign(e.p.clone(),{x:x+Math.sin(psi)*60000,y,z:z-Math.cos(psi)*60000});e.vt=v||165;e.flr=0;e.quiet=1;e.noMsl=true;return e};

const K0=(m,k)=>!!m.key(k);
const M=[
{ id:'training', name:'First flight', tod:'morning', clock:'08:30', place:'Valle Alta air base', par:330,
  brief:'A new jet and an old friend. Rook flies on your wing and takes you through everything once: flying, shooting, giving orders to your squadron, and what to do when the jet is burning. Nobody shoots back today.',
  goals:['Take off and learn to fly the jet','Use the gun, missiles and flares','Lead your squadron','Learn what to do in an emergency'],
  bonus:[['Hit with one shell in four',s=>s.shots&&s.hits/s.shots>=.25],['Dodge the practice missile',s=>s.dodge>0],['Finish in under 6:00',s=>s.t<360]],
  map:{from:[2400,-300],route:[[2400,-300],[2200,-4200],[900,-8600],[2000,-7400],[600,-4400]],mark:[[0,-4000,'Range']]},
  parts:[
  { at:{runway:0}, *run(m){
    yield .5; m.squad(R); if(!m.cine){m.say(R,'Morning, One. New jet, same sky. I\u2019ll talk you through it.');} m.say(R,'Throttle first. All the way forward, and don\u2019t let go.');
    m.objective('Take off'); m.hint(['fast','Hold to speed up'],()=>m.v>62,90); yield ()=>m.v>62;
    m.say(R,'Now ease the nose up. Gently.'); m.hint(['up','Pull up'],m.air,60); yield m.air; m.music('strike'); yield ()=>m.py-m.ground(m.px,m.pz)>35;
    if(m.gear){m.say(R,'You\u2019re flying. Wheels up, they only slow you down.');m.hint(['gear','Raise the landing gear'],()=>!m.gear,30);yield upTo(m,()=>!m.gear,20)}
    m.objective('Climb'); m.say(R,'Keep climbing. Watch the speed: height costs you speed, and speed gets you height.'); m.hint(['up','Pull up and climb to 700 m'],()=>m.py>700,30); yield upTo(m,()=>m.py>700,45);
    m.objective('Follow the marker'); m.way({x:900,z:m.pz-3300,y:Math.max(900,m.py)},'Turn here'); m.say(R,'Turning is two things. Roll the wings over, then pull.'); m.hint(['lf','Roll left, then pull up into the turn'],()=>m.wps.length&&Math.abs(m.bearing(m.wps[0].p))<.2,24);
    {const w=m.wps[0].p;yield upTo(m,m.near(w.x,w.z,900),50)} m.objective('Turn round'); m.way({x:1900,z:m.pz+2600,y:Math.max(950,m.ground(1900,m.pz+2600)+500)},'And back'); m.say(R,'Good. Now the other way. Look where you want to go.'); m.hint(['rt','Roll right, then pull until you point back at the base'],()=>m.wps.length&&Math.abs(m.bearing(m.wps[0].p))<.2,24);
    {const w=m.wps[0].p;yield upTo(m,m.near(w.x,w.z,900),50)} m.way(null);
    m.objective('Slow down'); m.say(R,'Hard turns eat speed, and so do the brakes. Slow her down.'); m.hint(['slow','Hold to slow down, below 450 km/h'],()=>m.v<125,30); yield upTo(m,()=>m.v<125,24);
    m.objective('Full power'); m.say(R,'And get out of there again. Full afterburner.'); m.hint(['fast','Hold for the afterburner'],()=>m.v>215,24); yield upTo(m,()=>m.v>215,24);
    if(K0(m,'view')){const v=m.view;m.objective('Look around');m.say(R,'Want to see it from the seat? Change your view. Change it back whenever you like.');m.hint(['view','Cockpit or outside'],()=>m.view!==v,14);yield upTo(m,()=>m.view!==v,14)} yield 1.5; }},
  { at:{x:1500,z:-8800,agl:650,v:215,psi:PI+.15}, *run(m){
    m.squad(R); m.music('low'); const z=ahead(m,4200),x0=m.roadX(z),a=[0,1,2].map(i=>m.unit('ural',{x:m.roadX(z+i*46-46)+(i%2?5:-5),z:z+i*46-46,psi:.2+i*1.3})); a.forEach(e=>{e.hp=e.hp0=30});
    m.objective('Hit the old trucks with the gun',a); m.way({x:x0,z},'Range'); m.say(R,'Old trucks on the range ahead. Dive a little, line up, short bursts.'); m.hint(['gun','Hold to fire the gun'],()=>m.left(a)<3,30);
    let far=0,cl=0; yield ()=>{if(m.left(a)<2)return true;const d=Math.hypot(m.px-x0,m.pz-z);if(d<1300)cl=1;if(!far&&cl&&d>2200){far=1;m.say(R,'You\u2019ve gone past them. Turn round and take your time.');m.hint(['lf','Turn round and try again'],()=>false,10)}return false}; m.way(null); m.say(R,'That\u2019ll do. Remind me to stay on your good side.'); yield 2.2;
    m.music('fight'); const zd=ahead(m,4600),hd=zd<m.pz?0:PI,xd=m.route(zd),d=[-1,1].map(i=>drone(m,xd+i*260,zd,Math.max(m.py,m.ground(xd,zd)+700),hd,165)); m.objective('Shoot down the drones',d); m.say(R,'Now something that moves. Two target drones. Hold one near the middle until the tone is solid, then fire.'); m.hint(['mis','Wait for LOCK, then fire a missile'],()=>m.left(d)<2,40);
    yield ()=>m.left(d)<2; m.say(R,'Fox two. That\u2019s how it\u2019s done.'); m.hint(['next','Choose the next target'],()=>!m.left(d),8); yield m.dead(d); yield 1.6;
    m.objective('Dodge the practice missile'); m.say(R,'Next one is coming at you. It won\u2019t bite, but pretend it does. Flares, then turn hard across it.'); yield 5; const n=m.flaresUsed,p=m.practice(); m.hint(['flr','Drop flares and turn hard'],()=>m.flaresUsed>n,14); yield upTo(m,p.over,16);
    if(!p.hit()){m.stat('dodge',1);m.say(R,'It went for the flares. Remember that feeling.')}else m.say(R,'That one would have hurt. Flares first, then turn.'); yield 3; }},
  { at:{x:300,z:-9000,agl:900,v:215}, *run(m){
    m.squad(R,W,M2); m.music('strike'); m.say(W,'Morning, boys. Is this a private lesson?'); m.say(M2,'Moose here. Did somebody say breakfast?'); m.say(R,'That\u2019s your squadron, One. They do what you tell them. Send them at that drone.');
    const zd=ahead(m,4600),xd=m.route(zd),d=drone(m,xd,zd,Math.max(m.py,m.ground(xd,zd)+700),zd<m.pz?0:PI,160),o=m.orders; m.objective('Give an order',[d]); yield 4; m.hint(['o1','Attack my target'],()=>m.orders>o,40); yield upTo(m,()=>m.orders>o||d.state!=='alive',45); d.quiet=0; yield upTo(m,()=>d.state!=='alive',40); if(d.state==='alive')m.say(R,'Finish it off yourself, One. We\u2019ve got all day.'); yield ()=>d.state!=='alive';
    yield 1.5; if(m.touch!==true)m.say(R,'You can also tell us to cover you, form up, or fight as we like.'); yield 5;
    m.objective('Put the fire out'); m.say(R,'Last thing, and it\u2019s not a nice one. Pretend your engine is on fire.'); yield 4.2; m.fire(1); m.hint(['ext','Fire extinguisher. There is only one bottle'],()=>!m.burning,60); yield upTo(m,()=>!m.burning,40);
    m.say(R,'Good. If she\u2019s really finished, don\u2019t be a hero. Pull the handle and get out.'); m.objective('If the jet is lost'); m.hint(['ej','Hold to eject. Not today'],()=>false,11); yield 6.5; m.say(R,'A jet we can build again. You, we can\u2019t.'); yield 5; m.say(R,'That\u2019s all I\u2019ve got. You\u2019re ready, One.'); yield m.cine?3:4.5; }}]},

{ id:'scramble', name:'Scramble', tod:'morning', clock:'06:40', place:'Valle Alta air base', par:210,
  brief:'Two aircraft crossed the northern pass at first light and are not answering the radio. Take off, meet your wingman Rook over the valley and find out who they are.',
  goals:['Take off from Valle Alta','Meet the two aircraft','Bring them down if they attack'],
  bonus:[['Finish in under 2:00',s=>s.t<120],['Take no more than 15% damage',s=>s.dmg<=15],['Shoot one down with the gun',s=>s.gunk>=1]],
  map:{from:[2400,-300],route:[[2400,-300],[2200,-5200],[600,-9500]],foe:[[500,-10500],[1200,-12500]]},
  parts:[
  { at:{runway:0}, *run(m){
    yield .4; if(!m.cine)m.say(T,'Ibex One, Valle Alta. Runway is yours, wind is calm.'); m.say(T,'Rook is already up and holding north of the field.');
    m.objective('Take off'); m.hint(['fast','Hold to speed up. Pull up at 250 km/h'],()=>m.v>66,60);
    yield ()=>m.v>66; m.hint(['up','Pull up gently'],m.air,20); yield m.air;
    m.music('strike'); yield ()=>m.py-m.ground(m.px,m.pz)>40; if(m.gear)m.hint(['gear','Raise the landing gear'],()=>!m.gear,14);
    m.squad(R); m.say(R,'Morning, One. I\u2019m on your right.');
    m.objective('Fly north to the contact'); m.way({x:1300,z:-9500,y:900},'Contact');
    yield 5; m.say(S,'Ibex flight, Stella. Two contacts, fifteen kilometres, coming down the valley low and fast.'); m.hint(['fast','Hold for the afterburner'],()=>m.v>250,10);
    yield m.near(1700,-7200,2600); }},
  { at:{x:2100,z:-5600,agl:500,v:225}, *run(m){
    m.squad(R); yield m.film('armed'); m.music('fight');
    const a=[m.unit('su57',{x:900,z:-11200,agl:420,psi:Math.PI,v:205,sk:.05,noMsl:1}),m.unit('su57',{x:1500,z:-11600,agl:520,psi:Math.PI,v:205,sk:.15})]; a[0].noMsl=true; a[1].mcd=14; m.way(null);
    if(!m.cine){m.say(S,'They\u2019re armed. Su-57s, two of them.');m.say(R,'They\u2019re turning in on us. Weapons free, One.')}
    m.objective('Shoot down the two fighters',a); m.hint(['mis','Keep the target near the centre until the tone is solid, then fire'],()=>m.left(a)<2,26);
    yield ()=>m.left(a)<2; m.hint(['gun','Up close, use the gun. Aim at the small circle ahead of him'],()=>!m.left(a),16);
    yield m.dead(a); yield 2; m.say(R,'Both down. That was too easy.'); }},
  { at:{x:1500,z:-8600,agl:700,v:225}, *run(m){
    m.squad(R); yield 1.5; yield m.film('more'); if(!m.cine)m.say(S,'Two more behind them, high, straight at you. These ones know you\u2019re there.');
    const a=[m.unit('su57',{x:-600,z:-14200,agl:900,psi:2.8,v:230}),m.unit('su57',{x:1900,z:-14600,agl:1000,psi:3.3,v:230})]; a[0].mcd=2;
    m.objective('Shoot down the second pair',a); yield 7; m.hint(['flr','Missile on you? Drop flares and turn hard across it'],()=>false,12); m.last(a);
    yield m.dead(a); yield 1.4; if(!m.cine){m.say(R,'Scope\u2019s clean. Let\u2019s go home, One.');yield 3.4} }}]},

{ id:'runner', name:'The runner', tod:'golden', clock:'19:05', place:'River valley, south', par:95,
  brief:'A reconnaissance jet has photographed our radar station and is running home along the river, too low for missiles to follow. Stay on its tail between the mountains and stop it with the gun before it reaches the pass.',
  goals:['Follow the river','Shoot the runner down with the gun','Do it before it reaches the pass'],
  bonus:[['Finish in under 0:35',s=>s.t<35],['Hit with one shell in three',s=>s.shots&&s.hits/s.shots>=.33],['Bring your jet home without losing one',s=>!s.deaths]],
  map:{from:[100,2500],route:[[100,2500],[0,-2000],[-100,-8000],[100,-15000]],foe:[[60,-14500]]},
  parts:[
  { at:{river:3000,agl:110,v:250}, *run(m){
    m.music('race'); const z0=m.pz-1500,a=m.unit('su57',{x:m.route(z0),z:z0,agl:75,psi:0,v:240,hp:480,sk:.5}); a.mode='river'; a.hide='low'; a.noMsl=true; a.name='Runner'; m.run1=a;
    if(!m.cine)m.say(S,'Ibex One, he\u2019s right in front of you. Hugging the river.'); m.objective('Stop the runner'); m.track=a;
    m.hint(['gun','Aim ahead of him, at the small circle'],()=>a.hp<430,16); if(!m.cine)m.say(S,'He\u2019s too low for a missile lock. Guns only.');
    let warned=0; yield ()=>{ if(a.p.z<-17500&&a.state==='alive'){m.fail('The runner made it over the pass');return false} if(!warned&&a.p.z<-12500&&a.state==='alive'){warned=1;m.say(S,'Fifteen seconds to the pass. Now or never.')} if(a.hp<240&&warned<2&&a.state==='alive'){warned=2;m.say(S,'He\u2019s leaking fuel. Stay with him.')} return a.state!=='alive'}; m.track=null;
    yield 1.2; if(!m.cine){m.say(S,'He\u2019s in the river. Pictures and all.');yield 3.6} }}]},

{ id:'radar', name:'Under the radar', tod:'midday', clock:'12:20', place:'Central valley', par:230,
  brief:'They have set up a radar in the valley, with missile trucks around it. Fly low enough and the hills hide you: below ninety metres they are blind. Take out the trucks first, or go straight for the radar and pray.',
  goals:['Stay low, use the terrain','Destroy three missile trucks','Destroy the radar'],
  bonus:[['Never be seen for more than 6 seconds',s=>s.seen<6],['Finish in under 2:30',s=>s.t<150],['Lose no jet',s=>!s.deaths]],
  map:{from:[0,-1500],route:[[0,-1500],[0,-6000],[0,-11500]],sam:[-6700,-8900,-11300],tgt:[[0,-10300]]},
  parts:[
  { at:{river:-1200,agl:80,v:220}, *run(m){
    m.music('low'); const sam=z=>m.unit('pantsir',{x:m.roadX(z)+17,z,psi:Math.PI}),a=[sam(-6700),sam(-8900),sam(-11300)],r=m.unit('radartruck',{x:m.roadX(-10300)-19,z:-10300,psi:.4}),all=a.concat(r); m.sites=all;
    m.say(S,'Ibex One, three launchers and a radar along the road ahead. Keep it under ninety metres.'); m.objective('Destroy the radar and its missile trucks',all);
    m.hint(['next','Choose the next target'],()=>false,9); let hot=0; yield ()=>{ if(!hot&&a.some(e=>e.seen&&e.lk>1)){hot=1;m.say(S,'They can see you. Get down!');m.music('strike')} return m.left(all)<=2 };
    m.music('strike'); m.say(S,'Half of it is gone. Keep going.'); m.last(all); yield m.dead(all); yield 1; m.say(S,'The radar is off the air. We can see the whole valley again.'); }},
  { at:{x:0,z:-9000,agl:450,v:225}, *run(m){
    m.squad(R,M2); m.music('fight'); yield 1; yield m.film('crest'); const n=[0,1,2].map(i=>m.unit('su57',{x:m.route(-14500)+i*420-420,z:-14500-i*200,agl:700+i*90,psi:Math.PI,v:230})); if(!m.cine)m.say(S,'Three fighters from the north. They want their radar back.');
    m.objective('Shoot down the fighters',n); m.last(n); yield m.dead(n); yield m.cine?1.2:3; }}]},

{ id:'sweep', name:'Four against eight', tod:'midday', clock:'13:10', place:'Central valley', par:210,
  brief:'With their radar gone they are coming to look for us instead: eight fighters, high over the valley. For the first time the whole squadron is in the air. Stay together, use your wingmen, and do not try to do it alone.',
  goals:['Lead your squadron north','Shoot down the first four','Shoot down the second four'],
  bonus:[['Bring the whole squadron home',s=>!s.lost],['Shoot down three yourself',s=>s.kills>=3],['Lose no jet',s=>!s.deaths]],
  map:{from:[700,-2600],route:[[700,-2600],[500,-7000],[200,-12000]],foe:[[-900,-13600],[900,-13900],[-5200,-9400],[-5600,-8600]]},
  parts:[
  { at:{x:700,z:-2600,y:1900,v:225}, *run(m){
    m.squad(R,W,M2); m.music('strike'); if(!m.cine){m.say(S,'Eight contacts, high over the central valley. They\u2019re looking for you.');m.say(W,'Eight against four. That\u2019s hardly fair on them.')}
    const a=[0,1,2,3].map(i=>m.unit('su57',{x:-1100+i*700,z:-13200-(i%2)*500,y:2300+i*120,psi:PI,v:225})); m.objective('Shoot down the first four',a); m.hint(['o1','Attack my target'],()=>m.orders>0,12); yield m.near(300,-8600,2600); m.music('fight'); m.say(M2,'I\u2019ll take the two on the left. And the two behind them.');
    yield ()=>m.left(a)<=2; m.say(R,'Half of them gone. Check your six, everybody.'); yield m.dead(a); yield 1.2; }},
  { at:{x:300,z:-8600,y:2100,v:230,psi:-1.2}, *run(m){
    m.squad(R,W,M2); yield 1; m.say(S,'First four are down. The rest are coming in from the west, out of the sun.'); m.music('fight'); const a=[0,1,2,3].map(i=>m.unit('su57',{x:m.px-5200-(i%2)*500,z:m.pz-900+i*620,y:Math.max(2500,m.py+300)+i*90,psi:1.6,v:235}));
    m.objective('Shoot down the second four',a); m.last(a); yield ()=>m.left(a)<=1; m.say(W,'One left. Who wants him?'); yield m.dead(a); yield 1.4; if(!m.cine){m.say(S,'The sky is empty. I\u2019ve never seen it so empty.');yield 3.4} }}]},

{ id:'convoy', name:'Road block', tod:'golden', clock:'18:10', place:'Valley road', par:240,
  brief:'Eight supply trucks are on the valley road, heading for Valle Alta with fuel and ammunition for the next attack. Two missile trucks travel with them. Stop every truck before they reach the river bridge south of the base.',
  goals:['Find the convoy on the valley road','Destroy all eight trucks','Watch for the escort'],
  bonus:[['Finish in under 2:45',s=>s.t<165],['Fire no more than 6 missiles',s=>s.msl<=6],['Take no more than 25% damage',s=>s.dmg<=25]],
  map:{from:[0,-500],route:[[0,-500],[0,-5000],[0,-9000]],convoy:[-9300,-3000]},
  parts:[
  { at:{x:150,z:300,agl:620,v:215}, *run(m){
    m.squad(W); m.music('strike'); const list=[],esc=[]; for(let i=0;i<8;i++)list.push(m.unit('ural',{x:0,z:-8700-i*36-(i>3?70:0),road:{dir:-1,v:15}})); esc.push(m.unit('pantsir',{x:0,z:-8660,road:{dir:-1,v:15}}),m.unit('pantsir',{x:0,z:-9080,road:{dir:-1,v:15}}));
    m.say(S,'Ibex One, the convoy is on the valley road, eight kilometres north of you, rolling south.'); m.objective('Destroy the supply trucks',list); m.way({x:m.roadX(-8700),z:-8700},'Convoy');
    let near=0,air=null,w=0; yield ()=>{ if(!near&&m.near(m.roadX(-8000),list[0].p.z,3600)()){near=1;m.way(null);m.say(S,'You should see dust by now. Missile trucks at the front and the back.')}
      if(!air&&m.left(list)<=4){air=[m.unit('su57',{x:-1500,z:-13500,agl:900,psi:2.9,v:235}),m.unit('su57',{x:1500,z:-13900,agl:900,psi:3.3,v:235})];m.say(S,'Two fighters coming to help them. Don\u2019t lose the trucks.');m.music('fight')}
      if(!w&&list.some(e=>e.state==='alive'&&e.p.z>-4600)){w=1;m.say(S,'They\u2019re getting close to the bridge!')} if(list.some(e=>e.state==='alive'&&e.p.z>-3000)){m.fail('The convoy reached the bridge');return false} m.air2=air; return !m.left(list) };
    m.say(S,'That\u2019s all of them. The road is closed.'); }},
  { at:{x:0,z:-4000,agl:600,v:225}, *run(m){
    m.squad(W); let a=(m.air2||[]).filter(e=>e.state==='alive'); if(!a.length&&!m.air2)a=[m.unit('su57',{x:-900,z:-9500,agl:700,psi:2.9,v:235}),m.unit('su57',{x:900,z:-9900,agl:700,psi:3.3,v:235})]; m.air2=null;
    if(a.length){m.music('fight');m.objective('Clear the sky',a);m.last(a);yield m.dead(a);yield 1} yield m.cine?1:3; }}]},

{ id:'night', name:'Night watch', tod:'night', clock:'02:15', place:'Valle Alta air base', par:250,
  brief:'Four bombers are on their way to Valle Alta and they know exactly where the hangars are. Nobody else can get up in time. Intercept them before they reach the field. They are heavy and slow to turn, but mind the gun in the tail.',
  goals:['Take off','Stop all four bombers before they reach the base'],
  bonus:[['Finish in under 2:50',s=>s.t<170],['Shoot a bomber down with the gun',s=>s.gunk>=1],['Take no more than 10% damage',s=>s.dmg<=10]],
  map:{from:[2400,-300],route:[[2400,-300],[2300,-6000],[1900,-12000]],bomb:[[1500,-20500],[2400,-2600]],foe:[[600,-16500]]},
  parts:[
  { at:{runway:0}, *run(m){
    m.music('low'); yield .4; if(!m.cine)m.say(T,'Ibex One, you\u2019re the only one ready. Go, go.'); m.objective('Take off'); yield m.air; if(m.gear)m.hint(['gear','Raise the landing gear'],()=>!m.gear,12);
    m.say(S,'Two bombers, eighteen kilometres north, straight in. Climb to twelve hundred.'); m.music('strike'); m.night1=true;
    const a=[-1,1].map(i=>m.unit('tu22',{x:1700+i*160,z:-19500+i*130,y:1250+i*30,psi:Math.PI,v:112,goal:{x:2400,y:900,z:-1500}})); a.forEach(e=>{e.vt=112;e.hp=e.hp0=300;e.goal=Object.assign(e.p.clone(),{x:2400,y:900,z:-1500})}); m.objective('Stop the first two bombers',a); m.bom=a;
    let w=0; yield ()=>{ for(const e of a)if(e.state==='alive'){if(!w&&e.p.z>-8500){w=1;m.say(S,'They\u2019re eight kilometres out. Hurry.')}if(e.p.z>-3000){m.fail('The bombers reached Valle Alta');return false}} return !m.left(a) }; m.say(T,'We can see the fire from here. Two to go.'); }},
  { at:{x:2200,z:-6500,y:1200,v:235}, *run(m){
    yield 1; yield m.film('second'); m.music('fight'); const a=[-1,1].map(i=>{const e=m.unit('tu22',{x:900+i*170,z:-21500+i*130,y:1450+i*30,psi:Math.PI,v:118});e.vt=118;e.hp=e.hp0=300;e.goal=Object.assign(e.p.clone(),{x:2400,y:900,z:-1500});return e}),f=[m.unit('su57',{x:-300,z:-17800,y:1700,psi:2.9,v:225}),m.unit('su57',{x:2100,z:-17800,y:1700,psi:3.3,v:225})];
    if(!m.cine)m.say(S,'Second pair, and this time they brought fighters.'); m.objective('Stop the last two bombers',a); m.last(a); let w=0;
    yield ()=>{ for(const e of a)if(e.state==='alive'){if(!w&&e.p.z>-8500){w=1;m.say(S,'Forget the fighters. The bombers!')}if(e.p.z>-3000){m.fail('The bombers reached Valle Alta');return false}} return !m.left(a) };
    yield 1.4; if(!m.cine){m.say(T,'All four down. Everybody down here owes you a drink.');yield 3.6} }}]},

{ id:'limp', name:'Nobody left behind', tod:'golden', clock:'18:35', place:'South of Lago Nord', par:150,
  brief:'Moose went to take a look at Lago Nord and came back with one engine and a lot of holes. He is twelve kilometres from home, too slow to run and too stubborn to jump. They know where he is. Bring him in.',
  goals:['Stay close to Moose','Keep the fighters off him','Get him to Valle Alta'],
  bonus:[['Moose keeps at least half of his jet',s=>s.moose>=.5],['Shoot down four yourself',s=>s.kills>=4],['Lose no jet',s=>!s.deaths]],
  map:{from:[-2700,-13200],route:[[-2700,-13200],[-300,-7600],[2400,-1400]],foe:[[-4600,-15200],[4200,-8200],[-3400,-5200]]},
  parts:[
  { at:{x:-2700,z:-13500,y:1900,psi:2.73,v:200}, *run(m){
    m.squad(W); m.music('low'); const mo=m.unit('f18',{name:M2,x:m.px+500,z:m.pz+1000,y:1750,psi:2.73,v:125,hp:560}); mo.home=1; mo.limp=1; mo.vt=124; mo.goal=Object.assign(mo.p.clone(),{x:2400,y:900,z:-1200}); const at=(b,d,h,o)=>{const e=m.unit('su57',Object.assign({x:mo.p.x+Math.sin(b)*d,z:mo.p.z-Math.cos(b)*d,y:Math.max(mo.p.y+h,m.ground(mo.p.x+Math.sin(b)*d,mo.p.z-Math.cos(b)*d)+300),psi:b+PI,v:235,tgt:mo},o||{}));e.mcd=8;return e}, ok=()=>{if(mo.state!=='alive'){m.fail('Moose did not make it');return false}m.stat('moose',mo.hp/mo.hp0);return true};
    if(!m.cine)m.say(M2,'One, I\u2019ve lost an engine and most of my sense of humour. I can\u2019t outrun anybody.'); m.objective('Protect Moose'); m.guard=mo; yield 5; m.say(S,'Two fighters behind him, closing fast. They smell blood.'); m.music('fight'); let a=[at(-.55,5200,300),at(-.30,5600,500)]; m.objective('Protect Moose',a);
    yield ()=>ok()&&(!m.left(a)||mo.dist<8200); m.say(M2,'They\u2019re shooting at me again! I\u2019ve done nothing to them!'); yield 2; m.say(S,'Two more from the east.'); const b=[at(1.5,5000,400),at(1.75,5300,200)]; a=a.concat(b); m.objective('Protect Moose',a);
    yield ()=>ok()&&(!m.left(a)||mo.dist<4700); m.say(S,'Three more from the west, and that\u2019s everything they have.'); const c=[at(-1.3,4600,300),at(-1.5,5000,500),at(-1.7,4800,200)]; a=a.concat(c); m.objective('Protect Moose',a);
    yield ()=>ok()&&mo.dist<3000; m.say(M2,'I see the field. I could kiss it.'); yield ()=>ok()&&mo.dist<1900; m.say(T,'Moose, you\u2019re cleared to land. Any runway you like.'); yield m.cine?2:4; ok(); }}]},

{ id:'storm', name:'Thunderhead', tod:'storm', clock:'16:50', place:'Above Valle Alta', par:240,
  brief:'A storm front is sitting on the valley and lightning has put our radar station out. Bombers are using it as cover, high above the clouds where nobody can see them from the ground. Fight your way through the weather, climb out on top and find them.',
  goals:['Get through the fighters under the clouds','Climb above the storm','Stop all three bombers'],
  bonus:[['Finish in under 3:20',s=>s.t<200],['Use no flares',s=>s.flr===0],['Take no more than 25% damage',s=>s.dmg<=25]],
  map:{from:[1200,-2600],route:[[1200,-2600],[1500,-8000],[900,-14500]],foe:[[900,-9800],[2100,-10200]],bomb:[[300,-22000],[1600,-11500]]},
  parts:[
  { at:{x:1200,z:-2600,agl:260,v:220}, *run(m){
    m.music('low'); if(!m.cine)m.say(S,'Ibex One, my radar is dead. Lightning hit the mast. You\u2019ll have to be my eyes.'); m.objective('Fly north under the clouds'); m.way({x:1500,z:-8200,y:650},'North'); yield 5; m.say(S,'Watch the lightning. A strike close to you will knock your instruments out.');
    yield m.near(1500,-8200,3800); m.way(null); m.music('fight'); const a=[m.unit('su57',{x:900,z:-9900,y:760,psi:2.9,v:225}),m.unit('su57',{x:2100,z:-10300,y:820,psi:3.3,v:225})]; m.say(R,'Rook here, stuck on the ground. You\u2019ve got company, dead ahead in the rain!'); m.objective('Shoot down the fighters',a); yield m.dead(a); yield 1; }},
  { at:{x:1500,z:-8600,agl:560,v:240}, *run(m){
    m.music('strike'); m.objective('Climb above the clouds'); m.way({x:1000,z:-13500,y:4700},'On top'); m.say(S,'The bombers have to be above it. Climb, One. Straight up through it.'); m.hint(['fast','Hold to climb faster'],()=>m.py>2600,14);
    yield ()=>m.py>4150; m.way(null); yield m.film('ontop'); m.music('fight'); if(!m.cine)m.say(S,'I can hear you clearly again. What do you see?'); const b=[-1,0,1].map(i=>{const e=m.unit('tu22',{x:m.px*.4+500+i*190,z:m.pz-6800+Math.abs(i)*120,y:4750+i*40,psi:Math.PI,v:120,ceil:9000});e.vt=120;e.hp=e.hp0=300;e.goal=Object.assign(e.p.clone(),{x:1600,z:e.p.z+30000,y:4700});return e}), f=[-1,1].map(i=>m.unit('su57',{x:m.px*.4+500+i*700,z:m.pz-6000,y:5100,psi:Math.PI,v:225,ceil:9000}));
    const z1=b[1].p.z+15500; m.objective('Stop the three bombers',b); m.last(b); let w=0; yield ()=>{ for(const e of b)if(e.state==='alive'){if(!w&&e.p.z>z1-5000){w=1;m.say(S,'They\u2019re almost over the base. Hurry!')}if(e.p.z>z1){m.fail('The bombers got through');return false}} return !m.left(b) };
    yield 1.4; if(!m.cine){m.say(S,'Nothing but sunshine up there, I bet. Come home, One.');yield 3.6} }}]},

{ id:'rescue', name:'Angel Six', tod:'midday', clock:'13:40', place:'Northern valley', par:230,
  brief:'Rook is down. He got out in time and is sitting beside the valley road with a signal smoke and a pistol. A rescue helicopter is on its way, but so are their trucks. Keep the road closed and the sky clear until he is on board.',
  goals:['Stop the trucks before they reach Rook','Protect the helicopter','Wait until Rook is on board'],
  bonus:[['No truck gets within a kilometre',s=>!s.close],['The helicopter is not hit',s=>!s.heli],['Finish in under 3:30',s=>s.t<210]],
  map:{from:[200,-6600],route:[[200,-6600],[100,-9600],[0,-11800]],foe:[[-3200,-14800],[2800,-15000]],mark:[[0,-11800,'Rook']]},
  parts:[
  { at:{x:200,z:-7000,agl:600,v:220}, *run(m){
    m.squad(W,M2); m.music('strike'); const [x0,z0]=m.spot(-11800,{r:900}),off=m.man(x0,z0),tr=[]; for(let i=0;i<5;i++)tr.push(m.unit('ural',{x:0,z:z0-2900-i*42-(i>2?420:0),road:{dir:-1,v:13}})); tr.push(m.unit('pantsir',{x:0,z:z0-2850,road:{dir:-1,v:13}}));
    if(!m.cine)m.say(R,'One, it\u2019s Rook. I\u2019m down, I\u2019m fine, and I\u2019ve got company on the road.'); m.say(S,'Trucks from the north, three kilometres from him. Keep them off that road.'); m.objective('Stop the trucks',tr); m.way({x:x0,z:z0,y:m.ground(x0,z0)+25},R);
    let w=0; const bad=()=>{for(const e of tr)if(e.state==='alive'){if(e.p.z>z0-1000)m.stat('close',1);if(!w&&e.p.z>z0-1300){w=1;m.say(R,'I can hear their engines, One!')}if(e.p.z>z0-160){m.fail('They reached Rook');return true}}return false};
    const T0=m.t; yield ()=>bad()?false:m.left(tr)<=1||m.t-T0>50; const h=m.unit('seahawk',{x:m.route(-6400),z:-6400,agl:60,psi:0,v:64,vt:74,hov:5}); h.goal=Object.assign(h.p.clone(),{x:m.roadX(z0+10),z:z0+10}); m.say(A6,'Angel Six, airborne. Keep them off me and I\u2019ll bring him home.');
    const hit=()=>{if(h.state!=='alive'){m.fail('The helicopter was shot down');return true}if(h.hp<h.hp0)m.stat('heli',1);return bad()}; yield ()=>hit()?false:h.dist<4300; m.say(S,'Fighters, going for the helicopter!'); m.music('fight'); const a=[-1,1].map(i=>{const e=m.unit('su57',{x:m.px*.3+i*2600,z:z0-3600,agl:900,psi:PI,v:235,tgt:h});e.mcd=9;return e}); m.objective('Protect the helicopter',a.concat(tr));
    yield ()=>hit()?false:h.dist<2300; m.say(S,'Two more from the east.'); for(const i of [0,1]){const e=m.unit('su57',{x:h.p.x+4200,z:h.p.z-900+i*700,y:Math.max(h.p.y+900,m.ground(h.p.x+4200,h.p.z-900)+250),psi:-PI/2,v:235,tgt:h});e.mcd=10;a.push(e)} m.objective('Protect the helicopter',a.concat(tr)); yield ()=>hit()?false:h.dist<900; m.say(A6,'I see your smoke, Rook. Coming in.'); yield ()=>hit()?false:h.dist<34&&h.v<7; const t1=m.t; m.objective('Keep them away while he gets in'); m.say(R,'Best looking helicopter I ever saw.'); yield ()=>hit()?false:m.t-t1>8; off(); m.way(null); m.say(A6,'Got him. We\u2019re leaving. Thank you, One.'); h.goal=Object.assign(h.p.clone(),{x:m.route(-4000),z:-4000});
    m.music('strike'); const b=a.filter(e=>e.state==='alive'); if(b.length){m.objective('Clear the sky',b);m.last(b)} yield ()=>hit()?false:!m.left(b); yield 2; if(!m.cine){m.say(S,'Ten minutes ago I\u2019d have bet against it. Come home, all of you.');yield 4} }}]},

{ id:'raid', name:'The raid', tod:'morning', clock:'05:55', place:'Lago Nord', par:210,
  brief:'Their bombers are parked wing to wing at Lago Nord, fuelled for the next attack. Go in low at dawn and burn them on the ground. The field is ringed with flak, and it aims with the radar truck. Fuel trucks are parked right next to the aircraft. You know what to do.',
  goals:['Destroy the parked bombers and fighters','Mind the flak: low and fast is safest','Shoot down whatever gets airborne'],
  bonus:[['Destroy the radar and both missile trucks',s=>(s.k_radartruck||0)+(s.k_pantsir||0)>=3],['Blow up all three fuel trucks',s=>(s.k_fuel||0)>=3],['Finish in under 2:30',s=>s.t<150]],
  map:{from:[-9150,-12150],route:[[-9150,-12150],[-7700,-15600],[-6250,-19000]],foe:[[-7600,-21500]],mark:[[-6000,-19420,'Parked bombers']]},
  parts:[
  { at:{x:-9150,z:-12150,agl:110,v:235,psi:.42}, *run(m){
    m.squad(W,M2); m.music('strike'); const at=(u,v,t)=>Object.assign(m.apron(1,u,v),{psi:t===undefined?m.apH(1)-Math.PI/2:t}), b=[-215,-95,45,165].map(u=>m.unit('pbomber',at(u,238))), j=[252,284].map(u=>m.unit('pjet',at(u,214))); [-155,-25,105].forEach(u=>m.unit('fuel',at(u,226,1.2)));
    const g=[m.unit('pantsir',at(-760,-95)),m.unit('pantsir',at(720,-110)),m.unit('radartruck',at(-430,250))]; m.flak(g); if(!m.cine)m.say(S,'Good morning, One. They\u2019re still asleep. One pass low, then make it count.'); m.objective('Destroy the parked aircraft',b.concat(j)); m.way(Object.assign(m.apron(1,-30,238),{y:120}),'Lago Nord'); m.hint(['wpn','Switch to your special weapon'],()=>false,9);
    let w=0; yield ()=>{ if(!w&&m.near(-6000,-19400,3300)()){w=1;m.way(null);m.music('fight');m.say(S,'There goes the flak. Stay low, keep moving!')} return m.left(b.concat(j))<=3 }; m.say(R,'I can see the smoke from Valle Alta!'); yield m.dead(b.concat(j)); m.say(S,'That\u2019s every aircraft on the apron. Outstanding.'); yield 1.5; }},
  { at:{x:-5200,z:-17400,agl:500,v:230,psi:-.4}, *run(m){
    m.flak([]); m.squad(W,M2); yield m.film('airborne'); m.music('fight'); const a=[m.unit('su57',{x:-7700,z:-21800,agl:350,psi:2.5,v:210}),m.unit('su57',{x:-7000,z:-22300,agl:420,psi:2.7,v:215}),m.unit('su57',{x:-8300,z:-22100,agl:500,psi:2.5,v:215})]; if(!m.cine)m.say(S,'Three got off the ground before you hit the runway. They\u2019re angry.'); m.objective('Shoot down the fighters',a); m.last(a); yield m.dead(a); yield m.cine?1.2:3.2; }}]},

{ id:'canyon', name:'Black canyon', tod:'night', clock:'03:20', place:'River valley', par:190,
  brief:'All the fuel for their next attack is in one place, thirteen kilometres up the river. Missile trucks watch the valley, so there is only one way in: at night, without lights, between the mountains and just above the water.',
  goals:['Follow the river below ninety metres','Destroy the fuel dump','Get out again'],
  bonus:[['Never be seen for more than 6 seconds',s=>s.seen<6],['Blow up the dump in one pass',s=>s.pass===1],['Lose no jet',s=>!s.deaths]],
  map:{from:[100,1500],route:[[100,1500],[0,-3500],[0,-8000],[0,-12600]],sam:[-3600,-7400],mark:[[0,-12800,'Fuel dump']]},
  parts:[
  { at:{river:2300,agl:105,v:215}, *run(m){
    m.squad(W); m.music('low'); m.order('form'); const z0=-12800,sam=z=>m.unit('pantsir',{x:m.roadX(z)+17,z,psi:PI}),g=[sam(-3600),sam(-7400)],f=[]; for(let i=0;i<5;i++)f.push(m.unit('fuel',{x:m.roadX(z0-i*20)+(i%2?6.5:-6.5),z:z0-i*20,psi:i%2?.12:PI+.1})); for(let i=0;i<3;i++)f.push(m.unit('ural',{x:m.roadX(z0-125-i*24)+(i%2?5.5:-5.5),z:z0-125-i*24,psi:.1}));
    if(!m.cine){m.say(S,'Their fuel dump is thirteen kilometres up the river. No lights, no radio, nobody above ninety metres.');m.say(W,'I love a quiet walk in the dark.')} m.objective('Follow the river to the fuel dump'); m.way({x:m.roadX(z0-60),z:z0-60},'Fuel dump');
    let w=0,hot=0; yield ()=>{if(!w&&m.pz<-1700){w=1;m.say(S,'Launcher on the next bend. Stay in the river bed.')}if(!hot&&g.some(e=>e.seen&&e.lk>1)){hot=1;m.say(S,'They can see you. Get down!');m.music('strike')}return m.pz<z0+3300||m.left(f)<8}; m.music('strike'); m.objective('Destroy the fuel dump',f); m.say(S,'There it is, right beside the road. Light it up.'); m.hint(['wpn','Switch to your special weapon'],()=>false,8);
    let ps=0,was=false; yield ()=>{const i=Math.abs(m.pz-z0)<1500;if(i&&!was)ps++;was=i;return !m.left(f)}; m.stat('pass',ps); m.say(W,'Well. Now everybody can see.'); yield 2; }},
  { at:{x:0,z:-13800,agl:350,v:230,psi:PI}, *run(m){
    m.squad(W); m.order('free'); m.music('fight'); yield .8; m.say(S,'They\u2019re awake. Three fighters behind you. Go south, down the river.'); const a=[0,1,2].map(i=>m.unit('su57',{x:m.px+(i-1)*600,z:m.pz-4200-i*200,agl:900+i*80,psi:PI,v:240})); m.objective('Get out, or shoot them down',a); m.way({x:m.route(-4500),z:-4500,y:300},'Way out'); m.last(a);
    yield ()=>!m.left(a)||m.pz>-5600; m.way(null); yield 1.2; if(!m.cine){m.say(S,'Good work. They\u2019ll be walking to the next war.');yield 3.6} }}]},

{ id:'kite', name:'Red Kite', tod:'golden', clock:'19:40', place:'Lago Nord', par:260,
  brief:'Every attack started from Lago Nord, and every one was led by the same pilot in a jet with a red tail. We are taking the airfield back tonight. He will be there.',
  goals:['Clear the sky over Lago Nord','Shoot down Red Kite'],
  bonus:[['Finish Red Kite with the gun',s=>s.aceg>0],['Finish in under 3:20',s=>s.t<200],['Lose no jet',s=>!s.deaths]],
  map:{from:[-1800,-9000],route:[[-1800,-9000],[-4000,-14000],[-6200,-19500]],foe:[[-6900,-20500],[-5200,-21000]]},
  parts:[
  { at:{x:-2600,z:-11200,y:1700,psi:-.42,v:230}, *run(m){
    m.squad(R,W,M2); m.music('strike'); m.say(R,'There\u2019s the lake. Four on patrol over the field.'); const a=[0,1,2,3].map(i=>m.unit('su57',{x:-7200+i*620,z:-19600-(i%2)*500,y:1500+i*120,psi:2.6,v:220}));
    m.objective('Clear the sky over Lago Nord',a); yield 6; m.music('fight'); yield ()=>m.left(a)<=2; m.say(R,'Halfway. Watch the ones up high.'); yield m.dead(a); yield 1.5; m.say(R,'That\u2019s the patrol gone. So where is he?'); yield 3; }},
  { at:{x:-5600,z:-17000,y:1500,psi:-.3,v:230}, *run(m){
    m.squad(R,W,M2); yield m.film('duel'); m.music('ace'); const k=m.unit('ace',{x:-6800,z:-23800,y:2300,psi:2.95,v:255}); k.mcd=3; if(!m.cine){m.say(S,'One contact from the north, very fast.');m.say(KITE,'You fly well, for people who are about to lose an airfield.')} m.objective('Shoot down Red Kite'); m.track=k; m.last([k]);
    yield ()=>k.state!=='alive'||k.hp<k.hp0*.62; if(k.state==='alive'){m.say(KITE,'Good. I was getting bored.');k.flr+=2} yield ()=>k.state!=='alive'||k.hp<k.hp0*.3; if(k.state==='alive')m.say(R,'He\u2019s burning! Finish it!');
    yield ()=>k.state!=='alive'; m.track=null; yield 1.6; if(!m.cine){m.say(S,'Red Kite is down. Lago Nord is ours.');yield 1;m.say(R,'Come on, One. I\u2019m buying.');yield 4.4} }}]}
];
window.SCMissions=M;

window.SCEndless={id:'endless',*run(m){
  yield .5; let n=0; m.wave=0; const crew=[R,W];
  for(;;){ n++; m.squad(...crew); if(n===4)crew.push(M2); m.wave=n; m.onWave(n); m.music(n%5===0?'ace':n%2?'fight':'strike'); const a=[],x=m.px,z=m.pz,far=4600,ang=m.rnd(-.8,.8),psi=m.psi+ang,px=x+Math.sin(psi)*far,pz=z-Math.cos(psi)*far,face=psi+Math.PI,c=Math.min(8,2+Math.ceil(n*.7)); let gh=0;for(let k=0;k<=8;k++)gh=Math.max(gh,m.ground(x+(px-x)*k/7,z+(pz-z)*k/7)); const at=(i,o)=>Object.assign({x:px+(i-c/2)*380*Math.cos(psi),z:pz+(i-c/2)*380*Math.sin(psi),y:Math.max(m.py,gh+350)+i*70,psi:face,v:225},o||{});
    if(n%5===0){const k=m.unit('ace',at(0,{hp:240+n*12}));k.mcd=4;a.push(k);for(let i=0;i<Math.min(3,n/5);i++)a.push(m.unit('su57',at(i+1,{sk:Math.min(1,.25+n*.07)})))}
    else if(n%3===0){for(let i=0;i<2;i++){const e=m.unit('tu22',at(i,{v:130}));e.vt=130;e.hp=e.hp0=300;e.goal=Object.assign(e.p.clone(),{x:x-Math.sin(psi)*40000,z:z+Math.cos(psi)*40000,y:e.p.y});a.push(e)}for(let i=0;i<Math.min(4,1+n/3);i++)a.push(m.unit('su57',at(i+2,{sk:Math.min(1,.1+n*.07)})))}
    else for(let i=0;i<c;i++)a.push(m.unit('su57',at(i,{sk:Math.min(1,.05+n*.07)})));
    m.objective('Wave '+n,a); yield ()=>a.every(e=>e.state!=='alive'||e.type==='tu22'&&e.p.distanceTo(m.me)>16000); yield 1.5; m.heal(35); m.say('Stella',n%5===0?'Ace down. You\u2019re patched up and rearmed.':'Wave '+n+' cleared. You\u2019re patched up and rearmed.'); yield 4; } }};
window.SCRace={id:'race',*run(m){ m.music('race'); m.objective('Fly between the pylons'); m.hint(['fast','Hold to go faster. Let go before tight turns'],()=>false,7); yield ()=>false }};
window.SCFree={id:'free',*run(m){ m.music('menu'); m.hint(['fast','Hold to speed up. Pull up at 250 km/h'],()=>m.v>66,40); yield m.air; yield ()=>m.py-m.ground(m.px,m.pz)>40; if(m.gear)m.hint(['gear','Raise the landing gear'],()=>!m.gear,14); yield 60; yield ()=>false }};
})();
