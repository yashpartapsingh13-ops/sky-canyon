/* Lists every radio line of the game with its speaker: node tools/voice_lines.js  (used by tools/build_voices.py) */
const fs=require('fs'),path=require('path'),R=path.dirname(__dirname),rd=f=>fs.readFileSync(path.join(R,'js',f),'utf8');
const N={S:'Stella',R:'Rook',T:'Tower',KITE:'Red Kite',W:'Wren',M2:'Moose',A6:'Angel Six',"'Stella'":'Stella'},un=t=>eval('"'+t.replace(/"/g,'\\"')+'"'),L=[];
const add=(w,t,k)=>{if(!L.some(l=>l.w===w&&l.t===t))L.push({w,t,k})};
for(const m of rd('missions.js').matchAll(/m\.say\((S|R|T|KITE|W|M2|A6|'Stella'),'((?:[^'\\]|\\.)*)'/g))add(N[m[1]],un(m[2]),'mission');
for(const m of rd('scenes.js').matchAll(/\[[\d.]+,(S|R|T|KITE|W|M2|A6),'((?:[^'\\]|\\.)*)'/g))add(N[m[1]],un(m[2]),'scene');
{const g=rd('game.js'),a=g.indexOf('const CALLS='),b=g.indexOf('let barkT=0',a);const C=eval('('+g.slice(a+12,b).trim().replace(/;$/,'')+')');for(const k in C)for(const [w,t] of C[k])for(const q of t)add(w,q,'call '+k)}
for(const t of ['Ace down. You\u2019re patched up and rearmed.','Wave cleared. You\u2019re patched up and rearmed.'])add('Stella',t,'endless');
if(require.main===module){const c={};for(const l of L){c[l.w]=c[l.w]||[0,0];c[l.w][0]++;c[l.w][1]+=l.t.length}console.log(JSON.stringify(process.argv[2]==='json'?L:c,null,process.argv[2]==='json'?0:1))}
module.exports=L;
