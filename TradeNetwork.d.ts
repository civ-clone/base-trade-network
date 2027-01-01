import { Resource, TradeGroup, TradeRoutes } from './TradeRoutes';
import City from '@civ-clone/core-city/City';
import CityImprovementRegistry from '@civ-clone/core-city-improvement/CityImprovementRegistry';
import CityRegistry from '@civ-clone/core-city/CityRegistry';
import Player from '@civ-clone/core-player/Player';
import PlayerResearchRegistry from '@civ-clone/core-science/PlayerResearchRegistry';
import Tile from '@civ-clone/core-world/Tile';
import { TileImprovementRegistry } from '@civ-clone/core-tile-improvement/TileImprovementRegistry';
import Turn from '@civ-clone/core-turn-based-game/Turn';
export interface TradeNetworkRegistries {
  cityImprovementRegistry: CityImprovementRegistry;
  cityRegistry: CityRegistry;
  /** Wars, embassies and all else between players, which open and close their roads. */
  interactionRegistry: {
    readonly length: number;
  };
  playerResearchRegistry: PlayerResearchRegistry;
  tileImprovementRegistry: TileImprovementRegistry;
  turn: Turn;
}
/**
 * Which of a player's cities are joined, and what they share, by what a rule set says joins them (`TradeRoutes`): tiles
 *  that carry trade between them, a port in each and a way by water between those, or an airport in each.
 *
 * Worked out when first asked for, and again once anything it depends on has changed: what a city may build asks for it
 *  over and over. Borders that move, ships that sail and buildings that are lost or
 *  swapped for others within a turn count from the next.
 */
export declare class TradeNetwork {
  private _joined;
  private _known;
  private _lent;
  private _registries;
  private _routes;
  constructor(registries: TradeNetworkRegistries, routes: TradeRoutes);
  /** The group `city` is in: itself alone when it's joined to nothing. */
  groupOf(city: City): TradeGroup;
  /** The group of `player`'s cities that `tile` is joined to, whoever's it is, or `null` of one that none is. */
  groupAt(player: Player, tile: Tile): TradeGroup | null;
  /** The groups `player`'s cities make, each city in one, with what is lent gone from the capital's and what is borrowed in it. */
  groups(player: Player): TradeGroup[];
  /** `player`'s capital, or `null` while they have none. */
  capitalOf(player: Player): City | null;
  /** Whether tiles that carry trade join `tile` to `player`'s capital, or to any city that is joined to it. */
  reaches(player: Player, tile: Tile): boolean;
  /** How many sources of `resource` of their own `player`'s capital is joined to, whatever they lend of them. */
  supplied(player: Player, resource: Resource): number;
  /**
   * Whether trade can go between two players' capitals: over land, by airports joined to each, or between ports
   *  joined to each, by water that the ships of either could sail and no enemy of either has a ship on.
   */
  areJoined(player: Player, other: Player): boolean;
  private reachOf;
  /** How many sources of `resource` `city` is joined to. */
  sources(city: City, resource: Resource): number;
  private work;
}
export default TradeNetwork;
