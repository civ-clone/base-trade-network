# base-trade-network

Which of a civilization's cities are joined for trade, and the resources each group of them shares.

`TradeNetwork` works that out, and keeps it until something it depends on changes. A rule set says what joins cities
(`TradeRoutes`): what carries trade over land, which cities are ports or have an airport, what water trade can cross, what
a tile supplies, and what players lend each other. It may also say which of those tiles don't meet (`joins`), as a road
that only comes down to the sea doesn't. Civilization III's roads, Harbors and Airports are one such answer.

- `groupOf(city)`, `groups(player)`: the joined cities, and how many sources of each resource they share.
- `groupAt(player, tile)`: the group a tile is joined to, if any, whoever's land it is.
- `sources(city, resource)`, `supplied(player, resource)`: what a city can use, and what a player has of their own.
- `areJoined(player, other)`: whether trade can go between two players' capitals.
- `reaches(player, tile)`: whether a way over land joins a tile to a player's capital.

The package registers nothing: a rule set makes its network, and asks it from its own rules.
