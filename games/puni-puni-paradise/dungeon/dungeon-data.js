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
      decor: props.decor || []
    };
  };

  window.DUNGEON_FLOORS = [
    makeFloor(1,"Mossy Entrance","The first whisper beneath the island",{
      ground:"#617d68",groundAlt:"#6d8b72",wall:"#344d48",wallTop:"#54776b",water:"#477e91",accent:"#b6f3d2"
    },"Navigate the labyrinth. Find the secret rooms. Reach the stairs.",{
      start:[2,2], stairs:[22,22],
      // Full 25x25 Maze Walls
      walls:[
        ...Array.from({length:22},(_,i)=>[4,i+1]), 
        ...Array.from({length:22},(_,i)=>[7,i+1]), 
        ...Array.from({length:22},(_,i)=>[10,i+1]), 
        ...Array.from({length:22},(_,i)=>[13,i+1]), 
        ...Array.from({length:22},(_,i)=>[16,i+1]), 
        ...Array.from({length:22},(_,i)=>[19,i+1]), 
        ...Array.from({length:22},(_,i)=>[22,i+1])
      ],
      // Secret walls hidden in the maze
      secrets:[[4,12], [10,12], [16,12], [22,12]],
      
      // Bubbles scattered throughout the maze paths
      bubbles:[
        [2,3],[3,3],[2,5],[3,5],[2,7],[3,7],[2,9],[3,9],[2,11],[3,11],[2,13],[3,13],[2,15],[3,15],[2,17],[3,17],[2,19],[3,19],[2,21],[3,21],
        [5,2],[6,2],[5,4],[6,4],[5,6],[6,6],[5,8],[6,8],[5,10],[6,10],[5,12],[6,12],[5,14],[6,14],[5,16],[6,16],[5,18],[6,18],[5,20],[6,20],
        [8,3],[9,3],[8,5],[9,5],[8,7],[9,7],[8,9],[9,9],[8,11],[9,11],[8,13],[9,13],[8,15],[9,15],[8,17],[9,17],[8,19],[9,19],[8,21],[9,21],
        [11,2],[12,2],[11,4],[12,4],[11,6],[12,6],[11,8],[12,8],[11,10],[12,10],[11,12],[12,12],[11,14],[12,14],[11,16],[12,16],[11,18],[12,18],[11,20],[12,20],
        [14,3],[15,3],[14,5],[15,5],[14,7],[15,7],[14,9],[15,9],[14,11],[15,11],[14,13],[15,13],[14,15],[15,15],[14,17],[15,17],[14,19],[15,19],[14,21],[15,21],
        [17,2],[18,2],[17,4],[18,4],[17,6],[18,6],[17,8],[18,8],[17,10],[18,10],[17,12],[18,12],[17,14],[18,14],[17,16],[18,16],[17,18],[18,18],[17,20],[18,20],
        [20,3],[21,3],[20,5],[21,5],[20,7],[21,7],[20,9],[21,9],[20,11],[21,11],[20,13],[21,13],[20,15],[21,15],[20,17],[21,17],[20,19],[21,19],[20,21],[21,21]
      ],
      treasures:[[3,10], [9,10], [15,10], [21,10]],
      decor:[[2,2,"fern"],[22,22,"flower"]]
    }),
    makeFloor(2,"Crystal Garden","A quiet garden glowing from within",{
      ground:"#526e75",groundAlt:"#60818a",wall:"#304b59",wallTop:"#527b83",water:"#3c8da5",accent:"#9af6ff"
    },"Follow the crystal trail and find the garden's hidden cache.",{
      walls:[[4,4],[4,5],[4,6],[12,4],[12,5],[12,6],[8,10],[9,10]],
      water:[[6,8],[7,8],[8,8],[9,8],[10,8]],
      bridges:[[8,8],[9,8]],
      bubbles:[[3,8],[6,4],[10,4],[13,8],[8,13],[3,15],[6,17],[11,16],[15,12],[18,8],[20,15],[21,20],[5,11],[9,18],[14,5],[17,19],[22,10]],
      treasures:[[8,3],[13,13]],
      decor:[[3,3,"crystal"],[13,3,"crystal"],[6,12,"mushroom"],[11,12,"mushroom"]]
    }),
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
