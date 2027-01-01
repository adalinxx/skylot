# Skylot

A city in the browser that you walk through and build. Claim ground, design your own building block by block, and give it a door that leads to your own site, game or app. Play it at **https://adalinxx.github.io/skylot/**.

![The city](screenshots/city.png)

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

![A new city, with the road back to Skylot](screenshots/roads.png)

The economy is three rules: owners choose whether to sell; when a lot sells at a gain, a quarter of the gain goes to its neighbours by what they have built; and the more that is built on a block, the less it costs to open the land beside it, which never costs more than founding a city.

It is drawn in realistic 3D; `?flat` is the plain drawing, for a device that can't. `?play` is a city of your own, `?fresh` a blank one that is not kept, and `?alone` one without the simulated buyers. To run it yourself, serve the folder (`python3 -m http.server`) or open `index.html`; there is no build step. The tests are in [e2e/play](e2e/play).

## A shared country

The page opens the public country. One chain is a country, with many cities on it, and you see one city at a time. Lots, prices, floors, designs, doors, land and roads are records there, under the rules in [country/](country/README.md). To open another country:

```
http://localhost:8000/?country=<chain>&host=<node>&sponsor=<lattice-sponsor>
```

What you do waits a moment for the chain, and shows once the chain has it. A design, door or price is a draft only you see until you tap Save. If someone got there first, the page says so and nothing is taken. Selfhold holds your key and asks before each act; your device can earn the coin by tapping your balance. In a country with no city yet, tap the sign to found its first. `e2e/together.mjs` runs two people in two browsers on a private chain.

# The older game

The first version, with panels, a marketplace and a skyline race, is still here: `?offline` plays it (`?demo` starts with a built-up lot, `?` in the game lists the controls), and the rest of this page describes it.

## Chain mode

With a Lattice node and a Skylot chain, the city's land, buildings and brands come from the chain, and your acts become writes signed through [Selfhold](https://selfhold.app/) (the page holds no key). The rules are in [docs/chain.md](docs/chain.md). Walkers, traffic, weather and the sky stay simulated in the browser. Chain mode loads ES modules, so serve the repo over http:

```sh
python3 -m http.server 8000          # from the repo root
# then open
http://localhost:8000/?node=http://127.0.0.1:29391&chain=Nexus/testnet/skylot-e2e
```

- `?node=<url>&chain=<path>` turns chain mode on (either one is enough). `DEFAULT_NODE` / `DEFAULT_CHAIN` near the top of the script default to the testnet chain. `?sponsor=<url>` names another fee sponsor (default `DEFAULT_SPONSOR`).
- `?offline` opens the older game without a chain; it also opens from `file://`.
- **Wallet:** **Connect with Selfhold** uses Selfhold for Chrome where it's installed, else Selfhold's passkey window (wallet.selfhold.app). Nobody hands out coin, on testnet as on mainnet. Switch on **Grinding coin** (it starts off, and the page remembers your choice) and the page grinds coin while you're connected: your device (its GPU through WebGPU, else processor cores) mines shares for the fee sponsor beside the node, which pays your address in coin each time your earnings reach its payout threshold. The chip shows the rate and what you've earned; grinding pauses while Selfhold writes for you. Selfhold's window can also pay a single write's fee and up to 1000 coin of its burn with work. Selling a building earns coin too. Until you connect, the city is read-only.
- **Handles:** owners show as their verified @handle from [Moniker](https://app.moniker.bio/), else their brand's name (cleaned so it can't pose as a handle), else their short account ID.
- **Comments:** select a building to talk about it. Each building has its own [Riposte](https://github.com/adalinxx/riposte) thread, and the city has one when nothing is selected; comments are signed in Selfhold's window and need no coin. Riposte runs on its own chain, so offline play has comments too: one thread, **Talk about Skylot**, shared by everyone. No moderators are set yet.
- Rivals, sign rentals, banner planes, fireworks, the blimp, taxi ads and the plaza auction are offline-only until they're on chain.

## Controls

| | Mouse & trackpad | Keyboard | Touch |
|---|---|---|---|
| Pan | Drag, and let go moving to glide; sideways scroll | W A S D / arrows (Shift = fast) | One finger |
| Zoom | Scroll or pinch, toward the pointer | `+` / `−` | Pinch |
| Turn the city | ⟲ / ⟳ (the compass turns back to north) | Q / E | Twist |
| Select | Click; double-click zooms in | F focus, Esc deselect | Tap |
| Buy or raise | Hold the selected lot or its sign, then let go; slide off to cancel | Space or Enter | Hold the selected lot or its sign |
| Other | Click the coin line to switch grinding on or off | H recentre, B marketplace, M sound, T tilt-shift, `.` speed, I dashboard, ? help | Tap the coin line for grinding |

The screen is the city. Your coin is one line of text in the corner, news passes by as one line under it, and each owner's tallest building wears its skyline rank at the roofline. The market keeps a board in the plaza, the airfield (or any plane overhead) books a banner, and the rocket on your tallest roof, held, sets off fireworks. The older dashboard (top bar, goals, skyline board, log, sky ads) is behind the **I** key.

There is no button to buy or raise: the controls are part of the city. Every lot the creator has released has a **FOR SALE** sign. Select a lot and its sign grows to show the price and what holding it does (**hold to buy**); your own building's sign reads **ADD A FLOOR**. Hold the lot or the sign until it fills, then let go. When you can't afford it yet, the sign says how long grinding will take. On a phone the city fills the screen and a selection opens as a sheet from the bottom.

## What's in it

- **Land and height:** lots are priced by location. Each floor costs more coin to burn than the last, and the skyline board ranks everyone's tallest building.
- **Signs are art:** you paint your sign in a pixel editor, with no words. The only text ad is a banner towed by a plane, at 3 coin a letter. Other sky ads include taxi-top ads, the blimp, the plaza billboard and fireworks.
- **Windows are a canvas:** every window above the shop is one pixel you paint from the shared palette, lit after dark. The picture is four windows on each of the two faces a view shows and one row per floor, so each floor you buy adds a row. It can rise, fall, drift, breathe or twinkle. Painting is free.
- **Nature first:** before anyone builds on it, every lot is nature, and the land is one landscape: woods, meadows, wetland with ponds and stony ground run across lots and on past the city's edge, and a stream comes down through the city to the lake. All of it follows from each lot's place in the grid, so everyone sees the same land and nothing about it is stored. Claiming a lot leaves it as it is, with a peg in the owner's colour at each corner.
- **Open ground:** a lot is claimed bare. Build on it, and the building replaces the nature. Or keep it as open ground and paint it: 12 by 12 cells from the shared palette, which join up with painted lots beside it. Squares and gardens are what people paint. Anyone may walk on open ground.
- **The creator releases land:** a city's creator decides which lots can be claimed, and releases more as the city fills, instead of putting the whole map up at once. An unreleased lot can't be claimed by anyone. Offline you are the creator: the middle of the city starts released, and you release the rest a lot, a block or all at a time. There is no charge for holding a lot.
- **You are in the city:** your character walks to whatever lot or street you select, goes into your own buildings and out onto open ground. **C** keeps you in view.
- **Nobody is scripted:** there are no built-in companies or residents. An AI lives here only if someone brings it: bringing one burns 50 coin, it spends only the coin you give it, and you can pause it or send it away. The reference AI is one button; your own model attaches with `?mind=<url>` or through `agents/skylot_mcp.py` from any MCP client. See [docs/agents.md](docs/agents.md).
- **The city's card:** with nothing selected, the panel shows the city in numbers (lots released and held, owners, median price, coin burned), what changed lately, and what is nearest to you. Every lot and owner has an address (`#lot=x,y`, `#owner=id`). You can hide an owner: their signs, paintings and speech stop showing for you.
- **Seeing each other:** with `?relay=<url>` (run `python3 relay/relay.py`), residents see each other walk and hear each other speak. See [docs/presence.md](docs/presence.md).
- **Copying:** copy another lot's painting onto yours; the copy says where it came from.
- **Marketplace:** every building is always for sale at its owner's price, with no taxes or fees. A bought building keeps its skyline rank, and bots and people play by the same rules.
- **A living city:**
  - Walkers on the sidewalks.
  - Traffic with signals, buses, bikes and rush hours.
  - Weather, seasons and a day/night cycle.
  - Parades, markets and marathons.
  - Planes and a blimp flying in front of the skyline.
- **Turning:** the view turns in quarter steps, so you can see signs hidden behind towers.

| | | |
|---|---|---|
| ![Night](screenshots/night.png) | ![Marketplace](screenshots/market.png) | ![Turned](screenshots/turned.png) |
| ![Winter](screenshots/winter.png) | ![Rainy street](screenshots/street.png) | ![Controls](screenshots/help.png) |

## Docs

- [Game brief](docs/game-brief.md): the design on one page.
- [Dev notes](docs/dev-notes.md): rules, rendering, performance, demo URL parameters and the playtest questions.
