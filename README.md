# base-trade-network

Which of a civilization's cities are joined for trade, and the resources each group of them shares.

`TradeNetwork` works that out, and keeps it until something it depends on changes. A rule set says what joins cities
(`TradeRoutes`): what carries trade over land, which cities are ports or have an airport, what water trade can cross, what
a tile supplies, and what players lend each other. Civilization III's roads, Harbors and Airports are one such answer.

- `groupOf(city)`, `groups(player)`: the joined cities, and how many sources of each resource they share.
- `sources(city, resource)`, `supplied(player, resource)`: what a city can use, and what a player has of their own.
- `areJoined(player, other)`: whether trade can go between two players' capitals.
- `reaches(player, tile)`: whether a way over land joins a tile to a player's capital.

The package registers nothing: a rule set makes its network, and asks it from its own rules.
