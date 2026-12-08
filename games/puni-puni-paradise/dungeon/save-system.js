/* Save bridge: dungeon progress is separate; island save is merged, never replaced. */
(() => {
  const MAIN_KEY = "puniPuniSave";
  const DUNGEON_KEY = "puniPuniDungeonSave";
  const safeParse = (raw, fallback) => { try { return raw ? JSON.parse(raw) : fallback; } catch { return fallback; } };

  function readMain() {
    const data = safeParse(localStorage.getItem(MAIN_KEY), {});
    data.inventory = {...{wood:0,stone:0,crystal:0,health:100,fruit:0}, ...(data.inventory || {})};
    data.ownedCharacters = data.ownedCharacters || ["zen"];
    data.activeCharacter = data.activeCharacter || "zen";
    return data;
  }
  function writeMain(patch) {
    const current = safeParse(localStorage.getItem(MAIN_KEY), {});
    const next = {...current, ...patch};
    if (patch.inventory) next.inventory = {...(current.inventory || {}), ...patch.inventory};
    localStorage.setItem(MAIN_KEY, JSON.stringify(next));
    return next;
  }
  function readDungeon() {
    const saved = safeParse(localStorage.getItem(DUNGEON_KEY), null);
    return saved || {unlockedFloor:1,currentFloor:1,health:100,visitedFloors:[1],collectedBubbles:[],collectedTreasures:[],activatedSwitches:[],completedFloors:[]};
  }
  function writeDungeon(data) { localStorage.setItem(DUNGEON_KEY, JSON.stringify(data)); }
  window.DungeonSave = {readMain,writeMain,readDungeon,writeDungeon};
})();