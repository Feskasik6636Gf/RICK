// Генератор шотов для проекта "quentin": биты (время фразы -> сцена, план, персонажи) -> шоты движка.
const words=require('./words.json').words;
const first=t=>{const i=words.findIndex(w=>w.start>=t-.12);return i<0?words.length-1:i;};

// --- персонажи ---
const CAST={
 you:'tema', bar:'ева', guy:'гена', yoga:'вика', dentist:'олег', landlord:'борис',
 cop:{age:38,fig:'muscle',shape:'square',hair:'police',outfit:'police',acc:'mustache'},
 yeller:'дэн', boy:'сэм', mom:'мама_темы', boss:'директор', jonah:'рэй',
 graham:'миллиардер', odette:'агата', ruiz:'елена', teller:'нина',
 farmer:{age:66,fig:'boy',shape:'wide',hair:'fedora',hairCol:'#d8d0c0',outfit:'denim',top:'#6a7aa0',pants:'#4a4a3a',acc:'mustache'},
 lady:'зина', prof:'профессор', madoff:'виктор', student:'арт', woman:'софья', man:'гриша', gen:'ильяс', kid:'мия', cop2:{age:30,fig:'boy',hair:'police',outfit:'police'},
};
// --- сцены: локация, масштаб X, глубина по умолчанию ---
const SC={
 cafe:{set:'cafeInside',xs:1,z:5.4}, street:{set:'streetDay',xs:1.5,z:5.8}, kitchen:{set:'kitchen',xs:1,z:5.2},
 bedroom:{set:'bedroom',xs:1,z:5}, bath:{set:'bathroom',xs:.8,z:4.8}, office:{set:'office',xs:1.3,z:5.4},
 hall:{set:'hallway',xs:.9,z:5}, assembly:{set:'assembly',xs:1.8,z:6.4}, clinic:{set:'nurseRoom',xs:1,z:5},
 hosp:{set:'hospitalHall',xs:.8,z:6}, bank:{set:'bank',xs:1.6,z:6}, library:{set:'library',xs:1.4,z:5.6},
 park:{set:'parkSunset',xs:1.8,z:6}, lot:{set:'parkingLot',xs:1.8,z:6}, mall:{set:'mall',xs:1.8,z:6.5},
 snow:{set:'snowStreet',xs:1.6,z:5.6}, night:{set:'nightSuburb',xs:1.5,z:7}, city:{set:'cityNight',xs:1.6,z:6.5},
 police:{set:'policeStation',xs:1.5,z:5.6}, living:{set:'livingRoom',xs:1.2,z:5.2}, gas:{set:'gasStation',xs:1.7,z:6},
 playground:{set:'playground',xs:1.8,z:6}, break:{set:'cafeteria',xs:1.4,z:5.6}, lab:{set:'meetingRoom',xs:1.5,z:5.6}, door:{set:'suburbs',xs:1.6,z:6},
 rooftop:{set:'rooftopNight',xs:1.4,z:6}, stage:{set:'concertStage',xs:1.6,z:6.5}, court:{set:'courtroom',xs:1.5,z:6},
};
const CR={cafe:{x:[-3,3],z:[6.6,8]},street:{x:[-8,8],z:[7.5,14]},assembly:{x:[-7,7],z:[8,14]},snow:{x:[-8,8],z:[7.5,14]},park:{x:[-8,8],z:[7.5,14]},mall:{x:[-7,7],z:[8,13]}};
const SLOT={FL:-2.6,L:-1.3,C:0,R:1.3,FR:2.6,XL:-3.8,XR:3.8,CL:-.6,CR:.6};
const COL=n=>n>=800?'#5ef0a0':n>=500?'#9fd8ff':n>=300?'#ffd24a':'#ff5a5a';

// камера: ротация движений (60% наезд, 15% отъезд, 15% панорамы, 5% удар, 5% пауза)
const ROT=['push','push','pull','push','panR','push','push','pull','push','track','push','punch','push','pull','push','panL','push','push','hold','push'];
let rotI=0;
const nextMove=()=>ROT[(rotI++)%ROT.length];
const ZOOM={cs:[1.5,1.66],w:[1,1.1],m:[1.3,1.46],c:[1.85,2.1],x:[2.25,2.5],o:[1.25,1.38],l:[1.9,2.2]};
function camera(plane,mv,follow,focus){
 const [a,b]=ZOOM[plane]||ZOOM.m,c={bgBlur:plane==='c'||plane==='x'||plane==='cs'?3:plane==='o'?2:0};
 if(plane==='w'&&(mv==='panL'||mv==='panR'||mv==='track')){c.move=mv;c.zoom=[1.14,1.14];}
 else if(mv==='pull'){c.move='pull';c.zoom=[b+.1,a];}
 else if(mv==='hold'){c.move='hold';c.zoom=[a,a+.01];}
 else if(mv==='punch'){c.move='punch';c.zoom=[a,a+.22];}
 else if(mv==='panL'||mv==='panR'||mv==='track'){c.move=mv;c.zoom=[a+.06,a+.06];}
 else{c.move='push';c.zoom=[a,b];}
 if(plane==='w'&&mv==='pull')c.zoom=[1.14,1.02];
 if(follow&&plane!=='w')c.follow=follow;
 if(focus)c.focus=focus;
 if(plane==='l'){c.focus=[960,830];delete c.follow;}
 return c;}

// разбор "id:slot:emo:gest:react" ; emo и gest допускают "a/b" (смена посередине), slot "L6.5" -> X слева, Z=6.5
function actor(spec,sc,dur,go,n){
 const [id,slotS,emo,gest,react,pose]=spec.split(':');
 const m=/^([A-Z]+)([\d.]+)?$/.exec(slotS||'C');const x=(SLOT[m[1]]??0)*sc.xs,z=m[2]?+m[2]:sc.z;
 const ch=CAST[id]||id;const a={id,char:ch,at:[+x.toFixed(2),z]};
 const mood=(emo||'calm').split('/');a.moods=[[0,mood[0]]];if(mood[1])a.moods.push([+(dur*.45).toFixed(2),mood[1]]);
 const g=(gest||'').split('/').filter(Boolean);if(g[0]&&g[0]!=='-')a.gestures=[[0,g[0]]];
 if(g[1]){a.gestures=a.gestures||[];a.gestures.push([+(dur*.5).toFixed(2),g[1]]);}
 const R=react?react.split('/'):[];
 const rs=[];if(R[0]&&R[0]!=='-')rs.push([.25,R[0]]);if(R[1])rs.push([+(dur*.55).toFixed(2),R[1]]);
 if(!R.length&&mood[1]&&/shock|fear|wow|angry|cry|laugh/.test(mood[1]))rs.push([+(dur*.45).toFixed(2),/laugh/.test(mood[1])?'laughShake':/fear/.test(mood[1])?'tremble':'flinch']);
 if(rs.length)a.reacts=rs;
 if(pose&&pose!=='-')a.pose=pose;
 if(go&&go[id]){const [dx,dz]=go[id];a.moves=[{t0:.15,t1:+Math.max(.9,dur*.85).toFixed(2),to:[+(x+dx*sc.xs).toFixed(2),+(z+(dz||0)).toFixed(2)],run:!!go.run}];}
 else if(!a.moves&&!gest&&n%3===0){ /* лёгкое движение: небольшой шаг, чтобы сцена жила */ a.moves=[{t0:.2,t1:+Math.max(1,dur*.8).toFixed(2),to:[+(x+(n%2?.35:-.35)*sc.xs).toFixed(2),z]}];}
 if(a.char&&typeof a.char==='string'&&0){}
 return a;}

const INS={
 phone:(o)=>({type:'phone',...o}), tv:(o)=>({type:'tv',...o}), counter:(o)=>({type:'counter',...o}),
 note:(lines,cross)=>({type:'note',lines,cross}), map:(dots,label)=>({type:'map',dots,label}),
 timeline:(o)=>({type:'timeline',...o}),
};

// bits: [t, scene, plane, 'who spec ...', opts]
// opts: num:{id:'612'}, say:['id','text'], th:['id','text'], tag:['id','text'], ins:{...}, fx:[[t,id,o]], go:{id:[dx,dz]}, cam:'push', crowd:n, sfx, over:true (fgHeads), tr:'fade', sc:'name'
function build(bits){
 const st=bits.map(b=>b[0]===0?0:Math.max(0,words[first(b[0])].start-2/30));
 const shots=bits.map((b,i)=>{
  const [t,scn,plane,who='',o={}]=b;const next=i<bits.length-1?st[i+1]:words[words.length-1].end+.6;
  const dur=Math.max(.6,next-st[i]);const sc=SC[scn]||{set:scn,xs:1.5,z:6};
  const shot={set:sc.set};if(i>0)shot.w=first(t);
  if(o.tr)shot.transIn=o.tr;
  if(o.ins){shot.insert=o.ins;delete shot.set;shot.camera={move:o.cam==='pull'?'pull':'push'};if(o.fx)shot.fx=o.fx;if(o.sfx)shot.sfx=o.sfx;return shot;}
  const specs=who.split(/\s+/).filter(Boolean);
  shot.actors=specs.map(s=>actor(s,sc,dur,o.go,i));
  const focus=o.f||specs[0]?.split(':')[0];
  const mv=o.cam||nextMove();
  shot.camera=camera((o.say||o.th)&&(plane==='c'||plane==='x')?'cs':plane,mv,focus,o.focus);
  if(o.crowd){const cr=CR[scn]||{x:[-4,4],z:[7,10]};shot.crowd={x:cr.x,z:cr.z,n:o.crowd,blurFar:8,back:!!o.back};}
  if(o.over||plane==='o'){shot.fgHeads=[[-3.2,2.5],[3,2.8,true]];shot.fgBlur=12;}
  const tx=[];
  if(o.num)for(const [id,v] of Object.entries(o.num))tx.push([.05,99,'neon',String(v),{actor:id,color:o.col||COL(+String(v).replace(/\D/g,'')||500)}]);
  if(o.say){tx.push([.1,+dur.toFixed(2),'bubble',o.say[1],{actor:o.say[0]}]);const a=shot.actors.find(x=>x.id===o.say[0]);if(a)a.talk=[[.2,+Math.max(.8,dur-.2).toFixed(2)]];}
  if(o.th)tx.push([.1,+dur.toFixed(2),'thought',o.th[1],{actor:o.th[0]}]);
  if(o.tag)tx.push([.3,99,'tag',o.tag[1],{actor:o.tag[0],dx:130,dy:-230}]);
  if(o.title)tx.push([.15,Math.min(dur-.1,3),'title',o.title,{y:210,color:'#ffd24a'}]);
  if(tx.length)shot.texts=tx;
  if(o.fx)shot.fx=o.fx;if(o.sfx)shot.sfx=o.sfx;
  return shot;});
 return shots;}
module.exports={build,INS,words,first};
