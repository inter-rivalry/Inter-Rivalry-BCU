(() => {
const canvas=document.getElementById('game'),ctx=canvas.getContext('2d');
const $=id=>document.getElementById(id);
let W=0,H=0,dpr=1,started=false,soundOn=true,toastTimer=0,frame=0;
const tileW=138,tileH=74,cols=28,rows=28;

let audioCtx = null;

// --- CHARACTER SETUP ---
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
let world=[],player={x:14,y:14,px:14,py:14,dir:'down',step:0,moving:false,moveTimer:null},inventory={wood:0,stone:0,crystal:0},hut=null;

function rand(x,y){let n=Math.sin(x*127.1+y*311.7)*43758.5453;return n-Math.floor(n)}
for(let y=0;y<rows;y++){world[y]=[];for(let x=0;x<cols;x++){let r=rand(x,y),kind=r<.075?'tree':r<.145?'flower':r<.195?'rock':r<.22?'crystal':r<.285?'bush':r<.32?'logs':'empty';world[y][x]={kind,covered:true,popping:false,popAt:0,popDone:false};}}

function terrainAt(x,y){
   const pathA = Math.abs((x+y*0.58)%9-4.5)<1.15;
   const pathB = Math.abs((x-y*0.42+80)%11-5.5)<1.0;
   if(pathA || pathB) return 'dirt';
   return 'grass';
}
for(let yy=0;yy<rows;yy++) for(let xx=0;xx<cols;xx++) world[yy][xx].terrain=terrainAt(xx,yy);
world[14][14]={kind:'empty',covered:false,terrain:'grass'};

function resize(){dpr=Math.min(devicePixelRatio||1,2);W=canvas.clientWidth;H=canvas.clientHeight;canvas.width=W*dpr;canvas.height=H*dpr;ctx.setTransform(dpr,0,0,dpr,0,0)}
addEventListener('resize',resize);resize();

function iso(x,y){return {x:(x-y)*tileW/2,y:(x+y)*tileH/2}}
function screen(x,y){let p=iso(x-player.x,y-player.y);return {x:W/2+p.x,y:H*.53+p.y}}
function polygon(points,fill,stroke,lw=1){ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.lineWidth=lw;ctx.strokeStyle=stroke;ctx.stroke()}}
function roundedRect(x,y,w,h,r,fill,stroke){ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=2;ctx.stroke()}}

// --- THICK 3D BLOCKS & SUNKEN PATHS ---
function tile(x,y){
 let p=screen(x,y),z=world[y][x],halfW=tileW/2,halfH=tileH/2;
 const gap=3;
 const diamond=[{x:p.x,y:p.y-halfH+gap},{x:p.x+halfW-gap,y:p.y},{x:p.x,y:p.y+halfH-gap},{x:p.x-halfW+gap,y:p.y}];
 const dirt=z.terrain==='dirt';

 if(dirt){
   // SUNKEN DIRT PATH
   let dy = 12; // Push dirt down to create depth
   const sunkenDiamond=[
     {x:p.x,y:p.y-halfH+gap+dy},
     {x:p.x+halfW-gap,y:p.y+dy},
     {x:p.x,y:p.y+halfH-gap+dy},
     {x:p.x-halfW+gap,y:p.y+dy}
   ];
   
   // Dirt side walls (showing the drop)
   polygon([{x:p.x-halfW+gap,y:p.y+dy},{x:p.x,y:p.y+halfH-gap+dy},{x:p.x,y:p.y+halfH-gap},{x:p.x-halfW+gap,y:p.y}], '#a88652', '#8c6c3d');
   polygon([{x:p.x,y:p.y+halfH-gap+dy},{x:p.x+halfW-gap,y:p.y+dy},{x:p.x+halfW-gap,y:p.y},{x:p.x,y:p.y+halfH-gap}], '#8c6c3d', '#73552e');
   
   // Dirt top
   polygon(sunkenDiamond, '#d1b078', '#b89556', 1);
 } else {
   // THICK 3D GRASS BLOCK
   const depth = 22; // Thickness of the grass block
   
   // Left side (darker green)
   polygon([{x:p.x-halfW,y:p.y},{x:p.x,y:p.y+halfH},{x:p.x,y:p.y+halfH+depth},{x:p.x-halfW,y:p.y+depth}], '#6b9e46', '#588537');
   // Right side (darkest green)
   polygon([{x:p.x,y:p.y+halfH},{x:p.x+halfW,y:p.y},{x:p.x+halfW,y:p.y+depth},{x:p.x,y:p.y+halfH+depth}], '#538236', '#416b28');
   
   // Top grass face
   polygon(diamond, '#8cd166', '#70b04c', 1.5);
   
   // Scalloped edge lip
   ctx.strokeStyle='#9ee076';ctx.lineWidth=4;ctx.beginPath();
   ctx.moveTo(p.x-halfW+6,p.y+2);ctx.lineTo(p.x-25,p.y+halfH-4);
   ctx.lineTo(p.x,p.y+halfH-2);ctx.lineTo(p.x+25,p.y+halfH-4);ctx.lineTo(p.x+halfW-6,p.y+2);
   ctx.stroke();
 }

 if(z.covered){
   if(z.kind!=='empty') drawObject(p,z.kind,x,y);
   drawBubble(p,z);
   if(z.popping) drawPopBurst(p,z);
   return;
 }
 drawObject(p,z.kind,x,y);
}

// --- GLASS DOME BUBBLE ---
function drawBubble(p, z){
  const hw = tileW/2 - 8; 
  const domeHeight = 55; 
  
  let progress = z.popping ? Math.min(1,(performance.now()-z.popAt)/520) : 0;
  let scale = z.popping ? Math.max(0.01, (1 - progress) * (1 + Math.sin(progress * Math.PI) * 0.2)) : 1;

  ctx.save();
  ctx.translate(p.x, p.y); // Anchor exactly at center of tile
  ctx.scale(scale, scale);

  // 1. The Dome Base (perfect hemisphere)
  ctx.beginPath();
  ctx.ellipse(0, 0, hw, domeHeight, 0, Math.PI, Math.PI * 2);
  ctx.lineTo(hw, 0);
  ctx.ellipse(0, 0, hw, domeHeight * 0.3, 0, 0, Math.PI, true);
  ctx.lineTo(-hw, 0);
  ctx.closePath();

  // Glass Fill
  const glassGrad = ctx.createLinearGradient(-hw, -domeHeight, hw, 0);
  glassGrad.addColorStop(0, 'rgba(255, 255, 255, 0.5)');
  glassGrad.addColorStop(0.5, 'rgba(200, 255, 255, 0.2)');
  glassGrad.addColorStop(1, 'rgba(150, 220, 255, 0.4)');
  ctx.fillStyle = glassGrad;
  ctx.fill();

  // 2. Thick White Rim
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.lineWidth = 3;
  ctx.stroke();

  // 3. Bright Glossy Highlight
  ctx.beginPath();
  ctx.ellipse(-hw*0.4, -domeHeight*0.5, hw*0.25, domeHeight*0.2, -0.5, 0, Math.PI*2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
  ctx.fill();

  // 4. Rainbow Glitter
  if (!z.popping) {
    const t = performance.now() * 0.001;
    for (let i = 0; i < 8; i++){
      const seed = i * 12.9898 + 78.233;
      const n1 = Math.sin(seed) * 43758.5453; const rx1 = n1 - Math.floor(n1);
      const n2 = Math.sin(seed + 3.1) * 43758.5453; const ry1 = n2 - Math.floor(n2);

      const gx = (rx1 - 0.5) * hw * 1.5;
      const gy = -ry1 * domeHeight * 0.9;

      const tw = 0.5 + 0.5 * Math.sin(t * 3 + i * 1.7);
      const hue = (t * 60 + i * 40) % 360;

      ctx.save();
      ctx.globalAlpha = 0.4 + tw * 0.6;
      ctx.fillStyle = `hsl(${hue}, 100%, 80%)`;
      ctx.beginPath();
      ctx.arc(gx, gy, 1.5 + tw * 1.5, 0, Math.PI*2);
      ctx.fill();
      ctx.restore();
    }
  }
  ctx.restore();
}

function drawPopBurst(p, z){
  const t = Math.min(1, (performance.now() - z.popAt) / 520);

  const ringR = 8 + t * 52;
  ctx.save();
  ctx.globalAlpha = (1 - t) * 0.9;
  ctx.strokeStyle = `hsl(${(t*300)%360}, 100%, 80%)`;
  ctx.lineWidth = 3 * (1 - t) + 0.5;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, ringR, ringR * 0.5, 0, 0, Math.PI*2);
  ctx.stroke();
  ctx.restore();

  const N = 16;
  for (let i = 0; i < N; i++){
    const a = (i / N) * Math.PI * 2;
    const speed = 30 + (i % 3) * 14;
    const vx = Math.cos(a) * speed;
    const vy = Math.sin(a) * speed * 0.55 - 20;
    const px = p.x + vx * t;
    const py = p.y - 6 + vy * t + 60 * t * t;
    const r = (1 - t) * 3.5 + 0.5;
    const hue = (i * 40 + t * 200) % 360;

    ctx.save();
    ctx.globalAlpha = 1 - t;
    ctx.fillStyle = `hsl(${hue}, 100%, 75%)`;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI*2);
    ctx.fill();
    ctx.restore();
  }
}

function drawObject(p,kind,x,y){
  let bob=Math.sin(frame*.045+x+y)*1.5;
  ctx.save();ctx.translate(p.x,p.y-14+bob);
  if(kind==='tree'){ctx.fillStyle='#8b623e';roundedRect(-8,-53,16,50,6,'#9a6b42','#70492f');ctx.fillStyle='#267e4a';ctx.beginPath();ctx.arc(0,-69,31,0,Math.PI*2);ctx.fill();ctx.fillStyle='#39a95e';ctx.beginPath();ctx.arc(-13,-80,22,0,Math.PI*2);ctx.arc(13,-82,21,0,Math.PI*2);ctx.fill();ctx.fillStyle='#8ce879';ctx.beginPath();ctx.arc(-9,-89,8,0,Math.PI*2);ctx.fill();}
  if(kind==='flower'){ctx.fillStyle='#338e50';ctx.fillRect(-2,-28,4,28);ctx.fillStyle='#ffdc68';for(let a=0;a<6;a++){let an=a*Math.PI/3;ctx.beginPath();ctx.arc(Math.cos(an)*9,-35+Math.sin(an)*9,6,0,Math.PI*2);ctx.fillStyle='#fff9e8';ctx.fill();}ctx.beginPath();ctx.arc(0,-35,5,0,Math.PI*2);ctx.fillStyle='#f5c94d';ctx.fill();}
  if(kind==='rock'||kind==='crystal'){if(kind==='rock'){polygon([{x:-20,y:-5},{x:-13,y:-27},{x:7,y:-34},{x:23,y:-17},{x:17,y:0}], '#9aa4a1','#697a72',2)}else{polygon([{x:0,y:-46},{x:18,y:-20},{x:12,y:0},{x:-12,y:0},{x:-18,y:-20}], '#76f4ee','#eaffff',2);polygon([{x:0,y:-46},{x:0,y:0},{x:12,y:0},{x:18,y:-20}], '#41b8ce')}}
  if(kind==='bush'){ctx.fillStyle='#318e51';[-13,0,13].forEach((v,i)=>{ctx.beginPath();ctx.arc(v,-13-(i===1?8:0),17,0,Math.PI*2);ctx.fill()});ctx.fillStyle='#8be26e';ctx.beginPath();ctx.arc(-6,-23,6,0,Math.PI*2);ctx.fill()}
  if(kind==='logs'){ctx.save();ctx.rotate(-.3);roundedRect(-23,-20,46,15,7,'#98623a','#70472b');ctx.beginPath();ctx.arc(22,-12,7,0,Math.PI*2);ctx.fillStyle='#d7b276';ctx.fill();ctx.strokeStyle='#94633b';ctx.stroke();ctx.restore()}
  ctx.restore();
}

// --- HUGE CHARACTER WITH SHADOW ---
function drawCharacter(){
  const style = characters.find(c => c.id === activeCharacter) || characters[0];
  let p = screen(player.x, player.y);
  let bob = player.moving ? Math.abs(Math.sin(player.step))*3 : Math.sin(frame*.05)*1.5;
  
  ctx.save();
  // Shift up so feet are centered on the tile
  ctx.translate(p.x, p.y - 20 - bob); 
  
  // Soft drop shadow (like the picture)
  ctx.fillStyle = 'rgba(30, 50, 30, 0.3)';
  ctx.beginPath(); 
  ctx.ellipse(0, 22, 28, 10, 0, 0, Math.PI*2); 
  ctx.fill();
  ctx.fillStyle = 'rgba(30, 50, 30, 0.15)';
  ctx.beginPath(); 
  ctx.ellipse(0, 24, 16, 6, 0, 0, Math.PI*2); 
  ctx.fill();
  
  const img = charImages[style.id];
  if (img) {
    // HUGE: Almost 2.5 blocks tall (tile height is 74)
    const dw = 160; 
    const dh = 190; 
    
    // Draw anchored at the feet
    ctx.drawImage(img, -dw/2, 22-dh, dw, dh);
  } else {
    ctx.fillStyle = style.color;
    ctx.beginPath(); ctx.arc(0, 0, 20, 0, Math.PI*2); ctx.fill();
  }
  
  ctx.restore();
}

function draw(){
  ctx.clearRect(0,0,W,H);
  let sky=ctx.createLinearGradient(0,0,0,H);sky.addColorStop(0,'#c5edff');sky.addColorStop(.42,'#d9edc0');sky.addColorStop(1,'#b8d985');ctx.fillStyle=sky;ctx.fillRect(0,0,W,H);
  ctx.fillStyle='#b9a56a';ctx.globalAlpha=.16;ctx.fillRect(0,H*.36,W,H*.64);ctx.globalAlpha=1;
  ctx.fillStyle='#fff9';for(let i=0;i<5;i++){let x=(i*239+frame*.12)%(W+100)-50;ctx.beginPath();ctx.arc(x,100+(i%2)*45,18,0,Math.PI*2);ctx.arc(x+18,96+(i%2)*45,24,0,Math.PI*2);ctx.fill()}
  let visible=Math.ceil(Math.max(W/tileW,H/tileH)*1.1)+2;
  for(let sum=0;sum<visible*2;sum++){for(let dx=-visible;dx<=visible;dx++){let dy=sum-visible-dx;let x=Math.round(player.x)+dx,y=Math.round(player.y)+dy;if(x>=0&&y>=0&&x<cols&&y<rows){let p=screen(x,y);if(p.x>-tileW&&p.x<W+tileW&&p.y>-tileH*3&&p.y<H+tileH*2)tile(x,y)}}}
  drawHut();drawCharacter();frame++;requestAnimationFrame(draw);
}

function drawHut(){
  if(!hut)return;let p=screen(hut.x,hut.y);ctx.save();ctx.translate(p.x,p.y-34);
  polygon([{x:-60,y:0},{x:0,y:34},{x:60,y:0},{x:0,y:-34}],'#9b744d','#62452f',3);
  polygon([{x:-48,y:-4},{x:0,y:22},{x:0,y:-35},{x:-48,y:-61}],'#c58a55','#704a31',3);
  polygon([{x:0,y:22},{x:48,y:-4},{x:48,y:-61},{x:0,y:-35}],'#a96d45','#704a31',3);
  polygon([{x:-57,y:-60},{x:0,y:-98},{x:57,y:-60},{x:0,y:-25}],'#874d48','#59343a',3);
  polygon([{x:-15,y:11},{x:0,y:19},{x:0,y:-26},{x:-15,y:-34}],'#654632','#3e2b25',2);
  polygon([{x:15,y:-20},{x:34,y:-30},{x:34,y:-48},{x:15,y:-38}],'#9ee6ed','#fff4d2',2);
  ctx.restore();
}

function toast(msg){
  $('toast').textContent=msg;$('toast').classList.add('show');
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),1800);
}

function renderShop(){
 $('shop-diamonds').textContent=inventory.crystal;
 $('character-list').innerHTML='';
 
 characters.forEach(c=>{
  const owned=ownedCharacters.includes(c.id), active=activeCharacter===c.id;
  const card=document.createElement('div');
  card.className='character-card';
  
  card.innerHTML = `
    <div class="character-avatar" style="
      background-image: url('images/${c.id}.png'); 
    "></div>
    <b>${c.name}</b>
    <small>${active?'Currently selected':owned?'Unlocked':'💎 '+c.price+' diamonds'}</small>
  `;
  
  const btn=document.createElement('button');
  btn.textContent=active?'Selected':owned?'Use character':'Unlock';
  btn.disabled=active;
  
  btn.onclick=()=>{
    if(owned){ activeCharacter=c.id; toast(c.name+' selected!'); }
    else if(inventory.crystal>=c.price){
      inventory.crystal-=c.price; 
      ownedCharacters.push(c.id); 
      activeCharacter=c.id; 
      toast(c.name+' unlocked!');
    } else {
      toast('You need more diamonds!');
    }
    updateUI(); renderShop();
  };
  
  card.appendChild(btn);
  $('character-list').appendChild(card);
 });
}

$('shop-open').onclick=()=>{renderShop();$('shop').classList.add('open')};
$('shop-close').onclick=()=>$('shop').classList.remove('open');
function updateUI(){$('wood').textContent=inventory.wood;$('stone').textContent=inventory.stone;$('crystal').textContent=inventory.crystal;$('build').disabled=!(inventory.wood>=20&&inventory.stone>=8)||!!hut}

function popAt(x,y){
  let z=world[y]?.[x];if(!z||!z.covered||z.popping)return;
  let dist=Math.abs(x-player.x)+Math.abs(y-player.y);if(dist>2){toast('Explore a little closer first!');return}
  
  z.popping=true;z.popAt=performance.now();
  
  if(soundOn){
    try{
      if(!audioCtx) audioCtx = new (window.AudioContext||window.webkitAudioContext)();
      let o=audioCtx.createOscillator(),g=audioCtx.createGain();
      o.type='sine';o.frequency.setValueAtTime(780,audioCtx.currentTime);o.frequency.exponentialRampToValueAtTime(190,audioCtx.currentTime+.22);
      g.gain.setValueAtTime(.13,audioCtx.currentTime);g.gain.exponentialRampToValueAtTime(.001,audioCtx.currentTime+.25);
      o.connect(g);g.connect(audioCtx.destination);o.start();o.stop(audioCtx.currentTime+.26);
    }catch(e){}
  }

  setTimeout(()=>{
    if(!z.popping)return;
    const foundKind=z.kind;
    z.covered=false;z.popping=false;z.popDone=true;
    const rewards={tree:['wood',2,'Wood'],logs:['wood',2,'Wood'],rock:['stone',1,'Stone'],crystal:['crystal',1,'Crystal'],bush:['wood',1,'Wood'],flower:['crystal',1,'Flower petals']};
    if(rewards[foundKind]){
      let [k,n,label]=rewards[foundKind];
      inventory[k]+=n;
      toast('✦ Collected '+label+' ×'+n);
    }else{
      toast('A quiet patch of grass 🌱');
    }
    z.kind='empty';
    updateUI();
  },520);
}

function move(dx,dy){
  if(!started)return;
  let nx=player.x+dx,ny=player.y+dy;
  if(nx<0||ny<0||nx>=cols||ny>=rows)return;
  player.dir=dx<0?'left':dx>0?'right':dy<0?'up':'down';
  
  if(world[ny][nx].covered){popAt(nx,ny);return}
  
  player.x=nx;player.y=ny;
  player.moving=true;player.step+=1.3;
  
  clearTimeout(player.moveTimer);
  player.moveTimer=setTimeout(()=>player.moving=false,170);
}

document.querySelectorAll('[data-dir]').forEach(b=>{let act=()=>{let d=b.dataset.dir;move(d==='left'?-1:d==='right'?1:0,d==='up'?-1:d==='down'?1:0)};b.addEventListener('pointerdown',e=>{e.preventDefault();act()})});
addEventListener('keydown',e=>{let k=e.key.toLowerCase();if(['arrowup','w'].includes(k))move(0,-1);if(['arrowdown','s'].includes(k))move(0,1);if(['arrowleft','a'].includes(k))move(-1,0);if(['arrowright','d'].includes(k))move(1,0)});
canvas.addEventListener('pointerdown',e=>{if(!started)return;let rect=canvas.getBoundingClientRect(),mx=e.clientX-rect.left,my=e.clientY-rect.top;let best=null,bd=Infinity;for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){let p=screen(x,y),d=Math.hypot((mx-p.x)/1.2,my-(p.y-12));if(d<bd){bd=d;best={x,y}}}if(best&&bd<85){let dx=best.x-player.x,dy=best.y-player.y;if(world[best.y][best.x].covered)popAt(best.x,best.y);else if(Math.abs(dx)+Math.abs(dy)===1)move(dx,dy)}});
$('start').onclick=()=>{$('start-screen').style.display='none';started=true;toast('Welcome to your little paradise!')};
$('build').onclick=()=>{if(inventory.wood>=20&&inventory.stone>=8&&!hut){inventory.wood-=20;inventory.stone-=8;hut={x:player.x,y:player.y};toast('🏡 Your little cottage is ready!');updateUI()}};
$('sound').onclick=()=>{soundOn=!soundOn;$('sound').textContent=soundOn?'♫':'♪';toast(soundOn?'Sound on':'Sound off')};
updateUI();draw();
})();
