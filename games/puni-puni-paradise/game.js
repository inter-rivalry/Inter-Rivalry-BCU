(() => {
  const world = document.getElementById('world');
  const woodEl = document.getElementById('wood');
  const stoneEl = document.getElementById('stone');
  const crystalEl = document.getElementById('crystal');
  const missionEl = document.getElementById('mission');
  const buildBtn = document.getElementById('buildBtn');
  const toastEl = document.getElementById('toast');

  const SIZE = 8;
  const resources = { wood: 0, stone: 0, crystal: 0 };
  let cleared = 0;
  let player = { x: 3, y: 3 };
  let homeBuilt = false;
  let toastTimer;
  let audioCtx;

  // The first island is deliberately small and readable; every covered tile can be explored.
  const map = [];
  const kinds = ['tree','rock','flower','crystal','bush','log'];
  const icons = { tree:'🌳', rock:'🪨', flower:'🌼', crystal:'💎', bush:'🌿', log:'🪵', empty:'', home:'🏡' };
  const yields = {
    tree: {wood:2}, rock:{stone:2}, flower:{wood:1}, crystal:{crystal:1,stone:1},
    bush:{wood:1}, log:{wood:2,stone:0}
  };

  for (let y=0; y<SIZE; y++) {
    map[y] = [];
    for (let x=0; x<SIZE; x++) {
      // A small starting clearing around the explorer, with a resource under each glass dome elsewhere.
      const start = x === player.x && y === player.y;
      const kind = kinds[(x*7 + y*5 + x*y) % kinds.length];
      map[y][x] = { kind, covered: !start, home: false };
      if (start) map[y][x].kind = 'empty';
    }
  }

  function makeTile(x,y) {
    const data = map[y][x];
    const tile = document.createElement('button');
    tile.className = 'tile' + (!data.covered ? ' cleared' : '') + (data.home ? ' home' : '');
    tile.type = 'button';
    tile.dataset.x = x;
    tile.dataset.y = y;
    tile.setAttribute('aria-label', `Tile ${x+1}, ${y+1}${data.covered ? ', bubble covered' : ', cleared'}`);
    const terrain = document.createElement('span');
    terrain.className = 'terrain';
    terrain.textContent = data.home ? icons.home : (data.covered ? icons[data.kind] : (data.kind === 'empty' ? '·' : icons[data.kind]));
    tile.appendChild(terrain);
    if (data.covered) {
      const dome = document.createElement('span');
      dome.className = 'dome';
      tile.appendChild(dome);
    }
    if (x === player.x && y === player.y) {
      const avatar = document.createElement('span');
      avatar.className = 'player';
      avatar.textContent = '🧑🏻‍🌾';
      tile.appendChild(avatar);
    }
    tile.addEventListener('click', () => tapTile(x,y,tile));
    return tile;
  }

  function render() {
    world.innerHTML = '';
    for (let y=0; y<SIZE; y++) for (let x=0; x<SIZE; x++) world.appendChild(makeTile(x,y));
    updateHUD();
  }

  function updateHUD() {
    woodEl.textContent = resources.wood;
    stoneEl.textContent = resources.stone;
    crystalEl.textContent = resources.crystal;
    missionEl.textContent = homeBuilt ? 'Your first home is ready!' : `Clear ${Math.max(0,5-cleared)} more bubble tile${5-cleared===1?'':'s'}`;
    buildBtn.disabled = homeBuilt || resources.wood < 5 || resources.stone < 2;
    buildBtn.innerHTML = homeBuilt ? '✓ Home built' : '＋ Build a hut <span>🪵 5 · 🪨 2</span>';
  }

  function showToast(message) {
    toastEl.textContent = message;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 1350);
  }

  function popSound() {
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(620, now);
      osc.frequency.exponentialRampToValueAtTime(210, now + .12);
      gain.gain.setValueAtTime(.0001, now);
      gain.gain.exponentialRampToValueAtTime(.13, now + .012);
      gain.gain.exponentialRampToValueAtTime(.0001, now + .16);
      osc.connect(gain); gain.connect(audioCtx.destination);
      osc.start(now); osc.stop(now + .17);
    } catch (_) {}
  }

  function tapTile(x,y,tile) {
    const data = map[y][x];
    if (!data.covered) {
      if (Math.abs(player.x-x) + Math.abs(player.y-y) <= 1) {
        player = {x,y}; render();
      } else {
        showToast('Move closer to explore this tile');
      }
      return;
    }
    // Pop is limited to adjacent tiles so opening the island feels like exploring outward.
    if (Math.abs(player.x-x) + Math.abs(player.y-y) > 1) {
      showToast('Pop a bubble next to your explorer first!');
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
    setTimeout(render, 250);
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
      showToast('Pop this bubble to open the path');
      return;
    }
    player = {x:nx,y:ny};
    render();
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

  // Keyboard support for desktop testing.
  document.addEventListener('keydown', event => {
    const keys = {ArrowUp:'up',w:'up',ArrowDown:'down',s:'down',ArrowLeft:'left',a:'left',ArrowRight:'right',d:'right'};
    if (keys[event.key]) { event.preventDefault(); move(keys[event.key]); }
  });

  render();
})();