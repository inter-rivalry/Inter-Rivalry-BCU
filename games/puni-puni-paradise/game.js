(() => {
const canvas=document.getElementById('game'),ctx=canvas.getContext('2d');
const $=id=>document.getElementById(id);
let W=0,H=0,dpr=1,soundOn=true,toastTimer=0,frame=0;
const tileW=180,tileH=96,cols=28,rows=28;

// --- IMAGE LOADING ---
const imgWood = new Image(); imgWood.src = 'images/wood.png';
const imgStone = new Image(); imgStone.src = 'images/stone.png';
const imgDiamond = new Image(); imgDiamond.src = 'images/diamond.png';
const imgCottage = new Image(); imgCottage.src = 'images/cottage.png';
const imgChest = new Image(); imgChest.src = 'images/chest.png';
const imgTree = new Image(); imgTree.src = 'images/tree.png';
const imgStaff = new Image(); imgStaff.src = 'images/staff.png';
const imgSword = new Image(); imgSword.src = 'images/sword.png';
const imgFruit = new Image(); imgFruit.src = 'images/fruit.png';
const imgPortal = new Image(); imgPortal.src = 'images/dungeon_portal.png';

const characters = [
  {id:'zen',  name:'ZEN',  element:'ice',  price:0,  color:'#2688e8'},
  {id:'luna', name:'LUNA', element:'fire', price:35, color:'#ff69b4'}
];
const charImages = {};
characters.forEach(c => { const img = new Image(); img.src = `images/${c.id}.png`; img.onload = () => { charImages[c.id] = img; }; });

// --- STATE ---
let gameState = 'HUB'; 
let timeOfDay = 0; 
let isSleeping = false;
let dungeonSpawnTimer = 0;
let screenShake = 0;
let demolishMode = false; // NEW

let data = {
  inventory: {wood:0, stone:0, crystal:0, health:100, fruit:0},
  hasStaff: false, hasSword: false, hasShield: false,
  placedWalls: [], structures: [], ownedCharacters: ['zen'], activeCharacter: 'zen'
};

function loadData() {
  const saved = localStorage.getItem('puniPuniSave');
  if (saved) {
    try {
      let parsed = JSON.parse(saved);
      data = { ...data, ...parsed };
      data.inventory = { ...{wood:0, stone:0, crystal:0, health:100, fruit:0}, ...data.inventory };
      data.structures = data.structures || [];
      data.placedWalls = data.placedWalls || [];
      data.ownedCharacters = data.ownedCharacters || ['zen'];
    } catch(e) { console.log("Save corrupted."); }
  }
}
function saveData() { localStorage.setItem('puniPuniSave', JSON.stringify(data)); }
loadData();

let player={x:14,y:15,px:14,py:15,targetX:14,targetY:15,walkProgress:1,dir:'down',step:0,moving:false};

// --- MAP INIT ---
let world=[];
function initMap(){
  for(let y=0;y<rows;y++){
    world[y]=[];
    for(let x=0;x<cols;x++){
      let r=Math.sin(x*127.1+y*311.7)*43758.5453; r=r-Math.floor(r);
      let kind='empty';
      if(r<0.08) kind='tree'; else if(r<0.15) kind='logs'; else if(r<0.20) kind='rock';
      else if(r<0.24) kind='fruit'; else if(r<0.26) kind='crystal'; else if(r<0.35) kind='flower';
      else if(r<0.45) kind='empty';
      world[y][x]={kind,covered:(kind!=='flower' && kind!=='empty'),popping:false,popAt:0,popDone:false};
    }
  }
  for(let yy=0;yy<rows;yy++) for(let xx=0;xx<cols;xx++) world[yy][xx].terrain = (Math.abs((xx+yy*0.58)%9-4.5)<1.15 || Math.abs((xx-yy*0.42+80)%11-5.5)<1.0) ? 'dirt' : 'grass';
  world[14][14]={kind:'empty',covered:false,terrain:'grass'};
  world[14][15]={kind:'empty',covered:false,terrain:'grass'};
}
initMap();

function resize(){ dpr=Math.min(devicePixelRatio||1,2); W=window.innerWidth; H=window.innerHeight; canvas.width=W*dpr; canvas.height=H*dpr; ctx.setTransform(dpr,0,0,dpr,0,0); }
addEventListener('resize',resize); resize();

function iso(x,y){return {x:(x-y)*tileW/2,y:(x+y)*tileH/2}}
function screen(x,y){let p=iso(x-player.x,y-player.y);return {x:W/2+p.x,y:H*.53+p.y}}
function polygon(points,fill,stroke,lw=1){ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.lineWidth=lw;ctx.strokeStyle=stroke;ctx.stroke()}}

function drawMapTile(x,y){
 let p=screen(x,y),z=world[y][x],halfW=tileW/2,halfH=tileH/2;
 const gap=1; 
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
   if(z.kind !== 'empty') drawObject(p, z.kind, x, y);
   drawBubble(p,z);
   if(z.popping) drawPopBurst(p,z);
   return;
 }
 drawObject(p,z.kind,x,y);
}

function drawBubble(p, z){
  const radius = tileW/2 - 35; 
  let progress = z.popping ? Math.min(1,(performance.now()-z.popAt)/500) : 0;
  let scaleX = 1, scaleY = 1;
  if (z.popping) {
    if (progress < 0.2) { scaleX = 1 + progress * 1.5; scaleY = 1 - progress * 0.5; } 
    else { scaleX = Math.max(0, 1.3 * (1 - (progress - 0.2) / 0.8)); scaleY = Math.max(0, 0.9 * (1 - (progress - 0.2) / 0.8)); }
  }
  ctx.save(); ctx.translate(p.x, p.y - radius*0.5); ctx.scale(scaleX, scaleY);
  ctx.beginPath(); ctx.arc(0, 0, radius, Math.PI, 0); ctx.lineTo(radius, radius*0.4); ctx.ellipse(0, radius*0.4, radius, radius*0.4, 0, 0, Math.PI, false); ctx.lineTo(-radius, 0); ctx.closePath();
  const glassGrad = ctx.createLinearGradient(-radius, -radius, radius, 0);
  glassGrad.addColorStop(0, 'rgba(255, 255, 255, 0.4)'); glassGrad.addColorStop(0.5, 'rgba(200, 255, 255, 0.1)'); glassGrad.addColorStop(1, 'rgba(150, 220, 255, 0.2)');
  ctx.fillStyle = glassGrad; ctx.fill(); ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)'; ctx.lineWidth = 3; ctx.stroke();
  if (!z.popping) {
    ctx.beginPath(); ctx.ellipse(-radius*0.4, -radius*0.5, radius*0.25, radius*0.15, -0.4, 0, Math.PI*2); ctx.fillStyle = 'rgba(255, 255, 255, 0.9)'; ctx.fill();
    const t = performance.now() * 0.001;
    for (let i = 0; i < 6; i++){
      const seed = i * 12.9898 + 78.233; const n1 = Math.sin(seed) * 43758.5453; const rx1 = n1 - Math.floor(n1); const n2 = Math.sin(seed + 3.1) * 43758.5453; const ry1 = n2 - Math.floor(n2);
      const gx = (rx1 - 0.5) * radius * 1.5; const gy = -ry1 * radius * 0.8; const tw = 0.5 + 0.5 * Math.sin(t * 4 + i * 1.7); const hue = (t * 100 + i * 60) % 360;
      ctx.save(); ctx.globalAlpha = 0.4 + tw * 0.6; ctx.fillStyle = `hsl(${hue}, 100%, 80%)`; ctx.beginPath(); ctx.arc(gx, gy, 1.5 + tw * 2, 0, Math.PI*2); ctx.fill(); ctx.restore();
    }
  }
  ctx.restore();
}

function drawPopBurst(p, z){
  const t = Math.min(1, (performance.now() - z.popAt) / 500); if (t >= 1) return;
  const N = 30; 
  for (let i = 0; i < N; i++){
    const a = (i / N) * Math.PI * 2; const speed = 60 + Math.random() * 100; const vx = Math.cos(a) * speed; const vy = Math.sin(a) * speed * 0.6 - 50; const px = p.x + vx * t; const py = p.y - 40 + vy * t + 120 * t * t; const r = (1 - t) * 5 + 1; const hue = (i * 15 + t * 300) % 360;
    ctx.save(); ctx.globalAlpha = 1 - t; ctx.fillStyle = `hsl(${hue}, 100%, 75%)`; ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI*2); ctx.fill(); ctx.restore();
  }
}

function drawObject(p,kind,x,y){
  let bob=Math.sin(frame*.045+x+y)*3;
  ctx.save(); ctx.translate(p.x, p.y - 20 + bob); 
  const drawImg = (img, w, h) => { if (img.complete && img.naturalWidth > 0) ctx.drawImage(img, -w/2, -h/2, w, h); };
  if(kind==='tree') drawImg(imgTree, 80, 80);
  if(kind==='flower'){ ctx.fillStyle='#fff9e8'; for(let a=0;a<5;a++){ let an=a*Math.PI*2/5; ctx.beginPath(); ctx.arc(Math.cos(an)*8, Math.sin(an)*8, 6, 0, Math.PI*2); ctx.fill(); } ctx.fillStyle='#f5c94d'; ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI*2); ctx.fill(); }
  if(kind==='logs') drawImg(imgWood, 60, 60);
  if(kind==='rock') drawImg(imgStone, 60, 60);
  if(kind==='crystal') drawImg(imgDiamond, 60, 60);
  if(kind==='fruit') drawImg(imgFruit, 60, 60);
  ctx.restore();
}

function drawStructures(){
  data.structures.forEach(s => {
    let p = screen(s.x, s.y);
    if (s.type === 'cottage') {
      ctx.save(); ctx.translate(p.x, p.y - 30);
      if (imgCottage.complete && imgCottage.naturalWidth > 0) ctx.drawImage(imgCottage, -110, -160, 220, 220);
      ctx.restore();
    } else if (s.type === 'chest') {
      ctx.save(); ctx.translate(p.x, p.y - 15); 
      if (imgChest.complete && imgChest.naturalWidth > 0) ctx.drawImage(imgChest, -30, -40, 60, 60);
      ctx.restore();
    } else if (s.type === 'portal') {
      ctx.save(); ctx.translate(p.x, p.y - 30);
      if (imgPortal.complete && imgPortal.naturalWidth > 0) ctx.drawImage(imgPortal, -110, -160, 220, 220);
      ctx.restore();
    }
  });
}

function drawCharacter(){
  const style = characters.find(c => c.id === data.activeCharacter) || characters[0];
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
  
  // WEAPONS
  if (data.hasStaff) { if (imgStaff.complete && imgStaff.naturalWidth > 0) ctx.drawImage(imgStaff, 30, -20, 50, 50); }
  else if (data.hasSword) { if (imgSword.complete && imgSword.naturalWidth > 0) ctx.drawImage(imgSword, 30, -10, 40, 40); }
  ctx.restore();
}

// --- DUNGEON LOGIC ---
let enemies = [], projectiles = [], dungeonBubbles = [], hiddenPassages = [];
let shieldActive = 0, shieldCooldown = 0;

function enterDungeon(){
  if(!data.hasStaff) { toast('Craft a Magic Staff first!'); return; }
  gameState = 'DUNGEON'; data.inventory.health = 100;
  player.x = 14; player.y = 14; player.px = 14; player.py = 14; player.targetX = 14; player.targetY = 14;
  enemies = []; projectiles = []; dungeonBubbles = []; hiddenPassages = [];
  dungeonSpawnTimer = 60; 
  $('btn-dungeon').textContent = '🏃 Flee';
  for(let i=0; i<4; i++){ let bx = 14 + (Math.random() > 0.5 ? 5 : -5); let by = 14 + (Math.random() > 0.5 ? 5 : -5); dungeonBubbles.push({x:bx, y:by, item: Math.random() > 0.5 ? 'health' : 'crystal'}); }
  for(let i=0; i<2; i++){ let hx = 14 + (Math.random() > 0.5 ? 7 : -7); let hy = 14 + (Math.random() > 0.5 ? 7 : -7); hiddenPassages.push({x:hx, y:hy, revealed:false}); }
  updateUI();
}

function exitDungeon(success){
  gameState = 'HUB'; enemies = []; projectiles = []; dungeonBubbles = []; hiddenPassages = [];
  $('btn-dungeon').textContent = '⚔️ Dungeon';
  if (success) { toast('Dungeon Cleared!'); } 
  else {
    let home = data.structures.find(s => s.type === 'cottage') || {x:14,y:15};
    player.x = home.x; player.y = home.y; player.px = home.x; player.py = home.y; player.targetX = home.x; player.targetY = home.y;
    toast('You died! Respawned at home.');
  }
  updateUI();
}

function updateDungeon(){
  if (dungeonSpawnTimer > 0) {
    dungeonSpawnTimer--;
    if (dungeonSpawnTimer === 0) { for(let i=0; i<5; i++){ let ex = 14 + (Math.random()>0.5?3:-3); let ey = 14 + (Math.random()>0.5?3:-3); enemies.push({x:ex, y:ey, hp:2, element:Math.random()>0.5?'fire':'ice'}); } toast('Enemies incoming!'); }
    return;
  }
  if (shieldActive > 0) shieldActive--;
  if (shieldCooldown > 0) shieldCooldown--;
  if (data.hasShield) { $('btn-shield').style.display = 'inline-block'; $('btn-shield').style.opacity = shieldCooldown > 0 ? 0.5 : 1; }

  let nearest = null; let minDist = 4;
  enemies.forEach(e => { let d = Math.abs(e.x - player.x) + Math.abs(e.y - player.y); if (d < minDist) { minDist = d; nearest = e; } });
  if (nearest && frame % 30 === 0) projectiles.push({x: player.x, y: player.y, target: nearest, element: characters.find(c => c.id === data.activeCharacter).element});
  
  projectiles = projectiles.filter(p => {
    if (!enemies.includes(p.target)) return false;
    p.x += Math.sign(p.target.x - p.x); p.y += Math.sign(p.target.y - p.y);
    if (p.x === p.target.x && p.y === p.target.y) {
      let dmg = 1; if (p.element === 'ice' && p.target.element === 'fire') dmg = 2; if (p.element === 'fire' && p.target.element === 'ice') dmg = 2;
      p.target.hp -= dmg; return false;
    }
    return true;
  });

  enemies.forEach((e, i) => {
    if (e.hp <= 0) { enemies.splice(i, 1); data.inventory.crystal += 5; toast('+5 💎'); saveData(); return; }
    if (data.hasSword && Math.abs(e.x - player.x) + Math.abs(e.y - player.y) === 1) { e.hp -= 1; screenShake = 3; toast('⚔️ Swung sword!'); if (e.hp <= 0) { enemies.splice(i, 1); data.inventory.crystal += 5; toast('+5 💎'); saveData(); return; } }
    if (e.x !== player.x) e.x += Math.sign(player.x - e.x); else if (e.y !== player.y) e.y += Math.sign(player.y - e.y);
    if (e.x === player.x && e.y === player.y) {
      if (shieldActive > 0) { enemies.splice(i, 1); toast('🛡️ Blocked!'); return; }
      data.inventory.health -= 10; enemies.splice(i, 1); toast('Hit!'); updateUI(); saveData();
      if (data.inventory.health <= 0) exitDungeon(false);
    }
  });

  dungeonBubbles = dungeonBubbles.filter(b => {
    if (b.x === player.x && b.y === player.y) {
      if (b.item === 'health') { data.inventory.health = Math.min(100, data.inventory.health + 20); toast('❤️ Healed 20 HP'); }
      else { data.inventory.crystal += 10; toast('+10 💎'); }
      saveData(); updateUI(); return false;
    }
    return true;
  });

  if (enemies.length === 0 && dungeonSpawnTimer === 0) exitDungeon(true);
}

function drawDungeon(){
  ctx.fillStyle = '#2c3e50'; ctx.fillRect(0,0,W,H);
  const wallRange = 8;
  for(let dx=-wallRange; dx<=wallRange; dx++) {
    for(let dy=-wallRange; dy<=wallRange; dy++) {
      if(Math.abs(dx) === wallRange || Math.abs(dy) === wallRange) {
        let p = screen(14+dx, 14+dy);
        let isHidden = hiddenPassages.find(h => h.x === (14+dx) && h.y === (14+dy) && !h.revealed);
        if (isHidden) { ctx.fillStyle = '#34495e'; ctx.fillRect(p.x - 40, p.y - 40, 80, 60); } 
        else { ctx.fillStyle = '#7f8c8d'; ctx.fillRect(p.x - 40, p.y - 40, 80, 60); ctx.strokeStyle = '#95a5a6'; ctx.lineWidth = 4; ctx.strokeRect(p.x - 40, p.y - 40, 80, 60); }
      }
    }
  }
  dungeonBubbles.forEach(b => { let p = screen(b.x, b.y); ctx.fillStyle = 'rgba(255, 255, 255, 0.4)'; ctx.beginPath(); ctx.arc(p.x, p.y - 20, 25, 0, Math.PI*2); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.stroke(); });
}

// --- MAIN LOOP ---
function draw(){
  ctx.clearRect(0,0,W,H);
  ctx.save();
  if (screenShake > 0) { const sx = (Math.random() - 0.5) * screenShake; const sy = (Math.random() - 0.5) * screenShake; ctx.translate(sx, sy); screenShake *= 0.85; if (screenShake < 0.5) screenShake = 0; }

  if (gameState === 'HUB') {
    let sky=ctx.createLinearGradient(0,0,0,H); 
    if (timeOfDay < 0.4) { sky.addColorStop(0,'#c5edff'); sky.addColorStop(.42,'#d9edc0'); sky.addColorStop(1,'#b8d985'); }
    else if (timeOfDay < 0.6) { sky.addColorStop(0,'#ff9a9e'); sky.addColorStop(.42,'#fecfef'); sky.addColorStop(1,'#a1c4fd'); }
    else if (timeOfDay < 0.9) { sky.addColorStop(0,'#0f2027'); sky.addColorStop(.42,'#203a43'); sky.addColorStop(1,'#2c5364'); }
    else { sky.addColorStop(0,'#ffb8d2'); sky.addColorStop(.42,'#ffeaa7'); sky.addColorStop(1,'#b8d985'); }
    ctx.fillStyle=sky; ctx.fillRect(0,0,W,H);

    const visibleRange = 10; 
    for(let sum=0;sum<visibleRange*2;sum++){
      for(let dx=-visibleRange;dx<=visibleRange;dx++){
        let dy=sum-visibleRange-dx; let x=Math.round(player.x)+dx, y=Math.round(player.y)+dy;
        if(x>=0 && y>=0 && x<cols && y<rows){
          let p=screen(x,y); if(p.x > -tileW && p.x < W+tileW && p.y > -tileH*3 && p.y < H+tileH*2) drawMapTile(x,y);
        }
      }
    }
    drawStructures();
    let home = data.structures.find(s => s.type === 'cottage');
    if (home) { let hPos = screen(home.x, home.y); let pPos = screen(player.x, player.y); let angle = Math.atan2(hPos.y - pPos.y, hPos.x - pPos.x); let dist = Math.hypot(hPos.x - pPos.x, hPos.y - pPos.y); if (dist > 150) { ctx.save(); ctx.translate(pPos.x + Math.cos(angle) * 80, pPos.y - 30 + Math.sin(angle) * 80); ctx.rotate(angle + Math.PI/2); ctx.fillStyle = 'rgba(255, 215, 0, 0.8)'; ctx.beginPath(); ctx.moveTo(0, -15); ctx.lineTo(10, 10); ctx.lineTo(-10, 10); ctx.closePath(); ctx.fill(); ctx.restore(); } }
    drawCharacter();
  } else {
    drawDungeon(); drawCharacter();
    enemies.forEach(e => { let p = screen(e.x, e.y); ctx.fillStyle = e.element === 'fire' ? '#e74c3c' : '#3498db'; ctx.beginPath(); ctx.ellipse(p.x, p.y - 15, 20, 15, 0, Math.PI, Math.PI * 2); ctx.lineTo(p.x + 20, p.y - 15); ctx.ellipse(p.x, p.y - 15, 20, 15, 0, 0, Math.PI); ctx.fill(); });
    projectiles.forEach(p => { let pos = screen(p.x, p.y); ctx.fillStyle = p.element === 'ice' ? '#a8e6cf' : '#ff7675'; ctx.beginPath(); ctx.arc(pos.x, pos.y - 20, 8, 0, Math.PI*2); ctx.fill(); });
    updateDungeon();
  }
  ctx.restore();
  
  if (!isSleeping && gameState === 'HUB') {
    timeOfDay += 1 / 7200;
    if (timeOfDay >= 1) timeOfDay = 0;
    if (timeOfDay > 0.6 && timeOfDay < 0.62) {
      isSleeping = true; $('sleep-overlay').style.display = 'flex';
      setTimeout(() => {
        for(let y=0;y<rows;y++) for(let x=0;x<cols;x++) { 
          let z = world[y][x]; 
          if (z.kind === 'flower') continue; 
          let r=Math.sin(x*127.1+y*311.7)*43758.5453; r=r-Math.floor(r); 
          let kind='empty'; 
          if(r<0.08) kind='tree'; else if(r<0.15) kind='logs'; else if(r<0.20) kind='rock'; else if(r<0.24) kind='fruit'; else if(r<0.26) kind='crystal'; 
          else if(r < 0.65) kind='empty'; 
          z.kind = kind; 
          z.covered = (kind !== 'empty'); 
        }
        let home = data.structures.find(s => s.type === 'cottage'); if (home) { player.x = home.x; player.y = home.y; player.px = home.x; player.py = home.y; player.targetX = home.x; player.targetY = home.y; }
        timeOfDay = 0; isSleeping = false; $('sleep-overlay').style.display = 'none'; toast('☀️ A new day begins!');
      }, 3000);
    }
  }

  if (!isSleeping) { let icon = $('sky-indicator'); if (timeOfDay < 0.4) icon.textContent = '☀️'; else if (timeOfDay < 0.6) icon.textContent = '🌅'; else if (timeOfDay < 0.9) icon.textContent = '🌙'; else icon.textContent = '🌄'; }

  frame++; requestAnimationFrame(draw);
}

function toast(msg){ $('toast').textContent=msg;$('toast').classList.add('show'); clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),1800); }

function updateUI(){
  $('health').textContent=data.inventory.health; $('wood').textContent=data.inventory.wood; $('stone').textContent=data.inventory.stone; $('crystal').textContent=data.inventory.crystal; $('fruit').textContent=data.inventory.fruit;
  $('craft-staff').disabled = !(data.inventory.wood>=10 && !data.hasStaff);
  $('craft-sword').disabled = !(data.inventory.wood>=10 && data.inventory.stone>=5 && !data.hasSword);
  $('craft-shield').disabled = !(data.inventory.wood>=10 && data.inventory.stone>=5 && !data.hasShield);
  $('craft-cottage').disabled = !(data.inventory.wood>=20 && data.inventory.stone>=8);
  $('craft-chest').disabled = !(data.inventory.wood>=15 && data.inventory.stone>=5);
  $('craft-wall').disabled = !(data.inventory.stone>=5);
  $('craft-portal').disabled = !(data.inventory.wood>=50 && data.inventory.stone>=30 && data.inventory.crystal>=10);
}

function popAt(x,y){
  let z=world[y]?.[x];if(!z||!z.covered||z.popping)return;
  let dist=Math.abs(x-player.x)+Math.abs(y-player.y);if(dist>2){toast('Too far!');return}
  z.popping=true;z.popAt=performance.now(); screenShake = 4;
  
  if(soundOn){ try{ let ctxS = new (window.AudioContext||window.webkitAudioContext)(); let o=ctxS.createOscillator(),g=ctxS.createGain(); o.type='sine'; o.frequency.setValueAtTime(800, ctxS.currentTime); o.frequency.exponentialRampToValueAtTime(150, ctxS.currentTime+0.15); g.gain.setValueAtTime(0.2, ctxS.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ctxS.currentTime+0.2); o.connect(g); g.connect(ctxS.destination); o.start(); o.stop(ctxS.currentTime+0.21); }catch(e){} }

  setTimeout(()=>{
    if(!z.popping)return;
    const foundKind=z.kind; z.covered=false;z.popping=false;
    const rewards={tree:['wood',2,'Wood'],logs:['wood',2,'Wood'],rock:['stone',1,'Stone'],fruit:['fruit',1,'Fruit'],crystal:['crystal',1,'Crystal']};
    if(rewards[foundKind]){ let [k,n,label]=rewards[foundKind]; data.inventory[k]+=n; toast('✦ +'+n+' '+label); } 
    else if (foundKind === 'empty') { toast('Nothing...'); }
    z.kind='empty'; updateUI(); saveData();
  },500);
}

function isStructureAt(nx, ny) {
  return data.structures.some(s => {
    if (s.type === 'cottage' || s.type === 'portal') return (nx === s.x || nx === s.x + 1) && (ny === s.y || ny === s.y + 1);
    return s.x === nx && s.y === ny;
  });
}

function move(dx,dy){
  if(player.walkProgress < 1 || isSleeping) return;
  let nx=player.x+dx,ny=player.y+dy; if(nx<0||ny<0||nx>=cols||ny>=rows)return;
  player.dir=dx<0?'left':dx>0?'right':dy<0?'up':'down';
  if (data.placedWalls.some(w => w.x === nx && w.y === ny)) { toast('🧱 Wall!'); return; }
  if (isStructureAt(nx, ny)) { toast('🚧 Blocked!'); return; }
  if(world[ny][nx].covered){popAt(nx,ny);return}
  player.px = player.x; player.py = player.y; player.targetX = nx; player.targetY = ny; player.walkProgress = 0; player.moving = true;
}

$('btn-shop').onclick=()=>{ 
  $('shop-diamonds').textContent=data.inventory.crystal; $('panel-shop').classList.add('open'); 
  let html = ''; characters.forEach(c=>{
    const owned=data.ownedCharacters.includes(c.id); 
    html += `<div class="character-card" style="${owned?'opacity:0.5':''}"><div class="character-avatar" style="background-image: url('images/${c.id}.png');"></div><b>${c.name}</b><small>${owned ? 'Owned' : '💎 '+c.price}</small>${!owned ? `<button onclick="buyChar('${c.id}', ${c.price})">Unlock</button>` : ''}</div>`;
  });
  $('shop-list').innerHTML = html;
};
$('btn-craft').onclick=()=>{ updateUI(); $('panel-craft').classList.add('open'); };
$('btn-dungeon').onclick=()=>{ if (gameState === 'HUB') enterDungeon(); else exitDungeon(false); };
$('btn-shield').onclick=()=>{ if (shieldCooldown <= 0) { shieldActive = 180; shieldCooldown = 300; toast('🛡️ Shield raised!'); } };

$('craft-staff').onclick=()=>{ if(data.inventory.wood>=10 && !data.hasStaff){ data.inventory.wood-=10; data.hasStaff=true; toast('🪄 Staff crafted!'); updateUI(); saveData(); $('panel-craft').classList.remove('open'); } };
$('craft-sword').onclick=()=>{ if(data.inventory.wood>=10 && data.inventory.stone>=5 && !data.hasSword){ data.inventory.wood-=10; data.inventory.stone-=5; data.hasSword=true; toast('🗡️ Sword crafted!'); updateUI(); saveData(); $('panel-craft').classList.remove('open'); } };
$('craft-shield').onclick=()=>{ if(data.inventory.wood>=10 && data.inventory.stone>=5 && !data.hasShield){ data.inventory.wood-=10; data.inventory.stone-=5; data.hasShield=true; toast('🛡️ Shield crafted!'); updateUI(); saveData(); $('panel-craft').classList.remove('open'); } };
$('craft-cottage').onclick=()=>{ if(data.inventory.wood>=20 && data.inventory.stone>=8){ 
  if (isStructureAt(player.x, player.y) || isStructureAt(player.x+1, player.y) || isStructureAt(player.x, player.y-1) || isStructureAt(player.x+1, player.y-1)) { toast('Not enough space!'); return; }
  data.inventory.wood-=20; data.inventory.stone-=8; data.structures.push({type:'cottage', x:player.x, y:player.y}); toast('🏡 Cottage built!'); updateUI(); saveData(); $('panel-craft').classList.remove('open'); } };
$('craft-chest').onclick=()=>{ if(data.inventory.wood>=15 && data.inventory.stone>=5){ data.inventory.wood-=15; data.inventory.stone-=5; data.structures.push({type:'chest', x:player.x, y:player.y}); toast('🧰 Chest built!'); updateUI(); saveData(); $('panel-craft').classList.remove('open'); } };
$('craft-wall').onclick=()=>{ if(data.inventory.stone>=5){ data.inventory.stone-=5; data.placedWalls.push({x:player.x, y:player.y}); toast('🧱 Wall built!'); updateUI(); saveData(); $('panel-craft').classList.remove('open'); } };
$('craft-portal').onclick=()=>{ if(data.inventory.wood>=50 && data.inventory.stone>=30 && data.inventory.crystal>=10){ 
  if (isStructureAt(player.x, player.y) || isStructureAt(player.x+1, player.y) || isStructureAt(player.x, player.y-1) || isStructureAt(player.x+1, player.y-1)) { toast('Not enough space!'); return; }
  data.inventory.wood-=50; data.inventory.stone-=30; data.inventory.crystal-=10; data.structures.push({type:'portal', x:player.x, y:player.y}); toast('🌑 Portal built!'); updateUI(); saveData(); $('panel-craft').classList.remove('open'); } };

window.buyChar = (id, price) => {
  if(data.inventory.crystal >= price) { data.inventory.crystal -= price; data.ownedCharacters.push(id); data.activeCharacter = id; toast('Unlocked!'); updateUI(); saveData(); $('btn-shop').click(); } 
  else { toast('Not enough diamonds!'); }
};

document.querySelectorAll('[data-dir]').forEach(b=>{let act=()=>{let d=b.dataset.dir;move(d==='left'?-1:d==='right'?1:0,d==='up'?-1:d==='down'?1:0)};b.addEventListener('pointerdown',e=>{e.preventDefault();act()})});
addEventListener('keydown',e=>{let k=e.key.toLowerCase();if(['arrowup','w'].includes(k))move(0,-1);if(['arrowdown','s'].includes(k))move(0,1);if(['arrowleft','a'].includes(k))move(-1,0);if(['arrowright','d'].includes(k))move(1,0)});

// --- CLICK LOGIC (DEMOLISH & POP) ---
canvas.addEventListener('pointerdown',e=>{
  if(gameState!=='HUB' || isSleeping)return;
  let rect=canvas.getBoundingClientRect(),mx=e.clientX-rect.left,my=e.clientY-rect.top;
  let best=null,bd=Infinity;
  
  for(let y=0;y<rows;y++){
    for(let x=0;x<cols;x++){
      let p=screen(x,y),d=Math.hypot((mx-p.x)/1.2,my-(p.y-12));
      if(d<bd){bd=d;best={x,y}}
    }
  }
  
  if(best && bd<85){
    let dx=best.x-player.x, dy=best.y-player.y;
    
    // 1. DEMOLISH MODE
    if (demolishMode) {
      let structIndex = data.structures.findIndex(s => {
        if (s.type === 'cottage' || s.type === 'portal') return (best.x === s.x || best.x === s.x + 1) && (best.y === s.y || best.y === s.y + 1);
        return s.x === best.x && s.y === best.y;
      });
      let wallIndex = data.placedWalls.findIndex(w => w.x === best.x && w.y === best.y);

      if (structIndex !== -1) {
        let type = data.structures[structIndex].type;
        data.structures.splice(structIndex, 1);
        if (type === 'cottage') { data.inventory.wood+=10; data.inventory.stone+=4; toast('Cottage demolished'); }
        if (type === 'portal') { data.inventory.wood+=25; data.inventory.stone+=15; data.inventory.crystal+=5; toast('Portal demolished'); }
        if (type === 'chest') { data.inventory.wood+=7; data.inventory.stone+=2; toast('Chest demolished'); }
        saveData(); updateUI();
        return;
      }
      if (wallIndex !== -1) {
        data.placedWalls.splice(wallIndex, 1);
        data.inventory.stone+=2; toast('Wall demolished');
        saveData(); updateUI();
        return;
      }
      toast('Nothing to demolish here.');
      return;
    }

    // 2. NORMAL POP LOGIC
    if(world[best.y][best.x].covered){
      popAt(best.x, best.y);
    } 
    else if(Math.abs(dx)+Math.abs(dy)===1){
      move(dx,dy);
    }
  }
});

// DEMOLISH TOGGLE
$('btn-demolish').onclick = () => {
  demolishMode = !demolishMode;
  if (demolishMode) {
    $('btn-demolish').style.background = '#e74c3c';
    $('btn-demolish').style.color = '#fff';
    toast('Demolish Mode: ON');
  } else {
    $('btn-demolish').style.background = '#fff';
    $('btn-demolish').style.color = '#e74c3c';
    toast('Demolish Mode: OFF');
  }
};

updateUI();
draw();
})();
