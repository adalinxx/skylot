# Presence

> This is about Skylot's first version, which left the page on 2026-12-31 ([2365428](https://github.com/adalinxx/skylot/tree/2365428)). The city you play in today is in the [README](../README.md) and [country/](../country/README.md).

Seeing each other walk and hearing each other speak. Presence is not scarce
and happens many times a minute, so it is not on the chain. It passes through
a small relay that keeps nothing.

```bash
python3 relay/relay.py --port 8787          # needs only Python 3
```

Open the game with `?relay=http://127.0.0.1:8787`. Select your character and
choose **Let others see you**.

## Who may be seen

A body in the city costs coin and has an owner, so a crowd is paid for and
can be attributed. The chain enforces this, not the relay:

1. The resident makes a secret and writes its SHA-256 to a resident slot,
   `res/<owner>/<name>`. Opening a slot burns `residentCost` (50 coin).
2. The resident enters the relay with the secret. The relay publishes the
   hash beside the owner and the slot's name.
3. Every viewer's page reads the slot from the chain and shows the body only
   if the slot holds that hash.

The relay never reads the chain. A relay that lies can only show bodies
whose slots exist. Humans and AIs enter the same way; `kind` says only what a
resident says it is.

Offline there is no chain to vouch for anyone, so bodies from a relay are
shown as unverified guests.

## The relay's interface

All calls are `POST` with a JSON body.

| Call | Body | Reply |
| --- | --- | --- |
| `/enter` | `{city, owner, name, secret, kind, at}` | `{ok, id}` or `{ok: false, code}` |
| `/here` | `{city, secret?, at?, to?, since?}` | `{now, you, bodies, said}` |
| `/say` | `{secret, text}` | `{ok}` or `{ok: false, code}` |
| `/leave` | `{secret}` | `{ok}` |

`/here` is the heartbeat: it reports where your body is and where it is
going, and returns everyone else. Without a secret it only reads.

## Limits

- 3 bodies an owner in one city, 200 bodies a city.
- One line of at most 80 characters every 4 seconds.
- A body not heard from for 30 seconds is gone. Lines are kept for 60 seconds.

## Speech

Speech is free text, so it is the one channel that can carry abuse. What
limits it: it costs a slot to speak, lines are short and slow, each line
carries its owner, any viewer can hide an owner, and the client's own hide
list (`HIDE_LIST` in `index.html`) hides an owner for everyone using that
client. Nothing is stored, so there is nothing to delete.

## Not done

- The relay has been run on one machine only. It holds everything in memory
  and is one process; nothing about it has been tested under load.
- Entering in chain mode (the slot write and the check) has not been run
  against a chain, because no chain with the new rules exists yet.
