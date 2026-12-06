(() => {
  const world = document.getElementById('world');
  const worldWindow = document.getElementById('worldWindow');
  const woodEl = document.getElementById('wood');
  const stoneEl = document.getElementById('stone');
  const crystalEl = document.getElementById('crystal');
  const missionEl = document.getElementById('mission');
  const buildBtn = document.getElementById('buildBtn');
  const toastEl = document.getElementById('toast');

  const SIZE = 18;
  const resources = { wood: 0, stone: 0, crystal: 0 };
  let cleared = 0;
  let player = { x: 8, y: 8 };
  let homeBuilt = false;
  let toastTimer;
  let audioCtx;
  let walkingTimer;

  const kinds = ['tree','rock','flower','crystal','bush','log'];
  const icons = { tree:'🌳', rock:'🪨', flower:'🌼', crystal:'💎', bush:'🌿', log:'🪵', empty:'', home:'🏡' };
  const yields = {
    tree: {wood:2}, rock:{stone:2}, flower:{wood:1}, crystal:{crystal:1,stone:1},
    bush:{wood:1}, log:{wood:2}
  };
  const map = [];
  for (let y=0; y<SIZE; y++) {
    map[y] = [];
    for (let x=0; x<SIZE; x++) {
      const start = x === player.x && y === player.y;
      const seed = (x*17 + y*13 + x*y*3 + (x%3)*7) % kinds.length;
      const kind = kinds[seed];
      map[y][x] = { kind, covered: !start, home: false };
      if (start) map[y][x].kind = 'empty';
    }
  }

  function playerMarkup() {
    return `<span class="player" aria-label="Your cute explorer">
      <i class="shadow"></i>
      <i class="legs"><i class="leg left"><i class="shoe"></i></i><i class="leg right"><i class="shoe"></i></i></i>
      <i class="arm left"></i><i class="arm right"></i>
      <i class="body"><i class="shirt"></i></i>
      <i class="head"><i class="hair"></i><i class="eye left"></i><i class="eye right"></i><i class="blush left"></i><i class="blush right"></i><i class="smile"></i></i>
    </span>`;
  }

  function showToast(message) {
    toastEl.textContent = message;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 1450);
  }

  function popSound() {
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(680, now);
      osc.frequency.exponentialRampToValueAtTime(180, now + .15);
      gain.gain.setValueAtTime(.0001, now);
      gain.gain.exponentialRampToValueAtTime(.16, now + .012);
      gain.gain.exponentialRampToValueAtTime(.0001, now + .19);
      osc.connect(gain); gain.connect(audioCtx.destination);
      osc.start(now); osc.stop(now + .2);
    } catch (_) {}
  }

  function updateHUD() {
    woodEl.textContent = resources.wood;
    stoneEl.textContent = resources.stone;
    crystalEl.textContent = resources.crystal;
    missionEl.textContent = homeBuilt ? 'Your first home is ready!' : `Clear ${Math.max(0,5-cleared)} more bubble tile${5-cleared===1?'':'s'}`;
    buildBtn.disabled = homeBuilt || resources.wood < 5 || resources.stone < 2;
    buildBtn.innerHTML = homeBuilt ? '✓ Home built' : '＋ Build a hut <span>🪵 5 · 🪨 2</span>';
  }

  function makeTile(x,y) {
    const data = map[y][x];
    const tile = document.createElement('button');
    tile.className = 'tile' + (!data.covered ? ' cleared' : '') + (data.home ? ' home' : '');
    tile.type = 'button';
    tile.dataset.x = x;
    tile.dataset.y = y;
    tile.setAttribute('aria-label', `Island tile ${x+1}, ${y+1}${data.covered ? ', glass bubble covered' : ', explored'}`);
    const terrain = document.createElement('span');
    terrain.className = 'terrain';
    terrain.textContent = data.home ? icons.home : (data.covered ? icons[data.kind] : (data.kind === 'empty' ? '✿' : icons[data.kind]));
    tile.appendChild(terrain);
    if (data.covered) {
      const dome = document.createElement('span');
      dome.className = 'dome';
      tile.appendChild(dome);
    }
    if (x === player.x && y === player.y) tile.insertAdjacentHTML('beforeend', playerMarkup());
    tile.addEventListener('click', () => tapTile(x,y,tile));
    return tile;
  }

  function visibleRadius() {
    return window.matchMedia('(max-width: 560px)').matches ? 2 : 3;
  }

  function render() {
    const radius = visibleRadius();
    const cols = radius * 2 + 1;
    world.style.setProperty('--cols', cols);
    world.innerHTML = '';
    for (let vy = -radius; vy <= radius; vy++) {
      for (let vx = -radius; vx <= radius; vx++) {
        const x = player.x + vx;
        const y = player.y + vy;
        if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) {
          const sea = document.createElement('div');
          sea.className = 'tile sea';
          sea.setAttribute('aria-hidden','true');
          sea.style.background = 'linear-gradient(145deg,#8bd7d2,#67b9b4)';
          sea.style.boxShadow = 'inset 0 0 14px #438f8a55';
          world.appendChild(sea);
        } else {
          world.appendChild(makeTile(x,y));
        }
      }
    }
    updateHUD();
  }

  function tapTile(x,y,tile) {
    const data = map[y][x];
    const distance = Math.abs(player.x-x) + Math.abs(player.y-y);
    if (!data.covered) {
      if (distance === 1) {
        walkTo(x,y);
      } else {
        showToast('Move one step at a time to explore!');
      }
      return;
    }
    if (distance > 1) {
      showToast('Pop a bubble next to your Puni first!');
      return;
    }
    data.covered = false;
    cleared++;
    popSound();
    tile.classList.add('popping');
    const loot = yields[data.kind] || {};
    Object.entries(loot).forEach(([key,value]) => resources[key] += value);
    const names = Object.entries(loot).map(([key,value]) => `+${value} ${key}`).join(' · ');
    showToast(names || 'Bubble popped!');
    setTimeout(render, 280);
  }

  function walkTo(x,y) {
    player = {x,y};
    render();
    const avatar = world.querySelector('.player');
    if (avatar) {
      avatar.classList.add('walking');
      clearTimeout(walkingTimer);
      walkingTimer = setTimeout(() => avatar.classList.remove('walking'), 650);
    }
  }

  function move(direction) {
    const delta = {up:[0,-1],down:[0,1],left:[-1,0],right:[1,0]}[direction];
    if (!delta) return;
    const nx = player.x + delta[0], ny = player.y + delta[1];
    if (nx < 0 || ny < 0 || nx >= SIZE || ny >= SIZE) {
      showToast('The sea surrounds this island');
      return;
    }
    if (map[ny][nx].covered) {
      showToast('Pop this big glass bubble to open the path');
      return;
    }
    walkTo(nx,ny);
  }

  document.querySelectorAll('[data-move]').forEach(button => {
    button.addEventListener('click', () => move(button.dataset.move));
  });

  buildBtn.addEventListener('click', () => {
    if (homeBuilt || resources.wood < 5 || resources.stone < 2) return;
    resources.wood -= 5;
    resources.stone -= 2;
    homeBuilt = true;
    map[player.y][player.x].home = true;
    showToast('Your first little home is built! 🏡');
    render();
  });

  document.addEventListener('keydown', event => {
    const keys = {ArrowUp:'up',w:'up',ArrowDown:'down',s:'down',ArrowLeft:'left',a:'left',ArrowRight:'right',d:'right'};
    if (keys[event.key]) { event.preventDefault(); move(keys[event.key]); }
  });

  window.addEventListener('resize', render);
  render();
})();