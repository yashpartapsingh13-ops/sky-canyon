/* Sky canyon: sound. Real recordings (assets/sounds.js) mixed live: engine, cockpit, wind, guns, missiles, explosions with distance and
   direction, warning tones as the aircraft's own computer makes them, and music that follows the action. */
window.SCAudio=function(){
  const SRC=window.SCA.sounds||{},B={},L={};let ac=null,out,sfx,wet,loops=false,slowK=1,duckT=0,vox=null,vnow=null,vtok=0,tkw=1,tkn=0;const VOX=window.SCA.voices||{},VB={};
  const vol={all:.9,sfx:1,music:.6,voice:1},lis={p:{x:0,y:0,z:0},r:{x:1,y:0,z:0}},clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const bin=u=>{const s=atob(u.slice(u.indexOf(',')+1)),a=new Uint8Array(s.length);for(let i=0;i<s.length;i++)a[i]=s.charCodeAt(i);return a.buffer};
  function init(){
    if(ac){if(ac.state!=='running'&&ac.resume)ac.resume();return}
    try{
      ac=new (window.AudioContext||window.webkitAudioContext)();out=ac.createGain();out.gain.value=vol.all;
      const c=ac.createDynamicsCompressor();c.threshold.value=-14;c.knee.value=18;c.ratio.value=5;c.attack.value=.004;c.release.value=.22;out.connect(c);c.connect(ac.destination);
      wet=ac.createBiquadFilter();wet.type='lowpass';wet.frequency.value=20000;wet.connect(out);sfx=ac.createGain();sfx.gain.value=vol.sfx;sfx.connect(wet);vox=ac.createGain();vox.gain.value=vol.voice;/* voices go past the engine's compressor, so a loud engine cannot push them down; a limiter keeps them clean */{const l=ac.createDynamicsCompressor();l.threshold.value=-9;l.knee.value=6;l.ratio.value=12;l.attack.value=.002;l.release.value=.14;const m=ac.createGain();m.gain.value=.86;vox.connect(l);l.connect(m);m.connect(ac.destination)}
      Object.keys(SRC).forEach(k=>ac.decodeAudioData(bin(SRC[k].s),b=>{B[k]=b;SRC[k].s=null;if(!loops&&['eng','cab','ab','gun','aagun','growl','rain','rainc','breath','heart','flap','rotor'].every(n=>B[n]))startLoops()},()=>{}));
    }catch(e){ac=null}
  }
  function startLoops(){loops=true;
    for(const [n,k] of [['eng','eng'],['cab','cab'],['ab','ab'],['wind','cab'],['gun','gun'],['aagun','aagun'],['growl','growl'],['rain','rain'],['rainc','rainc'],['breath','breath'],['heart','heart'],['flap','flap'],['rotor','rotor']]){
      const s=ac.createBufferSource(),f=ac.createBiquadFilter(),g=ac.createGain();s.buffer=B[k];s.loop=true;s.loopStart=SRC[k].a;s.loopEnd=SRC[k].b;f.type=n==='wind'?'highpass':'lowpass';f.frequency.value=n==='wind'?500:18000;g.gain.value=0;s.connect(f);f.connect(g);g.connect(sfx);s.start(0,SRC[k].a+Math.random()*.5);L[n]={s,f,g:g.gain,on:0}}
  }
  const lp=(n,g,rate,freq,tau)=>{const l=L[n];if(!l)return;const t=ac.currentTime;l.g.setTargetAtTime(g,t,tau||.08);if(rate)l.s.playbackRate.setTargetAtTime(rate*slowK,t,.1);if(freq)l.f.frequency.setTargetAtTime(freq,t,.1)};
  /* one-shot: g loudness, rate, pan -1..1, delay s, cut low-pass Hz */
  function play(n,o){
    if(!ac||!B[n]||ac.state!=='running')return;o=o||{};const t=ac.currentTime+(o.delay||0),s=ac.createBufferSource(),g=ac.createGain();s.buffer=B[n];s.playbackRate.value=(o.rate||1)*(o.ui?1:slowK);g.gain.value=o.g===undefined?1:o.g;let e=s;
    if(o.cut){const f=ac.createBiquadFilter();f.type='lowpass';f.frequency.value=o.cut;e.connect(f);e=f}
    if(o.pan&&ac.createStereoPanner){const p=ac.createStereoPanner();p.pan.value=clamp(o.pan,-1,1);e.connect(p);e=p}
    e.connect(g);g.connect(o.ui?out:sfx);s.start(t,o.from||0);if(o.dur)s.stop(t+o.dur);return s}
  /* somebody on the radio. Lines are decoded when they are first needed, a moment ahead of time by voiceReady */
  const voiceLen=k=>VOX[k]?VOX[k][0]:0;
  function voiceReady(k){if(!ac||!VOX[k]||VB[k])return;VB[k]=1;const d=VOX[k][1];ac.decodeAudioData(bin(','+d),b=>{VB[k]=b},()=>{VB[k]=0})}
  function voiceStop(){vtok++;if(vnow){try{vnow.stop()}catch(e){}vnow=null}}
  /* delay: seconds to wait; at: seconds into the line, to carry on after a pause */
  function voice(k,delay,at){voiceStop();if(!ac||!VOX[k]||ac.state!=='running'||vol.voice<=0||at>=VOX[k][0])return false;
    const id=vtok,t0=ac.currentTime+(delay||0);let n=0;voiceReady(k);
    const go=()=>{if(id!==vtok)return;const b=VB[k];if(!b||!b.duration){if(n++<40)setTimeout(go,15);return}const s=ac.createBufferSource();s.buffer=b;s.connect(vox);s.start(Math.max(t0,ac.currentTime),Math.max(0,at||0));vnow=s;s.onended=()=>{if(vnow===s)vnow=null}};go();return true}
  /* the aircraft's own voice: speaks over everybody else, but never over itself */
  let wnow=null,wT=0;function warn(k){if(!ac||!VOX[k]||ac.state!=='running'||vol.voice<=0||ac.currentTime<wT)return false;voiceReady(k);wT=ac.currentTime+VOX[k][0]+.25;let n=0;const go=()=>{const b=VB[k];if(!b||!b.duration){if(n++<40)setTimeout(go,15);return}const s=ac.createBufferSource();s.buffer=b;s.connect(vox);s.start();wnow=s;s.onended=()=>{if(wnow===s)wnow=null}};go();return true}
  /* a sound out in the world: later, duller and quieter with distance. ref = distance at which it is at full loudness */
  function at(n,p,o){o=o||{};const dx=p.x-lis.p.x,dy=p.y-lis.p.y,dz=p.z-lis.p.z,d=Math.hypot(dx,dy,dz)||1,ref=o.ref||120,g=(o.g||1)*Math.min(1,ref/(d+ref*.2));if(g<.012)return;
    return play(n,Object.assign({},o,{g,delay:Math.min(o.max||2.2,d/340*(o.lag===undefined?.55:o.lag)),cut:Math.min(o.cut||20000,clamp(20000*Math.exp(-d/(o.air||900)),260,20000)),pan:.85*(dx*lis.r.x+dy*lis.r.y+dz*lis.r.z)/d}))}
  function tone(fr,dur,type,v,delay){if(!ac||ac.state!=='running')return;const t=ac.currentTime+(delay||0),o=ac.createOscillator(),g=ac.createGain();o.type=type;o.frequency.value=fr;g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(v,t+.004);g.gain.setValueAtTime(v,t+Math.max(.006,dur-.012));g.gain.linearRampToValueAtTime(.0001,t+dur);o.connect(g);g.connect(sfx);o.start(t);o.stop(t+dur+.02)}
  /* continuous sounds, once per frame. s: on, ck cockpit, eng 0..1, ab 0..1, v m/s, q pressure, buf buffet, under water, gun, aa enemy guns 0..1, seek 0..1 missile head tone */
  function frame(s,dt){
    if(!ac||!loops)return;const on=+s.on||0,ck=s.ck?1:0,m=clamp(s.v/300,0,1.3),u=s.under?1:0;
    lp('eng',on*(ck?.10+.10*s.eng:.20+.22*s.eng)*(u?.5:1),.72+.38*s.eng+.05*m,u?240:ck?900+900*s.eng:2600+9000*s.eng,.12);
    lp('ab',on*s.ab*(ck?.26:.62)*(u?.3:1),.9+.12*s.ab,u?240:ck?1100:15000,.07);
    lp('cab',on*(ck?.34:.06)*(.35+.65*m),.86+.22*m,u?300:9000,.2);
    lp('wind',on*(ck?.10:.16)*(clamp(s.q/42000,0,1.2)+s.buf*.9)*(u?.2:1),1.15+.5*m,420+500*m,.1);
    lp('gun',on*(s.gun?(ck?.5:.62):0),1,ck?5200:16000,s.gun?.006:.02);if(L.gun&&L.gun.was&&!s.gun&&on)play('gunend',{g:ck?.35:.5});if(L.gun)L.gun.was=s.gun;
    lp('aagun',on*s.aa*.42,.92,2600,.05);lp('growl',on*s.seek*.16,.82+.5*s.seek,2400+4000*s.seek,.04);
    lp('rain',on*(s.rain||0)*(ck?0:.42),1,12000,.4);lp('rainc',on*(s.rain||0)*(ck?.62:0),1.04,7000,.4);
    /* the pilot: breath in the mask and the heart, under stress. br, hb loudness; brr, hbr speed */
    lp('breath',(s.br||0)*.62,s.brr||1,ck?6500:3600,.25);lp('heart',(s.hb||0)*1.15,s.hbr||1,220,.2);lp('flap',(s.flap||0)*.34,1.05,7000,.3);lp('rotor',(s.rot||0)*.55,1,s.rotc||9000,.15);
    /* everything else steps back while somebody speaks */
    {const k=vnow||wnow?.40:1;if(k!==tkw||!(--tkn>0)){tkw=k;tkn=20;sfx.gain.setTargetAtTime(vol.sfx*k,ac.currentTime,k<1?.05:.22)}}
    if(duckT>0)duckT-=dt;
  }
  /* music: two players, so one can fade out while the next fades in */
  const el=[new Audio(),new Audio()],mg=[0,0],tg=[0,0];let cur=0,name='',want=0,loopM=true;el.forEach(e=>{e.preload='auto'});
  const src=n=>(window.SCMUSIC&&window.SCMUSIC[n])||'music/'+n+'.m4a';
  function music(n,o){o=o||{};if(n===name)return;name=n;tg[cur]=0;cur^=1;const e=el[cur];if(!n){tg[cur]=0;return}e.src=src(n);e.loop=o.once?false:true;tg[cur]=o.g||1;mg[cur]=o.cut?1:0;e.volume=0;const p=e.play();if(p&&p.catch)p.catch(()=>{name=''})}
  function musicFrame(dt){for(let i=0;i<2;i++){mg[i]+=clamp(tg[i]-mg[i],-dt*.55,dt*.9);const v=clamp(mg[i]*vol.music*vol.all*(duckT>0||vnow?.32:1)*(want?.3:1),0,1);if(Math.abs(el[i].volume-v)>.004)el[i].volume+=clamp(v-el[i].volume,-dt*1.6,dt*1.6);if(tg[i]===0&&mg[i]<=0&&!el[i].paused){el[i].pause()}}}
  return {get talking(){return !!vnow},warn,voice,voiceLen,voiceReady,voiceStop,init,play,at,tone,frame,music,musicFrame,vol,lis,
    get ready(){return !!ac&&ac.state==='running'},get song(){return name},
    setVol(){if(ac){out.gain.setTargetAtTime(vol.all,ac.currentTime,.05);sfx.gain.setTargetAtTime(vol.sfx,ac.currentTime,.05);if(vox)vox.gain.setTargetAtTime(vol.voice,ac.currentTime,.05)}},
    duck(t){duckT=Math.max(duckT,t)},quiet(q){want=q?1:0},
    slow(k){slowK=k;if(ac)wet.frequency.setTargetAtTime(k<.9?900:20000,ac.currentTime,.08)},
    hush(){voiceStop();if(ac&&loops)Object.keys(L).forEach(k=>L[k].g.setTargetAtTime(0,ac.currentTime,.05))}}
};
