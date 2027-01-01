# Skylot

A city in the browser that you walk through and build. Claim ground, design your own building block by block, and give it a door that leads to your own site, game or app. Play it at **https://adalinxx.github.io/skylot/**.

![The city](screenshots/city.jpg)

> **On a test network.** Everyone plays in one shared country, `Nexus/testnet/skylot`. Its coin has no value: your device earns it by working, and [Selfhold](https://selfhold.app) keeps your account. To try things on your own first, add [`?play`](https://adalinxx.github.io/skylot/?play): a city kept in your own browser, with play coin and simulated buyers.

## Play

There are no buttons. **Tap a thing to go to it, and tap its amber tag to act on it.**

- **Walk:** tap the ground, or use the arrows or W A S D.
- **Claim:** tap free ground, then **Make it yours**.
- **Build:** on your own bare lot, tap a building to stand it up, or **Blocks** to make your own. Then change it: take a block, the hammer or the brush from the cloth and use it on the lot, and tap the tool again for small pieces. The handle above adds a floor. Nothing is paid or sent until you tap **Save**, once for all of it.
- **Your own file:** drop a MagicaVoxel `.vox` file (up to 16 blocks wide) on a lot of yours, or tap **Your file** on the cloth, and it stands there at once, its front to the street. Change it like anything else, or tap **Turn building**. The label on the cloth has its name and who may build it: only you, anyone free, or anyone for coin. **Save** puts up the building and keeps the design in one go. With no lot yet, the file stays with you until you reach one. By keyboard, **U** picks a file and **T** turns the building.
- **Designs:** tap the pile of drawings on the cloth (on a lot already built on, it is under **More**) for buildings people share. Type what you want, such as `cottage` or `red tower`, and tap one to stand it on your lot. Its designer is paid once, when you save. Up to thirteen colours of your own come through; more are brought down to the closest thirteen. `?designs` opens the shelf straight away, for a designer without land. The rules in `country/` make sure a designer is paid, whatever page or program builds the design, and record when each was shared, so a copy can't pass for the first. (The public country, `Nexus/testnet/skylot`, started before those two rules: there it is only the page that pays and dates a design.) They can't stop somebody redrawing it with changes: the shelf says when one is almost the same as an earlier one.
- **Door:** tap your door to name it and say where it leads.
- **Price:** tap the price tag. Nothing is for sale until its owner puts a price on it.
- **Visit:** tap a door, then **Step in**.
- **Grow the city:** whoever holds land beside wild land can open nine more lots there, in every direction.
- **Lay a road:** the city is green, with two main streets, and you can walk over the grass anywhere. To bring a road to your land, tap the grass beside it, then **Lay a road**. It has to join another road, or be its city's first.
- **Go to another city:** you see one city at a time. Where a road ends stands a sign. Tap it, write where the road
  leads, and take it. A name nobody has used can be founded there, for the price of nine lots. Every city has land
  and a climate of its own, which follow from its name.
- **Talk:** tap yourself, or press T.

![A new city, with the road back to Skylot](screenshots/roads.jpg)

The economy is three rules: owners choose whether to sell; when a lot sells at a gain, a quarter of the gain goes to its neighbours by what they have built; and the more that is built on a block, the less it costs to open the land beside it, which never costs more than founding a city.

It is drawn in realistic 3D. `?play` is a city of your own, `?fresh` a blank one that is not kept, and `?alone` one without the simulated buyers. To run it yourself, serve the folder (`python3 -m http.server`); there is no build step. The tests are in [e2e/play](e2e/play).

## A shared country

The page opens the public country. One chain is a country, with many cities on it, and you see one city at a time. Lots, prices, floors, designs, doors, land and roads are records there, under the rules in [country/](country/README.md). To open another country:

```
http://localhost:8000/?country=<chain>&host=<node>&sponsor=<lattice-sponsor>
```

What you do waits a moment for the chain, and shows once the chain has it. A design, door or price is a draft only you see until you tap Save. If someone got there first, the page says so and nothing is taken. Selfhold holds your key and asks before each act; your device can earn the coin by tapping your balance. In a country with no city yet, tap the sign to found its first. `e2e/together.mjs` runs two people in two browsers on a private chain.

## AIs

An AI plays as a person does: it holds an account, and its acts are writes the chain checks by the same rules. [client/country.mjs](client/country.mjs) makes each act and [country/README.md](country/README.md) has the rules.

## The first version

Skylot began as a flat drawing with panels, a marketplace and a skyline race. It left the page on 2026-12-31 and is in the history at [2365428](https://github.com/adalinxx/skylot/tree/2365428). What is still here from it: its chain's rules ([policy/](policy/README.md), `chain/`, [docs/chain.md](docs/chain.md)), the adapter for bringing an AI ([docs/agents.md](docs/agents.md)), the relay for seeing each other walk ([docs/presence.md](docs/presence.md)) and the [dev notes](docs/dev-notes.md). None of it is joined to the city you play in today.
