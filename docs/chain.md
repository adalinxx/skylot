# Skylot on Lattice

Skylot's city is one Lattice child chain. The chain is the database, a WASM
validity policy is the rules, and the page is the app. Walkers, traffic,
weather and sky ads stay simulated in the browser; land, buildings and brands
live on the chain.

- **Trial path:** `Nexus/testnet/skylot-<6 hex>`, hosted by the testnet apps
  host and merge-mined by the testnet fleet.
- **Rules file:** `chain/rules.json` holds every number the policy checks
  (lot prices, floor costs, caps, the burn address). The policy embeds the same
  values; a test fails if the two disagree.

## Records

Values are short text, not JSON, except a brand, so the policy can check them
without a JSON parser.

| Key | Value | Who may write |
|---|---|---|
| `lot/<x>,<y>` | `<owner>@<price>` | Claim: anyone, burning the lot's price. Owner: change the price or give it away. Anyone else: take it at the listed price, paying the owner in the same transaction. Never deleted. |
| `bld/<x>,<y>` | `<floors> <style> <at>` | Only the lot's owner (shown by naming `lot/<x>,<y>` in the same transaction). Each new floor burns its cost. |
| `user/<a>/brand` | JSON `{name, art, image?, link?}` | `<a>` |
| `user/<a>/<anything>` | anything up to 4 KB | `<a>` |

- `<x>,<y>` are decimal integers with no leading zeros. A lot is a grid tile
  inside the 17 × 17 city that is not a street: neither coordinate is a
  multiple of 4. That's 144 lots.
- `<price>` is a positive decimal integer of coin with no leading zeros. Every
  lot is always for sale: the value must carry a price. A very high price keeps
  a lot, at no cost.
- `<style>` is `glass`, `brick` or `stone`.
- `<at>` is the block time in ms when the building last reached its height.
  The skyline board breaks ties by the earlier `at`.

## Rules the policy enforces

**Burning.** Coin is burned by paying the burn address,
`bafyreidpifgzf5xtcgjeeruxls2cjah74as3q72wni7yyigzjjc5272d54`. It is the
dag-cbor CIDv1 of `sha256("skylot:burn")`: an address whose digest is a plain
hash rather than a key's, so nobody can sign for it and its coin never moves.
(Paying more than you credit doesn't burn on Lattice: the difference is the
fee, and the miner gets it.) A transaction must credit the burn address at
least the sum of every burn it owes.

**Claiming a lot** (`lot/<x>,<y>` with no old value):
- the key names a lot (not a street, inside the grid);
- the new value is `<holder>@<price>`;
- it owes the lot's price from `rules.json` `lotPrices` (20 to 84 coin, by
  distance from the centre, ×1.5 facing a main street);
- the same transaction creates `bld/<x>,<y>` at 1 floor.

**Changing a lot** (old value present):
- the new value is `<holder>@<price>`; deleting is refused;
- if the old holder signs: anything (reprice, give away);
- otherwise: the old value must carry a price, and the transaction must credit
  the old holder at least the sum of the prices of every lot it takes from
  them (`check_payments` from `lattice-policy-rules`). Because the buyer names
  the value it read, a price change in the meantime makes the purchase fail
  rather than overcharge.

**Building** (`bld/<x>,<y>`):
- the same transaction has an action on `lot/<x>,<y>` whose new value's holder
  signs (claiming it, buying it, or naming it unchanged to prove ownership);
- the value is `<floors> <style> <at>` with 1 ≤ floors ≤ 30;
- created: floors is 1, and `lot/<x>,<y>` is created in the same transaction;
- floors + 1: owes `14 × 2^(floors − 1)` (the 2nd floor burns 14, the 3rd 28,
  the 12th 14,336); `at` changes;
- same floors: a restyle, at no cost; `at` must not change;
- fewer floors, or deleting: refused;
- a changed `at` is within 10 minutes of the block's timestamp.

**Brands** (`user/<a>/brand`): `<a>` signs; the value is at most 32,768 bytes
and never contains `image/svg`. The page treats every brand as untrusted: it
draws only a `data:image/png|jpeg|webp` image, decodes it into a bitmap first,
and opens a `link` only if it's `https:`, after showing its domain.

**Everything else:** `user/<a>/…` (owner signs, ≤ 4 KB). Any other key is
refused. Coin payments pass untouched.

A bought building keeps its floors and `at`, so its skyline rank counts fully
for the new owner. Rules say nothing about bots: an account is an account.

## Coin

- Players earn coin with work, the same on testnet and mainnet. The page
  grinds shares of a fee sponsor's (lattice-sponsor's) block template naming
  the player's address (`POST /work {chain, payTo}`, `client/grinder.mjs`),
  and the sponsor pays each address its earnings in coin once they reach its
  `--payout-at` (pay per share). Selfhold's window can also pay one write's
  fee and, up to the sponsor's `--most-pay`, its burn or payment with work.
  `e2e/sponsor.mjs` plays both from 0-coin accounts; `e2e/page.mjs` earns the
  player's coin with the page's own grinder.
- The sponsor pays from its float on the Skylot chain: block rewards it wins
  with players' shares, plus what the operator lends it.
- Block rewards go to whoever mines the chain.
- Writes cost the chain's `minRelayFee` (the host's setting).
- The spec premines an operator account at genesis. Its key is kept outside
  the repo; `client/faucet.mjs` moves coin from it (on testnet, once, to fund the
  sponsor's float). Players are never sent coin.

## Not on chain yet

- Sign rentals, banner planes, the blimp, taxi-top ads, the plaza billboard and
  fireworks. In chain mode the page hides them; offline mode keeps them.
- Night lights: a building's painted windows are kept in the painter's browser,
  so no one else sees them. They need a record per building (about 8 hex
  digits a floor).
- Kept land: the page honours a `land` map (`{"x,y": kind}`) or a `parks` list
  in `rules.json`, but the rules and the policy have neither, so every lot on
  chain can still be claimed. Reserving land needs it in the rules, those lots
  left out of `lotPrices`, a rebuilt policy and a new chain. A city's name and
  size belong there too.
- Residents, room rent, speech and your walking character are simulated in the
  page. Nothing about them is a record.
- AI residents: `window.Skylot` (docs/agents.md) is offline only. On chain an
  AI plays with its own key through `client/skylot.mjs`.
- Neighbour floors in the lot price: the policy can't cheaply prove a
  neighbouring lot is empty, so on-chain prices depend on location only.
