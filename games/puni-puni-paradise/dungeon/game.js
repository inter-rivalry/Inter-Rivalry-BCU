// --- LOAD DATA FROM MAIN GAME ---
let data = { inventory: {crystal:0, health:100}, hasSword: false };
function loadData() {
  const saved = localStorage.getItem('puniPuniSave');
  if (saved) { try { data = JSON.parse(saved); } catch(e) {} }
}
function saveData() { localStorage.setItem('puniPuniSave', JSON.stringify(data)); }
loadData();

const canvas=document.getElementById('game'),ctx=canvas.getContext('2d');
const $=id=>document.getElementById(id);
let W=0,H=0,dpr=1,frame=0;
const tileW=180,tileH=96;
const DUNGEON_SIZE = 15;

// --- DUNGEON STATE ---
let player={x:7,y:7};
let enemies = [];
let bubbles = [];
let projectiles = [];
let dungeonGrid = [];
let dungeonStarted = false;

function resize(){ dpr=Math.min(devicePixelRatio||1,2); W=window.innerWidth; H=window.innerHeight; canvas.width=W*dpr; canvas.height=H*dpr; ctx.setTransform(dpr,0,0,dpr,0,0); }
addEventListener('resize',resize); resize();

function iso(x,y){return {x:(x-y)*tileW/2,y:(x+y)*tileH/2}}
function screen(x,y){let p=iso(x-player.x,y-player.y);return {x:W/2+p.x,y:H*.53+p.y}}

// --- GENERATE MAP ---
function generateDungeon() {
  dungeonGrid = [];
  for(let y=0;y<DUNGEON_SIZE;y++){
    dungeonGrid[y]=[];
    for(let x=0;x<DUNGEON_SIZE;x++){
      if(x===0 || y===0 || x===DUNGEON_SIZE-1 || y===DUNGEON_SIZE-1) dungeonGrid[y][x] = { type: 'wall' };
      else dungeonGrid[y][x] = { type: Math.random() < 0.15 ? 'wall' : 'floor' };
    }
  }
  // Clear center
  for(let dy=-1; dy<=1; dy++) for(let dx=-1; dx<=1; dx++) dungeonGrid[7+dy][7+dx] = { type: 'floor' };
  
  // Spawn Bubbles
  for(let i=0; i<5; i++) {
    let bx, by;
    do { bx = Math.floor(Math.random()*13)+1; by = Math.floor(Math.random()*13)+1; } while(dungeonGrid[by][bx].type === 'wall' || (Math.abs(bx-7)<2 && Math.abs(by-7)<2));
    bubbles.push({ x: bx, y: by, popped: false });
  }
}
generateDungeon();

// --- INPUT ---
function move(dx,dy){
  let nx = player.x + dx, ny = player.y + dy;
  if(nx<0||ny<0||nx>=DUNGEON_SIZE||ny>=DUNGEON_SIZE)return;
  if (dungeonGrid[ny][nx].type === 'wall') return;
  
  player.x = nx; player.y = ny;

  // Check for bubble pop
  let b = bubbles.find(b => b.x === nx && b.y === ny && !b.popped);
  if (b) {
    b.popped = true;
    data.inventory.crystal += 10;
    data.inventory.health = Math.min(100, data.inventory.health + 20);
    toast('+10 💎 and ❤️ Healed!');
    saveData();
  }

  // Start combat
  if (!dungeonStarted) {
    dungeonStarted = true;
    for(let i=0; i<4; i++){ let ex = Math.floor(Math.random()*13)+1; let ey = Math.floor(Math.random()*13)+1; enemies.push({x:ex, y:ey, hp:2}); }
    toast('Slimes incoming!');
  }
}

document.querySelectorAll('[data-dir]').forEach(b=>{let act=()=>{let d=b.dataset.dir;move(d==='left'?-1:d==='right'?1:0,d==='up'?-1:d==='down'?1:0)};b.addEventListener('pointerdown',e=>{e.preventDefault();act()})});
addEventListener('keydown',e=>{let k=e.key.toLowerCase();if(['arrowup','w'].includes(k))move(0,-1);if(['arrowdown','s'].includes(k))move(0,1);if(['arrowleft','a'].includes(k))move(-1,0);if(['arrowright','d'].includes(k))move(1,0)});

// --- COMBAT ---
function updateDungeon(){
  if (enemies.length === 0 && dungeonStarted) { exitDungeon(); return; }

  let nearest = null; let minDist = 4;
  enemies.forEach(e => { let d = Math.abs(e.x - player.x) + Math.abs(e.y - player.y); if (d < minDist) { minDist = d; nearest = e; } });
  
  if (nearest && frame % 30 === 0) projectiles.push({x: player.x, y: player.y, target: nearest});

  projectiles = projectiles.filter(p => {
    if (!enemies.includes(p.target)) return false;
    p.x += Math.sign(p.target.x - p.x); p.y += Math.sign(p.target.y - p.y);
    if (p.x === p.target.x && p.y === p.target.y) { p.target.hp -= 1; return false; }
    return true;
  });

  enemies.forEach((e, i) => {
    if (e.hp <= 0) { enemies.splice(i, 1); data.inventory.crystal += 5; saveData(); return; }
    if (e.x !== player.x) e.x += Math.sign(player.x - e.x); else if (e.y !== player.y) e.y += Math.sign(player.y - e.y);
    if (e.x === player.x && e.y === player.y) {
      data.inventory.health -= 10; enemies.splice(i, 1); saveData();
      if (data.inventory.health <= 0) exitDungeon();
    }
  });
}

function draw(){
  ctx.clearRect(0,0,W,H);
  ctx.fillStyle = '#2c3e50'; ctx.fillRect(0,0,W,H);

  // Draw Grid
  for(let y=0;y<DUNGEON_SIZE;y++){
    for(let x=0;x<DUNGEON_SIZE;x++){
      let p = screen(x,y);
      if(dungeonGrid[y][x].type === 'wall') { ctx.fillStyle = '#4a4e69'; ctx.fillRect(p.x - 45, p.y - 60, 90, 80); }
      else { ctx.fillStyle = '#9a8c98'; ctx.fillRect(p.x - 45, p.y - 40, 90, 60); }
    }
  }

  // Draw Bubbles
  bubbles.forEach(b => {
    if (!b.popped) {
      let p = screen(b.x, b.y);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.4)'; 
      ctx.beginPath(); ctx.arc(p.x, p.y - 20, 30, 0, Math.PI*2); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.stroke();
    }
  });

  // Draw Player
  let pp = screen(player.x, player.y);
  ctx.fillStyle = '#ffb8d2'; ctx.beginPath(); ctx.arc(pp.x, pp.y - 20, 30, 0, Math.PI*2); ctx.fill();

  // Draw Enemies
  enemies.forEach(e => { let p = screen(e.x, e.y); ctx.fillStyle = '#e74c3c'; ctx.beginPath(); ctx.arc(p.x, p.y - 15, 20, 0, Math.PI*2); ctx.fill(); });
  
  // Draw Projectiles
  projectiles.forEach(p => { let pos = screen(p.x, p.y); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(pos.x, pos.y - 20, 8, 0, Math.PI*2); ctx.fill(); });

  // Darkness
  ctx.save(); ctx.fillStyle = 'rgba(10, 15, 30, 0.85)'; ctx.beginPath(); ctx.rect(0,0,W,H); ctx.arc(W/2, H*0.53, 250, 0, Math.PI*2, true); ctx.fill(); ctx.restore();

  updateDungeon();
  frame++; requestAnimationFrame(draw);
}

function exitDungeon() { window.parent.document.getElementById('dungeon-frame').style.display = 'none'; }
function toast(msg){ $('toast').textContent=msg;$('toast').classList.add('show'); setTimeout(()=>$('toast').classList.remove('show'),1800); }
$('btn-exit').onclick = () => { exitDungeon(); };

draw();
