(() => {
const canvas=document.getElementById('game'),ctx=canvas.getContext('2d');
const $=id=>document.getElementById(id);
let W=0,H=0,dpr=1,soundOn=true,toastTimer=0,frame=0;
const tileW=180,tileH=96,cols=28,rows=28;

// --- STATE ---
let gameState = 'HUB'; // 'HUB' or 'DUNGEON'
let inventory = {wood:0, stone:0, crystal:0, health:100, fruit:0};
let hasStaff = false;
let hasWalls = 0;
let placedWalls = []; 
let structures = []; // { type: 'cottage' | 'chest', x, y }
let enemies = [];
let projectiles = [];
let activeDungeonHero = null;

const characters = [
  {id:'zen',  name:'ZEN',  element:'ice',  price:0,  color:'#2688e8'},
  {id:'luna', name:'LUNA', element:'fire', price:35, color:'#ff69b4'}
];
const charImages = {};
characters.forEach(c => {
  const img = new Image();
  img.src = `images/${c.id}.png`; 
  img.onload = () => { charImages[c.id] = img; };
});

let ownedCharacters=['zen'];
let activeCharacter='zen';
let player={x:14,y:15,px:14,py:15,targetX:14,targetY:15,walkProgress:1,dir:'down',step:0,moving:false};

// --- MAP ---
let world=[];
function initMap(){
  for(let y=0;y<rows;y++){
    world[y]=[];
    for(let x=0;x<cols;x++){
      let r=Math.sin(x*127.1+y*311.7)*43758.5453; r=r-Math.floor(r);
      let kind='empty';
      if(r<0.10) kind='logs';
      else if(r<0.18) kind='rock';
      else if(r<0.24) kind='fruit';
      else if(r<0.26) kind='crystal';
      
      world[y][x]={kind,covered:kind!=='empty',popping:false,popAt:0,popDone:false};
    }
  }
  for(let yy=0;yy<rows;yy++) for(let xx=0;xx<cols;xx++) world[yy][xx].terrain = (Math.abs((xx+yy*0.58)%9-4.5)<1.15 || Math.abs((xx-yy*0.42+80)%11-5.5)<1.0) ? 'dirt' : 'grass';
  world[14][14]={kind:'empty',covered:false,terrain:'grass'};
  world[14][15]={kind:'empty',covered:false,terrain:'grass'};
}
initMap();

function resize(){
  dpr=Math.min(devicePixelRatio||1,2); 
  W=window.innerWidth; H=window.innerHeight;
  canvas.width=W*dpr; canvas.height=H*dpr; ctx.setTransform(dpr,0,0,dpr,0,0);
}
addEventListener('resize',resize); resize();

function iso(x,y){return {x:(x-y)*tileW/2,y:(x+y)*tileH/2}}
function screen(x,y){let p=iso(x-player.x,y-player.y);return {x:W/2+p.x,y:H*.53+p.y}}
function polygon(points,fill,stroke,lw=1){ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.lineWidth=lw;ctx.strokeStyle=stroke;ctx.stroke()}}

// --- DRAW MAP ---
function tile(x,y){
 let p=screen(x,y),z=world[y][x],halfW=tileW/2,halfH=tileH/2;
 const gap=6; // SPACE BETWEEN BLOCKS
 const diamond=[{x:p.x,y:p.y-halfH+gap},{x:p.x+halfW-gap,y:p.y},{x:p.x,y:p.y+halfH-gap},{x:p.x-halfW+gap,y:p.y}];
 const dirt=z.terrain==='dirt';

 if(dirt){
   let dy = 12; const sunkenDiamond=[{x:p.x,y:p.y-halfH+gap+dy},{x:p.x+halfW-gap,y:p.y+dy},{x:p.x,y:p.y+halfH-gap+dy},{x:p.x-halfW+gap,y:p.y+dy}];
   polygon([{x:p.x-halfW+gap,y:p.y+dy},{x:p.x,y:p.y+halfH-gap+dy},{x:p.x,y:p.y+halfH-gap},{x:p.x-halfW+gap,y:p.y}], '#a88652', '#8c6c3d');
   polygon([{x:p.x,y:p.y+halfH-gap+dy},{x:p.x+halfW-gap,y:p.y+dy},{x:p.x+halfW-gap,y:p.y},{x:p.x,y:p.y+halfH-gap}], '#8c6c3d', '#73552e');
   polygon(sunkenDiamond, '#d1b078', '#b89556', 1);
 } else {
   const depth = 22; 
   polygon([{x:p.x-halfW,y:p.y},{x:p.x,y:p.y+halfH},{x:p.x,y:p.y+halfH+depth},{x:p.x-halfW,y:p.y+depth}], '#6b9e46', '#588537');
   polygon([{x:p.x,y:p.y+halfH},{x:p.x+halfW,y:p.y},{x:p.x+halfW,y:p.y+depth},{x:p.x,y:p.y+halfH+depth}], '#538236', '#416b28');
   polygon(diamond, '#8cd166', null, 0);
   ctx.strokeStyle='#9ee076';ctx.lineWidth=4;ctx.beginPath();
   ctx.moveTo(p.x-halfW+6,p.y+2);ctx.lineTo(p.x-25,p.y+halfH-4);
   ctx.lineTo(p.x,p.y+halfH-2);ctx.lineTo(p.x+25,p.y+halfH-4);ctx.lineTo(p.x+halfW-6,p.y+2);ctx.stroke();
 }

 if(z.covered){
   if(z.kind!=='empty') drawObject(p,z.kind,x,y);
   drawBubble(p,z);
   if(z.popping) drawPopBurst(p,z);
   return;
 }
 drawObject(p,z.kind,x,y);
}

// --- DRAW BUBBLE (ROUND DOME) ---
function drawBubble(p, z){
  const radius = tileW/2 - 20; 
  let progress = z.popping ? Math.min(1,(performance.now()-z.popAt)/520) : 0;
  let scale = z.popping ? Math.max(0.01, (1 - progress)) : 1;

  ctx.save(); 
  ctx.translate(p.x, p.y - radius*0.5); // Shift up to sit as a dome
  ctx.scale(scale, scale);

  // Dome shape
  ctx.beginPath(); 
  ctx.arc(0, 0, radius, Math.PI, 0); 
  ctx.lineTo(radius, radius*0.3);
  ctx.ellipse(0, radius*0.3, radius, radius*0.3, 0, 0, Math.PI, false);
  ctx.lineTo(-radius, 0);
  ctx.closePath();

  const glassGrad = ctx.createLinearGradient(-radius, -radius, radius, 0);
  glassGrad.addColorStop(0, 'rgba(255, 255, 255, 0.7)'); 
  glassGrad.addColorStop(0.5, 'rgba(200, 255, 255, 0.2)'); 
  glassGrad.addColorStop(1, 'rgba(150, 220, 255, 0.4)');
  ctx.fillStyle = glassGrad; 
  ctx.fill(); 
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)'; 
  ctx.lineWidth = 4; 
  ctx.stroke();

  if (!z.popping) {
    ctx.beginPath(); 
    ctx.ellipse(-radius*0.4, -radius*0.5, radius*0.25, radius*0.15, -0.4, 0, Math.PI*2); 
    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)'; 
    ctx.fill();
    const t = performance.now() * 0.001;
    for (let i = 0; i < 5; i++){
      const seed = i * 12.9898 + 78.233; 
      const n1 = Math.sin(seed) * 43758.5453; const rx1 = n1 - Math.floor(n1); 
      const n2 = Math.sin(seed + 3.1) * 43758.5453; const ry1 = n2 - Math.floor(n2);
      const gx = (rx1 - 0.5) * radius * 1.2; 
      const gy = -ry1 * radius * 0.8; 
      const tw = 0.5 + 0.5 * Math.sin(t * 3 + i * 1.7); 
      const hue = (t * 60 + i * 40) % 360;
      ctx.save(); 
      ctx.globalAlpha = 0.4 + tw * 0.6; 
      ctx.fillStyle = `hsl(${hue}, 100%, 80%)`; 
      ctx.beginPath(); 
      ctx.arc(gx, gy, 2 + tw * 2, 0, Math.PI*2); 
      ctx.fill(); 
      ctx.restore();
    }
  }
  ctx.restore();
}

function drawPopBurst(p, z){
  const t = Math.min(1, (performance.now() - z.popAt) / 520); if (t >= 1) return;
  if (t < 0.2) { ctx.save(); ctx.globalAlpha = 1 - (t / 0.2); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(p.x, p.y - 40, 40 + t * 100, 0, Math.PI*2); ctx.fill(); ctx.restore(); }
  const ringR = 8 + t * 70;
  ctx.save(); ctx.globalAlpha = (1 - t) * 0.8; ctx.strokeStyle = `hsl(${(t*400)%360}, 100%, 80%)`; ctx.lineWidth = 5 * (1 - t);
  ctx.beginPath(); ctx.ellipse(p.x, p.y - 40, ringR, ringR * 0.5, 0, 0, Math.PI*2); ctx.stroke(); ctx.restore();
  const N = 20; for (let i = 0; i < N; i++){
    const a = (i / N) * Math.PI * 2; const speed = 40 + Math.random() * 80; const vx = Math.cos(a) * speed; const vy = Math.sin(a) * speed * 0.6 - 40; const px = p.x + vx * t; const py = p.y - 40 + vy * t + 100 * t * t; const r = (1 - t) * 4 + 1; const hue = (i * 15 + t * 300) % 360;
    ctx.save(); ctx.globalAlpha = 1 - t; ctx.fillStyle = `hsl(${hue}, 100%, 75%)`; ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI*2); ctx.fill();
    ctx.restore();
  }
}

// --- DRAW RESOURCES (INGOT, LOGS, FRUIT) ---
function drawObject(p,kind,x,y){
  let bob=Math.sin(frame*.045+x+y)*3;
  ctx.save(); ctx.translate(p.x, p.y - 25 + bob); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.shadowColor = 'rgba(0,0,0,0.3)'; ctx.shadowBlur = 4; ctx.shadowOffsetY = 4;
  
  if(kind==='logs'){ ctx.font = '55px Arial'; ctx.fillText('🪵', 0, -5); }
  if(kind==='rock'){ 
    // Draw a Stone Ingot
    ctx.fillStyle='#bdc3c7'; ctx.strokeStyle='#7f8c8d'; ctx.lineWidth=3;
    ctx.beginPath(); ctx.rect(-25, -15, 50, 20); ctx.fill(); ctx.stroke();
    ctx.fillStyle='#95a5a6'; ctx.fillRect(-25, 5, 50, 10); ctx.strokeRect(-25, 5, 50, 10);
  }
  if(kind==='fruit'){ ctx.font = '45px Arial'; ctx.fillText('🍎', 0, 0); }
  if(kind==='crystal'){ ctx.font = '55px Arial'; ctx.fillText('💎', 0, -5); }
  ctx.restore();
}

// --- DRAW STRUCTURES ---
function drawStructures(){
  structures.forEach(s => {
    let p = screen(s.x, s.y);
    if (s.type === 'cottage') {
      ctx.save();ctx.translate(p.x,p.y-34);
      polygon([{x:-60,y:0},{x:0,y:34},{x:60,y:0},{x:0,y:-34}],'#9b744d','#62452f',3);
      polygon([{x:-48,y:-4},{x:0,y:22},{x:0,y:-35},{x:-48,y:-61}],'#c58a55','#704a31',3);
      polygon([{x:0,y:22},{x:48,y:-4},{x:48,y:-61},{x:0,y:-35}],'#a96d45','#704a31',3);
      polygon([{x:-57,y:-60},{x:0,y:-98},{x:57,y:-60},{x:0,y:-25}],'#e54d4d','#b32d2d',3);
      polygon([{x:-15,y:11},{x:0,y:19},{x:0,y:-26},{x:-15,y:-34}],'#654632','#3e2b25',2);
      polygon([{x:15,y:-20},{x:34,y:-30},{x:34,y:-48},{x:15,y:-38}],'#ffd166','#e6b84d',2);
      ctx.restore();
    } else if (s.type === 'chest') {
      ctx.save();ctx.translate(p.x,p.y-15);
      ctx.fillStyle='#8b623e'; ctx.strokeStyle='#5a3d25'; ctx.lineWidth=3;
      ctx.beginPath(); ctx.rect(-20, -20, 40, 30); ctx.fill(); ctx.stroke();
      ctx.fillStyle='#d4a373'; ctx.beginPath(); ctx.arc(0, -5, 5, 0, Math.PI); ctx.fill();
      ctx.restore();
    }
  });
}

function drawWalls(){
  placedWalls.forEach(w => {
    let p = screen(w.x, w.y); let height = 35;
    ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.beginPath(); ctx.ellipse(p.x, p.y, 30, 15, 0, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle = '#95a5a6'; ctx.strokeStyle = '#7f8c8d'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.rect(p.x - 25, p.y - height, 50, height); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#bdc3c7'; ctx.fillRect(p.x - 20, p.y - height + 5, 15, 10); ctx.fillRect(p.x + 5, p.y - height + 5, 15, 10); ctx.fillRect(p.x - 10, p.y - height + 20, 25, 10);
  });
}

// --- CHARACTER ---
function drawCharacter(){
  const style = characters.find(c => c.id === activeCharacter) || characters[0];
  if (player.walkProgress < 1) { player.walkProgress += 0.08; if (player.walkProgress >= 1) { player.walkProgress = 1; player.x = player.targetX; player.y = player.targetY; player.moving = false; } }
  const curX = player.px + (player.targetX - player.px) * player.walkProgress; const curY = player.py + (player.targetY - player.py) * player.walkProgress;
  let p = screen(curX, curY); let bob = 0, scaleY = 1, scaleX = 1, tilt = 0;
  if (player.moving) { const bounce = Math.abs(Math.sin(player.walkProgress * Math.PI * 2)); bob = -bounce * 12; scaleY = 1 + (bounce * 0.05); scaleX = 1 - (bounce * 0.05); tilt = Math.sin(player.walkProgress * Math.PI * 2) * 0.08; } 
  else { bob = Math.sin(frame * 0.05) * 2; scaleY = 1 + Math.sin(frame * 0.05) * 0.01; }
  let feetScreenPos = screen(curX, curY);
  ctx.save(); ctx.translate(feetScreenPos.x, feetScreenPos.y - 20); let shadowScale = 1 - (bob * -0.02); ctx.scale(shadowScale, shadowScale);
  ctx.fillStyle = 'rgba(30, 50, 30, 0.3)'; ctx.beginPath(); ctx.ellipse(tilt * 30, 22, 28, 10, 0, 0, Math.PI*2); ctx.fill(); ctx.restore();

  ctx.save(); ctx.translate(p.x, p.y - 20); ctx.translate(0, bob); ctx.rotate(tilt); ctx.scale(scaleX, scaleY);
  const img = charImages[style.id];
  if (img) { const dw = 220, dh = 260; ctx.drawImage(img, -dw/2, 22-dh, dw, dh); } 
  else { ctx.fillStyle = style.color; ctx.beginPath(); ctx.arc(0, 0, 30, 0, Math.PI*2); ctx.fill(); }
  if (hasStaff) { ctx.font = '40px Arial'; ctx.textAlign = 'right'; ctx.fillText('🪄', 45, 10); }
  ctx.restore();
}

// --- DUNGEON LOGIC ---
function enterDungeon(){
  if(!hasStaff) { toast('Craft a Magic Staff first!'); return; }
  
  // Pick hero (For now, just use active character)
  activeDungeonHero = activeCharacter;
  gameState = 'DUNGEON';
  inventory.health = 100; // Heal on entry
  
  player.x = 14; player.y = 14; player.px = 14; player.py = 14; player.targetX = 14; player.targetY = 14;
  
  enemies = [];
  // Spawn 5 slimes around the center
  for(let i=0; i<5; i++){
    let ex = 14 + (Math.random() > 0.5 ? 3 : -3);
    let ey = 14 + (Math.random() > 0.5 ? 3 : -3);
    let element = Math.random() > 0.5 ? 'fire' : 'ice';
    enemies.push({x:ex, y:ey, hp:2, element:element, targetX:player.x, targetY:player.y});
  }
  
  $('btn-dungeon').textContent = '🏃 Run Away';
  toast('Cleanse the dungeon!');
  updateUI();
}

function exitDungeon(success){
  gameState = 'HUB';
  enemies = [];
  projectiles = [];
  $('btn-dungeon').textContent = '⚔️ Dungeon';
  
  if (success) {
    toast('Dungeon Cleared! You keep the loot.');
  } else {
    // Respawn at cottage
    let home = structures.find(s => s.type === 'cottage');
    if (home) {
      player.x = home.x; player.y = home.y; player.px = home.x; player.py = home.y; player.targetX = home.x; player.targetY = home.y;
    } else {
      player.x = 14; player.y = 15; player.px = 14; player.py = 15; player.targetX = 14; player.targetY = 15;
    }
    toast('You died! Respawned at home.');
  }
  updateUI();
}

function updateDungeon(){
  // Auto-attack nearest enemy
  let nearest = null; let minDist = 4; // Range
  enemies.forEach(e => {
    let d = Math.abs(e.x - player.x) + Math.abs(e.y - player.y);
    if (d < minDist) { minDist = d; nearest = e; }
  });

  if (nearest && frame % 30 === 0) {
    let heroElement = characters.find(c => c.id === activeDungeonHero).element;
    projectiles.push({x: player.x, y: player.y, target: nearest, element: heroElement});
  }

  // Update projectiles
  projectiles = projectiles.filter(p => {
    if (!enemies.includes(p.target)) return false;
    p.x += Math.sign(p.target.x - p.x);
    p.y += Math.sign(p.target.y - p.y);
    if (p.x === p.target.x && p.y === p.target.y) {
      let dmg = 1;
      if (p.element === 'ice' && p.target.element === 'fire') dmg = 2;
      if (p.element === 'fire' && p.target.element === 'ice') dmg = 2;
      p.target.hp -= dmg;
      return false;
    }
    return true;
  });

  // Update enemies
  enemies.forEach((e, i) => {
    if (e.hp <= 0) { enemies.splice(i, 1); inventory.crystal += 5; toast('+5 💎'); return; }
    if (e.x !== player.x) e.x += Math.sign(player.x - e.x);
    else if (e.y !== player.y) e.y += Math.sign(player.y - e.y);

    if (e.x === player.x && e.y === player.y) {
      inventory.health -= 10;
      enemies.splice(i, 1);
      toast('Hit!');
      updateUI();
      if (inventory.health <= 0) exitDungeon(false);
    }
  });

  if (enemies.length === 0) exitDungeon(true);
}

function drawDungeon(){
  // Draw dark floor
  ctx.fillStyle = '#2c3e50'; ctx.fillRect(0,0,W,H);
  
  // Draw portal
  if (enemies.length === 0) {
    let p = screen(14, 14);
    ctx.fillStyle = '#9b59b6'; ctx.beginPath(); ctx.arc(p.x, p.y - 40, 40, 0, Math.PI*2); ctx.fill();
  }
}

// --- MAIN LOOP ---
function draw(){
  ctx.clearRect(0,0,W,H);
  
  if (gameState === 'HUB') {
    let sky=ctx.createLinearGradient(0,0,0,H); sky.addColorStop(0,'#c5edff'); sky.addColorStop(.42,'#d9edc0'); sky.addColorStop(1,'#b8d985'); ctx.fillStyle=sky; ctx.fillRect(0,0,W,H);
    
    const visibleRange = 10; 
    for(let sum=0;sum<visibleRange*2;sum++){
      for(let dx=-visibleRange;dx<=visibleRange;dx++){
        let dy=sum-visibleRange-dx; let x=Math.round(player.x)+dx, y=Math.round(player.y)+dy;
        if(x>=0 && y>=0 && x<cols && y<rows){
          let p=screen(x,y); if(p.x > -tileW && p.x < W+tileW && p.y > -tileH*3 && p.y < H+tileH*2) tile(x,y);
        }
      }
    }
    drawStructures();
    drawWalls();
    drawCharacter();
  } else {
    drawDungeon();
    drawCharacter();
    
    // Draw enemies
    enemies.forEach(e => {
      let p = screen(e.x, e.y);
      ctx.fillStyle = e.element === 'fire' ? '#e74c3c' : '#3498db';
      ctx.beginPath(); ctx.ellipse(p.x, p.y - 15, 20, 15, 0, Math.PI, Math.PI * 2); ctx.lineTo(p.x + 20, p.y - 15); ctx.ellipse(p.x, p.y - 15, 20, 15, 0, 0, Math.PI); ctx.fill();
    });

    // Draw projectiles
    projectiles.forEach(p => {
      let pos = screen(p.x, p.y);
      ctx.fillStyle = p.element === 'ice' ? '#a8e6cf' : '#ff7675';
      ctx.beginPath(); ctx.arc(pos.x, pos.y - 20, 8, 0, Math.PI*2); ctx.fill();
    });

    updateDungeon();
  }
  
  frame++;
  requestAnimationFrame(draw);
}

// --- INTERACTION ---
function toast(msg){ $('toast').textContent=msg;$('toast').classList.add('show'); clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),1800); }

function updateUI(){
  $('health').textContent=inventory.health; $('wood').textContent=inventory.wood; $('stone').textContent=inventory.stone; $('crystal').textContent=inventory.crystal; $('fruit').textContent=inventory.fruit;
  $('craft-staff').disabled = !(inventory.wood>=10 && !hasStaff);
  $('craft-cottage').disabled = !(inventory.wood>=20 && inventory.stone>=8);
  $('craft-chest').disabled = !(inventory.wood>=15 && inventory.stone>=5);
  $('craft-wall').disabled = !(inventory.stone>=5);
}

function popAt(x,y){
  let z=world[y]?.[x];if(!z||!z.covered||z.popping)return;
  let dist=Math.abs(x-player.x)+Math.abs(y-player.y);if(dist>2){toast('Explore a little closer first!');return}
  z.popping=true;z.popAt=performance.now(); 
  
  if(soundOn){ try{ let ctxS = new (window.AudioContext||window.webkitAudioContext)(); let o=ctxS.createOscillator(),g=ctxS.createGain(); o.type='sine'; o.frequency.setValueAtTime(880, ctxS.currentTime); o.frequency.exponentialRampToValueAtTime(200, ctxS.currentTime+0.2); g.gain.setValueAtTime(0.15, ctxS.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ctxS.currentTime+0.25); o.connect(g); g.connect(ctxS.destination); o.start(); o.stop(ctxS.currentTime+0.26); }catch(e){} }

  setTimeout(()=>{
    if(!z.popping)return;
    const foundKind=z.kind; z.covered=false;z.popping=false;z.popDone=true;
    const rewards={logs:['wood',2,'Wood'],rock:['stone',1,'Stone'],fruit:['fruit',1,'Fruit'],crystal:['crystal',1,'Crystal']};
    if(rewards[foundKind]){ let [k,n,label]=rewards[foundKind]; inventory[k]+=n; toast('✦ Collected '+label+' ×'+n); } else { toast('A quiet patch of grass 🌱'); }
    z.kind='empty'; updateUI();
  },520);
}

function move(dx,dy){
  if(player.walkProgress < 1) return;
  let nx=player.x+dx,ny=player.y+dy; if(nx<0||ny<0||nx>=cols||ny>=rows)return;
  player.dir=dx<0?'left':dx>0?'right':dy<0?'up':'down';
  if (placedWalls.some(w => w.x === nx && w.y === ny)) { toast('🧱 A wall blocks your path!'); return; }
  if (structures.some(s => s.x === nx && s.y === ny)) { toast('🚧 Something is in the way!'); return; }
  if(world[ny][nx].covered){popAt(nx,ny);return}
  player.px = player.x; player.py = player.y; player.targetX = nx; player.targetY = ny; player.walkProgress = 0; player.moving = true;
}

// --- BUTTONS & CRAFTING ---
$('btn-shop').onclick=()=>{ 
  $('shop-diamonds').textContent=inventory.crystal; 
  $('panel-shop').classList.add('open'); 
  let html = ''; characters.forEach(c=>{
    const owned=ownedCharacters.includes(c.id); 
    html += `<div class="character-card" style="${owned?'opacity:0.5':''}">
      <div class="character-avatar" style="background-image: url('images/${c.id}.png');"></div>
      <b>${c.name}</b><small>${owned ? 'Owned' : '💎 '+c.price}</small>
      ${!owned ? `<button onclick="buyChar('${c.id}', ${c.price})">Unlock</button>` : ''}
    </div>`;
  });
  $('shop-list').innerHTML = html;
};
$('btn-craft').onclick=()=>{ updateUI(); $('panel-craft').classList.add('open'); };
$('btn-dungeon').onclick=()=>{ 
  if (gameState === 'HUB') enterDungeon();
  else exitDungeon(false);
};

$('craft-staff').onclick=()=>{ if(inventory.wood>=10 && !hasStaff){ inventory.wood-=10; hasStaff=true; toast('🪄 Staff crafted!'); updateUI(); $('panel-craft').classList.remove('open'); } };
$('craft-cottage').onclick=()=>{ if(inventory.wood>=20 && inventory.stone>=8){ inventory.wood-=20; inventory.stone-=8; structures.push({type:'cottage', x:player.x, y:player.y}); toast('🏡 Cottage placed!'); updateUI(); $('panel-craft').classList.remove('open'); } };
$('craft-chest').onclick=()=>{ if(inventory.wood>=15 && inventory.stone>=5){ inventory.wood-=15; inventory.stone-=5; structures.push({type:'chest', x:player.x, y:player.y}); toast('🧰 Chest placed!'); updateUI(); $('panel-craft').classList.remove('open'); } };
$('craft-wall').onclick=()=>{ if(inventory.stone>=5){ inventory.stone-=5; hasWalls++; placedWalls.push({x:player.x, y:player.y}); toast('🧱 Wall placed!'); updateUI(); $('panel-craft').classList.remove('open'); } };

// Global function for shop button
window.buyChar = (id, price) => {
  if(inventory.crystal >= price) {
    inventory.crystal -= price;
    ownedCharacters.push(id);
    activeCharacter = id;
    toast('Character unlocked!');
    updateUI();
    $('btn-shop').click();
  } else {
    toast('Not enough diamonds!');
  }
};

document.querySelectorAll('[data-dir]').forEach(b=>{let act=()=>{let d=b.dataset.dir;move(d==='left'?-1:d==='right'?1:0,d==='up'?-1:d==='down'?1:0)};b.addEventListener('pointerdown',e=>{e.preventDefault();act()})});
addEventListener('keydown',e=>{let k=e.key.toLowerCase();if(['arrowup','w'].includes(k))move(0,-1);if(['arrowdown','s'].includes(k))move(0,1);if(['arrowleft','a'].includes(k))move(-1,0);if(['arrowright','d'].includes(k))move(1,0)});
canvas.addEventListener('pointerdown',e=>{if(gameState!=='HUB')return;let rect=canvas.getBoundingClientRect(),mx=e.clientX-rect.left,my=e.clientY-rect.top;let best=null,bd=Infinity;for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){let p=screen(x,y),d=Math.hypot((mx-p.x)/1.2,my-(p.y-12));if(d<bd){bd=d;best={x,y}}}if(best&&bd<85){let dx=best.x-player.x,dy=best.y-player.y;if(world[best.y][best.x].covered)popAt(best.x,best.y);else if(Math.abs(dx)+Math.abs(dy)===1)move(dx,dy)}});

updateUI();
draw();
})();
