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
  /** Which tiles `player`'s trade goes over land across: by a road there, say. A city's own tile always carries it. */
  carriesTrade(player: Player): (tile: Tile) => boolean;
  /** Water `player`'s trade can't pass, for its enemies' ships. None, unless it says. */
  closedTo?(player: Player): Set<Tile>;
  /** What `player` lends and borrows. Nothing, unless it says. */
  loansOf?(player: Player): Loan[];
  /** Which of `cities` `player`'s trade goes by water from: those with a Harbour, or every one by the sea. */
  ports(player: Player, cities: City[]): City[];
  /** Which tiles `player`'s trade can cross by water. */
  sails(player: Player): (tile: Tile) => boolean;
  /** What `player` gets from a tile joined to a city of theirs, one for each source: nothing from what isn't theirs. */
  supplies(player: Player): (tile: Tile) => Resource[];
}
