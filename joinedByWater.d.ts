import City from '@civ-clone/core-city/City';
import Tile from '@civ-clone/core-world/Tile';
/** The groups of `ports` joined by water that trade can cross (`sails`), from a tile beside one to a tile beside another. */
export declare const joinedByWater: (
  ports: City[],
  sails: (tile: Tile) => boolean
) => City[][];
export default joinedByWater;
