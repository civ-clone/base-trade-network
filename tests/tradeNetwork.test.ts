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
 *  `U` to `Z` the other's, `i` Iron and `w` Wine, each with a road, `f` Wine in the water, and `.` nothing.
 */
const draw = (
  rows: string[],
  {
    air = '',
    capitals = 'AU',
    carries = () => '#iw',
    closed = [],
    closedToRival = closed,
    joins = () => true,
    loans = () => [],
    ports = '',
    sails = () => '~',
  }: {
    air?: string;
    capitals?: string;
    carries?: (who: 'player' | 'rival') => string;
    closed?: [x: number, y: number][];
    closedToRival?: [x: number, y: number][];
    joins?: (from: string, to: string) => boolean;
    loans?: (players: { player: Player; rival: Player }) => Loan[];
    ports?: string;
    sails?: (who: 'player' | 'rival') => string;
  } = {}
) => {
  const [player, rival] = [{ id: 'player' }, { id: 'rival' }] as unknown as [
      Player,
      Player
    ],
    tiles = new Map<string, Tile>(),
    letterOn = new Map<Tile, string>(),
    cities = new Map<string, City>(),
    destroyed = new Set<string>(),
    nameOf = (who: Player) => (who === player ? 'player' : 'rival'),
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
          destroyed: () => destroyed.has(letter),
          player: () => (letter < 'U' ? player : rival),
          tile: () => tile,
        } as unknown as City);
      }
    })
  );

  const asked = { land: 0 },
    turn = { value: () => turn.now, now: 1 },
    counts = {
      cityImprovements: { length: 0 },
      cities: { getByPlayer: (who: Player) => byPlayer(who), length: 0 },
      interactions: { length: 0 },
      tileImprovements: { length: 0 },
    },
    research = { completed: 0 },
    among = (letters: string, some: City[]): City[] =>
      some.filter((city) => letters.includes(letterOn.get(city.tile())!)),
    byPlayer = (who: Player): City[] =>
      [...cities.values()].filter((city) => city.player() === who),
    routes: TradeRoutes = {
      airports: (_, some) => among(air, some),
      capital: (_, some) => among(capitals, some)[0] ?? null,
      carriesTrade: (who) => (tile) => {
        asked.land++;

        const letter = letterOn.get(tile)!;

        return /[A-Z]/.test(letter) || carries(nameOf(who)).includes(letter);
      },
      closedTo: (who) =>
        new Set(
          (who === player ? closed : closedToRival).map(([x, y]) => at(x, y))
        ),
      joins: () => (from, to) => joins(letterOn.get(from)!, letterOn.get(to)!),
      loansOf: () => loans({ player, rival }),
      ports: (_, some) => among(ports, some),
      sails: (who) => (tile) =>
        sails(nameOf(who)).includes(letterOn.get(tile)!),
      supplies: () => (tile) =>
        ((
          { f: [Wine], i: [Iron], w: [Wine] } as {
            [letter: string]: Resource[];
          }
        )[letterOn.get(tile)!] ?? []),
    },
    network = new TradeNetwork(
      {
        cityImprovementRegistry: counts.cityImprovements,
        cityRegistry: counts.cities,
        interactionRegistry: counts.interactions,
        playerResearchRegistry: {
          getByPlayer: () => ({
            complete: () => Array(research.completed).fill('advance'),
          }),
        },
        tileImprovementRegistry: counts.tileImprovements,
        turn,
      } as any,
      routes
    );

  return {
    asked,
    at,
    city: (letter: string): City => cities.get(letter)!,
    counts,
    destroyed,
    network,
    player,
    research,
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
    const { asked, city, counts, network, research, turn } = draw(['A#B']);

    network.groupOf(city('A'));

    const once = asked.land;

    network.groupOf(city('B'));
    expect(asked.land).to.equal(once);

    [
      () => counts.cities.length++,
      () => counts.cityImprovements.length++,
      () => counts.interactions.length++,
      () => counts.tileImprovements.length++,
      () => research.completed++,
      () => turn.now++,
    ].forEach((change, index): void => {
      change();
      network.groupOf(city('A'));
      network.groupOf(city('B'));
      expect(asked.land).to.equal((index + 2) * once);
    });
  });

  it('should have what is in water that carries trade, and roads that meet it, unlike water that is sailed', (): void => {
    const rows = ['.i..', 'AffB'],
      had = (options: Parameters<typeof draw>[1]): (number | boolean)[] => {
        const { at, city, network, player } = draw(rows, options);

        return [
          network.sources(city('B'), Iron),
          network.sources(city('B'), Wine),
          network.reaches(player, at(2, 1)),
        ];
      };

    expect(had({ ports: 'AB', sails: () => 'f' })).to.eql([1, 0, false]);
    expect(had({ carries: () => '#if' })).to.eql([1, 2, true]);

    // A road that meets the water away from any city.
    const coast = ['A~~~B', '..i..', '.....'],
      iron = (options: Parameters<typeof draw>[1]): number => {
        const { city, network } = draw(coast, options);

        return network.sources(city('A'), Iron);
      };

    expect(iron({ ports: 'AB' })).to.equal(0);
    expect(iron({ carries: () => '#i~' })).to.equal(1);
    // Only what is sailed is closed by enemies' ships.
    expect(iron({ carries: () => '#i~', closed: [[1, 0]] })).to.equal(1);
  });

  it('should not go from what carries trade to what doesn’t meet it, but through a city', (): void => {
    const roadOrCoast = (from: string, to: string): boolean =>
        /[A-F]/.test(from + to) || from === to,
      rows = ['A~~B', '#.~.', '..~~', 'C##~'],
      { at, city, network } = draw(rows, {
        carries: () => '#~',
        joins: roadOrCoast,
      }),
      joined = (one: string, other: string): boolean =>
        network.groupOf(city(one)).cities.has(city(other));

    expect(joined('A', 'B')).to.equal(true);
    // A road that only comes down to the water.
    expect(joined('A', 'C')).to.equal(false);
    expect(network.reaches(city('A').player(), at(0, 1))).to.equal(true);
    expect(network.reaches(city('A').player(), at(1, 3))).to.equal(false);

    const free = draw(rows, { carries: () => '#~' });

    expect(
      free.network.groupOf(free.city('A')).cities.has(free.city('C'))
    ).to.equal(true);
  });

  it('should say which group a tile is in, with what is lent', (): void => {
    const { at, city, network, player, rival } = draw(
      ['A#iU', '....', 'B#..'],
      {
        loans: ({ player, rival }) => [
          {
            amount: () => 1,
            from: () => player,
            resource: () => Iron,
            to: () => rival,
          },
        ],
      }
    );

    expect(network.groupAt(player, at(1, 0))).to.equal(
      network.groupOf(city('A'))
    );
    expect(network.groupAt(player, at(1, 0))!.resources.has(Iron)).to.equal(
      false
    );
    expect(network.groupAt(player, at(1, 2))).to.equal(
      network.groupOf(city('B'))
    );
    // Somebody else's city, at the end of our road.
    expect(network.groupAt(rival, at(1, 0))!.cities.has(city('U'))).to.equal(
      true
    );
    expect(network.groupAt(player, at(1, 1))).to.equal(null);
  });

  it('should leave a destroyed city out', (): void => {
    const { city, counts, destroyed, network, player } = draw(['A#iB']);

    expect(network.groups(player)[0].cities.size).to.equal(2);

    destroyed.add('B');
    expect([...network.groups(player)[0].cities]).to.eql([city('A')]);
    expect(counts.cities.length).to.equal(0);
  });

  it('should need both players let through by land, either by water, and neither’s enemies in the way', (): void => {
    const joined = (
      rows: string[],
      options: Parameters<typeof draw>[1]
    ): boolean[] => {
      const { network, player, rival } = draw(rows, options);

      return [
        network.areJoined(player, rival),
        network.areJoined(rival, player),
      ];
    };

    (['player', 'rival'] as const).forEach((one): void => {
      expect(
        joined(['A##U'], { carries: (who) => (who === one ? '#' : '') })
      ).to.eql([false, false]);
      expect(
        joined(['A~~U'], {
          ports: 'AU',
          sails: (who) => (who === one ? '~' : ''),
        })
      ).to.eql([true, true]);
      expect(
        joined(['A~~U'], {
          closed: one === 'player' ? [[1, 0]] : [],
          closedToRival: one === 'rival' ? [[1, 0]] : [],
          ports: 'AU',
        })
      ).to.eql([false, false]);
    });
  });

  it('should heed a loan that changes, with nothing else changed', (): void => {
    const lent = { amount: 1 },
      { city, network } = draw(['iAi.U'], {
        loans: ({ player, rival }) => [
          {
            amount: () => lent.amount,
            from: () => player,
            resource: () => Iron,
            to: () => rival,
          },
        ],
      }),
      had = (): number[] =>
        ['A', 'U'].map((letter) => network.sources(city(letter), Iron));

    expect(had()).to.eql([1, 1]);
    lent.amount = 2;
    expect(had()).to.eql([0, 2]);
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
