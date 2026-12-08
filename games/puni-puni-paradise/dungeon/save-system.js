
/* One shared Puni Puni Paradise save.
   Dungeon progress lives inside puniPuniSave. */
(() => {
  "use strict";

  const MAIN_KEY = "puniPuniSave";

  const safeParse = (raw, fallback) => {
    try {
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  };

  function readMain() {
    const data = safeParse(localStorage.getItem(MAIN_KEY), {});

    data.inventory = {
      wood: 0,
      stone: 0,
      crystal: 0,
      health: 100,
      fruit: 0,
      ...(data.inventory || {})
    };

    data.ownedCharacters = data.ownedCharacters || ["zen"];
    data.activeCharacter = data.activeCharacter || "zen";

    data.dungeon = {
      unlockedFloor: 1,
      currentFloor: 1,
      visitedFloors: [1],
      collectedBubbles: [],
      collectedTreasures: [],
      activatedSwitches: [],
      completedFloors: [],
      playerByFloor: {},
      ...(data.dungeon || {})
    };

    // Repair missing or invalid progression fields.
    const dungeon = data.dungeon;

    dungeon.unlockedFloor = Math.max(
      1,
      Number(dungeon.unlockedFloor) || 1
    );

    dungeon.currentFloor = Math.max(
      1,
      Number(dungeon.currentFloor) || 1
    );

    dungeon.visitedFloors = Array.isArray(dungeon.visitedFloors)
      ? dungeon.visitedFloors
      : [1];

    dungeon.collectedBubbles = Array.isArray(dungeon.collectedBubbles)
      ? dungeon.collectedBubbles
      : [];

    dungeon.collectedTreasures = Array.isArray(dungeon.collectedTreasures)
      ? dungeon.collectedTreasures
      : [];

    dungeon.activatedSwitches = Array.isArray(dungeon.activatedSwitches)
      ? dungeon.activatedSwitches
      : [];

    dungeon.completedFloors = Array.isArray(dungeon.completedFloors)
      ? dungeon.completedFloors
      : [];

    dungeon.playerByFloor = dungeon.playerByFloor || {};

    return data;
  }

  function writeMain(nextData) {
    // Always merge with the latest full save so unrelated island fields survive.
    const current = safeParse(localStorage.getItem(MAIN_KEY), {});
    const next = { ...current, ...nextData };

    if (nextData.inventory) {
      next.inventory = {
        ...(current.inventory || {}),
        ...nextData.inventory
      };
    }

    if (nextData.dungeon) {
      next.dungeon = {
        ...(current.dungeon || {}),
        ...nextData.dungeon
      };
    }

    localStorage.setItem(MAIN_KEY, JSON.stringify(next));
    return next;
  }

  function readDungeon() {
    return readMain().dungeon;
  }

  function writeDungeon(dungeon) {
    return writeMain({ dungeon });
  }

  function addCrystals(amount) {
    const data = readMain();

    data.inventory.crystal =
      (Number(data.inventory.crystal) || 0) + amount;

    writeMain({ inventory: data.inventory });

    return data.inventory.crystal;
  }

  window.DungeonSave = {
    readMain,
    writeMain,
    readDungeon,
    writeDungeon,
    addCrystals
  };
})();
