# The phases

Phases 1 to 6 finish one dungeon, and phase 7 makes it unlimited. Phase 0 brought the prototypes in unchanged.

The idea: the dungeon is a living SVG drawing. Every room, monster and explorer is its own small object with its own rule for moving, and nothing waits for a turn. Chaos comes from having few shared rules. Only two hold everywhere: nothing leaves the dungeon, and every room can still be reached.

| Phase | Done when |
|---|---|
| 1. Room data | The SVG map and the 3D rooms both draw from one description |
| 2. The drawn dungeon | The still picture looks finished |
| 3. Movement | It runs ten minutes with every room still reachable |
| 4. Monsters and explorers | They roam between rooms and react to each other |
| 5. Layers and chaos | Full chaos still runs without breaking |
| 6. Step inside | You can cross the dungeon in first person |
| 7. Unlimited dungeons | It keeps growing without slowing down |

Layers wait until phase 5 because they move everything built before them at once. Each layer is a floor with its own speed and direction, and stairs open only while two floors line up.
