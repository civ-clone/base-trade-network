import { Loan, Resource, TradeRoutes } from '../TradeRoutes';
import City from '@civ-clone/core-city/City';
import Player from '@civ-clone/core-player/Player';
import Tile from '@civ-clone/core-world/Tile';
import { TradeNetwork } from '../TradeNetwork';
import { expect } from 'chai';
import { joinedByWater } from '../joinedByWater';

class Iron {}
class Wine {}

/**
 * A map drawn in letters, each tile beside the eight round it: `#` a road, `~` water, `A` to `F` one player's cities and
 *  `U` to `Z` the other's, `i` Iron and `w` Wine, each with a road, and `.` nothing.
 */
const draw = (
  rows: string[],
  {
    air = '',
    capitals = 'AU',
    closed = [],
    loans = () => [],
    ports = '',
  }: {
    air?: string;
    capitals?: string;
    closed?: [x: number, y: number][];
    loans?: (players: { player: Player; rival: Player }) => Loan[];
    ports?: string;
  } = {}
) => {
  const [player, rival] = [{ id: 'player' }, { id: 'rival' }] as unknown as [
      Player,
      Player
    ],
    tiles = new Map<string, Tile>(),
    letterOn = new Map<Tile, string>(),
    cities = new Map<string, City>(),
    at = (x: number, y: number): Tile => tiles.get(`${x},${y}`)!;

  rows.forEach((row, y) =>
    [...row].forEach((letter, x) => {
      const tile = {
        getNeighbours: (): Tile[] =>
          [-1, 0, 1]
            .flatMap((dy) => [-1, 0, 1].map((dx) => [dx, dy]))
            .filter(([dx, dy]) => dx !== 0 || dy !== 0)
            .map(([dx, dy]) => at(x + dx, y + dy))
            .filter((next) => next !== undefined),
      } as unknown as Tile;

      tiles.set(`${x},${y}`, tile);
      letterOn.set(tile, letter);

      if (/[A-FU-Z]/.test(letter)) {
        cities.set(letter, {
          destroyed: () => false,
          player: () => (letter < 'U' ? player : rival),
          tile: () => tile,
        } as unknown as City);
      }
    })
  );

  const asked = { land: 0 },
    turn = { value: () => turn.now, now: 1 },
    improvements = { length: 0 },
    among = (letters: string, some: City[]): City[] =>
      some.filter((city) => letters.includes(letterOn.get(city.tile())!)),
    byPlayer = (who: Player): City[] =>
      [...cities.values()].filter((city) => city.player() === who),
    routes: TradeRoutes = {
      airports: (_, some) => among(air, some),
      capital: (_, some) => among(capitals, some)[0] ?? null,
      carriesTrade: () => (tile) => {
        asked.land++;

        return /[#iwA-Z]/.test(letterOn.get(tile)!);
      },
      closedTo: () => new Set(closed.map(([x, y]) => at(x, y))),
      loansOf: () => loans({ player, rival }),
      ports: (_, some) => among(ports, some),
      sails: () => (tile) => letterOn.get(tile) === '~',
      supplies: () => (tile) =>
        (({ i: [Iron], w: [Wine] } as { [letter: string]: Resource[] })[
          letterOn.get(tile)!
        ] ?? []),
    },
    network = new TradeNetwork(
      {
        cityImprovementRegistry: improvements,
        cityRegistry: { getByPlayer: byPlayer, length: cities.size },
        interactionRegistry: { length: 0 },
        playerResearchRegistry: {
          getByPlayer: () => ({ complete: () => [] }),
        },
        tileImprovementRegistry: { length: 0 },
        turn,
      } as any,
      routes
    );

  return {
    asked,
    at,
    city: (letter: string): City => cities.get(letter)!,
    improvements,
    network,
    player,
    rival,
    turn,
  };
};

describe('TradeNetwork', (): void => {
  it('should join cities by land, and share what is on the way', (): void => {
    const { at, city, network, player } = draw(['A#i#B..C', '......w.']);

    expect([...network.groupOf(city('A')).cities]).to.eql([
      city('A'),
      city('B'),
    ]);
    expect(network.sources(city('B'), Iron)).to.equal(1);
    expect(network.sources(city('B'), Wine)).to.equal(0);
    expect(network.sources(city('C'), Wine)).to.equal(1);
    expect(network.reaches(player, at(3, 0))).to.equal(true);
    expect(network.reaches(player, at(6, 1))).to.equal(false);
    expect(network.capitalOf(player)).to.equal(city('A'));
  });

  it('should count each source', (): void => {
    const { city, network, player } = draw(['iAi']);

    expect(network.sources(city('A'), Iron)).to.equal(2);
    expect(network.supplied(player, Iron)).to.equal(2);
  });

  it('should join ports by water that can be crossed, and airports wherever they are', (): void => {
    const rows = ['iA~~B', '.....', '....C'],
      sources = (options: Parameters<typeof draw>[1]): number[] => {
        const { city, network } = draw(rows, options);

        return ['B', 'C'].map((letter) => network.sources(city(letter), Iron));
      };

    expect(sources({})).to.eql([0, 0]);
    expect(sources({ ports: 'AB' })).to.eql([1, 0]);
    expect(sources({ ports: 'AB', closed: [[3, 0]] })).to.eql([0, 0]);
    expect(sources({ air: 'AC' })).to.eql([0, 1]);
    expect(sources({ air: 'AC', ports: 'AB' })).to.eql([1, 1]);
  });

  it('should take what is lent from the capital’s group, and give it to the borrower’s', (): void => {
    const loanOf =
        (amount: number) =>
        ({ player, rival }: { player: Player; rival: Player }): Loan[] =>
          [
            {
              amount: () => amount,
              from: () => player,
              resource: () => Iron,
              to: () => rival,
            },
          ],
      held = (amount: number): number[] => {
        const { city, network, player } = draw(['iAi.U.V'], {
          loans: loanOf(amount),
        });

        expect(network.supplied(player, Iron)).to.equal(2);

        return ['A', 'U', 'V'].map((letter) =>
          network.sources(city(letter), Iron)
        );
      };

    expect(held(1)).to.eql([1, 1, 0]);
    expect(held(2)).to.eql([0, 2, 0]);
  });

  it('should say whether two players’ capitals are joined, by land, water or air', (): void => {
    const joined = (
      rows: string[],
      options?: Parameters<typeof draw>[1]
    ): boolean => {
      const { network, player, rival } = draw(rows, options);

      return network.areJoined(player, rival);
    };

    expect(joined(['A##U'])).to.equal(true);
    expect(joined(['A#.U'])).to.equal(false);
    expect(joined(['A~~U'])).to.equal(false);
    expect(joined(['A~~U'], { ports: 'AU' })).to.equal(true);
    expect(joined(['A~~U'], { closed: [[2, 0]], ports: 'AU' })).to.equal(false);
    expect(joined(['A..U'], { air: 'AU' })).to.equal(true);
    expect(joined(['A..U'], { air: 'AU', capitals: 'A' })).to.equal(false);
  });

  it('should work the groups out again only once something has changed', (): void => {
    const { asked, city, improvements, network, turn } = draw(['A#B']);

    network.groupOf(city('A'));

    const once = asked.land;

    network.groupOf(city('B'));
    expect(asked.land).to.equal(once);

    improvements.length++;
    network.groupOf(city('A'));
    expect(asked.land).to.equal(2 * once);

    turn.now++;
    network.groupOf(city('A'));
    expect(asked.land).to.equal(3 * once);
  });

  it('should have a city with no others by itself, for a rule set with no airports, loans or enemies’ ships', (): void => {
    const { city } = draw(['A']),
      network = new TradeNetwork(
        {
          cityImprovementRegistry: { length: 0 },
          cityRegistry: { getByPlayer: () => [city('A')], length: 1 },
          interactionRegistry: { length: 0 },
          playerResearchRegistry: {
            getByPlayer: () => ({ complete: () => [] }),
          },
          tileImprovementRegistry: { length: 0 },
          turn: { value: () => 1 },
        } as any,
        {
          capital: () => null,
          carriesTrade: () => () => false,
          ports: () => [],
          sails: () => () => false,
          supplies: () => () => [Wine],
        }
      );

    expect([...network.groupOf(city('A')).cities]).to.eql([city('A')]);
    expect(network.sources(city('A'), Wine)).to.equal(1);
    expect(network.capitalOf(city('A').player())).to.equal(null);
    expect(network.supplied(city('A').player(), Wine)).to.equal(0);
  });
});

describe('joinedByWater', (): void => {
  it('should group ports by the water they are on, a port on two in both', (): void => {
    const { at, city } = draw(['A~B~C', '#####', 'D~...']);

    expect(
      joinedByWater(
        ['A', 'B', 'C', 'D'].map(city),
        (tile) => tile === at(1, 0) || tile === at(3, 0) || tile === at(1, 2)
      )
    ).to.eql([['A', 'B'].map(city), ['B', 'C'].map(city), [city('D')]]);
  });
});
