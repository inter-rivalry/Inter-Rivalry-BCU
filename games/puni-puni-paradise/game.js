(() => {
const canvas=document.getElementById('game'),ctx=canvas.getContext('2d');
const $=id=>document.getElementById(id);
let W=0,H=0,dpr=1,soundOn=true,toastTimer=0,frame=0;
const tileW=180,tileH=96,cols=28,rows=28;
const DUNGEON_SIZE = 15;

// --- IMAGE LOADING ---
const imgWood = new Image(); imgWood.src = 'images/wood.png';
const imgStone = new Image(); imgStone.src = 'images/stone.png';
const imgDiamond = new Image(); imgDiamond.src = 'images/diamond.png';
const imgCottage = new Image(); imgCottage.src = 'images/cottage.png';
const imgChest = new Image(); imgChest.src = 'images/chest.png';
const imgTree = new Image(); imgTree.src = 'images/tree.png';
const imgFruit = new Image(); imgFruit.src = 'images/fruit.png';
const imgStaff = new Image(); imgStaff.src = 'images/staff.png';
const imgSword = new Image(); imgSword.src = 'images/sword.png';
const imgSlimeFire = new Image(); imgSlimeFire.src = 'images/slime_fire.png';
const imgSlimeIce = new Image(); imgSlimeIce.src = 'images/slime_ice.png';
const imgSlimeBoss = new Image(); imgSlimeBoss.src = 'images/slime_boss.png';

const characters = [
  {id:'zen',  name:'ZEN',  element:'ice',  price:0,  color:'#2688e8'},
  {id:'luna', name:'LUNA', element:'fire', price:35, color:'#ff69b4'}
];

const charImages = {};
characters.forEach(c => {
  charImages[c.id] = { idle: new Image(), walk: [] };
  charImages[c.id].idle.src = `images/${c.id}.png`;
  for(let i=1; i<=4; i++) {
    let img = new Image();
    img.src = `images/${c.id}_walk_${i}.png`;
    charImages[c.id].walk.push(img);
  }
});

// --- STATE ---
let gameState = 'HUB'; 
let timeOfDay = 0; 
let isSleeping = false;
let screenShake = 0;
let dungeonStarted = false; 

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

// --- HUB MAP INIT ---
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

// --- DUNGEON STATE ---
let dungeonGrid = [];
let dungeonMiniBoss = null;
let dungeonChest = null;
let dungeonPortal = null;
let enemies = [];
let projectiles = [];
let shieldActive = 0;
let shieldCooldown = 0;

function generateDungeon() {
  dungeonGrid = [];
  dungeonMiniBoss = null;
  dungeonChest = null;
  dungeonPortal = null;
  enemies = [];
  dungeonStarted = false;

  for(let y=0;y<DUNGEON_SIZE;y++){
    dungeonGrid[y]=[];
    for(let x=0;x<DUNGEON_SIZE;x++){
      if(x===0 || y===0 || x===DUNGEON_SIZE-1 || y===DUNGEON_SIZE-1) dungeonGrid[y][x] = { type: 'wall' };
      else dungeonGrid[y][x] = { type: Math.random() < 0.15 ? 'wall' : 'floor' };
    }
  }
  
  let cx = Math.floor(DUNGEON_SIZE/2);
  let cy = Math.floor(DUNGEON_SIZE/2);
  for(let dy=-1; dy<=1; dy++) for(let dx=-1; dx<=1; dx++) dungeonGrid[cy+dy][cx+dx] = { type: 'floor' };

  let side = Math.floor(Math.random()*4);
  let sx, sy;
  if (side === 0) { sx = cx; sy = 0; } else if (side === 1) { sx = cx; sy = DUNGEON_SIZE-1; } 
  else if (side === 2) { sx = 0; sy = cy; } else { sx = DUNGEON_SIZE-1; sy = cy; }
  dungeonGrid[sy][sx] = { type: 'fake_wall' };
  
  let bossX = sx; let bossY = sy;
  if (side === 0) bossY -= 1; else if (side === 1) bossY += 1; else if (side === 2) bossX -= 1; else bossX += 1;
  dungeonMiniBoss = { x: bossX, y: bossY, hp: 10, maxHp: 10, type: 'boss', element: 'purple' };
}

// --- DRAWING (HUB) ---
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
    }
  });
}

function drawCharacter(){
  const styleId = data.activeCharacter;
  const images = charImages[styleId];
  
  if (player.walkProgress < 1) { 
    player.walkProgress += 0.08; 
    if (player.walkProgress >= 1) { 
      player.walkProgress = 1; 
      player.x = player.targetX; 
      player.y = player.targetY; 
      player.moving = false; 
      if (world[player.x] && world[player.x][player.y] && world[player.x][player.y].covered && !world[player.x][player.y].popping && gameState === 'HUB') {
        popAt(player.x, player.y);
      }
    } 
  }

  const curX = player.px + (player.targetX - player.px) * player.walkProgress; 
  const curY = player.py + (player.targetY - player.py) * player.walkProgress;
  let p = screen(curX, curY); 
  let bob = player.moving ? -Math.abs(Math.sin(player.walkProgress * Math.PI * 2)) * 12 : Math.sin(frame * 0.05) * 2;

  let feetScreenPos = screen(curX, curY);
  ctx.save(); ctx.translate(feetScreenPos.x, feetScreenPos.y - 20); 
  let shadowScale = 1 - (bob * -0.02); ctx.scale(shadowScale, shadowScale);
  ctx.fillStyle = 'rgba(30, 50, 30, 0.3)'; ctx.beginPath(); ctx.ellipse(0, 22, 28, 10, 0, 0, Math.PI*2); ctx.fill(); 
  ctx.restore();

  ctx.save(); ctx.translate(p.x, p.y - 20 + bob); 
  let currentImg = images.idle;
  if (player.moving && images.walk.length === 4) {
    let frameIndex = Math.floor(player.walkProgress * 4); if (frameIndex > 3) frameIndex = 3;
    if (images.walk[frameIndex] && images.walk[frameIndex].complete) currentImg = images.walk[frameIndex];
  }

  if (currentImg && currentImg.complete && currentImg.naturalWidth > 0) { 
    const dw = 220, dh = 260; 
    ctx.drawImage(currentImg, -dw/2, 22-dh, dw, dh); 
  } else { 
    ctx.fillStyle = '#ffb8d2'; ctx.beginPath(); ctx.arc(0, 0, 30, 0, Math.PI*2); ctx.fill(); 
  }

  if (data.hasStaff) {
    if (imgStaff.complete && imgStaff.naturalWidth > 0) ctx.drawImage(imgStaff, 30, -20, 50, 50);
  } else if (data.hasSword) {
    if (imgSword.complete && imgSword.naturalWidth > 0) ctx.drawImage(imgSword, 30, -10, 40, 40);
  }
  ctx.restore();
}

// --- DUNGEON DRAWING ---
function drawDungeon(){
  for(let y=0;y<DUNGEON_SIZE;y++){
    for(let x=0;x<DUNGEON_SIZE;x++){
      let p = screen(x,y);
      if(dungeonGrid[y][x].type === 'wall') {
        ctx.fillStyle = '#4a4e69'; ctx.fillRect(p.x - 45, p.y - 60, 90, 80);
        ctx.strokeStyle = '#22223b'; ctx.lineWidth = 4; ctx.strokeRect(p.x - 45, p.y - 60, 90, 80);
      } else {
        ctx.fillStyle = '#9a8c98'; ctx.fillRect(p.x - 45, p.y - 40, 90, 60);
      }
    }
  }

  if (dungeonChest) {
    let p = screen(dungeonChest.x, dungeonChest.y);
    ctx.fillStyle = '#d4af37'; ctx.fillRect(p.x - 20, p.y - 30, 40, 30);
  }
  if (dungeonPortal) {
    let p = screen(dungeonPortal.x, dungeonPortal.y);
    ctx.fillStyle = '#9b59b6'; ctx.beginPath(); ctx.arc(p.x, p.y - 20, 30, 0, Math.PI*2); ctx.fill();
  }

  enemies.forEach(e => {
    let p = screen(e.x, e.y);
    const img = e.element === 'fire' ? imgSlimeFire : imgSlimeIce;
    if (img.complete && img.naturalWidth > 0) ctx.drawImage(img, p.x - 25, p.y - 40, 50, 50);
    else { ctx.fillStyle = e.element === 'fire' ? '#e74c3c' : '#3498db'; ctx.beginPath(); ctx.arc(p.x, p.y - 15, 20, 0, Math.PI*2); ctx.fill(); }
  });

  if (dungeonMiniBoss && dungeonMiniBoss.hp > 0) {
    let p = screen(dungeonMiniBoss.x, dungeonMiniBoss.y);
    if (imgSlimeBoss.complete && imgSlimeBoss.naturalWidth > 0) ctx.drawImage(imgSlimeBoss, p.x - 40, p.y - 70, 80, 80);
    else { ctx.fillStyle = '#9b59b6'; ctx.beginPath(); ctx.arc(p.x, p.y - 20, 35, 0, Math.PI*2); ctx.fill(); }
    
    ctx.fillStyle = '#e74c3c'; ctx.fillRect(p.x - 25, p.y - 85, 50, 8);
    ctx.fillStyle = '#fff'; ctx.fillRect(p.x - 25, p.y - 85, 50 * (dungeonMiniBoss.hp / dungeonMiniBoss.maxHp), 8);
  }

  projectiles.forEach(p => {
    let pos = screen(p.x, p.y);
    ctx.fillStyle = p.element === 'ice' ? '#a8e6cf' : '#ff7675';
    ctx.beginPath(); ctx.arc(pos.x, pos.y - 20, 8, 0, Math.PI*2); ctx.fill();
  });

  // Darkness Overlay
  ctx.save();
  ctx.fillStyle = 'rgba(10, 15, 30, 0.85)';
  ctx.beginPath();
  ctx.rect(0, 0, W, H);
  ctx.arc(W/2, H*0.53, 250, 0, Math.PI*2, true); 
  ctx.fill();
  ctx.restore();
}

// --- COMBAT ---
function enterDungeon() {
  if(!data.hasStaff) { toast('Craft a Magic Staff first!'); return; }
  gameState = 'DUNGEON'; data.inventory.health = 100;
  player.x = Math.floor(DUNGEON_SIZE/2); player.y = Math.floor(DUNGEON_SIZE/2);
  player.px = player.x; player.py = player.y; player.targetX = player.x; player.targetY = player.y;
  generateDungeon();
  $('btn-dungeon').textContent = '🏃 Flee';
  $('btn-swap').style.display = 'inline-block';
  updateUI();
}

function exitDungeon(success) {
  gameState = 'HUB'; enemies = []; projectiles = []; dungeonChest = null; dungeonPortal = null; dungeonMiniBoss = null;
  $('btn-dungeon').textContent = '⚔️ Dungeon';
  $('btn-swap').style.display = 'none';
  if (success) { toast('Dungeon Cleared!'); } 
  else {
    let home = data.structures.find(s => s.type === 'cottage') || {x:14,y:15};
    player.x = home.x; player.y = home.y; player.px = home.x; player.py = home.y; player.targetX = home.x; player.targetY = home.y;
    toast('You died! Respawned at home.');
  }
  updateUI();
}

function updateDungeon(){
  if (shieldActive > 0) shieldActive--;
  if (shieldCooldown > 0) shieldCooldown--;
  
  if (dungeonStarted && enemies.length === 0 && !dungeonPortal && !dungeonMiniBoss) {
    for(let i=0; i<4; i++) {
      let ex, ey;
      do { ex = Math.floor(Math.random() * (DUNGEON_SIZE-2)) + 1; ey = Math.floor(Math.random() * (DUNGEON_SIZE-2)) + 1; } while(dungeonGrid[ey][ex].type === 'wall');
      enemies.push({ x: ex, y: ey, hp: 2, element: Math.random()>0.5?'fire':'ice', type: 'normal' });
    }
  }

  let nearest = null; let minDist = 5;
  const allTargets = [...enemies, ...(dungeonMiniBoss && dungeonMiniBoss.hp > 0 ? [dungeonMiniBoss] : [])];
  
  allTargets.forEach(e => { let d = Math.abs(e.x - player.x) + Math.abs(e.y - player.y); if (d < minDist) { minDist = d; nearest = e; } });
  if (nearest && frame % 25 === 0) projectiles.push({x: player.x, y: player.y, target: nearest, element: characters.find(c => c.id === data.activeCharacter).element});
  
  projectiles = projectiles.filter(p => {
    if (!allTargets.includes(p.target)) return false;
    p.x += Math.sign(p.target.x - p.x); p.y += Math.sign(p.target.y - p.y);
    if (p.x === p.target.x && p.y === p.target.y) {
      let dmg = 1; 
      if (p.element === 'ice' && p.target.element === 'fire') dmg = 2; 
      if (p.element === 'fire' && p.target.element === 'ice') dmg = 2;
      if (p.element === 'ice' && p.target.type === 'boss') dmg = 1;
      if (p.element === 'fire' && p.target.type === 'boss') dmg = 1;
      p.target.hp -= dmg; return false;
    }
    return true;
  });

  enemies.forEach((e, i) => {
    if (e.hp <= 0) { enemies.splice(i, 1); data.inventory.crystal += 5; toast('+5 💎'); saveData(); return; }
    if (e.x !== player.x) e.x += Math.sign(player.x - e.x); else if (e.y !== player.y) e.y += Math.sign(player.y - e.y);
    if (e.x === player.x && e.y === player.y) {
      if (shieldActive > 0) { enemies.splice(i, 1); toast('🛡️ Blocked!'); return; }
      data.inventory.health -= 10; enemies.splice(i, 1); toast('Hit!'); updateUI();
      if (data.inventory.health <= 0) exitDungeon(false);
    }
  });

  if (dungeonMiniBoss && dungeonMiniBoss.hp > 0) {
    if (dungeonMiniBoss.hp <= 0) {
      dungeonChest = {x: dungeonMiniBoss.x, y: dungeonMiniBoss.y};
      dungeonMiniBoss = null;
      toast('Mini-Boss defeated!');
    } else {
      if (dungeonMiniBoss.x !== player.x) dungeonMiniBoss.x += Math.sign(player.x - dungeonMiniBoss.x); 
      else if (dungeonMiniBoss.y !== player.y) dungeonMiniBoss.y += Math.sign(player.y - dungeonMiniBoss.y);
      if (dungeonMiniBoss.x === player.x && dungeonMiniBoss.y === player.y) {
        data.inventory.health -= 20; toast('Boss hit!'); updateUI();
        if (data.inventory.health <= 0) exitDungeon(false);
      }
    }
  }

  if (dungeonChest && player.x === dungeonChest.x && player.y === dungeonChest.y) {
    data.inventory.crystal += 50; toast('+50 💎 from Chest!'); dungeonChest = null; saveData();
  }

  if (dungeonPortal && player.x === dungeonPortal.x && player.y === dungeonPortal.y) exitDungeon(true);

  if (dungeonStarted && enemies.length === 0 && !dungeonPortal && !dungeonMiniBoss) {
    dungeonPortal = {x: Math.floor(DUNGEON_SIZE/2), y: Math.floor(DUNGEON_SIZE/2)};
    toast('Portal spawned! Find it.');
  }
}

function move(dx,dy){
  if(player.walkProgress < 0.5 || isSleeping) return; 
  let nx = player.targetX + dx; 
  let ny = player.targetY + dy;
  
  if (gameState === 'HUB') {
    if(nx<0||ny<0||nx>=cols||ny>=rows)return;
    if (data.placedWalls.some(w => w.x === nx && w.y === ny)) { toast('🧱 Wall!'); return; }
    if (isStructureAt(nx, ny)) { toast('🚧 Blocked!'); return; }
  } else {
    if(nx<0||ny<0||nx>=DUNGEON_SIZE||ny>=DUNGEON_SIZE)return;
    if (dungeonGrid[ny][nx].type === 'wall') return;
    if (dungeonGrid[ny][nx].type === 'fake_wall') { dungeonGrid[ny][nx].type = 'floor'; toast('Secret passage found!'); }
    
    if (!dungeonStarted) {
      dungeonStarted = true;
      toast('Slimes appear from the shadows!');
    }
  }

  player.dir=dx<0?'left':dx>0?'right':dy<0?'up':'down';
  player.px = player.x; player.py = player.y; 
  player.targetX = nx; player.targetY = ny; 
  player.walkProgress = 0; player.moving = true;
}

// --- UI LOGIC ---
function isStructureAt(nx, ny) {
  return data.structures.some(s => {
    if (s.type === 'cottage') return (nx === s.x || nx === s.x + 1) && (ny === s.y || ny === s.y + 1);
    return s.x === nx && s.y === ny;
  });
}

function popAt(x,y){
  let z=world[y]?.[x];if(!z||!z.covered||z.popping)return;
  z.popping=true;z.popAt=performance.now(); screenShake = 4;
  if(soundOn){ try{ let ctxS = new (window.AudioContext||window.webkitAudioContext)(); let o=ctxS.createOscillator(),g=ctxS.createGain(); o.type='sine'; o.frequency.setValueAtTime(800, ctxS.currentTime); o.frequency.exponentialRampToValueAtTime(150, ctxS.currentTime+0.15); g.gain.setValueAtTime(0.2, ctxS.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ctxS.currentTime+0.2); o.connect(g); g.connect(ctxS.destination); o.start(); o.stop(ctxS.currentTime+0.21); }catch(e){} }
  setTimeout(()=>{
    if(!z.popping)return;
    const foundKind=z.kind; z.covered=false;z.popping=false;
    const rewards={tree:['wood',2,'Wood'],logs:['wood',2,'Wood'],rock:['stone',1,'Stone'],fruit:['fruit',1,'Fruit'],crystal:['crystal',1,'Crystal']};
    if(rewards[foundKind]){ let [k,n,label]=rewards[foundKind]; data.inventory[k]+=n; toast('✦ +'+n+' '+label); } else if (foundKind === 'empty') { toast('Nothing...'); }
    z.kind='empty'; updateUI(); saveData();
  },500);
}

function renderHeroes() {
  $('heroes-list').innerHTML = '';
  characters.filter(c => data.ownedCharacters.includes(c.id)).forEach(c => {
    const card = document.createElement('div'); card.className = 'character-card';
    if (data.activeCharacter === c.id) card.style.border = '3px solid #8d78d2';
    card.innerHTML = `<div class="character-avatar" style="background-image: url('images/${c.id}.png');"></div><b>${c.name}</b><small>${data.activeCharacter === c.id ? 'Equipped' : 'Ready'}</small>`;
    const btn = document.createElement('button'); btn.textContent = data.activeCharacter === c.id ? 'Equipped' : 'Equip'; btn.disabled = data.activeCharacter === c.id;
    btn.onclick = () => { data.activeCharacter = c.id; toast(c.name + ' equipped!'); saveData(); renderHeroes(); updateUI(); };
    card.appendChild(btn); $('heroes-list').appendChild(card);
  });
}

$('btn-heroes').onclick = () => { renderHeroes(); $('panel-heroes').classList.add('open'); };
$('btn-swap').onclick = () => {
  data.activeCharacter = data.activeCharacter === 'zen' ? 'luna' : 'zen';
  toast(`Swapped to ${data.activeCharacter.toUpperCase()}!`);
  saveData();
};

$('btn-shop').onclick=()=>{ $('shop-diamonds').textContent=data.inventory.crystal; $('panel-shop').classList.add('open'); let html = ''; characters.forEach(c=>{ const owned=data.ownedCharacters.includes(c.id); html += `<div class="character-card" style="${owned?'opacity:0.5':''}"><div class="character-avatar" style="background-image: url('images/${c.id}.png');"></div><b>${c.name}</b><small>${owned ? 'Owned' : '💎 '+c.price}</small>${!owned ? `<button onclick="buyChar('${c.id}', ${c.price})">Unlock</button>` : ''}</div>`; }); $('shop-list').innerHTML = html; };
$('btn-craft').onclick=()=>{ updateUI(); $('panel-craft').classList.add('open'); };
$('btn-dungeon').onclick=()=>{ if (gameState === 'HUB') enterDungeon(); else exitDungeon(false); };
$('btn-shield').onclick=()=>{ if (shieldCooldown <= 0) { shieldActive = 180; shieldCooldown = 300; toast('🛡️ Shield raised!'); } };
$('craft-staff').onclick=()=>{ if(data.inventory.wood>=10 && !data.hasStaff){ data.inventory.wood-=10; data.hasStaff=true; toast('🪄 Staff crafted!'); updateUI(); saveData(); $('panel-craft').classList.remove('open'); } };
$('craft-sword').onclick=()=>{ if(data.inventory.wood>=10 && data.inventory.stone>=5 && !data.hasSword){ data.inventory.wood-=10; data.inventory.stone-=5; data.hasSword=true; toast('🗡️ Sword crafted!'); updateUI(); saveData(); $('panel-craft').classList.remove('open'); } };
$('craft-shield').onclick=()=>{ if(data.inventory.wood>=10 && data.inventory.stone>=5 && !data.hasShield){ data.inventory.wood-=10; data.inventory.stone-=5; data.hasShield=true; toast('🛡️ Shield crafted!'); updateUI(); saveData(); $('panel-craft').classList.remove('open'); } };
$('craft-cottage').onclick=()=>{ if(data.inventory.wood>=20 && data.inventory.stone>=8){ if (isStructureAt(player.x, player.y)) { toast('Not enough space!'); return; } data.inventory.wood-=20; data.inventory.stone-=8; data.structures.push({type:'cottage', x:player.x, y:player.y}); toast('🏡 Cottage built!'); updateUI(); saveData(); $('panel-craft').classList.remove('open'); } };
$('craft-chest').onclick=()=>{ if(data.inventory.wood>=15 && data.inventory.stone>=5){ data.inventory.wood-=15; data.inventory.stone-=5; data.structures.push({type:'chest', x:player.x, y:player.y}); toast('🧰 Chest built!'); updateUI(); saveData(); $('panel-craft').classList.remove('open'); } };
$('craft-wall').onclick=()=>{ if(data.inventory.stone>=5){ data.inventory.stone-=5; data.placedWalls.push({x:player.x, y:player.y}); toast('🧱 Wall built!'); updateUI(); saveData(); $('panel-craft').classList.remove('open'); } };

window.buyChar = (id, price) => {
  if(data.inventory.crystal >= price) { data.inventory.crystal -= price; data.ownedCharacters.push(id); data.activeCharacter = id; toast('Unlocked!'); updateUI(); saveData(); $('btn-shop').click(); } else { toast('Not enough diamonds!'); }
};

document.querySelectorAll('[data-dir]').forEach(b=>{let act=()=>{let d=b.dataset.dir;move(d==='left'?-1:d==='right'?1:0,d==='up'?-1:d==='down'?1:0)};b.addEventListener('pointerdown',e=>{e.preventDefault();act()})});
addEventListener('keydown',e=>{let k=e.key.toLowerCase();if(['arrowup','w'].includes(k))move(0,-1);if(['arrowdown','s'].includes(k))move(0,1);if(['arrowleft','a'].includes(k))move(-1,0);if(['arrowright','d'].includes(k))move(1,0)});

function toast(msg){ $('toast').textContent=msg;$('toast').classList.add('show'); clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),1800); }
function updateUI(){ $('health').textContent=data.inventory.health; $('wood').textContent=data.inventory.wood; $('stone').textContent=data.inventory.stone; $('crystal').textContent=data.inventory.crystal; $('fruit').textContent=data.inventory.fruit; }

// --- MAIN LOOP ---
function draw(){
  ctx.clearRect(0,0,W,H);
  ctx.save();
  if (screenShake > 0) { const sx = (Math.random() - 0.5) * screenShake; const sy = (Math.random() - 0.5) * screenShake; ctx.translate(sx, sy); screenShake *= 0.85; if (screenShake < 0.5) screenShake = 0; }

  if (gameState === 'HUB') {
    let sky=ctx.createLinearGradient(0,0,0,H); sky.addColorStop(0,'#c5edff'); sky.addColorStop(.42,'#d9edc0'); sky.addColorStop(1,'#b8d985'); ctx.fillStyle=sky; ctx.fillRect(0,0,W,H);
    for(let sum=0;sum<20;sum++){ for(let dx=-10;dx<=10;dx++){ let dy=sum-10-dx; let x=Math.round(player.x)+dx, y=Math.round(player.y)+dy; if(x>=0 && y>=0 && x<cols && y<rows){ let p=screen(x,y); if(p.x > -tileW && p.x < W+tileW && p.y > -tileH*3 && p.y < H+tileH*2) drawMapTile(x,y); } } }
    drawStructures();
    let home = data.structures.find(s => s.type === 'cottage');
    if (home) { let hPos = screen(home.x, home.y); let pPos = screen(player.x, player.y); let angle = Math.atan2(hPos.y - pPos.y, hPos.x - pPos.x); let dist = Math.hypot(hPos.x - pPos.x, hPos.y - pPos.y); if (dist > 150) { ctx.save(); ctx.translate(pPos.x + Math.cos(angle) * 80, pPos.y - 30 + Math.sin(angle) * 80); ctx.rotate(angle + Math.PI/2); ctx.fillStyle = 'rgba(255, 215, 0, 0.8)'; ctx.beginPath(); ctx.moveTo(0, -15); ctx.lineTo(10, 10); ctx.lineTo(-10, 10); ctx.closePath(); ctx.fill(); ctx.restore(); } }
    drawCharacter();
  } else {
    drawDungeon(); drawCharacter(); updateDungeon();
  }
  ctx.restore();
  
  if (!isSleeping && gameState === 'HUB') {
    timeOfDay += 1 / 7200;
    if (timeOfDay >= 1) timeOfDay = 0;
    if (timeOfDay > 0.6 && timeOfDay < 0.62) { isSleeping = true; $('sleep-overlay').style.display = 'flex'; setTimeout(() => { for(let y=0;y<rows;y++) for(let x=0;x<cols;x++) { let z = world[y][x]; if (z.kind === 'flower') continue; let r=Math.sin(x*127.1+y*311.7)*43758.5453; r=r-Math.floor(r); let kind='empty'; if(r<0.08) kind='tree'; else if(r<0.15) kind='logs'; else if(r<0.20) kind='rock'; else if(r<0.24) kind='fruit'; else if(r<0.26) kind='crystal'; else if(r < 0.65) kind='empty'; z.kind = kind; z.covered = (kind !== 'empty'); } let home = data.structures.find(s => s.type === 'cottage'); if (home) { player.x = home.x; player.y = home.y; player.px = home.x; player.py = home.y; player.targetX = home.x; player.targetY = home.y; } timeOfDay = 0; isSleeping = false; $('sleep-overlay').style.display = 'none'; toast('☀️ A new day begins!'); }, 3000); }
  }
  if (!isSleeping) { let icon = $('sky-indicator'); if (timeOfDay < 0.4) icon.textContent = '☀️'; else if (timeOfDay < 0.6) icon.textContent = '🌅'; else if (timeOfDay < 0.9) icon.textContent = '🌙'; else icon.textContent = '🌄'; }
  frame++; requestAnimationFrame(draw);
}

updateUI();
draw();
})();
