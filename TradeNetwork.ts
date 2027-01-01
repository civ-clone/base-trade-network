import { Loan, Resource, TradeGroup, TradeRoutes } from './TradeRoutes';
import City from '@civ-clone/core-city/City';
import CityImprovementRegistry from '@civ-clone/core-city-improvement/CityImprovementRegistry';
import CityRegistry from '@civ-clone/core-city/CityRegistry';
import Player from '@civ-clone/core-player/Player';
import PlayerResearchRegistry from '@civ-clone/core-science/PlayerResearchRegistry';
import Tile from '@civ-clone/core-world/Tile';
import { TileImprovementRegistry } from '@civ-clone/core-tile-improvement/TileImprovementRegistry';
import Turn from '@civ-clone/core-turn-based-game/Turn';
import { joinedByWater } from './joinedByWater';

/** What a player has of their own, before anything is lent, and how far it reaches from their capital. */
interface Reach {
  /** The group each tile that carries trade, or has a city, is in. */
  at: Map<Tile, TradeGroup>;
  capital: { city: City; group: TradeGroup } | null;
  groups: TradeGroup[];
  hasAirport: boolean;
  /** Every stretch of land route their capital's group is on, and where its cities are along it. */
  land: { cities: Tile[]; tiles: Set<Tile> }[];
  ports: City[];
}

export interface TradeNetworkRegistries {
  cityImprovementRegistry: CityImprovementRegistry;
  cityRegistry: CityRegistry;
  /** Wars, embassies and all else between players, which open and close their roads. */
  interactionRegistry: { readonly length: number };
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
export class TradeNetwork {
  private _joined = new Map<Player, Map<Player, [string, boolean]>>();
  private _known = new Map<Player, [state: string, reach: Reach]>();
  private _lent = new Map<Player, [string, Reach, TradeGroup[]]>();
  private _registries: TradeNetworkRegistries;
  private _routes: TradeRoutes;

  constructor(registries: TradeNetworkRegistries, routes: TradeRoutes) {
    this._registries = registries;
    this._routes = routes;
  }

  /** The group `city` is in: itself alone when it's joined to nothing. */
  groupOf(city: City): TradeGroup {
    return (
      this.groups(city.player()).find(({ cities }) => cities.has(city)) ?? {
        cities: new Set([city]),
        resources: new Map(),
      }
    );
  }

  /** The group of `player`'s cities that `tile` is joined to, whoever's it is, or `null` of one that none is. */
  groupAt(player: Player, tile: Tile): TradeGroup | null {
    const reach = this.reachOf(player),
      group = reach.at.get(tile);

    return group === undefined
      ? null
      : this.groups(player)[reach.groups.indexOf(group)];
  }

  /** The groups `player`'s cities make, each city in one, with what is lent gone from the capital's and what is borrowed in it. */
  groups(player: Player): TradeGroup[] {
    const loans = this._routes.loansOf?.(player) ?? [],
      reach = this.reachOf(player),
      { capital, groups } = reach;

    if (loans.length === 0 || capital === null) {
      return groups;
    }

    const state = loans
        .map((loan) =>
          [loan.from() === player, loan.amount(), loan.resource().name].join()
        )
        .join(';'),
      known = this._lent.get(player);

    if (known?.[0] === state && known[1] === reach) {
      return known[2];
    }

    const resources = new Map(capital.group.resources);

    loans.forEach((loan): void => {
      const resource = loan.resource();

      resources.set(
        resource,
        (resources.get(resource) ?? 0) +
          (loan.to() === player ? loan.amount() : 0 - loan.amount())
      );
    });

    resources.forEach((amount, resource): void => {
      if (amount <= 0) {
        resources.delete(resource);
      }
    });

    const adjusted = groups.map((group) =>
      group === capital.group ? { ...group, resources } : group
    );

    this._lent.set(player, [state, reach, adjusted]);

    return adjusted;
  }

  /** `player`'s capital, or `null` while they have none. */
  capitalOf(player: Player): City | null {
    return this.reachOf(player).capital?.city ?? null;
  }

  /** Whether tiles that carry trade join `tile` to `player`'s capital, or to any city that is joined to it. */
  reaches(player: Player, tile: Tile): boolean {
    return this.reachOf(player).land.some(({ tiles }) => tiles.has(tile));
  }

  /** How many sources of `resource` of their own `player`'s capital is joined to, whatever they lend of them. */
  supplied(player: Player, resource: Resource): number {
    return this.reachOf(player).capital?.group.resources.get(resource) ?? 0;
  }

  /**
   * Whether trade can go between two players' capitals: over land, by airports joined to each, or between ports
   *  joined to each, by water that the ships of either could sail and no enemy of either has a ship on.
   */
  areJoined(player: Player, other: Player): boolean {
    const [ours, theirs] = [player, other].map((one) => this.reachOf(one)),
      state = [player, other].map((one) => this._known.get(one)![0]).join(';'),
      known = this._joined.get(player)?.get(other);

    if (known?.[0] === state) {
      return known[1];
    }

    const closed = new Set(
        [player, other].flatMap((one) => [
          ...(this._routes.closedTo?.(one) ?? []),
        ])
      ),
      joined =
        ours.capital !== null &&
        theirs.capital !== null &&
        ((ours.hasAirport && theirs.hasAirport) ||
          // Between any two cities joined to each, which both have to be let through to.
          ours.land.some(({ cities, tiles }) =>
            theirs.land.some(
              (road) =>
                road.cities.some((tile) => tiles.has(tile)) &&
                cities.some((tile) => road.tiles.has(tile))
            )
          ) ||
          (ours.ports.length > 0 &&
            theirs.ports.length > 0 &&
            [player, other]
              .map((one) => this._routes.sails(one))
              .some((sails) =>
                joinedByWater(
                  [...ours.ports, ...theirs.ports],
                  (tile) => !closed.has(tile) && sails(tile)
                ).some((cities) =>
                  [ours, theirs].every(({ ports }) =>
                    ports.some((port) => cities.includes(port))
                  )
                )
              )));

    this._joined.set(
      player,
      (this._joined.get(player) ?? new Map()).set(other, [state, joined])
    );

    return joined;
  }

  private reachOf(player: Player): Reach {
    const {
        cityImprovementRegistry,
        cityRegistry,
        interactionRegistry,
        playerResearchRegistry,
        tileImprovementRegistry,
        turn,
      } = this._registries,
      cities = cityRegistry
        .getByPlayer(player)
        .filter((city: City): boolean => !city.destroyed()),
      // Each of these changes as something that could join or part cities is built, or most of them as it's lost.
      state = [
        turn.value(),
        cities.length,
        cityRegistry.length,
        cityImprovementRegistry.length,
        tileImprovementRegistry.length,
        interactionRegistry.length,
        playerResearchRegistry.getByPlayer(player).complete().length,
      ].join(),
      known = this._known.get(player);

    if (known?.[0] === state) {
      return known[1];
    }

    const reach = this.work(player, cities);

    this._known.set(player, [state, reach]);

    return reach;
  }

  /** How many sources of `resource` `city` is joined to. */
  sources(city: City, resource: Resource): number {
    return this.groupOf(city).resources.get(resource) ?? 0;
  }

  private work(player: Player, cities: City[]): Reach {
    const routes = this._routes,
      cityAt = new Map<Tile, City>(cities.map((city) => [city.tile(), city])),
      carries = routes.carriesTrade(player),
      joins = routes.joins?.(player) ?? ((): boolean => true),
      supplies = routes.supplies(player),
      passes = (tile: Tile): boolean => cityAt.has(tile) || carries(tile),
      joined = new Set<City>(),
      byLand: Tile[][] = [];

    cities.forEach((start): void => {
      if (joined.has(start)) {
        return;
      }

      const reached = new Set<Tile>([start.tile()]),
        queue = [start.tile()];

      for (let tile = queue.pop(); tile !== undefined; tile = queue.pop()) {
        const city = cityAt.get(tile);

        if (city !== undefined) {
          joined.add(city);
        }

        const from = tile;

        from.getNeighbours().forEach((next: Tile): void => {
          if (!reached.has(next) && passes(next) && joins(from, next)) {
            reached.add(next);
            queue.push(next);
          }
        });
      }

      byLand.push([...reached]);
    });

    // Groups with an airport each are one, and so are those with ports on water the player's ships can cross.
    const groupOf = new Map<City, number>();

    byLand.forEach((tiles, index): void =>
      tiles.forEach((tile): void => {
        const city = cityAt.get(tile);

        if (city !== undefined) {
          groupOf.set(city, index);
        }
      })
    );

    const parent = byLand.map((_, index) => index),
      root = (index: number): number =>
        parent[index] === index ? index : root(parent[index]),
      join = (joinedCities: City[]): void =>
        joinedCities.slice(1).forEach((city): void => {
          parent[root(groupOf.get(city)!)] = root(
            groupOf.get(joinedCities[0])!
          );
        });

    const airports = routes.airports?.(player, cities) ?? [],
      ports = routes.ports(player, cities);

    join(airports);

    if (ports.length > 1) {
      const closed = routes.closedTo?.(player) ?? new Set<Tile>(),
        sails = routes.sails(player);

      joinedByWater(ports, (tile) => !closed.has(tile) && sails(tile)).forEach(
        join
      );
    }

    const at = new Map<Tile, TradeGroup>(),
      groups = new Map<number, TradeGroup>();

    byLand.forEach((tiles, index): void => {
      const key = root(index),
        group = groups.get(key) ?? { cities: new Set(), resources: new Map() };

      groups.set(key, group);

      tiles.forEach((tile): void => {
        const city = cityAt.get(tile);

        at.set(tile, group);

        if (city !== undefined) {
          group.cities.add(city);
        }

        supplies(tile).forEach((resource): void => {
          group.resources.set(
            resource,
            (group.resources.get(resource) ?? 0) + 1
          );
        });
      });
    });

    const capital = routes.capital(player, cities),
      isWithCapital = (index: number): boolean =>
        capital !== null && root(index) === root(groupOf.get(capital)!),
      isJoinedTo = (city: City): boolean => isWithCapital(groupOf.get(city)!);

    return {
      at,
      capital:
        capital === null
          ? null
          : { city: capital, group: groups.get(root(groupOf.get(capital)!))! },
      groups: [...groups.values()],
      hasAirport: airports.some(isJoinedTo),
      land: byLand
        .filter((_, index) => isWithCapital(index))
        .map((tiles) => ({
          cities: tiles.filter((tile) => cityAt.has(tile)),
          tiles: new Set(tiles),
        })),
      ports: ports.filter(isJoinedTo),
    };
  }
}

export default TradeNetwork;
