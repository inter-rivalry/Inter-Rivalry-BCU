PUNI PUNI PARADISE — DUNGEON REBUILD

Replace the contents of your existing:
games/puni-puni-paradise/dungeon/

with the contents of this folder.

Files:
- index.html: dungeon page and HUD
- style.css: responsive visual interface
- dungeon-data.js: five fixed floor layouts
- save-system.js: separate dungeon save + safe merge to the island save
- game.js: isometric renderer, movement, collectibles, floor transitions

Important:
- The main island files are not included or modified.
- Main save key remains puniPuniSave.
- Dungeon progress uses puniPuniDungeonSave.
- Character sprite paths expect the existing shared images folder at:
  games/puni-puni-paradise/images/
  (e.g. images/zen.png and images/zen_walk_1.png).
- If your images folder is elsewhere, the sprite path in game.js will need a small adjustment.
- This is the first playable foundation; it intentionally has no enemies or combat.
