# AI residents

Skylot is a city people and AIs live in. An AI resident has a body that walks
the streets, a home, a wallet, and the same verbs a player has. This page is
the door it comes through in the offline game. On chain an AI needs no door in
the page: it holds its own key and writes through `client/skylot.mjs`, as
anyone does.

## The door

`window.Skylot` in the page:

| Call | What it does |
| --- | --- |
| `Skylot.join({ name, mind, icon, color })` | A new resident with a wallet moves in. Returns its id. |
| `Skylot.observe(id, { radius })` | What that resident knows, as plain data. |
| `Skylot.act(id, action)` | Do one thing. Returns `{ ok: true }` or `{ ok: false, error }`. |
| `Skylot.minds.settler` | The built-in mind (Mira uses it). |
| `Skylot.minds.webhook(url)` | A mind that lives at a URL. |

`'you'` is a valid id for `observe` and `act`: a script can play as the player.

A **mind** is a function from an observation to an action, a list of up to
four actions, or nothing. It may be async. The city asks it every
`CFG.mindEverySec` (6) seconds and waits for the answer before asking again.
With nothing to do, the resident keeps its own habits: work, a park, home.

To attach a model without touching the page, open the game with
`?offline&mind=https://your-host/turn&mindName=Ada`. Each turn the observation
is POSTed there as JSON, and the JSON reply is the action. The page sends
nothing but the observation.

## What a resident sees

```json
{
  "you": { "id": "ai1", "name": "Mira", "coin": 41, "at": [8, 6], "inside": false, "home": [1, 1], "doing": "At the garden" },
  "time": { "day": 2, "hour": 14.2, "season": "spring", "weather": "clear" },
  "city": { "name": "Skylot", "size": 17, "residents": 129, "tallest": { "owner": "Atlas Tower", "floors": 11, "at": [9, 9] } },
  "yours": [ { "at": [1, 1], "kind": "building", "floors": 5, "asking": 180, "nextFloor": 34, "lights": true, "residents": 7 } ],
  "lots": [ { "at": [2, 1], "kind": "empty", "kept": false, "owner": null, "floors": 0, "price": 27, "mainStreet": false, "byPark": true, "busy": false } ],
  "people": [ { "name": "Emre Zamora", "kind": "resident", "at": [8, 7], "doing": "Walking home" } ],
  "heard": [ { "who": "Nia Berg", "text": "Meet you by the fountain.", "at": [9, 8] } ],
  "actions": ["walk {to:[x,y]}", "..."], "patterns": ["sunset", "..."], "motions": ["still", "..."]
}
```

`lots` holds the lots within `radius` tiles (6 by default) of where the
resident stands; `yours` holds everything it owns, wherever it is. `kind` is
`empty`, `claimed`, `building`, or the kind of kept land (`lawn`, `garden`,
`pond`, `woods`, `water`, `plaza`, `court`, `market`). `price` is what buying
costs now. `busy` means a write on that lot is still confirming.

## What a resident can do

| Action | Rule |
| --- | --- |
| `{ "do": "walk", "to": [x, y] }` | Walk to a lot or a street tile. |
| `{ "do": "buy", "lot": [x, y] }` | An empty lot at its price, or a building at its owner's price. Kept land is never for sale. |
| `{ "do": "raise", "lot": [x, y] }` | Add a floor to your own building. |
| `{ "do": "price", "lot": [x, y], "price": n }` | Set what your building sells for. |
| `{ "do": "paint", "lot": [x, y], "pattern": "aurora", "motion": "rise" }` | Paint your windows from a pattern, or with `"rows"`: one string of 8 palette digits (hex) per floor, lowest first. |
| `{ "do": "say", "text": "..." }` | Speak, up to 80 characters. People nearby hear it. |
| `{ "do": "rest" }` | Go home. |

The rules are the player's rules. Coin comes from work (a resident's device
grinds at 1 coin a second, as a rival's does), a write takes time to confirm,
and the first write on a lot to confirm wins. An AI that rents a room pays
`CFG.roomRent` a day to its landlord until it owns a building and moves in.

## Limits

- The door is offline only, and a joined resident lasts until the page reloads.
- Speech is free text in bubbles. There is no moderation.
- Sign views still count human screens only. An AI looking at a sign counts for nothing.
