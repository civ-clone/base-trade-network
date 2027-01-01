import City from '@civ-clone/core-city/City';
import Tile from '@civ-clone/core-world/Tile';

/** The groups of `ports` joined by water that trade can cross (`sails`), from a tile beside one to a tile beside another. */
export const joinedByWater = (
  ports: City[],
  sails: (tile: Tile) => boolean
): City[][] => {
  const portAt = new Map<Tile, City[]>(),
    seen = new Set<Tile>(),
    groups: City[][] = [];

  ports.forEach((city: City): void =>
    city
      .tile()
      .getNeighbours()
      .filter(sails)
      .forEach((tile: Tile): void => {
        portAt.set(tile, [...(portAt.get(tile) ?? []), city]);
      })
  );

  portAt.forEach((_, start: Tile): void => {
    if (seen.has(start)) {
      return;
    }

    const group = new Set<City>(),
      queue = [start];

    seen.add(start);

    for (let tile = queue.pop(); tile !== undefined; tile = queue.pop()) {
      portAt.get(tile)?.forEach((city) => group.add(city));

      tile.getNeighbours().forEach((next: Tile): void => {
        if (!seen.has(next) && sails(next)) {
          seen.add(next);
          queue.push(next);
        }
      });
    }

    groups.push([...group]);
  });

  return groups;
};

export default joinedByWater;
