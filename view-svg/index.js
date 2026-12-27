/* The drawings from outside, for everybody (docs/stable.md). They need a page, and nothing else.
 *   drawMap(svg, page, { onPick, active, plan, cleared })     the map of a floor. moveMap(svg) moves it on, cheap enough for every frame
 *   lifeView(svg, life, page).draw()                         everybody who lives there, over the map
 *   roomSvg(room)                                            one room from above, as text to put into an <svg>
 *   elementsView(world, svg).draw()                          the elements in a world of createWorld
 */
export { drawMap, moveMap } from './map.js';
export { lifeView } from './life.js';
export { roomSvg } from './room.js';
export { elementsView } from './elements.js';
