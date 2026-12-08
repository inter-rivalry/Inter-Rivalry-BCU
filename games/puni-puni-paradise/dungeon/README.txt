PUNI PUNI PARADISE — DUNGEON UPDATE

INSTALL
1. Replace the files inside your existing dungeon/ folder with the files in this package.
2. IMPORTANT: Keep your existing dungeon/games/ folder and its images:
   - dungeon/games/chest.png
   - dungeon/games/steps.png
3. Keep the main game's images/ folder unchanged. The dungeon reads the selected character sprites from ../images/.
4. Commit and push the changes to GitHub Pages, then hard-refresh the game.

SAVE SYSTEM
- Uses the SAME localStorage key as the island: puniPuniSave.
- Dungeon progress is stored inside puniPuniSave.dungeon.
- Health is shared: inventory.health.
- Crystals and the selected character are shared with the island.
- No separate dungeon save key and no separate dungeon health.
- Writes merge into the existing save so unrelated island fields are preserved.

ART ASSETS
The package intentionally does not replace your personal chest.png or steps.png files.
Keep those in dungeon/games/.

CONTROLS
- Keyboard: WASD or arrow keys.
- Touch: hold the direction buttons.
