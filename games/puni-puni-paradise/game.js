(() => {
const canvas=document.getElementById('game'),ctx=canvas.getContext('2d');
const $=id=>document.getElementById(id);
let W=0,H=0,dpr=1,started=false,soundOn=true,toastTimer=0,frame=0;
const tileW=138,tileH=74,cols=28,rows=28;
const characters=[
 {id:'zen',name:'ZEN',emoji:'🧑🏻‍🎤',hair:'#18233f',coat:'#2688e8',price:0},
 {id:'luna',name:'LUNA',emoji:'👩🏻‍🎤',hair:'#152b55',coat:'#2379d5',price:35},
 {id:'kai',name:'KAI',emoji:'🧑🏼‍🎤',hair:'#e5e4f6',coat:'#a99be8',price:50}
];
let ownedCharacters=[];
let activeCharacter=characters[Math.floor(Math.random()*characters.length)].id;
ownedCharacters=[activeCharacter];
let world=[],player={x:14,y:14,px:14,py:14,dir:'down',step:0,moving:false},inventory={wood:0,stone:0,crystal:0},hut=null;
const kinds=['tree','flower','rock','crystal','bush','logs','empty'];
function rand(x,y){let n=Math.sin(x*127.1+y*311.7)*43758.5453;return n-Math.floor(n)}
for(let y=0;y<rows;y++){world[y]=[];for(let x=0;x<cols;x++){let r=rand(x,y),kind=r<.075?'tree':r<.145?'flower':r<.195?'rock':r<.22?'crystal':r<.285?'bush':r<.32?'logs':'empty';world[y][x]={kind,covered:true,popping:false,popAt:0,popDone:false,resource:false};}}
// Terrain layout: raised grassy platforms separated by warm earth paths,
 // with irregular clusters rather than a continuous chessboard.
 function terrainAt(x,y){
   const pathA = Math.abs((x+y*0.58)%9-4.5)<1.05;
   const pathB = Math.abs((x-y*0.42+80)%11-5.5)<0.9;
   const patch = (Math.sin(x*.31)+Math.cos(y*.27)+Math.sin((x+y)*.19))>.15;
   if(pathA || pathB) return 'dirt';
   return patch ? 'grass' : 'moss';
 }
 for(let yy=0;yy<rows;yy++) for(let xx=0;xx<cols;xx++) world[yy][xx].terrain=terrainAt(xx,yy);
 world[14][14]={kind:'empty',covered:false,terrain:'grass'};
function resize(){dpr=Math.min(devicePixelRatio||1,2);W=canvas.clientWidth;H=canvas.clientHeight;canvas.width=W*dpr;canvas.height=H*dpr;ctx.setTransform(dpr,0,0,dpr,0,0)}
addEventListener('resize',resize);resize();
function iso(x,y){return {x:(x-y)*tileW/2,y:(x+y)*tileH/2}}
function screen(x,y){let p=iso(x-player.x,y-player.y);return {x:W/2+p.x,y:H*.53+p.y}}
function polygon(points,fill,stroke,lw=1){ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.lineWidth=lw;ctx.strokeStyle=stroke;ctx.stroke()}}
function roundedRect(x,y,w,h,r,fill,stroke){ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=2;ctx.stroke()}}
function tile(x,y){
 let p=screen(x,y),z=world[y][x],halfW=tileW/2,halfH=tileH/2;
 const gap=5;const diamond=[{x:p.x,y:p.y-halfH+gap},{x:p.x+halfW-gap,y:p.y},{x:p.x,y:p.y+halfH-gap},{x:p.x-halfW+gap,y:p.y}];
 const dirt=z.terrain==='dirt',moss=z.terrain==='moss';
 // Dirt paths are flat ochre earth; grass platforms are raised blocks with visible sides.
 if(dirt){
   polygon(diamond,'#c9b36d','#a58d4f',1.2);
   ctx.save();ctx.globalAlpha=.24;ctx.fillStyle='#f4df9a';
   for(let i=0;i<5;i++){let ox=(rand(x+i,y)*70)-35,oy=(rand(y,x+i)*24)-12;ctx.beginPath();ctx.ellipse(p.x+ox,p.y+oy,3,1.5,-.3,0,Math.PI*2);ctx.fill()}ctx.restore();
 }else{
   const side= z.terrain==='moss' ? '#8d984d':'#a5a34b';
   polygon([{x:p.x-halfW,y:p.y},{x:p.x,y:p.y+halfH},{x:p.x,y:p.y+halfH+15},{x:p.x-halfW,y:p.y+15}],side,'#8e9141');
   polygon([{x:p.x,y:p.y+halfH},{x:p.x+halfW,y:p.y},{x:p.x+halfW,y:p.y+15},{x:p.x,y:p.y+halfH+15}], '#6d9e42','#59863b');
   polygon(diamond,moss?'#80bd58':'#76c957',moss?'#639d48':'#4b9d4e',1.5);
   // scalloped grassy lip on the front edge gives the raised block a soft anime-game look
   ctx.strokeStyle='#b0ed70';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(p.x-halfW+8,p.y+2);ctx.lineTo(p.x-25,p.y+halfH-4);ctx.lineTo(p.x,p.y+halfH-2);ctx.lineTo(p.x+25,p.y+halfH-4);ctx.lineTo(p.x+halfW-8,p.y+2);ctx.stroke();
 }
 if(z.covered){
   if(z.kind!=='empty') drawObject(p,z.kind,x,y);
   drawBubble(p,z);
   if(z.popping) drawPopBurst(p,z);
   return;
 }
 drawObject(p,z.kind,x,y);
}
function drawBubble(p,z){let cx=p.x,cy=p.y-14,rx=tileW*.47,ry=tileH*1.02;
 let progress=z.popping?Math.min(1,(performance.now()-z.popAt)/460):0;
 let scale=z.popping?Math.max(.02,1-progress*1.08):1;
 ctx.save();ctx.translate(cx,cy);ctx.scale(scale,scale);ctx.translate(-cx,-cy);
 // soft glass shadow and dome, bubble spans nearly entire tile
 ctx.save();ctx.shadowColor='#dfffff99';ctx.shadowBlur=12;
 let g=ctx.createRadialGradient(cx-rx*.38,cy-ry*.55,3,cx,cy,rx*1.12);g.addColorStop(0,'#ffffffa8');g.addColorStop(.25,'#eaffff55');g.addColorStop(.72,'#b7f8ef38');g.addColorStop(1,'#76d9d955');
 ctx.beginPath();ctx.ellipse(cx,cy,rx,ry,0,0,Math.PI*2);ctx.fillStyle=g;ctx.fill();ctx.restore();
 ctx.beginPath();ctx.ellipse(cx,cy,rx,ry,0,0,Math.PI*2);ctx.strokeStyle='#eaffffbd';ctx.lineWidth=3;ctx.stroke();
 ctx.beginPath();ctx.ellipse(cx-rx*.23,cy-ry*.48,rx*.2,ry*.13,-.6,0,Math.PI*2);ctx.fillStyle='#ffffff9c';ctx.fill();
 ctx.beginPath();ctx.ellipse(cx+rx*.42,cy+ry*.05,rx*.08,ry*.35,.2,0,Math.PI*2);ctx.fillStyle='#ffffff44';ctx.fill();
 ctx.beginPath();ctx.ellipse(cx,cy+ry*.78,rx*.78,ry*.14,0,0,Math.PI);ctx.strokeStyle='#cfffff77';ctx.lineWidth=2;ctx.stroke();
 if(z.popping){ctx.strokeStyle=`rgba(255,255,255,${.9-progress*.45})`;ctx.lineWidth=2.5;ctx.beginPath();ctx.moveTo(cx-8,cy-ry*.5);ctx.lineTo(cx+1,cy-4);ctx.lineTo(cx-5,cy+ry*.25);ctx.moveTo(cx+1,cy-4);ctx.lineTo(cx+17,cy-ry*.35);ctx.stroke();}
 ctx.restore();
}
function drawPopBurst(p,z){let t=Math.min(1,(performance.now()-z.popAt)/460);for(let i=0;i<13;i++){let a=i*Math.PI*2/13,dist=10+t*47,px=p.x+Math.cos(a)*dist,py=p.y-14+Math.sin(a)*dist*.58;ctx.globalAlpha=1-t;ctx.fillStyle=i%3===0?'#fff6b0':i%3===1?'#baf8ff':'#ffd7ef';ctx.beginPath();ctx.arc(px,py,3.5*(1-t)+.5,0,Math.PI*2);ctx.fill();}ctx.globalAlpha=1;}
function drawObject(p,kind,x,y){let bob=Math.sin(frame*.045+x+y)*1.5;ctx.save();ctx.translate(p.x,p.y-14+bob);
 if(kind==='tree'){ctx.fillStyle='#8b623e';roundedRect(-8,-53,16,50,6,'#9a6b42','#70492f');ctx.fillStyle='#267e4a';ctx.beginPath();ctx.arc(0,-69,31,0,Math.PI*2);ctx.fill();ctx.fillStyle='#39a95e';ctx.beginPath();ctx.arc(-13,-80,22,0,Math.PI*2);ctx.arc(13,-82,21,0,Math.PI*2);ctx.fill();ctx.fillStyle='#8ce879';ctx.beginPath();ctx.arc(-9,-89,8,0,Math.PI*2);ctx.fill();}
 if(kind==='flower'){ctx.fillStyle='#338e50';ctx.fillRect(-2,-28,4,28);ctx.fillStyle='#ffdc68';for(let a=0;a<6;a++){let an=a*Math.PI/3;ctx.beginPath();ctx.arc(Math.cos(an)*9,-35+Math.sin(an)*9,6,0,Math.PI*2);ctx.fillStyle='#fff9e8';ctx.fill();}ctx.beginPath();ctx.arc(0,-35,5,0,Math.PI*2);ctx.fillStyle='#f5c94d';ctx.fill();}
 if(kind==='rock'||kind==='crystal'){if(kind==='rock'){polygon([{x:-20,y:-5},{x:-13,y:-27},{x:7,y:-34},{x:23,y:-17},{x:17,y:0}], '#9aa4a1','#697a72',2)}else{polygon([{x:0,y:-46},{x:18,y:-20},{x:12,y:0},{x:-12,y:0},{x:-18,y:-20}], '#76f4ee','#eaffff',2);polygon([{x:0,y:-46},{x:0,y:0},{x:12,y:0},{x:18,y:-20}], '#41b8ce')}}
 if(kind==='bush'){ctx.fillStyle='#318e51';[-13,0,13].forEach((v,i)=>{ctx.beginPath();ctx.arc(v,-13-(i===1?8:0),17,0,Math.PI*2);ctx.fill()});ctx.fillStyle='#8be26e';ctx.beginPath();ctx.arc(-6,-23,6,0,Math.PI*2);ctx.fill()}
 if(kind==='logs'){ctx.save();ctx.rotate(-.3);roundedRect(-23,-20,46,15,7,'#98623a','#70472b');ctx.beginPath();ctx.arc(22,-12,7,0,Math.PI*2);ctx.fillStyle='#d7b276';ctx.fill();ctx.strokeStyle='#94633b';ctx.stroke();ctx.restore()}
 ctx.restore();}
function drawCharacter(){let style=characters.find(c=>c.id===activeCharacter)||characters[0];let p=screen(player.x,player.y),walk=player.moving?Math.sin(player.step)*5:Math.sin(frame*.06)*1.2;let bob=player.moving?Math.abs(Math.sin(player.step))*2:Math.sin(frame*.05)*1.5;
 ctx.save();ctx.translate(p.x,p.y-42-bob);
 // shadow
 ctx.fillStyle='#315b3b55';ctx.beginPath();ctx.ellipse(0,43,24,9,0,0,Math.PI*2);ctx.fill();
 // feet / shoes
 ctx.strokeStyle='#583f45';ctx.lineWidth=7;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(-7,25);ctx.lineTo(-10+walk,42);ctx.moveTo(7,25);ctx.lineTo(11-walk,42);ctx.stroke();
 ctx.strokeStyle='#f3a2a1';ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(-10+walk,42);ctx.lineTo(-17+walk,42);ctx.moveTo(11-walk,42);ctx.lineTo(18-walk,42);ctx.stroke();
 // legs
 ctx.strokeStyle='#f6e4d8';ctx.lineWidth=11;ctx.beginPath();ctx.moveTo(-7,8);ctx.lineTo(-9+walk,28);ctx.moveTo(7,8);ctx.lineTo(9-walk,28);ctx.stroke();
 // body dress
 ctx.fillStyle=style.coat;ctx.strokeStyle='#57488f';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-13,-9);ctx.quadraticCurveTo(-23,4,-20,18);ctx.quadraticCurveTo(0,29,20,18);ctx.quadraticCurveTo(23,2,13,-9);ctx.closePath();ctx.fill();ctx.stroke();
 ctx.strokeStyle='#f2b5c9';ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(-15,14);ctx.quadraticCurveTo(0,23,16,14);ctx.stroke();
 // arms
 ctx.strokeStyle='#f4d7c8';ctx.lineWidth=7;ctx.beginPath();ctx.moveTo(-12,-5);ctx.lineTo(-23,8+walk*.3);ctx.moveTo(12,-5);ctx.lineTo(23,7-walk*.3);ctx.stroke();
 // head and ears
 ctx.fillStyle='#f8d7c5';ctx.strokeStyle='#684d75';ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(0,-25,17,19,0,0,Math.PI*2);ctx.fill();ctx.stroke();
 // hair cap + side locks
 ctx.fillStyle=style.hair;ctx.beginPath();ctx.arc(0,-31,19,Math.PI,Math.PI*2);ctx.lineTo(17,-22);ctx.quadraticCurveTo(23,-7,13,-13);ctx.lineTo(10,-23);ctx.quadraticCurveTo(0,-12,-12,-22);ctx.lineTo(-17,-11);ctx.quadraticCurveTo(-24,-27,-16,-38);ctx.closePath();ctx.fill();ctx.stroke();
 // fringe
 ctx.fillStyle=style.hair;ctx.beginPath();ctx.moveTo(-15,-34);ctx.quadraticCurveTo(-8,-48,0,-35);ctx.quadraticCurveTo(7,-47,15,-34);ctx.quadraticCurveTo(7,-29,2,-31);ctx.lineTo(-2,-27);ctx.lineTo(-7,-32);ctx.closePath();ctx.fill();
 // eyes, smile
 ctx.fillStyle='#315b58';ctx.beginPath();ctx.ellipse(-7,-24,2.5,4,0,0,Math.PI*2);ctx.ellipse(7,-24,2.5,4,0,0,Math.PI*2);ctx.fill();
 ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(-7,-25,1,0,Math.PI*2);ctx.arc(7,-25,1,0,Math.PI*2);ctx.fill();
 ctx.strokeStyle='#a94f68';ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(0,-17,4,.15,Math.PI-.15);ctx.stroke();
 // flower accessory
 ctx.fillStyle='#fff2a4';for(let a=0;a<5;a++){let an=a*Math.PI*2/5;ctx.beginPath();ctx.arc(-11+Math.cos(an)*4,-42+Math.sin(an)*4,3,0,Math.PI*2);ctx.fill()}ctx.fillStyle='#f0a9c6';ctx.beginPath();ctx.arc(-11,-42,2,0,Math.PI*2);ctx.fill();
 ctx.restore();}
function draw(){ctx.clearRect(0,0,W,H);let sky=ctx.createLinearGradient(0,0,0,H);sky.addColorStop(0,'#c5edff');sky.addColorStop(.42,'#d9edc0');sky.addColorStop(1,'#b8d985');ctx.fillStyle=sky;ctx.fillRect(0,0,W,H);
 // warm earth-colored world floor visible between floating grass platforms
 ctx.fillStyle='#b9a56a';ctx.globalAlpha=.16;ctx.fillRect(0,H*.36,W,H*.64);ctx.globalAlpha=1;
 // ambient distant cloud puffs
 ctx.fillStyle='#fff9';for(let i=0;i<5;i++){let x=(i*239+frame*.12)%(W+100)-50;ctx.beginPath();ctx.arc(x,100+(i%2)*45,18,0,Math.PI*2);ctx.arc(x+18,96+(i%2)*45,24,0,Math.PI*2);ctx.fill()}
 // draw depth order
 let visible=Math.ceil(Math.max(W/tileW,H/tileH)*1.1)+2;
 for(let sum=0;sum<visible*2;sum++){for(let dx=-visible;dx<=visible;dx++){let dy=sum-visible-dx;let x=Math.round(player.x)+dx,y=Math.round(player.y)+dy;if(x>=0&&y>=0&&x<cols&&y<rows){let p=screen(x,y);if(p.x>-tileW&&p.x<W+tileW&&p.y>-tileH*2&&p.y<H+tileH*2)tile(x,y)}}}
 drawHut();drawCharacter();frame++;requestAnimationFrame(draw);}
function drawHut(){if(!hut)return;let p=screen(hut.x,hut.y);ctx.save();ctx.translate(p.x,p.y-34);
 polygon([{x:-60,y:0},{x:0,y:34},{x:60,y:0},{x:0,y:-34}],'#9b744d','#62452f',3);
 polygon([{x:-48,y:-4},{x:0,y:22},{x:0,y:-35},{x:-48,y:-61}],'#c58a55','#704a31',3);
 polygon([{x:0,y:22},{x:48,y:-4},{x:48,y:-61},{x:0,y:-35}],'#a96d45','#704a31',3);
 polygon([{x:-57,y:-60},{x:0,y:-98},{x:57,y:-60},{x:0,y:-25}],'#874d48','#59343a',3);
 polygon([{x:-15,y:11},{x:0,y:19},{x:0,y:-26},{x:-15,y:-34}],'#654632','#3e2b25',2);
 polygon([{x:15,y:-20},{x:34,y:-30},{x:34,y:-48},{x:15,y:-38}],'#9ee6ed','#fff4d2',2);
 ctx.restore()}
function toast(msg){$('toast').textContent=msg;$('toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),1800)}
function renderShop(){
 $('shop-diamonds').textContent=inventory.crystal;
 $('character-list').innerHTML='';
 characters.forEach(c=>{
  const owned=ownedCharacters.includes(c.id),active=activeCharacter===c.id;
  const card=document.createElement('div');card.className='character-card';
  card.innerHTML=`<div class="character-avatar">${c.emoji}</div><b>${c.name}</b><small>${active?'Currently selected':owned?'Unlocked':'💎 '+c.price+' diamonds'}</small>`;
  const btn=document.createElement('button');btn.textContent=active?'Selected':owned?'Use character':'Unlock';btn.disabled=active;
  btn.onclick=()=>{if(owned){activeCharacter=c.id;toast(c.name+' selected!')}else if(inventory.crystal>=c.price){inventory.crystal-=c.price;ownedCharacters.push(c.id);activeCharacter=c.id;toast(c.name+' unlocked!')}else toast('You need more diamonds!');updateUI();renderShop()};
  card.appendChild(btn);$('character-list').appendChild(card);
 });
}
$('shop-open').onclick=()=>{renderShop();$('shop').classList.add('open')};
$('shop-close').onclick=()=>$('shop').classList.remove('open');
function updateUI(){$('wood').textContent=inventory.wood;$('stone').textContent=inventory.stone;$('crystal').textContent=inventory.crystal;$('build').disabled=!(inventory.wood>=20&&inventory.stone>=8)||!!hut}
function popAt(x,y){let z=world[y]?.[x];if(!z||!z.covered||z.popping)return;let dist=Math.abs(x-player.x)+Math.abs(y-player.y);if(dist>2){toast('Explore a little closer first!');return}
 z.popping=true;z.popAt=performance.now();
 if(soundOn){try{let a=new(window.AudioContext||window.webkitAudioContext)(),o=a.createOscillator(),g=a.createGain();o.type='sine';o.frequency.setValueAtTime(780,a.currentTime);o.frequency.exponentialRampToValueAtTime(190,a.currentTime+.22);g.gain.setValueAtTime(.13,a.currentTime);g.gain.exponentialRampToValueAtTime(.001,a.currentTime+.25);o.connect(g);g.connect(a.destination);o.start();o.stop(a.currentTime+.26)}catch(e){}}
 setTimeout(()=>{if(!z.popping)return;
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
 // The revealed object is collected and removed from the island.
 // The tile remains open and empty; the collected amount stays in inventory.
 z.kind='empty';
 updateUI();
},460);
}
function move(dx,dy){if(!started)return;let nx=player.x+dx,ny=player.y+dy;if(nx<0||ny<0||nx>=cols||ny>=rows)return;player.dir=dx<0?'left':dx>0?'right':dy<0?'up':'down';if(world[ny][nx].covered){popAt(nx,ny);return}player.x=nx;player.y=ny;player.moving=true;player.step+=1.3;setTimeout(()=>player.moving=false,170);}
document.querySelectorAll('[data-dir]').forEach(b=>{let act=()=>{let d=b.dataset.dir;move(d==='left'?-1:d==='right'?1:0,d==='up'?-1:d==='down'?1:0)};b.addEventListener('pointerdown',e=>{e.preventDefault();act()})});
addEventListener('keydown',e=>{let k=e.key.toLowerCase();if(['arrowup','w'].includes(k))move(0,-1);if(['arrowdown','s'].includes(k))move(0,1);if(['arrowleft','a'].includes(k))move(-1,0);if(['arrowright','d'].includes(k))move(1,0)});
canvas.addEventListener('pointerdown',e=>{if(!started)return;let rect=canvas.getBoundingClientRect(),mx=e.clientX-rect.left,my=e.clientY-rect.top;let best=null,bd=Infinity;for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){let p=screen(x,y),d=Math.hypot((mx-p.x)/1.2,my-(p.y-12));if(d<bd){bd=d;best={x,y}}}if(best&&bd<85){let dx=best.x-player.x,dy=best.y-player.y;if(world[best.y][best.x].covered)popAt(best.x,best.y);else if(Math.abs(dx)+Math.abs(dy)===1)move(dx,dy)}});
$('start').onclick=()=>{$('start-screen').style.display='none';started=true;toast('Welcome to your little paradise!')};
$('build').onclick=()=>{if(inventory.wood>=20&&inventory.stone>=8&&!hut){inventory.wood-=20;inventory.stone-=8;hut={x:player.x,y:player.y};toast('🏡 Your little cottage is ready!');updateUI()}};
$('sound').onclick=()=>{soundOn=!soundOn;$('sound').textContent=soundOn?'♫':'♪';toast(soundOn?'Sound on':'Sound off')};
updateUI();draw();
})();