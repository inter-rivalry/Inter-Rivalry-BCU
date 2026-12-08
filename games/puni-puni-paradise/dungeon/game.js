(() => {
  "use strict";
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const $ = id => document.getElementById(id);
  const TILE_W = 180, TILE_H = 96, WALL_H = 58;
  const floors = window.DUNGEON_FLOORS;
  const SIZE = floors[0].map.length;
  let mainData = DungeonSave.readMain();
  let save = DungeonSave.readDungeon();
  let floorIndex = Math.max(0, Math.min(floors.length-1, (save.currentFloor||1)-1));
  let floor = floors[floorIndex];
  const savedPosition = save.playerByFloor?.[floor.id];
  let player = {x:savedPosition?.x ?? floor.start[0],y:savedPosition?.y ?? floor.start[1],moving:false,frame:0,dir:"down"};
  let target = null, lastTime = 0, toastTimer = 0, moveCooldown = -1000;
  let camera = {x:0,y:0};
  let sprite = new Image(), walkSprites = [];
  const chestImage = new Image(); chestImage.src = "games/chest.png";
  const stairsImage = new Image(); stairsImage.src = "games/steps.png";
  const characterId = mainData.activeCharacter || "zen";
  sprite.src = `../images/${characterId}.png`;
  for(let i=1;i<=4;i++){ const img=new Image(); img.src=`../images/${characterId}_walk_${i}.png`; walkSprites.push(img); }
  let spriteReady = false;
  sprite.onload = () => { spriteReady=true; };

  const tileAt = (x,y) => floor.map[y]?.[x] || "#";
  function isStartValid(){const t=tileAt(player.x,player.y);return t!=="#"&&t!=="~";}
  if(!isStartValid()) { player.x=floor.start[0]; player.y=floor.start[1]; }
  const collected = (kind,id) => (kind==="bubble"?save.collectedBubbles:save.collectedTreasures).includes(`${floor.id}:${id}`);
  const keyFor = (kind,id) => `${floor.id}:${id}`;
  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio||1,2);
    canvas.width = Math.floor(canvas.clientWidth*dpr);
    canvas.height = Math.floor(canvas.clientHeight*dpr);
    ctx.setTransform(dpr,0,0,dpr,0,0);
  };
  window.addEventListener("resize",resize); window.addEventListener("orientationchange",()=>setTimeout(resize,120)); resize();

  function iso(x,y,z=0){return {x:(x-y)*TILE_W/2,y:(x+y)*TILE_H/2-z};}
  function worldSize(){return {w:canvas.clientWidth,h:canvas.clientHeight};}
  function cameraOffset(){
    const p=iso(player.x+.5,player.y+.5,0), s=worldSize();
    camera.x=s.w/2-p.x; camera.y=s.h/2-p.y+20;
  }
  function screenPoint(x,y,z=0){const p=iso(x,y,z);return {x:p.x+camera.x,y:p.y+camera.y};}
  function roundedRect(x,y,w,h,r,fill,stroke){
    ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fillStyle=fill;ctx.fill();
    if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1;ctx.stroke();}
  }
function drawMapTile(x,y){
 let p=screen(x,y),z=world[y][x],halfW=tileW/2,halfH=tileH/2;
 const gap=1; 
 const diamond=[
   {x:p.x,y:p.y-halfH+gap},
   {x:p.x+halfW-gap,y:p.y},
   {x:p.x,y:p.y+halfH-gap},
   {x:p.x-halfW+gap,y:p.y}
 ];
 const dirt=z.terrain==='dirt';

 if(dirt){
   let dy = 12;
   const sunkenDiamond=[
     {x:p.x,y:p.y-halfH+gap+dy},
     {x:p.x+halfW-gap,y:p.y+dy},
     {x:p.x,y:p.y+halfH-gap+dy},
     {x:p.x-halfW+gap,y:p.y+dy}
   ];

   polygon([
     {x:p.x-halfW+gap,y:p.y+dy},
     {x:p.x,y:p.y+halfH-gap+dy},
     {x:p.x,y:p.y+halfH-gap},
     {x:p.x-halfW+gap,y:p.y}
   ], '#a88652', '#8c6c3d');

   polygon([
     {x:p.x,y:p.y+halfH-gap+dy},
     {x:p.x+halfW-gap,y:p.y+dy},
     {x:p.x+halfW-gap,y:p.y},
     {x:p.x,y:p.y+halfH-gap}
   ], '#8c6c3d', '#73552e');

   polygon(sunkenDiamond, '#d1b078', '#b89556', 1);

 } else {

   const depth = 22;

   // Left 3D stone side
   polygon([
     {x:p.x-halfW,y:p.y},
     {x:p.x,y:p.y+halfH},
     {x:p.x,y:p.y+halfH+depth},
     {x:p.x-halfW,y:p.y+depth}
   ], '#3E505C', '#344650');

   // Right 3D stone side
   polygon([
     {x:p.x,y:p.y+halfH},
     {x:p.x+halfW,y:p.y},
     {x:p.x+halfW,y:p.y+depth},
     {x:p.x,y:p.y+halfH+depth}
   ], '#344650', '#2E414B');

   // Alternating blue-grey slate floor
   const tileColor = ((x+y)%2===0)
     ? '#4F6671'
     : '#3E505C';

   polygon(diamond, tileColor, null, 0);

   // Subtle stone highlights
   ctx.strokeStyle='#6B8790';
   ctx.lineWidth=1.5;
   ctx.beginPath();
   ctx.moveTo(p.x-halfW+4,p.y);
   ctx.lineTo(p.x,p.y-halfH+2);
   ctx.lineTo(p.x+halfW-4,p.y);
   ctx.stroke();
 }

 if(z.covered){
   if(z.kind !== 'empty') drawObject(p, z.kind, x, y);
   drawBubble(p,z);
   if(z.popping) drawPopBurst(p,z);
   return;
 }
  function drawStairs(x,y){
    if(stairsImage.complete && stairsImage.naturalWidth){
      const w=139,h=110;ctx.drawImage(stairsImage,x-w/2,y-h+29,w,h);
    } else {
      ctx.save();ctx.translate(x,y-3);ctx.fillStyle="#d9c49a";
      for(let i=0;i<5;i++){ctx.fillRect(-48+i*5, -i*12, 96-i*10,12);ctx.fillStyle="#fff0bd";}
      ctx.restore();
    }
    ctx.fillStyle="#fff0b8";ctx.font="bold 13px system-ui";ctx.textAlign="center";ctx.fillText("NEXT",x,y-74);
  }
  function drawSwitch(x,y){
    ctx.save();ctx.translate(x,y-4);ctx.fillStyle="#b9a3ff";ctx.shadowColor="#b9a3ff";ctx.shadowBlur=12;
    ctx.beginPath();ctx.arc(0,0,7,0,Math.PI*2);ctx.fill();ctx.restore();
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
  function drawTreasure(x,y,id){
    if(collected("treasure",id))return;
    const p=screenPoint(x+.5,y+.5,5);
    ctx.save();ctx.translate(p.x,p.y);
    if(chestImage.complete && chestImage.naturalWidth){
      const w=82,h=76;ctx.drawImage(chestImage,-w/2,-h+20,w,h);
    } else {
      ctx.fillStyle="#b97845";ctx.strokeStyle="#ffe5a2";ctx.lineWidth=2;
      ctx.fillRect(-24,-25,48,35);ctx.fillStyle="#e8b65e";ctx.fillRect(-26,-36,52,14);
      ctx.fillStyle="#fff0a8";ctx.fillRect(-4,-22,8,13);
    }
    ctx.restore();
  }
  function drawDecor(){
    floor.decor.forEach(([x,y,type],i)=>{
      const p=screenPoint(x+.5,y+.5,3);ctx.save();ctx.translate(p.x,p.y);ctx.scale(1.5,1.5);
      if(type==="crystal"){ctx.fillStyle="#9df6ff";ctx.shadowColor="#9df6ff";ctx.shadowBlur=13;ctx.beginPath();ctx.moveTo(0,-15);ctx.lineTo(7,-3);ctx.lineTo(0,5);ctx.lineTo(-7,-3);ctx.closePath();ctx.fill();}
      else if(type==="book"){ctx.fillStyle="#e9c58d";ctx.fillRect(-7,-9,14,11);ctx.strokeStyle="#694e61";ctx.strokeRect(-7,-9,14,11);}
      else {ctx.fillStyle=type==="flower"?"#ffd9e8":type==="mushroom"?"#f2c4a4":"#8fc7a1";ctx.beginPath();ctx.ellipse(0,-4,6,9,0,0,Math.PI*2);ctx.fill();ctx.fillStyle="#f7e6c7";ctx.fillRect(-1,0,2,8);}
      ctx.restore();
    });
  }
  function drawPlayer(){
    const p=screenPoint(player.x+.5,player.y+.5,0);
    const frame=Math.floor(performance.now()/130)%walkSprites.length;
    const img=player.moving&&walkSprites[frame]?.complete&&walkSprites[frame].naturalWidth?walkSprites[frame]:sprite;
    ctx.save();
    ctx.fillStyle="#10152b55";ctx.beginPath();ctx.ellipse(p.x,p.y+22,28,10,0,0,Math.PI*2);ctx.fill();
    if(img.complete&&img.naturalWidth){
      const h=260,w=220;ctx.drawImage(img,p.x-w/2,p.y-h+2,w,h);
    }else{
      // Friendly fallback while the island character artwork loads or if it is unavailable.
      ctx.fillStyle="#f3c7b8";ctx.beginPath();ctx.arc(p.x,p.y-62,20,0,Math.PI*2);ctx.fill();
      ctx.fillStyle=characterId==="luna"?"#e875aa":"#5d9be9";ctx.beginPath();ctx.roundRect(p.x-19,p.y-48,38,54,12);ctx.fill();
      ctx.fillStyle="#f3c7b8";ctx.fillRect(p.x-25,p.y-34,9,30);ctx.fillRect(p.x+16,p.y-34,9,30);
      ctx.fillStyle="#29314b";ctx.fillRect(p.x-14,p.y+4,12,18);ctx.fillRect(p.x+2,p.y+4,12,18);
    }
    ctx.restore();
  }
  function draw(){
    const s=worldSize();ctx.clearRect(0,0,s.w,s.h);
    const bg=ctx.createRadialGradient(s.w*.5,s.h*.42,20,s.w*.5,s.h*.5,Math.max(s.w,s.h)*.8);
    bg.addColorStop(0,"#41566a");bg.addColorStop(1,"#11172c");ctx.fillStyle=bg;ctx.fillRect(0,0,s.w,s.h);
    cameraOffset();
    // Draw in isometric depth order.
    for(let sum=0;sum<SIZE*2;sum++){
      for(let x=0;x<SIZE;x++){
        const y=sum-x;if(y<0||y>=SIZE)continue;
        const type=tileAt(x,y);drawTile(x,y,type);
        floor.bubbles.forEach(([bx,by],i)=>{if(bx===x&&by===y)drawBubble(bx,by,i);});
        floor.treasures.forEach(([tx,ty],i)=>{if(tx===x&&ty===y)drawTreasure(tx,ty,i);});
        if(player.x===x&&player.y===y)drawPlayer();
      }
    }
    drawDecor();
    // Soft edge vignette.
    const v=ctx.createRadialGradient(s.w/2,s.h/2,Math.min(s.w,s.h)*.2,s.w/2,s.h/2,Math.max(s.w,s.h)*.72);
    v.addColorStop(0,"#00000000");v.addColorStop(1,"#070b1d88");ctx.fillStyle=v;ctx.fillRect(0,0,s.w,s.h);
    requestAnimationFrame(draw);
  }
  function showToast(message){
    const el=$("toast");el.textContent=message;el.classList.add("show");
    clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove("show"),1700);
  }
  function updateHud(){
    mainData = DungeonSave.readMain();
    $("health").textContent=mainData.inventory.health ?? 100;
    $("crystal").textContent=mainData.inventory.crystal||0;
    $("floor-name").textContent=`${floor.name} · Floor ${floor.id}`;
    $("floor-progress-label").textContent=`FLOOR ${floor.id} / 5`;
    $("progress-fill").style.width=`${floor.id*20}%`;
    $("objective").textContent=floor.description;
  }
  function saveAll(){save.currentFloor=floor.id;save.visitedFloors=[...new Set([...save.visitedFloors,floor.id])];save.playerByFloor=save.playerByFloor||{};save.playerByFloor[floor.id]={x:player.x,y:player.y};DungeonSave.writeDungeon(save);}
  function isWalkable(x,y){
    const t=tileAt(x,y);return t!=="#"&&t!=="~";
  }
  function collectAt(){
    floor.bubbles.forEach(([x,y],i)=>{
      if(player.x===x&&player.y===y&&!collected("bubble",i)){
        save.collectedBubbles.push(keyFor("bubble",i));
        DungeonSave.addCrystals(5);
        showToast("+5 crystals collected!");
      }
    });
    floor.treasures.forEach(([x,y],i)=>{
      if(player.x===x&&player.y===y&&!collected("treasure",i)){
        save.collectedTreasures.push(keyFor("treasure",i));
        DungeonSave.addCrystals(15);
        showToast("Hidden treasure found! +15 crystals");
      }
    });
    floor.switches.forEach(([x,y],i)=>{
      if(player.x===x&&player.y===y&&!save.activatedSwitches.includes(keyFor("switch",i))){
        save.activatedSwitches.push(keyFor("switch",i));showToast("Ancient switch awakened!");
      }
    });
    if(player.x===floor.stairs[0]&&player.y===floor.stairs[1]) {
      if(floor.id<5){save.unlockedFloor=Math.max(save.unlockedFloor,floor.id+1);save.completedFloors=[...new Set([...save.completedFloors,floor.id])];saveAll();changeFloor(floor.id+1);}
      else {showFloorCard("The dungeon heart stirs","You reached the heart of the Forgotten Sprout. More of its mystery will unfold in a future update.");}
    }
    saveAll();updateHud();
  }
  function move(dx,dy){
    const now=performance.now();
    if(now-moveCooldown<95)return;
    moveCooldown=now;
    const nx=player.x+dx, ny=player.y+dy;
    // Keep movement inside the actual floor and allow every non-wall tile,
    // including stone bridges, switches and the staircase.
    if(nx<0||ny<0||nx>=floor.map[0].length||ny>=floor.map.length||!isWalkable(nx,ny)){
      player.moving=false;
      return;
    }
    player.x=nx; player.y=ny; player.moving=true;
    player.dir=dx<0?"left":dx>0?"right":dy<0?"up":"down";
    collectAt();saveAll();
  }
  function changeFloor(id){
    const next=floors[id-1];if(!next)return;
    save.playerByFloor=save.playerByFloor||{};save.playerByFloor[floor.id]={x:player.x,y:player.y};
    floorIndex=id-1;floor=next;const pos=save.playerByFloor[id];player.x=pos?.x??next.start[0];player.y=pos?.y??next.start[1];save.currentFloor=id;
    save.visitedFloors=[...new Set([...save.visitedFloors,id])];saveAll();updateHud();
    showFloorCard(`Floor ${id}: ${next.name}`,next.subtitle);
  }
  function showFloorCard(title,copy){$("card-title").textContent=title;$("card-copy").textContent=copy;$("floor-card").hidden=false;}
  $("card-close").addEventListener("click",()=>$("floor-card").hidden=true);
  $("exit-button").addEventListener("click",()=>{
    saveAll();
    try{
      if(window.parent&&window.parent!==window){
        const frame=window.parent.document.getElementById("dungeon-frame");
        if(frame){frame.style.display="none";return;}
      }
    }catch(e){}
    window.location.href="../index.html";
  });
  window.addEventListener("keydown",e=>{
    const key=e.key.length===1?e.key.toLowerCase():e.key;
    const keys={ArrowUp:[0,-1],w:[0,-1],ArrowDown:[0,1],s:[0,1],ArrowLeft:[-1,0],a:[-1,0],ArrowRight:[1,0],d:[1,0]};
    if(keys[key]){e.preventDefault();move(...keys[key]);}
  });
  document.querySelectorAll("[data-dir]").forEach(button=>{
    const dirs={up:[0,-1],down:[0,1],left:[-1,0],right:[1,0]};
    let repeat=null, pointerUsed=false;
    const start=e=>{
      e.preventDefault(); pointerUsed=true;
      try{button.setPointerCapture(e.pointerId);}catch(_){}
      move(...dirs[button.dataset.dir]);
      clearInterval(repeat);
      repeat=setInterval(()=>move(...dirs[button.dataset.dir]),145);
    };
    const stop=()=>{clearInterval(repeat);repeat=null;};
    button.addEventListener("pointerdown",start);
    button.addEventListener("pointerup",stop);
    button.addEventListener("pointercancel",stop);
    window.addEventListener("pointerup",stop);
    button.addEventListener("click",e=>{
      // Keyboard/assistive click fallback; pointer clicks were handled on pointerdown.
      if(pointerUsed){pointerUsed=false;return;}
      e.preventDefault();move(...dirs[button.dataset.dir]);
    });
  });
  updateHud();
  if(save.unlockedFloor<floor.id){floorIndex=0;floor=floors[0];player.x=floor.start[0];player.y=floor.start[1];}
  if(!save.visitedFloors.includes(floor.id))showFloorCard(`Welcome to ${floor.name}`,floor.subtitle);
  requestAnimationFrame(draw);
})();
