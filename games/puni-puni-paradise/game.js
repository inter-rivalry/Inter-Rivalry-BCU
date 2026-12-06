(() => {
const canvas=document.getElementById('game'),ctx=canvas.getContext('2d');
const $=id=>document.getElementById(id);
let W=0,H=0,dpr=1,soundOn=true,toastTimer=0,frame=0;
const tileW=180,tileH=96,cols=28,rows=28;

// --- GAME STATE ---
let inventory = {wood:0, stone:0, crystal:0, health:100};
let hasSword = false;
let hasWalls = 0;
let placedWalls = []; 

const characters = [
  {id:'zen',  name:'ZEN',  price:0,  color:'#2688e8'},
  {id:'luna', name:'LUNA', price:35, color:'#2379d5'}
];
const charImages = {};
characters.forEach(c => {
  const img = new Image();
  img.src = `images/${c.id}.png`; 
  img.onload = () => { charImages[c.id] = img; };
});

let ownedCharacters=['zen'];
let activeCharacter='zen';
let world=[],player={x:14,y:15,px:14,py:15,targetX:14,targetY:15,walkProgress:1,dir:'down',step:0,moving:false};

// Init World
for(let y=0;y<rows;y++){world[y]=[];for(let x=0;x<cols;x++){let r=Math.sin(x*127.1+y*311.7)*43758.5453; r=r-Math.floor(r); let kind=r<.075?'tree':r<.145?'flower':r<.195?'rock':r<.22?'crystal':r<.285?'bush':r<.32?'logs':'empty';world[y][x]={kind,covered:true,popping:false,popAt:0,popDone:false};}}
for(let yy=0;yy<rows;yy++) for(let xx=0;xx<cols;xx++) world[yy][xx].terrain = (Math.abs((xx+yy*0.58)%9-4.5)<1.15 || Math.abs((xx-yy*0.42+80)%11-5.5)<1.0) ? 'dirt' : 'grass';
world[14][14]={kind:'empty',covered:false,terrain:'grass'};
world[14][15]={kind:'empty',covered:false,terrain:'grass'};

function resize(){
  dpr=Math.min(devicePixelRatio||1,2); 
  W=window.innerWidth; H=window.innerHeight;
  canvas.width=W*dpr; canvas.height=H*dpr; ctx.setTransform(dpr,0,0,dpr,0,0);
}
addEventListener('resize',resize); resize();

function iso(x,y){return {x:(x-y)*tileW/2,y:(x+y)*tileH/2}}
function screen(x,y){let p=iso(x-player.x,y-player.y);return {x:W/2+p.x,y:H*.53+p.y}}
function polygon(points,fill,stroke,lw=1){ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.lineWidth=lw;ctx.strokeStyle=stroke;ctx.stroke()}}

function tile(x,y){
 let p=screen(x,y),z=world[y][x],halfW=tileW/2,halfH=tileH/2;
 const gap=3; const diamond=[{x:p.x,y:p.y-halfH+gap},{x:p.x+halfW-gap,y:p.y},{x:p.x,y:p.y+halfH-gap},{x:p.x-halfW+gap,y:p.y}];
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
 }

 if(z.covered){
   if(z.kind!=='empty') drawObject(p,z.kind,x,y);
   drawBubble(p,z);
   if(z.popping) drawPopBurst(p,z);
   return;
 }
 drawObject(p,z.kind,x,y);
}

function drawBubble(p, z){
  const hw = tileW/2 - 15, domeHeight = 52; 
  let progress = z.popping ? Math.min(1,(performance.now()-z.popAt)/520) : 0;
  let scaleX = 1, scaleY = 1;
  if (z.popping) {
    if (progress < 0.15) { scaleX = 1 + progress * 2; scaleY = 1 + progress * 0.5; } 
    else { scaleX = Math.max(0, 1.3 * (1 - (progress - 0.15) / 0.85)); scaleY = Math.max(0, 1.1 * (1 - (progress - 0.15) / 0.85)); }
  }
  ctx.save(); ctx.translate(p.x, p.y); ctx.scale(scaleX, scaleY);
  ctx.beginPath(); ctx.ellipse(0, 0, hw, domeHeight, 0, Math.PI, Math.PI * 2); ctx.lineTo(hw, 0); ctx.ellipse(0, 0, hw, domeHeight * 0.3, 0, 0, Math.PI, true); ctx.lineTo(-hw, 0); ctx.closePath();
  const glassGrad = ctx.createLinearGradient(-hw, -domeHeight, hw, 0);
  glassGrad.addColorStop(0, 'rgba(255, 255, 255, 0.6)'); glassGrad.addColorStop(0.5, 'rgba(200, 255, 255, 0.1)'); glassGrad.addColorStop(1, 'rgba(150, 220, 255, 0.3)');
  ctx.fillStyle = glassGrad; ctx.fill(); ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)'; ctx.lineWidth = 4; ctx.stroke();
  if (!z.popping) {
    ctx.beginPath(); ctx.ellipse(-hw*0.4, -domeHeight*0.5, hw*0.3, domeHeight*0.2, -0.4, 0, Math.PI*2); ctx.fillStyle = 'rgba(255, 255, 255, 0.9)'; ctx.fill();
    const t = performance.now() * 0.001;
    for (let i = 0; i < 5; i++){
      const seed = i * 12.9898 + 78.233; const n1 = Math.sin(seed) * 43758.5453; const rx1 = n1 - Math.floor(n1); const n2 = Math.sin(seed + 3.1) * 43758.5453; const ry1 = n2 - Math.floor(n2);
      const gx = (rx1 - 0.5) * hw * 1.2; const gy = -ry1 * domeHeight * 0.8; const tw = 0.5 + 0.5 * Math.sin(t * 3 + i * 1.7); const hue = (t * 60 + i * 40) % 360;
      ctx.save(); ctx.globalAlpha = 0.4 + tw * 0.6; ctx.fillStyle = `hsl(${hue}, 100%, 80%)`; ctx.beginPath(); ctx.arc(gx, gy, 2 + tw * 2, 0, Math.PI*2); ctx.fill(); ctx.restore();
    }
  }
  ctx.restore();
}

function drawPopBurst(p, z){
  const t = Math.min(1, (performance.now() - z.popAt) / 520); if (t >= 1) return;
  if (t < 0.2) { ctx.save(); ctx.globalAlpha = 1 - (t / 0.2); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(p.x, p.y - 20, 40 + t * 100, 0, Math.PI*2); ctx.fill(); ctx.restore(); }
  const ringR = 8 + t * 70;
  ctx.save(); ctx.globalAlpha = (1 - t) * 0.8; ctx.strokeStyle = `hsl(${(t*400)%360}, 100%, 80%)`; ctx.lineWidth = 5 * (1 - t);
  ctx.beginPath(); ctx.ellipse(p.x, p.y, ringR, ringR * 0.5, 0, 0, Math.PI*2); ctx.stroke(); ctx.restore();
  const N = 24; for (let i = 0; i < N; i++){
    const a = (i / N) * Math.PI * 2; const speed = 40 + Math.random() * 80; const vx = Math.cos(a) * speed; const vy = Math.sin(a) * speed * 0.6 - 40; const px = p.x + vx * t; const py = p.y - 20 + vy * t + 100 * t * t; const r = (1 - t) * 4 + 1; const hue = (i * 15 + t * 300) % 360;
    ctx.save(); ctx.globalAlpha = 1 - t; ctx.fillStyle = `hsl(${hue}, 100%, 75%)`; ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI*2); ctx.fill();
    ctx.restore();
  }
}

function drawObject(p,kind,x,y){
  let bob=Math.sin(frame*.045+x+y)*3;
  ctx.save(); ctx.translate(p.x, p.y - 25 + bob); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.shadowColor = 'rgba(0,0,0,0.3)'; ctx.shadowBlur = 4; ctx.shadowOffsetY = 4;
  if(kind==='tree'){ ctx.font = '65px Arial'; ctx.fillText('🌳', 0, -15); }
  if(kind==='flower'){ ctx.font = '40px Arial'; ctx.fillText('🌼', 0, 0); }
  if(kind==='rock' || kind==='crystal'){ ctx.font = '55px Arial'; ctx.fillText('💎', 0, -5); }
  if(kind==='bush'){ ctx.font = '45px Arial'; ctx.fillText('🌿', 0, 0); }
  if(kind==='logs'){ ctx.font = '50px Arial'; ctx.fillText('🪵', 0, -5); }
  ctx.restore();
}

function drawStructures(){
  placedWalls.forEach(w => {
    let p = screen(w.x, w.y); let height = 35;
    ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.beginPath(); ctx.ellipse(p.x, p.y, 30, 15, 0, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle = '#95a5a6'; ctx.strokeStyle = '#7f8c8d'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.rect(p.x - 25, p.y - height, 50, height); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#bdc3c7'; ctx.fillRect(p.x - 20, p.y - height + 5, 15, 10); ctx.fillRect(p.x + 5, p.y - height + 5, 15, 10); ctx.fillRect(p.x - 10, p.y - height + 20, 25, 10);
  });
}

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
  if (hasSword) { ctx.font = '40px Arial'; ctx.textAlign = 'right'; ctx.fillText('🗡️', 45, 10); }
  ctx.restore();
}

function draw(){
  ctx.clearRect(0,0,W,H);
  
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
  drawCharacter();
  
  frame++;
  requestAnimationFrame(draw);
}

function toast(msg){ $('toast').textContent=msg;$('toast').classList.add('show'); clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),1800); }

function updateUI(){
  $('health').textContent=inventory.health; $('wood').textContent=inventory.wood; $('stone').textContent=inventory.stone; $('crystal').textContent=inventory.crystal;
  $('btn-attack').style.display = hasSword ? 'inline-block' : 'none';
  $('craft-sword').disabled = !(inventory.wood>=10 && !hasSword);
  $('craft-wall').disabled = !(inventory.stone>=5);
}

function popAt(x,y){
  let z=world[y]?.[x];if(!z||!z.covered||z.popping)return;
  let dist=Math.abs(x-player.x)+Math.abs(y-player.y);if(dist>2){toast('Explore a little closer first!');return}
  z.popping=true;z.popAt=performance.now(); 
  setTimeout(()=>{
    if(!z.popping)return;
    const foundKind=z.kind; z.covered=false;z.popping=false;z.popDone=true;
    const rewards={tree:['wood',2,'Wood'],logs:['wood',2,'Wood'],rock:['stone',1,'Stone'],crystal:['crystal',1,'Crystal'],bush:['wood',1,'Wood'],flower:['crystal',1,'Flower petals']};
    if(rewards[foundKind]){ let [k,n,label]=rewards[foundKind]; inventory[k]+=n; toast('✦ Collected '+label+' ×'+n); } else { toast('A quiet patch of grass 🌱'); }
    z.kind='empty'; updateUI();
  },520);
}

function move(dx,dy){
  if(player.walkProgress < 1) return;
  let nx=player.x+dx,ny=player.y+dy; if(nx<0||ny<0||nx>=cols||ny>=rows)return;
  player.dir=dx<0?'left':dx>0?'right':dy<0?'up':'down';
  if (placedWalls.some(w => w.x === nx && w.y === ny)) { toast('🧱 A wall blocks your path!'); return; }
  if(world[ny][nx].covered){popAt(nx,ny);return}
  player.px = player.x; player.py = player.y; player.targetX = nx; player.targetY = ny; player.walkProgress = 0; player.moving = true;
}

// Menu Logic (Simplified)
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
$('btn-dungeon').onclick=()=>{ toast('Dungeon coming soon!'); };

$('craft-sword').onclick=()=>{ if(inventory.wood>=10 && !hasSword){ inventory.wood-=10; hasSword=true; toast('🗡️ Sword crafted!'); updateUI(); $('panel-craft').classList.remove('open'); } };
$('craft-wall').onclick=()=>{ if(inventory.stone>=5){ inventory.stone-=5; hasWalls++; toast('🧱 Wall crafted!'); updateUI(); $('panel-craft').classList.remove('open'); } };
$('btn-attack').onclick=()=>{ toast('Swing!'); };

document.querySelectorAll('[data-dir]').forEach(b=>{let act=()=>{let d=b.dataset.dir;move(d==='left'?-1:d==='right'?1:0,d==='up'?-1:d==='down'?1:0)};b.addEventListener('pointerdown',e=>{e.preventDefault();act()})});
addEventListener('keydown',e=>{let k=e.key.toLowerCase();if(['arrowup','w'].includes(k))move(0,-1);if(['arrowdown','s'].includes(k))move(0,1);if(['arrowleft','a'].includes(k))move(-1,0);if(['arrowright','d'].includes(k))move(1,0)});
canvas.addEventListener('pointerdown',e=>{let rect=canvas.getBoundingClientRect(),mx=e.clientX-rect.left,my=e.clientY-rect.top;let best=null,bd=Infinity;for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){let p=screen(x,y),d=Math.hypot((mx-p.x)/1.2,my-(p.y-12));if(d<bd){bd=d;best={x,y}}}if(best&&bd<85){let dx=best.x-player.x,dy=best.y-player.y;if(world[best.y][best.x].covered)popAt(best.x,best.y);else if(Math.abs(dx)+Math.abs(dy)===1)move(dx,dy)}});

// Global function for shop button
window.buyChar = (id, price) => {
  if(inventory.crystal >= price) {
    inventory.crystal -= price;
    ownedCharacters.push(id);
    activeCharacter = id;
    toast('Character unlocked!');
    updateUI();
    $('btn-shop').click(); // Refresh shop UI
  } else {
    toast('Not enough diamonds!');
  }
};

updateUI();
draw();
})();
