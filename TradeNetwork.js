"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TradeNetwork = void 0;
const joinedByWater_1 = require("./joinedByWater");
/**
 * Which of a player's cities are joined, and what they share, by what a rule set says joins them (`TradeRoutes`): tiles
 *  that carry trade between them, a port in each and a way by water between those, or an airport in each.
 *
 * Worked out when first asked for, and again once anything it depends on has changed: what a city may build asks for it
 *  over and over. Borders that move, ships that sail and buildings that are lost or
 *  swapped for others within a turn count from the next.
 */
class TradeNetwork {
    constructor(registries, routes) {
        this._joined = new Map();
        this._known = new Map();
        this._lent = new Map();
        this._registries = registries;
        this._routes = routes;
    }
    /** The group `city` is in: itself alone when it's joined to nothing. */
    groupOf(city) {
        var _a;
        return ((_a = this.groups(city.player()).find(({ cities }) => cities.has(city))) !== null && _a !== void 0 ? _a : {
            cities: new Set([city]),
            resources: new Map(),
        });
    }
    /** The group of `player`'s cities that `tile` is joined to, whoever's it is, or `null` of one that none is. */
    groupAt(player, tile) {
        const reach = this.reachOf(player), group = reach.at.get(tile);
        return group === undefined
            ? null
            : this.groups(player)[reach.groups.indexOf(group)];
    }
    /** The groups `player`'s cities make, each city in one, with what is lent gone from the capital's and what is borrowed in it. */
    groups(player) {
        var _a, _b, _c;
        const loans = (_c = (_b = (_a = this._routes).loansOf) === null || _b === void 0 ? void 0 : _b.call(_a, player)) !== null && _c !== void 0 ? _c : [], reach = this.reachOf(player), { capital, groups } = reach;
        if (loans.length === 0 || capital === null) {
            return groups;
        }
        const state = loans
            .map((loan) => [loan.from() === player, loan.amount(), loan.resource().name].join())
            .join(';'), known = this._lent.get(player);
        if ((known === null || known === void 0 ? void 0 : known[0]) === state && known[1] === reach) {
            return known[2];
        }
        const resources = new Map(capital.group.resources);
        loans.forEach((loan) => {
            var _a;
            const resource = loan.resource();
            resources.set(resource, ((_a = resources.get(resource)) !== null && _a !== void 0 ? _a : 0) +
                (loan.to() === player ? loan.amount() : 0 - loan.amount()));
        });
        resources.forEach((amount, resource) => {
            if (amount <= 0) {
                resources.delete(resource);
            }
        });
        const adjusted = groups.map((group) => group === capital.group ? { ...group, resources } : group);
        this._lent.set(player, [state, reach, adjusted]);
        return adjusted;
    }
    /** `player`'s capital, or `null` while they have none. */
    capitalOf(player) {
        var _a, _b;
        return (_b = (_a = this.reachOf(player).capital) === null || _a === void 0 ? void 0 : _a.city) !== null && _b !== void 0 ? _b : null;
    }
    /** Whether tiles that carry trade join `tile` to `player`'s capital, or to any city that is joined to it. */
    reaches(player, tile) {
        return this.reachOf(player).land.some(({ tiles }) => tiles.has(tile));
    }
    /** How many sources of `resource` of their own `player`'s capital is joined to, whatever they lend of them. */
    supplied(player, resource) {
        var _a, _b;
        return (_b = (_a = this.reachOf(player).capital) === null || _a === void 0 ? void 0 : _a.group.resources.get(resource)) !== null && _b !== void 0 ? _b : 0;
    }
    /**
     * Whether trade can go between two players' capitals: over land, by airports joined to each, or between ports
     *  joined to each, by water that the ships of either could sail and no enemy of either has a ship on.
     */
    areJoined(player, other) {
        var _a, _b;
        const [ours, theirs] = [player, other].map((one) => this.reachOf(one)), state = [player, other].map((one) => this._known.get(one)[0]).join(';'), known = (_a = this._joined.get(player)) === null || _a === void 0 ? void 0 : _a.get(other);
        if ((known === null || known === void 0 ? void 0 : known[0]) === state) {
            return known[1];
        }
        const closed = new Set([player, other].flatMap((one) => {
            var _a, _b, _c;
            return [
                ...((_c = (_b = (_a = this._routes).closedTo) === null || _b === void 0 ? void 0 : _b.call(_a, one)) !== null && _c !== void 0 ? _c : []),
            ];
        })), joined = ours.capital !== null &&
            theirs.capital !== null &&
            ((ours.hasAirport && theirs.hasAirport) ||
                // Between any two cities joined to each, which both have to be let through to.
                ours.land.some(({ cities, tiles }) => theirs.land.some((road) => road.cities.some((tile) => tiles.has(tile)) &&
                    cities.some((tile) => road.tiles.has(tile)))) ||
                (ours.ports.length > 0 &&
                    theirs.ports.length > 0 &&
                    [player, other]
                        .map((one) => this._routes.sails(one))
                        .some((sails) => (0, joinedByWater_1.joinedByWater)([...ours.ports, ...theirs.ports], (tile) => !closed.has(tile) && sails(tile)).some((cities) => [ours, theirs].every(({ ports }) => ports.some((port) => cities.includes(port)))))));
        this._joined.set(player, ((_b = this._joined.get(player)) !== null && _b !== void 0 ? _b : new Map()).set(other, [state, joined]));
        return joined;
    }
    reachOf(player) {
        const { cityImprovementRegistry, cityRegistry, interactionRegistry, playerResearchRegistry, tileImprovementRegistry, turn, } = this._registries, cities = cityRegistry
            .getByPlayer(player)
            .filter((city) => !city.destroyed()), 
        // Each of these changes as something that could join or part cities is built, or most of them as it's lost.
        state = [
            turn.value(),
            cities.length,
            cityRegistry.length,
            cityImprovementRegistry.length,
            tileImprovementRegistry.length,
            interactionRegistry.length,
            playerResearchRegistry.getByPlayer(player).complete().length,
        ].join(), known = this._known.get(player);
        if ((known === null || known === void 0 ? void 0 : known[0]) === state) {
            return known[1];
        }
        const reach = this.work(player, cities);
        this._known.set(player, [state, reach]);
        return reach;
    }
    /** How many sources of `resource` `city` is joined to. */
    sources(city, resource) {
        var _a;
        return (_a = this.groupOf(city).resources.get(resource)) !== null && _a !== void 0 ? _a : 0;
    }
    work(player, cities) {
        var _a, _b, _c, _d, _e, _f;
        const routes = this._routes, cityAt = new Map(cities.map((city) => [city.tile(), city])), carries = routes.carriesTrade(player), joins = (_b = (_a = routes.joins) === null || _a === void 0 ? void 0 : _a.call(routes, player)) !== null && _b !== void 0 ? _b : (() => true), supplies = routes.supplies(player), passes = (tile) => cityAt.has(tile) || carries(tile), joined = new Set(), byLand = [];
        cities.forEach((start) => {
            if (joined.has(start)) {
                return;
            }
            const reached = new Set([start.tile()]), queue = [start.tile()];
            for (let tile = queue.pop(); tile !== undefined; tile = queue.pop()) {
                const city = cityAt.get(tile);
                if (city !== undefined) {
                    joined.add(city);
                }
                const from = tile;
                from.getNeighbours().forEach((next) => {
                    if (!reached.has(next) && passes(next) && joins(from, next)) {
                        reached.add(next);
                        queue.push(next);
                    }
                });
            }
            byLand.push([...reached]);
        });
        // Groups with an airport each are one, and so are those with ports on water the player's ships can cross.
        const groupOf = new Map();
        byLand.forEach((tiles, index) => tiles.forEach((tile) => {
            const city = cityAt.get(tile);
            if (city !== undefined) {
                groupOf.set(city, index);
            }
        }));
        const parent = byLand.map((_, index) => index), root = (index) => parent[index] === index ? index : root(parent[index]), join = (joinedCities) => joinedCities.slice(1).forEach((city) => {
            parent[root(groupOf.get(city))] = root(groupOf.get(joinedCities[0]));
        });
        const airports = (_d = (_c = routes.airports) === null || _c === void 0 ? void 0 : _c.call(routes, player, cities)) !== null && _d !== void 0 ? _d : [], ports = routes.ports(player, cities);
        join(airports);
        if (ports.length > 1) {
            const closed = (_f = (_e = routes.closedTo) === null || _e === void 0 ? void 0 : _e.call(routes, player)) !== null && _f !== void 0 ? _f : new Set(), sails = routes.sails(player);
            (0, joinedByWater_1.joinedByWater)(ports, (tile) => !closed.has(tile) && sails(tile)).forEach(join);
        }
        const at = new Map(), groups = new Map();
        byLand.forEach((tiles, index) => {
            var _a;
            const key = root(index), group = (_a = groups.get(key)) !== null && _a !== void 0 ? _a : { cities: new Set(), resources: new Map() };
            groups.set(key, group);
            tiles.forEach((tile) => {
                const city = cityAt.get(tile);
                at.set(tile, group);
                if (city !== undefined) {
                    group.cities.add(city);
                }
                supplies(tile).forEach((resource) => {
                    var _a;
                    group.resources.set(resource, ((_a = group.resources.get(resource)) !== null && _a !== void 0 ? _a : 0) + 1);
                });
            });
        });
        const capital = routes.capital(player, cities), isWithCapital = (index) => capital !== null && root(index) === root(groupOf.get(capital)), isJoinedTo = (city) => isWithCapital(groupOf.get(city));
        return {
            at,
            capital: capital === null
                ? null
                : { city: capital, group: groups.get(root(groupOf.get(capital))) },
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
exports.TradeNetwork = TradeNetwork;
exports.default = TradeNetwork;
//# sourceMappingURL=TradeNetwork.js.map