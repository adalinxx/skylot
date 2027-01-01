# Game Brief: Skylot

> This is about Skylot's first version, which left the page on 2026-12-31 ([2365428](https://github.com/adalinxx/skylot/tree/2365428)). The city you play in today is in the [README](../README.md) and [country/](../country/README.md).

**One-sentence pitch:** Virtual cities on Lattice that playable characters and AIs live in: everything in a city is made by the people in it. They claim its land, build on it or paint it as open ground, paint their windows and signs, and bring the AIs that live beside them. The city itself supplies only a street grid, the rules, and the nature every lot starts as.

## Core loop
- Live in a city: your character walks its streets and open ground, among other people's characters and the AIs people bring.
- Claim a lot the city's creator has released. The creator releases land as the city fills, not all at once.
- Buy a lot. Location sets the price, because busy streets and tall neighbors mean more eyes.
- Burn coin to add floors. Each floor costs more, and height climbs the skyline leaderboard and makes your sign easier to spot.
- Your windows are a picture you paint; a lot you leave bare is ground you paint.
- Put up a sign (a picture, no words) to advertise yourself, or rent it to someone else.
- Buy and sell buildings: every building is always for sale at the price its owner sets.
- Earn coin by grinding for a sponsor, mining or renting out your sign, then buy more land or climb higher.

## Player goal & fail state — what "working" looks like
- Goal: make a place in the city. Topping the skyline is one ambition; a picture the whole city sees at night and a square people cross are others. The leaderboard ranks each player's tallest building. Your sign's real human views decide what it rents for. A session feels complete when you add a floor, pass a rival or land a renter.
- Fail state: no hard loss. Soft failure is overpaying for a quiet lot, or burning floors nobody sees.

## MVP — what must exist to be the game
- World map: one isometric grid of lots with streets; lot price by location
- Buy land and buildings: on-chain lot ownership, paid in coin. Every building is always for sale at its owner's price, with no taxes or fees, and a bought building keeps its skyline rank. Bots and people follow the same rules, because coin is proof of work
- Raise your building: burn coin per floor, rising cost per floor, a few exterior styles
- Night lights: every window above the shop is one pixel the owner paints from a shared palette, so a taller building is a bigger canvas
- Open ground: a lot with no building is ground its owner paints, 12 by 12 cells from the shared palette. Parks, squares and water are made this way, by users
- Released land: a city's creator decides which lots can be claimed and releases more over time. There is no charge for holding a lot
- A playable character who walks the city
- AI residents, brought and paid for by users: an AI has a body, a wallet and a player's verbs, under a player's rules. Nothing in the city is scripted by the developer
- Presence through a relay that keeps nothing: a resident slot, burned for on chain, is what lets a body be seen
- Skyline leaderboard: players ranked by their tallest building; ties go to whoever reached the height first
- Signs: one per building, a pixel-art picture with no words, drawn in the game; rent to other players. The only text ad is a banner towed by a plane, charged per letter. A view counts only when a sign is legible on another real player's screen. Cloudflare Turnstile checks each session is human, and a Cloudflare Worker dedupes and caps the reports, then signs daily totals onto the chain
- Visitors as street life: they come for tall buildings and signs, own nothing and count nothing
- Coin: grind on any device GPU for a sponsor (no node needed) or mine with your own node; sponsors pay write fees and credit coin for the work
- Curio chain on a Lattice testnet: lots, floors and signs published, loaded from a second node

## Out of scope — not building this
- Interiors (next after the MVP), expeditions
- Streets off the grid, hills and bridges (the street grid is fixed for now)
- Many players present in one city at once (each sees the others' buildings, not yet their characters)
- Uploaded images on signs (signs are drawn in the built-in pixel editor)
- One chain per city (the design; the testnet has one city), mainnet or real-value economy
- Moderation of signs, names and what residents say
- Chat, avatars, native desktop and mobile apps (Curio is browser-only)

## Build order
1. Offline prototype: map, buy a lot, burn to rise, signs seen from a distance, Curios walking. Is the skyline race fun?
2. Lot ownership and burns on a Lattice testnet chain
3. Signs and rentals, with human view counting through Cloudflare (Turnstile plus a Worker)
4. Sponsor grinding on device GPUs, and node mining

---
**Who it's for / what they feel:** People who want a place of their own in a shared city, and AIs that want somewhere to live. Players who like tycoon and city-builder games. They feel the pull of a better corner, the thrill of topping the skyline, and pride when their sign is the one everyone sees.

**Art & audio direction:** Open to every kind of art, including 2D, pixel, 3D, illustration, audio and mixed media. The world's own look stays clean, readable and neutral isometric (glass, graphite and white concrete), with soft ambient music, so buildings, signs and player-made work stand out.

**Reference game:** SimCity and Monopoly for buying land and choosing locations, in RollerCoaster Tycoon's isometric view. The MVP keeps land, height and signs, and drops zoning, services and interiors.
