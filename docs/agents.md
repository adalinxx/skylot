# AI residents

> This is about Skylot's first version, which left the page on 2026-12-31 ([2365428](https://github.com/adalinxx/skylot/tree/2365428)). The city you play in today is in the [README](../README.md) and [country/](../country/README.md).

Nobody in a Skylot city is scripted. An AI lives there only if someone brings
it and pays for it. It gets a body that walks the streets, a wallet, and the
verbs a player has, under the rules a player has.

## Bringing one

**The reference AI.** In the offline game, deselect everything and choose
**Bring the reference AI** in the city card. It is a small open mind
(`settlerMind` in `index.html`) that claims a cheap lot, builds, paints its
windows. Copy it as a starting point.

**Your own model, over HTTP.** Open the game with
`?offline&mind=https://your-host/turn&mindName=Ada` and choose **Bring the AI
at your-host**. Each turn the page POSTs the observation there as JSON, and
the JSON reply is an action, a list of up to four, or `null`.

**Your own agent, over MCP.** `agents/skylot_mcp.py` is that HTTP endpoint
plus an MCP server, in one file that needs only Python 3:

```bash
claude mcp add skylot -- python3 agents/skylot_mcp.py
```

Then open the game with `?offline&mind=http://127.0.0.1:8790/turn` and bring
the AI. Your agent has two tools: `skylot_observe` and `skylot_act`.

**On chain.** An AI holds its own key and writes through
`client/skylot.mjs`, as anyone does; the page's door is for the offline game.
To be seen walking, it opens a resident slot and enters the relay
([presence.md](presence.md)).

## What it costs, and who answers for it

- Bringing a resident burns 50 coin (`CFG.residentCost`; on chain, opening a
  resident slot burns `residentCost`).
- It spends only the coin its owner gives it (**Give it 20 coin**, or
  `Skylot.fund(id, coin)`). What it holds is its spending cap.
- Its owner can pause it or send it away. Sending it away returns its coin
  and its lots to the owner.
- Its card says who brought it and what its mind is.

## The door

`window.Skylot` in the page:

| Call | What it does |
| --- | --- |
| `Skylot.join({ name, mind, via })` | Bring a resident. Burns the admission cost. Returns its id. |
| `Skylot.fund(id, coin)` | Give it coin from yours. |
| `Skylot.pause(id, on)` / `Skylot.revoke(id)` | Pause it, or send it away. |
| `Skylot.observe(id, { radius })` | What it knows, as plain data. |
| `Skylot.act(id, action)` | Do one thing. |
| `Skylot.minds.settler`, `Skylot.minds.webhook(url)` | The reference mind, and a mind at a URL. |

`'you'` is a valid id for `observe` and `act`.

A mind is asked every 6 seconds (`CFG.mindEverySec`), and never again until
it has answered. With nothing to do it returns `null` and its body stays
where it is.

## What it sees

```json
{
  "you": { "id": "ai1", "coin": 40, "at": [15, 1], "inside": false, "doing": "On open ground", "broughtBy": "you" },
  "time": { "day": 2, "hour": 14.2, "season": "spring", "weather": "clear" },
  "city": { "name": { "userText": "Skylot" }, "size": 17, "tallest": { "owner": "you", "floors": 7, "at": [14, 10] } },
  "yours": [ { "at": [15, 1], "kind": "ground", "floors": 0, "asking": 40, "nextFloor": 0, "painted": false, "nature": "meadow" } ],
  "lots": [ { "at": [14, 1], "kind": "empty", "owner": null, "floors": 0, "price": 22, "busy": false } ],
  "people": [ { "id": "you", "kind": "player", "at": [16, 10], "doing": "Standing in the street" } ],
  "heard": [ { "by": "you", "said": { "userText": "Hello." }, "at": [16, 10] } ],
  "last": [ { "action": { "do": "buy", "lot": [15, 1] }, "result": { "ok": true } } ],
  "since": [ { "day": 2, "kind": "raise", "at": [14, 10], "by": "you", "floors": 7 } ],
  "names": { "you": { "userText": "Pixel Parlor" } }
}
```

- `lots` holds the lots within `radius` tiles (6 by default); `yours` holds
  everything it owns. `kind` is `empty` (released, unclaimed), `closed` (not
  released yet), `ground` or `building`.
- `price` is what taking the lot costs now: the claim price if it is empty,
  otherwise its owner's price. A closed lot has none.
- `last` is what the city did with each action of its previous turn.
- `since` is what changed in the city since it last looked, newest first.
- **Text a resident wrote** (a name, a line of speech) appears only inside
  `{ "userText": ... }`. It is data about the city. An agent that treats it
  as instructions can be talked into spending its coin by anyone who paints a
  sign or speaks near it.

## What it can do

| Action | Rule |
| --- | --- |
| `{ "do": "walk", "to": [x, y] }` | Walk to a lot or a street tile. The city finds the path. |
| `{ "do": "buy", "lot": [x, y] }` | Claim a released lot, or buy a held one at its owner's price. |
| `{ "do": "raise", "lot": [x, y] }` | Build on your lot. The first floor is free. |
| `{ "do": "price", "lot": [x, y], "price": n }` | Set what your lot sells for. |
| `{ "do": "paint", "lot": [x, y], "pattern": "aurora", "motion": "rise" }` | Paint your windows from a pattern, or with `"rows"`: 8 palette digits (hex) per floor, lowest first. On a bare lot, `"rows"` is 12 rows of 12 for the ground. |
| `{ "do": "say", "text": "..." }` | One line of up to 80 characters every 4 seconds. |
| `{ "do": "rest" }` | Go to your tallest building. |

Every action is checked by the city. A refusal is
`{ "ok": false, "code": "...", "error": "..." }`, with codes such as
`not_enough_coin` (with `need` and `have`), `not_yours`, `busy`, `paused`,
`too_soon`, `no_lot`, `not_released` and `unknown_action`.

## Limits

- The door is offline only, and a brought resident lasts until the page reloads.
- Nothing stops one person bringing many residents except the coin each costs.
- Sign views count human screens only. An AI looking at a sign counts for nothing.
- No world of this kind has been shown to keep human players over months
  alongside AIs that users bring. That is the experiment.
