'use strict';
// ===== VoxelCraft: Aether & Content Expansion =====
(() => {
  const d = window.DEV;
  if (!d) return;
  const $ = id => document.getElementById(id);
  const aetherSpawn = { x: 2048.5, y: 73.05, z: 2048.5 };
  const returnStorageKey = () => 'voxel-overworld-return:' + String(d.G.seedStr || d.G.seed || 'default');
  let returnPoint = null, inAether = false, cheat = false, cheatPanelOpen = false, logoClicks = [], spawnClock = 0, aetherBuiltSeed = null;
  const addItemDef = (id, n, c, extra={}) => { d.ITEMS[id] = { n, c, ...extra }; };
  const overworldItems = [
    ['Kupfererz', [0.78,0.42,0.22]], ['Kupferbarren',[0.88,0.52,0.28]], ['Bernstein',[0.95,0.58,0.12]],
    ['Moosballen',[0.22,0.48,0.24]], ['Eichenrinde',[0.42,0.25,0.12]], ['Wildhonig',[0.95,0.68,0.12],{food:5}],
    ['Blaubeeren',[0.18,0.22,0.72],{food:3}], ['Pilzsuppe',[0.72,0.52,0.42],{food:7}], ['Kräuter',[0.28,0.68,0.32]],
    ['Leuchtkäferglas',[0.62,0.9,0.35]], ['Seil',[0.62,0.48,0.3]], ['Kompass',[0.75,0.65,0.4]],
    ['Bronzeschlüssel',[0.72,0.48,0.2]], ['Wächterzahn',[0.86,0.84,0.68]], ['Bärenfell',[0.36,0.2,0.12]],
    ['Falkenfeder',[0.82,0.88,0.92]], ['Runenstein',[0.38,0.62,0.78]], ['Bernsteinring',[0.95,0.55,0.08]],
    ['Jägerbogen',[0.48,0.3,0.16],{tool:'sword',pow:7,dur:180,r:2}], ['Waldamulett',[0.3,0.72,0.42]]
  ];
  const aetherItems = [
    ['Ätherstaub',[0.45,0.72,1]], ['Himmelskristall',[0.35,0.85,1]], ['Wolkenwolle',[0.88,0.94,1]],
    ['Sternenblüte',[0.72,0.48,1],{food:4}], ['Mondbeere',[0.28,0.35,0.78],{food:5}], ['Aurorafeder',[0.55,0.92,1]],
    ['Phönixfeder',[1,0.42,0.12]], ['Nebelharz',[0.58,0.66,0.8]], ['Himmelsessenz',[0.36,0.78,0.92]],
    ['Aethererz',[0.4,0.62,0.92]], ['Aetherbarren',[0.5,0.76,1]], ['Sternensplitter',[0.94,0.88,1]],
    ['Wolkenkern',[0.72,0.86,1]], ['Windkristall',[0.42,0.92,0.78]], ['Mondstein',[0.56,0.58,0.9]],
    ['Sonnenkern',[1,0.68,0.2]], ['Himmelsseide',[0.74,0.76,0.96]], ['Äthertrank',[0.3,0.75,0.92],{drink:12}],
    ['Sturmherz',[0.32,0.62,0.95]], ['Engelsglas',[0.76,0.92,1]], ['Wolkenkompass',[0.48,0.82,1]],
    ['Sternenstaub',[0.92,0.86,1]], ['Aetherklinge',[0.46,0.82,1],{tool:'sword',pow:14,dur:420,r:3}],
    ['Himmelsbogen',[0.38,0.68,0.94],{tool:'sword',pow:12,dur:360,r:3}], ['Drachenherz',[0.9,0.28,0.18]]
  ];
  overworldItems.forEach((v,i)=>addItemDef(131+i,v[0],v[1],v[2]||{}));
  aetherItems.forEach((v,i)=>addItemDef(151+i,v[0],v[1],v[2]||{}));
  addItemDef(176,'Golderz',[0.88,0.68,0.18]);
  addItemDef(177,'Goldbarren',[1,0.78,0.18]);
  addItemDef(178,'RAM-Stick',[0.22,0.72,0.62]);
  d.RECIPES.push(
    {n:'Kupferbarren',cat:'Schmelzen',out:[132,1],in:[[131,1],[100,1]],st:15},
    {n:'Goldbarren',cat:'Schmelzen',out:[177,1],in:[[176,1],[100,1]],st:15},
    {n:'',cat:'',out:[178,1],in:[[132,1],[106,1],[177,1],[11,1]],pattern:[[132,106],[177,11]],st:14,hidden:true}
  );
  const mobDefs = {
    sonnenfalke:{n:'Sonnenfalke',w:0.85,h:0.9,hp:28,spd:3.0,col:[1,0.72,0.28],xp:18,kind:'passive'},
    wildschwein:{n:'Wildschwein',w:0.9,h:0.9,hp:22,spd:2.8,col:[0.36,0.2,0.14],dmg:3,xp:8,kind:'melee',hostile:true},
    waldgeist:{n:'Waldgeist',w:0.65,h:1.55,hp:26,spd:2.5,col:[0.22,0.72,0.48],dmg:3,xp:14,kind:'melee',hostile:true},
    wolkenrochen:{n:'Wolkenrochen',w:1.4,h:0.65,hp:24,spd:2.1,col:[0.42,0.78,0.95],xp:12,kind:'passive'},
    aetherdrache:{n:'Ätherdrache',w:1.5,h:2.1,hp:85,spd:3.1,col:[0.46,0.34,0.9],dmg:7,xp:40,kind:'melee',hostile:true},
    sternenwächter:{n:'Sternenwächter',w:0.8,h:1.9,hp:38,spd:2.4,col:[0.82,0.76,1],dmg:5,xp:22,kind:'melee',hostile:true},
    nebelgeist:{n:'Nebelgeist',w:0.7,h:1.4,hp:20,spd:3.2,col:[0.58,0.68,0.82],dmg:3,xp:15,kind:'melee',hostile:true}
  };
  Object.assign(d.MOBS,mobDefs);
  const blocks = Array.from({length:40},(_,i)=>i).filter(i=>i>0);
  const itemIds = [...Array(76)].map((_,i)=>100+i).filter(i=>d.ITEMS[i]);
  function buildStructure(x,z,base,kind,sky=false) {
    const put=(dx,dy,dz,id)=>d.setBlock(Math.floor(x+dx),base+dy,Math.floor(z+dz),id);
    const wood=sky?8:6, stone=sky?19:11, leaf=sky?7:7;
    const floor=(r,id)=>{for(let dz=-r;dz<=r;dz++)for(let dx=-r;dx<=r;dx++)put(dx,0,dz,id);};
    if(kind===0){floor(3,stone);for(let y=1;y<=5;y++)for(const [x0,z0] of [[-3,-3],[3,-3],[-3,3],[3,3]])put(x0,y,z0,wood);for(let dx=-2;dx<=2;dx++)put(dx,5,0,wood);put(0,1,0,31);}
    else if(kind===1){floor(3,wood);for(let dx=-3;dx<=3;dx++){put(dx,1,-3,wood);put(dx,1,3,wood);}for(let dz=-3;dz<=3;dz++){put(-3,1,dz,wood);put(3,1,dz,wood);}for(let y=2;y<=4;y++)put(0,y,0,wood);put(2,1,2,31);}
    else if(kind===2){for(let i=0;i<12;i++){const a=i*Math.PI/6,px=Math.round(Math.cos(a)*4),pz=Math.round(Math.sin(a)*4);put(px,0,pz,stone);if(i%3===0)for(let y=1;y<=3;y++)put(px,y,pz,wood);}put(0,1,0,17);}
    else if(kind===3){floor(4,stone);for(let y=1;y<=6;y++){put(-4,y,-4,wood);put(4,y,-4,wood);put(-4,y,4,wood);put(4,y,4,wood);}for(let dx=-4;dx<=4;dx++)for(let dz=-4;dz<=4;dz++)if(Math.abs(dx)===4||Math.abs(dz)===4)put(dx,7,dz,wood);put(0,1,0,31);}
    else if(kind===4){floor(3,19);for(let y=1;y<=4;y++)for(let dx=-3;dx<=3;dx++)for(let dz=-3;dz<=3;dz++)if(Math.abs(dx)===3||Math.abs(dz)===3)put(dx,y,dz,stone);for(let dx=-2;dx<=2;dx++)for(let dz=-2;dz<=2;dz++)put(dx,5,dz,19);put(0,1,0,31);}
    else if(kind===5){for(let y=0;y<5;y++)for(let dx=-y;dx<=y;dx++)for(let dz=-y;dz<=y;dz++)put(dx,y,dz,leaf);put(0,5,0,wood);}
    else if(kind===6){floor(4,wood);for(let dx=-4;dx<=4;dx++)for(let dz=-4;dz<=4;dz++)if(Math.abs(dx)===4||Math.abs(dz)===4)put(dx,1,dz,stone);for(let y=1;y<=5;y++)put(0,y,0,wood);put(0,6,0,31);}
    else if(kind===7){floor(3,sky?19:3);for(let y=1;y<=4;y++)for(let dx=-2;dx<=2;dx++)for(let dz=-2;dz<=2;dz++)if(Math.abs(dx)===2||Math.abs(dz)===2)put(dx,y,dz,wood);for(let dx=-2;dx<=2;dx++)for(let dz=-2;dz<=2;dz++)put(dx,5,dz,wood);put(0,1,0,17);}
    else if(kind===8){floor(3,stone);for(let y=1;y<=5;y++){put(-3,y,0,wood);put(3,y,0,wood);put(0,y,-3,wood);put(0,y,3,wood);}put(0,6,0,31);put(0,7,0,leaf);}
    else {floor(4,stone);for(let i=0;i<8;i++){const a=i*Math.PI/4;put(Math.round(Math.cos(a)*3),1,Math.round(Math.sin(a)*3),wood);}for(let y=1;y<=7;y++)put(0,y,0,wood);put(0,8,0,17);}
  }
  // Avoid generating dozens of extra chunks synchronously during world startup.
  // core.js already places cabins and POIs as part of normal chunk streaming.
  function ensureAether() {
    const seedKey=String(d.G.seedStr||d.G.seed||'default');
    if(aetherBuiltSeed===seedKey)return;
    aetherBuiltSeed=seedKey;
    const cx=128,cz=128;
    for(let dz=-2;dz<=2;dz++)for(let dx=-2;dx<=2;dx++)d.genChunk(cx+dx,cz+dz);
    let already=false;try{already=localStorage.getItem('voxel-aether-built:'+seedKey)==='1';}catch(_){}
    if(already)return;
    // Clear the centre above the normal terrain and make a broad floating island.
    for(let x=-15;x<=15;x++)for(let z=-15;z<=15;z++){
      const r=Math.hypot(x,z);
      if(r>15)continue;
      for(let y=66;y<=91;y++)d.setBlock(2048+x,y,2048+z,0);
      const depth=Math.max(1,Math.floor((15-r)*0.75)+1);
      for(let y=72-depth;y<=72;y++)d.setBlock(2048+x,y,2048+z,y===72?1:3);
      if(r<5)d.setBlock(2048+x,72,2048+z,19);
    }
    // Floating satellite isles connected by slim bridges.
    for(const [ox,oz,rad] of [[-27,-8,6],[25,-18,7],[-22,25,6],[29,23,5]]){
      for(let x=-rad;x<=rad;x++)for(let z=-rad;z<=rad;z++)if(x*x+z*z<=rad*rad){
        d.setBlock(2048+ox+x,69-Math.floor((x*x+z*z)/(rad*rad)*3),2048+oz+z,3);
        d.setBlock(2048+ox+x,70-Math.floor((x*x+z*z)/(rad*rad)*3),2048+oz+z,19);
      }
    }
    for(let x=-15;x<=25;x++)if(Math.abs(x)<4||Math.abs(x-25)<3)for(let z=-1;z<=1;z++)d.setBlock(2048+x,70,2048-18+z,8);
    // Ten distinct landmarks on the main and satellite islands.
    const sites=[[0,0],[8,5],[-8,6],[0,-9],[10,-5],[-10,-4],[0,11],[25,-18],[-27,-8],[29,23]];
    sites.forEach(([x,z],i)=>buildStructure(2048+x,2048+z,i>=7?70:72,i,true));
    // Portal frame at the centre.
    for(let y=73;y<=77;y++){d.setBlock(2046,y,2048,19);d.setBlock(2050,y,2048,19);}
    for(let x=2046;x<=2050;x++){d.setBlock(x,73,2048,19);d.setBlock(x,77,2048,19);}
    d.setBlock(2048,75,2048,17);
    try{localStorage.setItem('voxel-aether-built:'+seedKey,'1');}catch(_){}
  }
  function toggleDimension() {
    if(!inAether){
      returnPoint={x:d.P.x,y:d.P.y,z:d.P.z,yaw:d.P.yaw,pitch:d.P.pitch,spawn:d.P.spawn?{...d.P.spawn}:null};
      try{localStorage.setItem(returnStorageKey(),JSON.stringify(returnPoint));}catch(_){}
      ensureAether();inAether=true;d.P.x=aetherSpawn.x;d.P.y=aetherSpawn.y;d.P.z=aetherSpawn.z;
      d.P.vx=d.P.vy=d.P.vz=0;d.P.px=d.P.x;d.P.py=d.P.y;d.P.pz=d.P.z;
      d.P.isAether=true;
      note('Dimension betreten: DIE ÄTHERINSELN');
    }else{
      inAether=false;const p=returnPoint||{x:0.5,y:40,z:0.5};
      d.P.x=p.x;d.P.y=p.y;d.P.z=p.z;d.P.yaw=p.yaw||0;d.P.pitch=p.pitch||0;
      d.P.vx=d.P.vy=d.P.vz=0;d.P.px=d.P.x;d.P.py=d.P.y;d.P.pz=d.P.z;d.P.isAether=false;d.P.spawn=p.spawn;
      try{localStorage.removeItem(returnStorageKey());}catch(_){}
      d.ensureAround(d.P.x,d.P.z);note('Zurück in der Oberwelt');
    }
    if(window.VoxelCraftMultiplayer&&window.VoxelCraftMultiplayer.role==='host')note('Dimensionswechsel im Mehrspieler: alle Spieler bleiben lokal synchronisiert');
    d.saveGame(false);
  }
  const unlockKey='voxel-cheats-unlocked-v1';
  let cheatUnlocked=false, activeFilter='all';
  function showCheatPanel(){
    if(!cheatUnlocked)return;
    populateCheats();
    cheatPanelOpen=true;
    $('cheatPanel').style.display='flex';
    $('cheatPanel').classList.remove('hidden');
    $('cheatSearch').focus({preventScroll:true});
  }
  function hideCheatPanel(){
    cheatPanelOpen=false;
    $('cheatPanel').classList.add('hidden');
    $('cheatPanel').style.display='none';
  }
  function setCheatActive(){
    cheat=!cheat;
    d.P.invincible=cheat;
    d.P.fly=cheat;
    $('cheatToggle').textContent=cheat?'Kreativmodus: AN':'Kreativmodus: AUS';
    $('cheatToggle').setAttribute('aria-pressed',String(cheat));
    $('cheatStatus').textContent=cheat?'Flug und Unsterblichkeit sind aktiv':'Überleben: normal';
    note(cheat?'Kreativmodus aktiviert · Fliegen & Unsterblichkeit':'Kreativmodus deaktiviert');
  }
  function populateCheats(){
    const root=$('cheatItems');root.innerHTML='';
    const add=(id,label,kind)=>{
      const b=document.createElement('button');b.type='button';b.textContent=label;
      b.dataset.id=id;b.dataset.kind=kind;b.className='cheat-item';
      root.appendChild(b);
    };
    blocks.forEach(id=>add(id,'▦ '+(d.BLOCKS[id]?.n||'Block '+id),'block'));
    Object.keys(d.ITEMS).map(Number).filter(id=>id>=100).sort((a,b)=>a-b).forEach(id=>add(id,'◆ '+(d.ITEMS[id]?.n||'Item '+id),'item'));
    applyCheatFilter();
  }
  function applyCheatFilter(){
    const q=$('cheatSearch').value.trim().toLocaleLowerCase('de');
    for(const b of $('cheatItems').children){
      const typeOk=activeFilter==='all'||b.dataset.kind===activeFilter;
      b.hidden=!typeOk||!b.textContent.toLocaleLowerCase('de').includes(q);
    }
    $('cheatCount').textContent=[...$('cheatItems').children].filter(b=>!b.hidden).length+' Treffer';
  }
  function initUI(){
    const access=document.createElement('button');
    access.id='cheatAccessButton';access.type='button';access.textContent='✦ CHEATS';
    access.setAttribute('aria-label','Geheimmenü öffnen');
    document.body.appendChild(access);
    access.addEventListener('click',showCheatPanel);
    const panel=document.createElement('div');panel.id='cheatPanel';panel.className='screen hidden';panel.style.display='none';
    panel.innerHTML='<div class="cheat-box" role="dialog" aria-modal="true" aria-labelledby="cheatTitle"><div class="cheat-head"><div><span class="cheat-kicker">VOXEL CRAFT · SANDBOX</span><h2 id="cheatTitle">GEHEIMMENÜ</h2><p>Blöcke und Items direkt ins Inventar legen.</p></div><button id="cheatClose" class="cheat-close" aria-label="Schließen">✕</button></div><div class="cheat-status"><span id="cheatStatus">Überleben: normal</span><span id="cheatCount">0 Treffer</span></div><div class="cheat-actions"><button id="cheatToggle" aria-pressed="false">Kreativmodus: AUS</button><button id="cheatDimension">Dimension wechseln</button><label class="cheat-amount">Anzahl <select id="cheatAmount"><option>1</option><option>16</option><option selected>64</option></select></label></div><div class="cheat-tools"><input id="cheatSearch" type="search" placeholder="Blöcke oder Items suchen…" autocomplete="off"><div class="cheat-filters"><button type="button" data-filter="all" class="active">Alles</button><button type="button" data-filter="block">Blöcke</button><button type="button" data-filter="item">Items</button></div></div><div id="cheatItems" aria-live="polite"></div><div class="cheat-foot"><span>Tippe auf einen Eintrag, um ihn zu erhalten.</span><button id="cheatDone">Fertig</button></div></div>';
    document.body.appendChild(panel);
    $('cheatToggle').addEventListener('click',setCheatActive);
    $('cheatDimension').addEventListener('click',toggleDimension);
    $('cheatClose').addEventListener('click',hideCheatPanel);
    $('cheatDone').addEventListener('click',hideCheatPanel);
    $('cheatSearch').addEventListener('input',applyCheatFilter);
    panel.addEventListener('click',ev=>{if(ev.target===panel)hideCheatPanel();});
    panel.querySelectorAll('[data-filter]').forEach(btn=>btn.addEventListener('click',()=>{
      activeFilter=btn.dataset.filter;
      panel.querySelectorAll('[data-filter]').forEach(x=>x.classList.toggle('active',x===btn));
      applyCheatFilter();
    }));
    $('cheatItems').addEventListener('click',ev=>{
      const btn=ev.target.closest('button[data-id]');if(!btn)return;
      const id=+btn.dataset.id,amount=+$('cheatAmount').value||64;
      d.addItem(id,amount);
      note('Hinzugefügt: '+(d.BLOCKS[id]?.n||d.ITEMS[id]?.n||'Item')+' × '+amount);
    });
    try{cheatUnlocked=localStorage.getItem(unlockKey)==='1';}catch(_){}
    access.hidden=!cheatUnlocked;
    $('secretO').addEventListener('click',()=>{
      const now=performance.now();logoClicks=logoClicks.filter(t=>now-t<1800);logoClicks.push(now);
      if(logoClicks.length>=10){
        logoClicks=[];cheatUnlocked=true;
        try{localStorage.setItem(unlockKey,'1');}catch(_){}
        access.hidden=false;
        if(!cheat){cheat=true;d.P.invincible=true;d.P.fly=true;}
        $('cheatToggle').textContent='Kreativmodus: AN';
        $('cheatToggle').setAttribute('aria-pressed','true');
        $('cheatStatus').textContent='Flug und Unsterblichkeit sind aktiv';
        showCheatPanel();
        note('Geheimmenü freigeschaltet · jetzt auch im Spiel erreichbar!');
      }
    });
    document.addEventListener('keydown',ev=>{
      if(ev.code==='Escape'&&cheatPanelOpen)hideCheatPanel();
      if(ev.code==='KeyK'&&cheatUnlocked&&d.state==='play')showCheatPanel();
    });
  }
  function syncCheatAccess(){
    const btn=$('cheatAccessButton');if(!btn)return;
    btn.hidden=!cheatUnlocked||d.state!=='play';
  }
  function spawnDimensionMobs(dt){
    if(d.state!=='play')return;
    spawnClock-=dt;
    if(spawnClock>0)return;
    spawnClock=20;
    const ghostType=inAether?'nebelgeist':'waldgeist';
    const types=inAether
      ? ['wolkenrochen','aetherdrache','sternenwächter','sonnenfalke','sonnenfalke','sonnenfalke','nebelgeist']
      : ['wildschwein','wildschwein','wildschwein','wildschwein','wildschwein','wildschwein','wildschwein','wildschwein','wildschwein','wildschwein','wildschwein','wildschwein','wildschwein','wildschwein','wildschwein','wildschwein','wildschwein','wildschwein','wildschwein','waldgeist'];
    const all=d.mobs();
    const nearby=all.filter(m=>!m.remotePeer&&Math.hypot(m.x-d.P.x,m.z-d.P.z)<56);
    const ghosts=nearby.filter(m=>m.type===ghostType);
    for(const extra of ghosts.slice(1)) { const i=all.indexOf(extra); if(i>=0)all.splice(i,1); }
    const current=nearby.filter(m=>types.includes(m.type)).length;
    if(current>=3)return;
    const candidates=ghosts.length?types.filter(type=>type!==ghostType):types;
    const chosen=candidates[Math.floor(Math.random()*candidates.length)];
    // Waldgeister dürfen ausschließlich im normalen Wald-Biom (Biome-ID 1) erscheinen.
    for(let attempt=0;attempt<10;attempt++){
      const a=Math.random()*Math.PI*2,r=8+Math.random()*12,x=d.P.x+Math.cos(a)*r,z=d.P.z+Math.sin(a)*r;
      const y=inAether?73:d.surfaceY(x,z);
      if(y<=2||y>=90)continue;
      if(!inAether&&chosen==='waldgeist'){
        const cx=Math.floor(x)>>4,cz=Math.floor(z)>>4;
        const chunk=Array.from(d.chunks.values()).find(c=>c.cx===cx&&c.cz===cz);
        if(!chunk)continue;
        const biome=chunk.bm[(Math.floor(z)&15)*16+(Math.floor(x)&15)];
        if(biome!==1)continue;
      }
      d.spawnMob(chosen,x,y+0.1,z);
      break;
    }
  }
  function expansionTick(){
    if(d.P.invincible){d.P.hp=20;d.P.hunger=20;d.P.thirst=20;}syncCheatAccess();
  }
  function boot(){
    initUI();
    setInterval(()=>{if(d.state==='play'){spawnDimensionMobs(0.5);expansionTick();}else syncCheatAccess();},500);
    $('bNew').addEventListener('click',()=>{inAether=false;returnPoint=null;d.P.isAether=false;$('cheatPanel').classList.add('hidden');try{localStorage.removeItem(returnStorageKey());}catch(_){}});
    $('bCont').addEventListener('click',()=>{
      cheatPanelOpen=false;$('cheatPanel').classList.add('hidden');$('cheatPanel').style.display='none';undefined
      let checks=80;const waitForLoadedWorld=()=>{if(d.state==='play'){restoreOverworld();return;}if(checks-->0)setTimeout(waitForLoadedWorld,50);};setTimeout(waitForLoadedWorld,50);
    });
    // Reloads and death/respawn always return the player to the Overworld spawn.
    const restoreOverworld = (useSpawn=false) => {
      if(!inAether && !d.P.isAether && Math.hypot(d.P.x-aetherSpawn.x,d.P.z-aetherSpawn.z)>64)return;
      let saved=null;try{saved=JSON.parse(localStorage.getItem(returnStorageKey())||'null');}catch(_){}
      const spawn=saved||returnPoint;
      const fallback=d.P.spawn&&Math.hypot(d.P.spawn.x-aetherSpawn.x,d.P.spawn.z-aetherSpawn.z)>64?d.P.spawn:(d.G.worldSpawn||{x:0.5,z:0.5});
      const p=useSpawn?{x:fallback.x,y:d.surfaceY(fallback.x,fallback.z)+0.05,z:fallback.z,spawn:fallback}:(spawn||{x:fallback.x,y:d.surfaceY(fallback.x,fallback.z)+0.05,z:fallback.z,spawn:fallback});
      inAether=false;returnPoint=null;d.P.isAether=false;d.P.spawn=p.spawn||fallback;
      d.P.x=p.x;d.P.z=p.z;d.P.y=p.y||d.surfaceY(p.x,p.z)+0.05;
      d.P.vx=d.P.vy=d.P.vz=0;d.P.px=d.P.x;d.P.py=d.P.y;d.P.pz=d.P.z;
      d.ensureAround(d.P.x,d.P.z);
      try{localStorage.removeItem(returnStorageKey());}catch(_){}
    };
    document.addEventListener('click',ev=>{
      if(ev.target&&(['bResp','bTp'].includes(ev.target.id))&&inAether){
        if(ev.target.id==='bTp')d.P.deathPos=null;
        setTimeout(()=>restoreOverworld(true),0);
      }
    },true);
    try{
      const saved=JSON.parse(localStorage.getItem(returnStorageKey())||'null');
      if(d.P.isAether || Math.hypot(d.P.x-aetherSpawn.x,d.P.z-aetherSpawn.z)<64){
        if(saved) returnPoint=saved;
        setTimeout(restoreOverworld,0);
      }
    }catch(_){}
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
  window.VoxelCraftExpansion={toggleDimension,openCheat:showCheatPanel,closeCheat:hideCheatPanel,ensureAether,version:2,get dimension(){return inAether?'aether':'overworld';},get cheat(){return cheat;}};
})();
