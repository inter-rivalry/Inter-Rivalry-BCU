(() => {
  const SIZE = 25;
  
  const makeFloor = (id, name, subtitle, palette, description, props = {}) => {
    const map = Array.from({length: SIZE}, (_, y) =>
      Array.from({length: SIZE}, (_, x) => (x===0||y===0||x===SIZE-1||y===SIZE-1) ? "#" : ".")
    );
    (props.walls || []).forEach(([x,y]) => { if(map[y] && map[y][x]) map[y][x]="#"; });
    (props.water || []).forEach(([x,y]) => { if(map[y] && map[y][x]) map[y][x]="~"; });
    (props.bridges || []).forEach(([x,y]) => { if(map[y] && map[y][x]) map[y][x]="="; });
    (props.secrets || []).forEach(([x,y]) => { if(map[y] && map[y][x]) map[y][x]="O"; });
    (props.spikes || []).forEach(([x,y]) => { if(map[y] && map[y][x]) map[y][x]="^"; });
    
    const start = props.start || [2,12];
    const stairs = props.stairs || [22,12];
    map[start[1]][start[0]] = "P";
    map[stairs[1]][stairs[0]] = "S";
    (props.switches || []).forEach(([x,y]) => { if(map[y] && map[y][x]!== "#") map[y][x]="X"; });
    
    return {
      id, name, subtitle, palette, description, map: map.map(row=>row.join("")),
      start, stairs,
      bubbles: props.bubbles || [],
      treasures: props.treasures || [],
      switches: props.switches || [],
      spikes: props.spikes || [],
      decor: props.decor || []
    };
  };

  window.DUNGEON_FLOORS = [
    // FLOOR 1 (Maze)
    makeFloor(1,"Mossy Entrance","The first whisper beneath the island",{
      ground:"#617d68",groundAlt:"#6d8b72",wall:"#344d48",wallTop:"#54776b",water:"#477e91",accent:"#b6f3d2"
    },"Navigate the labyrinth. Find the secret rooms. Reach the stairs.",{
      start:[2,2], stairs:[22,22],
      walls:[
        ...Array.from({length:18},(_,i)=>[5,i+3]), 
        ...Array.from({length:18},(_,i)=>[8,i+3]), 
        ...Array.from({length:18},(_,i)=>[11,i+3]), 
        ...Array.from({length:18},(_,i)=>[14,i+3]), 
        ...Array.from({length:18},(_,i)=>[17,i+3]), 
        ...Array.from({length:18},(_,i)=>[20,i+3]), 
        [6,5],[7,5],[6,8],[7,8],[6,11],[7,11],
        [9,5],[10,5],[9,8],[10,8],[9,11],[10,11],
        [12,5],[13,5],[12,8],[13,8],[12,11],[13,11],
        [15,5],[16,5],[15,8],[16,8],[15,11],[16,11],
        [18,5],[19,5],[18,8],[19,8],[18,11],[19,11],
      ],
      secrets:[[5,10], [8,10], [11,10], [14,10], [17,10], [20,10]],
      bubbles:[
        [3,3],[6,3],[9,3],[12,3],[15,3],[18,3],[21,3],
        [3,6],[6,6],[9,6],[12,6],[15,6],[18,6],[21,6],
        [3,9],[6,9],[9,9],[12,9],[15,9],[18,9],[21,9],
        [3,12],[6,12],[9,12],[12,12],[15,12],[18,12],[21,12],
        [3,15],[6,15],[9,15],[12,15],[15,15],[18,15],[21,15],
        [3,18],[6,18],[9,18],[12,18],[15,18],[18,18],[21,18],
        [3,21],[6,21],[9,21],[12,21],[15,21],[18,21],[21,21]
      ],
      treasures:[[6,10],[9,10],[12,10],[15,10],[18,10],[21,10]],
      decor:[[2,5,"fern"],[10,3,"flower"],[20,2,"fern"],[8,20,"flower"]]
    }),
    
    // FLOOR 2 (Slimes)
    makeFloor(2,"Crystal Caverns","A quiet cave filled with monsters",{
      ground:"#4a3b5a",groundAlt:"#5a486b",wall:"#2e2340",wallTop:"#4a3b5a",water:"#3f6f91",accent:"#ffd700"
    },"Defeat all the slimes to unlock the stairs.",{
      start:[2,2], stairs:[22,22],
      walls:[
        [5,5],[5,6],[6,5], 
        [10,4],[11,4],[10,5],
        [15,8],[16,8],[15,9],
        [8,12],[9,12],[8,13],
        [18,15],[19,15],[18,16],
        [4,18],[5,18],[4,19],
        [12,20],[13,20],[12,21]
      ],
      bubbles:[[3,3],[7,7],[12,3],[17,3],[21,4],[3,10],[7,15],[12,10],[17,12],[21,10],[3,20],[7,20],[12,17],[17,20],[21,20]],
      treasures:[[6,6],[15,15],[20,5]],
      decor:[[3,3,"crystal"],[20,20,"crystal"]]
    }),
    
    // FLOOR 3 (Sunken Hall - HARD)
    makeFloor(3,"Sunken Hall","Water remembers every footstep",{
      ground:"#536b78",groundAlt:"#627e89",wall:"#344653",wallTop:"#536e7a",water:"#286f91",accent:"#8feaff"
    },"Cross the bridges, hit both switches, and avoid the spikes.",{
      start:[2,2], stairs:[22,22],
      
      // Water splits the room into sections
      water:[
        ...Array.from({length:20},(_,i)=>[6,i+2]), // Left river
        ...Array.from({length:20},(_,i)=>[12,i+2]), // Middle river
        ...Array.from({length:20},(_,i)=>[18,i+2])  // Right river
      ],
      
      // Bridges to cross
      bridges:[
        [6,12],[6,13], // Left bridge
        [12,2],[12,3],[12,12],[12,13],[12,20],[12,21], // Middle bridges
        [18,12],[18,13] // Right bridge
      ],
      
      // Two switches to press
      switches:[[3,2], [22,20]],
      
      // Spikes on the final bridge
      spikes:[[18,11], [18,14], [18,15], [18,16], [18,17], [18,18], [18,19], [18,20], [18,21]],
      
      bubbles:[[3,10],[4,10],[9,10],[10,10],[15,10],[16,10],[21,10]],
      treasures:[[3,22],[22,2]],
      decor:[[3,3,"reed"],[22,22,"reed"]]
    }),
    
    // FLOOR 4 (Library)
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
    
    // FLOOR 5 (Heart)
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
