"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.joinedByWater = void 0;
/** The groups of `ports` joined by water that trade can cross (`sails`), from a tile beside one to a tile beside another. */
const joinedByWater = (ports, sails) => {
    const portAt = new Map(), seen = new Set(), groups = [];
    ports.forEach((city) => city
        .tile()
        .getNeighbours()
        .filter(sails)
        .forEach((tile) => {
        var _a;
        portAt.set(tile, [...((_a = portAt.get(tile)) !== null && _a !== void 0 ? _a : []), city]);
    }));
    portAt.forEach((_, start) => {
        var _a;
        if (seen.has(start)) {
            return;
        }
        const group = new Set(), queue = [start];
        seen.add(start);
        for (let tile = queue.pop(); tile !== undefined; tile = queue.pop()) {
            (_a = portAt.get(tile)) === null || _a === void 0 ? void 0 : _a.forEach((city) => group.add(city));
            tile.getNeighbours().forEach((next) => {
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
exports.joinedByWater = joinedByWater;
exports.default = exports.joinedByWater;
//# sourceMappingURL=joinedByWater.js.map