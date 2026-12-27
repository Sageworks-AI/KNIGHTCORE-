/* The shelf: walls, grounds, roofs, objects and traps that came out of packs (packs.js), for the rooms that use them.
 *   stock(room, shelf)       puts it with a room and its look, and returns the room. The entry of a floor (floors.js) has one too
 *   shelfOf(room).walls      { 'mine:reed':{ ... } }. Empty for a room of our own, so then only the names of looks.js, roofs.js, objects.js and traps.js hold
 * It is under a symbol: a copy made with { ...room } keeps it, and JSON leaves it out. A room read from JSON is stocked again by the battle that is given its packs.
 */
export const SHELF = Symbol('shelf'), KINDS = ['walls', 'grounds', 'roofs', 'objects', 'traps'];
const NONE = Object.freeze(Object.fromEntries(KINDS.map(k => [k, Object.freeze({})])));

export const shelfOf = o => o?.[SHELF] || NONE;
export function stock(o, shelf) { if (shelf && shelf !== NONE) { o[SHELF] = shelf; if (o.look) o.look[SHELF] = shelf; } return o; }
/** Several as one. Names cannot meet: the id of the pack comes first. */
export const shelfFrom = list => list.length ? Object.fromEntries(KINDS.map(k => [k, Object.assign({}, ...list.map(s => s[k]))])) : NONE;
