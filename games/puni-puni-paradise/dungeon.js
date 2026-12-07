window.gameState = 'HUB';
window.dungeonEnemies = [];

window.startDungeon = function(floor) {
  window.gameState = 'DUNGEON';
  document.getElementById('panel-floor').classList.remove('open');
  document.getElementById('btn-enter-dungeon').style.display = 'none';
  document.getElementById('btn-craft').style.display = 'none';
  document.getElementById('btn-heroes').style.display = 'none';
  document.getElementById('btn-shop').style.display = 'none';
  
  document.getElementById('toast').textContent = 'Entering Shadowfall Labyrinth...';
  document.getElementById('toast').classList.add('show');
  
  // Setup enemies
  window.dungeonEnemies = [
    {x:5, y:5, hp:2, element:'fire'},
    {x:10, y:10, hp:2, element:'ice'}
  ];
};

window.exitDungeon = function() {
  window.gameState = 'HUB';
  document.getElementById('btn-craft').style.display = 'block';
  document.getElementById('btn-heroes').style.display = 'block';
  document.getElementById('btn-shop').style.display = 'block';
  if (player) player.x = 14, player.y = 15; // reset position
};

window.drawDungeon = function(ctx, W, H) {
  // Draw dark background
  ctx.fillStyle = '#2c3e50'; ctx.fillRect(0,0,W,H);
  
  // Draw a temporary "Return" button for testing
  ctx.fillStyle = '#e74c3c'; ctx.fillRect(W/2 - 50, H - 100, 100, 40);
  ctx.fillStyle = '#fff'; ctx.font = '20px Arial'; ctx.textAlign = 'center';
  ctx.fillText('EXIT', W/2, H - 75);
  
  // (Click logic for exit is handled in the main loop or here)
};
