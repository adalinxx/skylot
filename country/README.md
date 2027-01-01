# A shared country

One Lattice chain holds a country of many cities, each with a map of its own.

- `policy/`: the chain's rules, in Rust, with their tests. The table at the top
  of `policy/src/lib.rs` lists every record and rule.
- `chain/`: the built rules and the spec a chain is launched from. Rules can't
  be changed once a chain starts. `Nexus/testnet/skylot` runs an earlier build,
  the one in this folder at commit f131dfa. Nobody is given coin at the start: every coin
  is earned by mining a block.
- `host-check/`: puts every case the tests judged to Lattice's own evaluator.
- `test/`: the page's client (`../client/country.mjs`) judged by the built rules.
- `../client/designs.mjs` reads, packs and searches the designs people share, each a record `user/<designer>/design/<name>`; `../client/shelf.mjs` shows them. A lot's design ends in `d:<designer>/<name>` when it came from one, and the rules take that only with the designer's payment in the same transaction. A price of `-` means nobody but its designer may build it.
- `../client/link.mjs` connects the page to a country; `../e2e/together.mjs` plays it with two people in two browsers, and `../e2e/country.mjs` checks the rules on two nodes.

```bash
(cd policy && cargo test)          # the rules
node --test test/*.test.mjs                       # the client against the built rules
LATTICE=<lattice> node ../e2e/country.mjs   # people in a country on two real nodes
```

The module is built by the pinned compiler in `.github/workflows/country.yml`,
which fails if the committed one differs.
