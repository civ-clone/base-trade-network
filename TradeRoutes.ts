import City from '@civ-clone/core-city/City';
import Player from '@civ-clone/core-player/Player';
import Tile from '@civ-clone/core-world/Tile';

/** A resource, by the class that names it, whatever a rule set's resources are. */
export type Resource = abstract new (...args: any[]) => object;

/** What a group of a player's joined cities shares: every resource any of them is joined to. */
export interface TradeGroup {
  cities: Set<City>;
  /** Each resource, and how many sources of it the group is joined to. */
  resources: Map<Resource, number>;
}

/** A resource lent by one player to another. */
export interface Loan {
  amount(): number;
  from(): Player;
  resource(): Resource;
  to(): Player;
}

/**
 * What a rule set says of how trade goes, which `TradeNetwork` works the groups out from. What is asked of every tile is
 *  asked of the player first, so what it depends on of theirs (their research, say) is only looked up once.
 */
export interface TradeRoutes {
  /** Which of `cities`, all `player`'s, are joined to each other by air. None, unless it says. */
  airports?(player: Player, cities: City[]): City[];
  /** Which of `cities` is `player`'s capital, which what they lend leaves and what they borrow reaches. */
  capital(player: Player, cities: City[]): City | null;
  /**
   * Which tiles carry `player`'s trade from one to the next: by a road there, say, or a river or coast where trade needs
   *  no Harbour. A city's own tile always does. What is on them is joined (`supplies`), and so is a road that meets
   *  them, neither of which is so of water that is only sailed across (`sails`). Nothing here heeds `closedTo`: where
   *  enemies' ships close water that carries trade, this has to leave it out. Trade with another player goes this way
   *  only where both of theirs is carried.
   */
  carriesTrade(player: Player): (tile: Tile) => boolean;
  /** Water `player`'s trade can't sail across (`sails`), for its enemies' ships. None, unless it says. */
  closedTo?(player: Player): Set<Tile>;
  /**
   * Whether trade goes straight from one tile to another beside it, where both carry it (`carriesTrade`) or have a city:
   *  for a rule set where a road doesn't meet the sea but in a city, say, whoever's the city is. It has to answer the
   *  same either way round. Trade does, unless this says otherwise.
   */
  joins?(player: Player): (from: Tile, to: Tile) => boolean;
  /** What `player` lends and borrows. Nothing, unless it says. */
  loansOf?(player: Player): Loan[];
  /** Which of `cities` `player`'s trade sails from: those with a Harbour, say. None, where the water carries it. */
  ports(player: Player, cities: City[]): City[];
  /**
   * Which water `player`'s trade can cross between `ports`. It joins them and nothing on the way: not what is in the
   *  water, nor a road that only reaches the shore (see `carriesTrade`). Trade with another player's ports needs only
   *  one of the two to be able to cross.
   */
  sails(player: Player): (tile: Tile) => boolean;
  /** What `player` gets from a tile joined to a city of theirs, one for each source: nothing from what isn't theirs. */
  supplies(player: Player): (tile: Tile) => Resource[];
}
