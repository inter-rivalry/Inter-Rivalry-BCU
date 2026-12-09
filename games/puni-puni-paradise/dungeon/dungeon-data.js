(() => {
  const SIZE = 25;
  
  // Floor 1 Generator (The Maze)
  function generateMazeFloor1() {
    const map = Array.from({length: SIZE}, () => Array(SIZE).fill("#"));
    function carve(x, y) {
      map[y][x] = ".";
      const dirs = [[0,-2],[0,2],[-2,0],[2,0]];
      dirs.sort(() => Math.random() - 0.5);
      for (let [dx,dy] of dirs) {
        const nx = x+dx, ny = y+dy;
        if (nx > 0 && ny > 0 && nx < SIZE-1 && ny < SIZE-1 && map[ny][nx] === "#") {
          map[y+dy/2][x+dx/2] = ".";
          carve(nx, ny);
        }
      }
    }
    carve(2, 2);
    for(let i=0; i<20; i++) {
      let rx = Math.floor(Math.random()*(SIZE-4))+2;
      let ry = Math.floor(Math.random()*(SIZE-4))+2;
      if(map[ry][rx] === "#") {
        if (map[ry][rx-1] === "." && map[ry][rx+1] === ".") map[ry][rx] = ".";
        else if (map[ry-1][rx] === "." && map[ry+1][rx] === ".") map[ry][rx] = ".";
      }
    }
    map[22][22] = "S"; map[21][22] = "."; map[22][21] = ".";
    const wallsList = [], bubblesList = [], treasuresList = [];
    for(let y=1; y<SIZE-1; y++) {
      for(let x=1; x<SIZE-1; x++) {
        if(map[y][x] === "#") wallsList.push([x,y]);
        else if (map[y][x] === ".") {
          if (Math.random() < 0.20) bubblesList.push([x,y]);
          if (Math.random() < 0.03) treasuresList.push([x,y]);
        }
      }
    }
    const secrets = [];
    for(let i=0; i<6; i++) {
      let sx = Math.floor(Math.random()*(SIZE-4))+2;
      let sy = Math.floor(Math.random()*(SIZE-4))+2;
      if (map[sy][sx] === "#") { secrets.push([sx, sy]); map[sy][sx] = "O"; }
    }
    return {
      id: 1, name: "Mossy Labyrinth", subtitle: "The first whisper beneath the island",
      palette: { ground:"#617d68",groundAlt:"#6d8b72",wall:"#344d48",wallTop:"#54776b",water:"#477e91",accent:"#b6f3d2" },
      description: "Navigate the labyrinth. Find the secret rooms. Reach the stairs.",
      map: map.map(row=>row.join("")),
      start: [2,2], stairs: [22,22],
      bubbles: bubblesList, treasures: treasuresList, switches: [], decor: [[2,5,"fern"],[10,3,"flower"]]
    };
  }

  // Floor 2 Generator (Crystal Mines)
  function generateCrystalMines() {
    const map = Array.from({length: SIZE}, () => Array(SIZE).fill("#"));
    // Create a large open cave
    for(let y=2; y<SIZE-2; y++) {
      for(let x=2; x<SIZE-2; x++) {
        map[y][x] = ".";
      }
    }
    // Add jagged crystal pillars
    for(let i=0; i<30; i++) {
      let cx = Math.floor(Math.random()*(SIZE-6))+3;
      let cy = Math.floor(Math.random()*(SIZE-6))+3;
      for(let dy=-1; dy<=1; dy++) {
        for(let dx=-1; dx<=1; dx++) {
          if (Math.random() > 0.3) map[cy+dy][cx+dx] = "#";
        }
      }
    }
    // Clear start and stairs
    map[2][2] = "."; map[2][3] = "."; map[3][2] = ".";
    map[22][22] = "S"; map[21][22] = "."; map[22][21] = ".";
    
    // Place switch
    map[12][12] = "X";

    const bubblesList = [], treasuresList = [], wallsList = [];
    for(let y=1; y<SIZE-1; y++) {
      for(let x=1; x<SIZE-1; x++) {
        if(map[y][x] === "#") wallsList.push([x,y]);
        else if (map[y][x] === "." && Math.random() < 0.15) {
          bubblesList.push([x,y]);
        }
      }
    }
    // Place 3 treasures in corners
    treasuresList.push([3,20], [20,3], [20,20]);

    return {
      id: 2, name: "Crystal Mines", subtitle: "A quiet cave filled with monsters",
      palette: { ground:"#4a3b5a",groundAlt:"#5a486b",wall:"#2e2340",wallTop:"#4a3b5a",water:"#3f6f91",accent:"#ffd700" },
      description: "Defeat all the slimes to unlock the stairs.",
      map: map.map(row=>row.join("")),
      start: [2,2], stairs: [22,22],
      bubbles: bubblesList, treasures: treasuresList, switches: [], decor: [[3,3,"crystal"],[20,20,"crystal"]]
    };
  }

  const makeFloor = (id, name, subtitle, palette, description, props = {}) => {
    const map = Array.from({length: SIZE}, (_, y) =>
      Array.from({length: SIZE}, (_, x) => (x===0||y===0||x===SIZE-1||y===SIZE-1) ? "#" : ".")
    );
    (props.walls || []).forEach(([x,y]) => { if(map[y] && map[y][x]) map[y][x]="#"; });
    (props.water || []).forEach(([x,y]) => { if(map[y] && map[y][x]) map[y][x]="~"; });
    (props.bridges || []).forEach(([x,y]) => { if(map[y] && map[y][x]) map[y][x]="="; });
    (props.secrets || []).forEach(([x,y]) => { if(map[y] && map[y][x]) map[y][x]="O"; });
    const start = props.start || [2,12];
    const stairs = props.stairs || [22,12];
    map[start[1]][start[0]] = "P";
    map[stairs[1]][stairs[0]] = "S";
    (props.switches || []).forEach(([x,y]) => { if(map[y] && map[y][x]!== "#") map[y][x]="X"; });
    return {
      id, name, subtitle, palette, description, map: map.map(row=>row.join("")),
      start, stairs, bubbles: props.bubbles || [], treasures: props.treasures || [], switches: props.switches || [], decor: props.decor || []
    };
  };

  window.DUNGEON_FLOORS = [
    generateMazeFloor1(),
    generateCrystalMines(),
    makeFloor(3,"Sunken Hall","Water remembers every footstep",{
      ground:"#536b78",groundAlt:"#627e89",wall:"#344653",wallTop:"#536e7a",water:"#286f91",accent:"#8feaff"
    },"Cross the old hall using its stone bridges.",{
      walls:[[3,4],[4,4],[5,4],[11,12],[12,12],[13,12],[8,3],[8,4]],
      water:[[6,6],[7,6],[8,6],[9,6],[10,6],[6,7],[6,8],[6,9],[10,7],[10,8],[10,9]],
      bridges:[[8,6],[6,8],[10,8]],
      switches:[[8,11]],
      bubbles:[[3,10],[4,12],[12,4],[13,9],[3,16],[5,19],[9,15],[14,16],[17,5],[19,11],[21,18],[4,8],[7,14],[15,4],[18,16]],
      treasures:[[13,3]],
      decor:[[3,3,"reed"],[13,13,"reed"],[8,13,"mushroom"]]
    }),
    makeFloor(4,"Forgotten Library","Dusty pages hold a sleeping light",{
      ground:"#786b65",groundAlt:"#8b7b70",wall:"#4b4149",wallTop:"#77616b",water:"#466c83",accent:"#ffe2a6"
    },"Search between the shelves and awaken the library switch.",{
      walls:[[4,3],[4,4],[4,5],[4,6],[8,3],[8,4],[8,5],[8,6],[12,3],[12,4],[12,5],[12,6],
             [4,10],[4,11],[8,10],[8,11],[12,10],[12,11]],
      switches:[[8,8]],
      bubbles:[[2,4],[6,8],[10,8],[14,8],[6,13],[2,17],[5,19],[9,15],[13,16],[17,18],[20,5],[3,9],[7,15],[11,17],[16,8]],
      treasures:[[2,13],[14,13]],
      decor:[[6,3,"book"],[10,3,"book"],[6,11,"book"],[10,11,"book"]]
    }),
    makeFloor(5,"Heart of the Dungeon","The island's forgotten light",{
      ground:"#625d7d",groundAlt:"#746d91",wall:"#393651",wallTop:"#5b5678",water:"#3f6f91",accent:"#ffd88c"
    },"Reach the ancient heart. Its story is only beginning.",{
      walls:[[5,5],[5,6],[5,10],[5,11],[11,5],[11,6],[11,10],[11,11]],
      bubbles:[[3,8],[8,3],[13,8],[8,13],[3,16],[6,6],[10,6],[15,16],[18,8],[20,18],[5,13],[9,19],[16,4],[21,11]],
      treasures:[[3,3],[13,3],[8,8]],
      decor:[[3,6,"crystal"],[13,6,"crystal"],[3,10,"crystal"],[13,10,"crystal"]]
    })
  ];
})();
