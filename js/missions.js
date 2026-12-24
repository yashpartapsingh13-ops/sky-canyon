/* Sky canyon: the missions. Each part is a script that runs step by step: "yield" waits for a number of seconds or until a function is true.
   If you go down you start again at the beginning of the part you were in. Distances in metres, north is -z. */
(()=>{
const S='Stella',R='Rook',T='Tower',KITE='Red Kite';
const wing=m=>m.unit('f18',{x:m.px+60,z:m.pz+90,y:m.py+25,psi:0,v:m.v,slot:[42,3,30]});

const M=[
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
    const w=wing(m); m.say(R,'Morning, One. I\u2019m on your right.');
    m.objective('Fly north to the contact'); m.way({x:1300,z:-9500,y:900},'Contact');
    yield 5; m.say(S,'Ibex flight, Stella. Two contacts, fifteen kilometres, coming down the valley low and fast.'); m.hint(['fast','Hold for the afterburner'],()=>m.v>250,10);
    yield m.near(1700,-7200,2600); }},
  { at:{x:2100,z:-5600,agl:500,v:225}, *run(m){
    if(!m.left(m.wings=m.wings||[]))m.wings=[wing(m)]; yield m.film('armed'); m.music('fight');
    const a=[m.unit('su57',{x:900,z:-11200,agl:420,psi:Math.PI,v:205,sk:.05,noMsl:1}),m.unit('su57',{x:1500,z:-11600,agl:520,psi:Math.PI,v:205,sk:.15})]; a[0].noMsl=true; a[1].mcd=14; m.way(null);
    if(!m.cine){m.say(S,'They\u2019re armed. Su-57s, two of them.');m.say(R,'They\u2019re turning in on us. Weapons free, One.')}
    m.objective('Shoot down the two fighters',a); m.hint(['mis','Keep the target near the centre until the tone is solid, then fire'],()=>m.left(a)<2,26);
    yield ()=>m.left(a)<2; m.hint(['gun','Up close, use the gun. Aim at the small circle ahead of him'],()=>!m.left(a),16);
    yield m.dead(a); yield 2; m.say(R,'Both down. That was too easy.'); }},
  { at:{x:1500,z:-8600,agl:700,v:225}, *run(m){
    if(!m.wings||!m.left(m.wings))m.wings=[wing(m)]; yield 1.5; yield m.film('more'); if(!m.cine)m.say(S,'Two more behind them, high, straight at you. These ones know you\u2019re there.');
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
    m.music('fight'); yield 1; yield m.film('crest'); const n=[0,1,2].map(i=>m.unit('su57',{x:m.route(-14500)+i*420-420,z:-14500-i*200,agl:700+i*90,psi:Math.PI,v:230})); if(!m.cine)m.say(S,'Three fighters from the north. They want their radar back.');
    m.objective('Shoot down the fighters',n); m.last(n); yield m.dead(n); yield m.cine?1.2:3; }}]},

{ id:'convoy', name:'Road block', tod:'golden', clock:'18:10', place:'Valley road', par:240,
  brief:'Eight supply trucks are on the valley road, heading for Valle Alta with fuel and ammunition for the next attack. Two missile trucks travel with them. Stop every truck before they reach the river bridge south of the base.',
  goals:['Find the convoy on the valley road','Destroy all eight trucks','Watch for the escort'],
  bonus:[['Finish in under 2:45',s=>s.t<165],['Fire no more than 6 missiles',s=>s.msl<=6],['Take no more than 25% damage',s=>s.dmg<=25]],
  map:{from:[0,-500],route:[[0,-500],[0,-5000],[0,-9000]],convoy:[-9300,-3000]},
  parts:[
  { at:{x:150,z:300,agl:620,v:215}, *run(m){
    m.music('strike'); const list=[],esc=[]; for(let i=0;i<8;i++)list.push(m.unit('ural',{x:0,z:-8700-i*36-(i>3?70:0),road:{dir:-1,v:15}})); esc.push(m.unit('pantsir',{x:0,z:-8660,road:{dir:-1,v:15}}),m.unit('pantsir',{x:0,z:-9080,road:{dir:-1,v:15}}));
    m.say(S,'Ibex One, the convoy is on the valley road, eight kilometres north of you, rolling south.'); m.objective('Destroy the supply trucks',list); m.way({x:m.roadX(-8700),z:-8700},'Convoy');
    let near=0,air=null,w=0; yield ()=>{ if(!near&&m.near(m.roadX(-8000),list[0].p.z,3600)()){near=1;m.way(null);m.say(S,'You should see dust by now. Missile trucks at the front and the back.')}
      if(!air&&m.left(list)<=4){air=[m.unit('su57',{x:-1500,z:-13500,agl:900,psi:2.9,v:235}),m.unit('su57',{x:1500,z:-13900,agl:900,psi:3.3,v:235})];m.say(S,'Two fighters coming to help them. Don\u2019t lose the trucks.');m.music('fight')}
      if(!w&&list.some(e=>e.state==='alive'&&e.p.z>-4600)){w=1;m.say(S,'They\u2019re getting close to the bridge!')} if(list.some(e=>e.state==='alive'&&e.p.z>-3000)){m.fail('The convoy reached the bridge');return false} m.air2=air; return !m.left(list) };
    m.say(S,'That\u2019s all of them. The road is closed.'); }},
  { at:{x:0,z:-4000,agl:600,v:225}, *run(m){
    let a=(m.air2||[]).filter(e=>e.state==='alive'); if(!a.length&&!m.air2)a=[m.unit('su57',{x:-900,z:-9500,agl:700,psi:2.9,v:235}),m.unit('su57',{x:900,z:-9900,agl:700,psi:3.3,v:235})]; m.air2=null;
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

{ id:'raid', name:'The raid', tod:'morning', clock:'05:55', place:'Lago Nord', par:210,
  brief:'Their bombers are parked wing to wing at Lago Nord, fuelled for the next attack. Go in low at dawn and burn them on the ground. The field is ringed with flak, and it aims with the radar truck. Fuel trucks are parked right next to the aircraft. You know what to do.',
  goals:['Destroy the parked bombers and fighters','Mind the flak: low and fast is safest','Shoot down whatever gets airborne'],
  bonus:[['Destroy the radar and both missile trucks',s=>(s.k_radartruck||0)+(s.k_pantsir||0)>=3],['Blow up all three fuel trucks',s=>(s.k_fuel||0)>=3],['Finish in under 2:30',s=>s.t<150]],
  map:{from:[-9150,-12150],route:[[-9150,-12150],[-7700,-15600],[-6250,-19000]],foe:[[-7600,-21500]],mark:[[-6000,-19420,'Parked bombers']]},
  parts:[
  { at:{x:-9150,z:-12150,agl:110,v:235,psi:.42}, *run(m){
    m.music('strike'); const at=(u,v,t)=>Object.assign(m.apron(1,u,v),{psi:t===undefined?m.apH(1)-Math.PI/2:t}), b=[-215,-95,45,165].map(u=>m.unit('pbomber',at(u,238))), j=[252,284].map(u=>m.unit('pjet',at(u,214))); [-155,-25,105].forEach(u=>m.unit('fuel',at(u,226,1.2)));
    const g=[m.unit('pantsir',at(-760,-95)),m.unit('pantsir',at(720,-110)),m.unit('radartruck',at(-430,250))]; m.flak(g); if(!m.cine)m.say(S,'Good morning, One. They\u2019re still asleep. One pass low, then make it count.'); m.objective('Destroy the parked aircraft',b.concat(j)); m.way(Object.assign(m.apron(1,-30,238),{y:120}),'Lago Nord'); m.hint(['wpn','Switch to your special weapon'],()=>false,9);
    let w=0; yield ()=>{ if(!w&&m.near(-6000,-19400,3300)()){w=1;m.way(null);m.music('fight');m.say(S,'There goes the flak. Stay low, keep moving!')} return m.left(b.concat(j))<=3 }; m.say(R,'I can see the smoke from Valle Alta!'); yield m.dead(b.concat(j)); m.say(S,'That\u2019s every aircraft on the apron. Outstanding.'); yield 1.5; }},
  { at:{x:-5200,z:-17400,agl:500,v:230,psi:-.4}, *run(m){
    m.flak([]); yield m.film('airborne'); m.music('fight'); const a=[m.unit('su57',{x:-7700,z:-21800,agl:350,psi:2.5,v:210}),m.unit('su57',{x:-7000,z:-22300,agl:420,psi:2.7,v:215}),m.unit('su57',{x:-8300,z:-22100,agl:500,psi:2.5,v:215})]; if(!m.cine)m.say(S,'Three got off the ground before you hit the runway. They\u2019re angry.'); m.objective('Shoot down the fighters',a); m.last(a); yield m.dead(a); yield m.cine?1.2:3.2; }}]},

{ id:'kite', name:'Red Kite', tod:'golden', clock:'19:40', place:'Lago Nord', par:260,
  brief:'Every attack started from Lago Nord, and every one was led by the same pilot in a jet with a red tail. We are taking the airfield back tonight. He will be there.',
  goals:['Clear the sky over Lago Nord','Shoot down Red Kite'],
  bonus:[['Finish Red Kite with the gun',s=>s.aceg>0],['Finish in under 3:20',s=>s.t<200],['Lose no jet',s=>!s.deaths]],
  map:{from:[-1800,-9000],route:[[-1800,-9000],[-4000,-14000],[-6200,-19500]],foe:[[-6900,-20500],[-5200,-21000]]},
  parts:[
  { at:{x:-2600,z:-11200,y:1700,psi:-.42,v:230}, *run(m){
    m.wings=[wing(m)]; m.music('strike'); m.say(R,'There\u2019s the lake. Four on patrol over the field.'); const a=[0,1,2,3].map(i=>m.unit('su57',{x:-7200+i*620,z:-19600-(i%2)*500,y:1500+i*120,psi:2.6,v:220}));
    m.objective('Clear the sky over Lago Nord',a); yield 6; m.music('fight'); yield ()=>m.left(a)<=2; m.say(R,'Halfway. Watch the ones up high.'); yield m.dead(a); yield 1.5; m.say(R,'That\u2019s the patrol gone. So where is he?'); yield 3; }},
  { at:{x:-5600,z:-17000,y:1500,psi:-.3,v:230}, *run(m){
    if(!m.wings||!m.left(m.wings))m.wings=[wing(m)]; yield m.film('duel'); m.music('ace'); const k=m.unit('ace',{x:-6800,z:-23800,y:2300,psi:2.95,v:255}); k.mcd=3; if(!m.cine){m.say(S,'One contact from the north, very fast.');m.say(KITE,'You fly well, for people who are about to lose an airfield.')} m.objective('Shoot down Red Kite'); m.track=k; m.last([k]);
    yield ()=>k.state!=='alive'||k.hp<k.hp0*.62; if(k.state==='alive'){m.say(KITE,'Good. I was getting bored.');k.flr+=2} yield ()=>k.state!=='alive'||k.hp<k.hp0*.3; if(k.state==='alive')m.say(R,'He\u2019s burning! Finish it!');
    yield ()=>k.state!=='alive'; m.track=null; yield 1.6; if(!m.cine){m.say(S,'Red Kite is down. Lago Nord is ours.');yield 1;m.say(R,'Come on, One. I\u2019m buying.');yield 4.4} }}]}
];
window.SCMissions=M;

window.SCEndless={id:'endless',*run(m){
  yield .5; let n=0; m.wave=0;
  for(;;){ n++; m.wave=n; m.onWave(n); m.music(n%5===0?'ace':n%2?'fight':'strike'); const a=[],x=m.px,z=m.pz,far=4600,ang=m.rnd(-.8,.8),psi=m.psi+ang,px=x+Math.sin(psi)*far,pz=z-Math.cos(psi)*far,face=psi+Math.PI,c=Math.min(6,1+Math.ceil(n*.7)); let gh=0;for(let k=0;k<=8;k++)gh=Math.max(gh,m.ground(x+(px-x)*k/7,z+(pz-z)*k/7)); const at=(i,o)=>Object.assign({x:px+(i-c/2)*380*Math.cos(psi),z:pz+(i-c/2)*380*Math.sin(psi),y:Math.max(m.py,gh+350)+i*70,psi:face,v:225},o||{});
    if(n%5===0){const k=m.unit('ace',at(0,{hp:240+n*12}));k.mcd=4;a.push(k);for(let i=0;i<Math.min(3,n/5);i++)a.push(m.unit('su57',at(i+1,{sk:Math.min(1,.25+n*.07)})))}
    else if(n%3===0){for(let i=0;i<2;i++){const e=m.unit('tu22',at(i,{v:130}));e.vt=130;e.hp=e.hp0=300;e.goal=Object.assign(e.p.clone(),{x:x-Math.sin(psi)*40000,z:z+Math.cos(psi)*40000,y:e.p.y});a.push(e)}for(let i=0;i<Math.min(4,1+n/3);i++)a.push(m.unit('su57',at(i+2,{sk:Math.min(1,.1+n*.07)})))}
    else for(let i=0;i<c;i++)a.push(m.unit('su57',at(i,{sk:Math.min(1,.05+n*.07)})));
    m.objective('Wave '+n,a); yield ()=>a.every(e=>e.state!=='alive'||e.type==='tu22'&&e.p.distanceTo(m.me)>16000); yield 1.5; m.heal(35); m.say('Stella',n%5===0?'Ace down. You\u2019re patched up and rearmed.':'Wave '+n+' cleared. You\u2019re patched up and rearmed.'); yield 4; } }};
window.SCRace={id:'race',*run(m){ m.music('race'); m.objective('Fly between the pylons'); m.hint(['fast','Hold to go faster. Let go before tight turns'],()=>false,7); yield ()=>false }};
window.SCFree={id:'free',*run(m){ m.music('menu'); m.hint(['fast','Hold to speed up. Pull up at 250 km/h'],()=>m.v>66,40); yield m.air; yield ()=>m.py-m.ground(m.px,m.pz)>40; if(m.gear)m.hint(['gear','Raise the landing gear'],()=>!m.gear,14); yield 60; yield ()=>false }};
})();
