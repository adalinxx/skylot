// The hands-on city's line to its country: reads a city from a node, checking
// every record by its CID (state.mjs), and sends one act at a time through
// Selfhold, which holds the player's key. The page never sees the key.
import * as sdk from "../app/vendor/lattice-sdk.js";
import { asSelfholdError, selfhold } from "../app/vendor/selfhold.mjs";
import * as C from "./country.mjs";
import * as D from "./designs.mjs";
import { tip, view, volumeLoader } from "./state.mjs";

const WALLET_MS = 5 * 60_000, CONFIRM_MS = 3 * 60_000, sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** What Selfhold's refusals mean, plainly. */
function walletText(error) {
  const e = asSelfholdError(error);
  return {
    PopupBlocked: "Allow pop-ups for this site, then try again.", Closed: "Selfhold's window was closed. Nothing was sent.", Reloaded: "Selfhold's window was reloaded. Try again.",
    Declined: "Declined. Nothing was sent.", AccountChanged: "Selfhold now uses another account here. Try again.", NotConnected: "Signed out of Selfhold. Try again.", NoWallet: "Selfhold isn't in this browser.",
    NeedsCoins: `You have ${e.balance ?? 0} coin, and this needs ${e.needed ?? "more"}.`,
  }[e.code] ?? (String(e.message ?? "") || "Selfhold didn't answer.");
}

export async function link({ node, chain, sponsor }) {
  const nodeURL = node.replace(/\/+$/, ""), chainPath = chain.split("/").filter(Boolean);
  const volumes = new sdk.VolumeClient(new sdk.HTTPVolumeTransport(`${nodeURL}/volumes`, { chainPath })), load = volumeLoader(volumes, sdk.decodeDagCbor);   // trie nodes never change: kept for the visit
  const now = async () => { const t = await tip(sdk, nodeURL, chainPath, volumes); return { ...view(load, t.generalStateCID), height: Number(t.height) }; };
  // Selfhold for Chrome announces itself a moment after the page loads.
  if (!window.lattice) await new Promise((resolve) => { addEventListener("lattice#initialized", resolve, { once: true }); setTimeout(resolve, 800); });
  const wallet = selfhold({ use: "auto", hosts: () => [nodeURL], ...(sponsor && { sponsor: () => sponsor }) });
  // Selfhold's window needs the graphics card, and a city being drawn leaves it none: the picture holds still meanwhile.
  const asking = async (answer) => { L.asking++; try { return await answer; } finally { L.asking--; } };
  const L = {
    asking: 0, C, D, me: (await wallet.address().catch(() => null)) ?? null, balance: 0n, earning: null,
    /** Call it from a tap: Selfhold's window is a pop-up. */
    async connect() { try { return (L.me = await asking(wallet.connect())); } catch (e) { throw new Error(walletText(e)); } },
    /** A city as it is now, by the name in its record; undefined if there is none. */
    city: async (name) => C.city(await now(), name),
    /** Every design people share, newest state of the chain. */
    shelf: async () => D.shelf(await now()),
    /** One design, by `<designer>/<name>`; undefined if there is none. */
    design: async (id) => { const key = D.recordKey(...id.split("/")), text = await (await now()).get(key); return text === undefined ? undefined : D.parse(key, text); },
    /** Put a design on the shelf, in place of one of yours by that name, or take it off with null. */
    share: (slug, is, price) => L.act(undefined, async (_, me, state) => { const key = D.recordKey(me, slug), was = await state.get(key); return { actions: [{ key, ...(was !== undefined && { oldValue: was }), ...(is !== null && { newValue: D.sign(me, price, state.height, is, was) }) }], payments: [] }; }),
    founder: async (name) => C.founder(await now(), name),
    async refreshBalance() {
      if (!L.me) return;
      const url = new URL(`/api/state/account/${L.me}`, nodeURL); url.searchParams.set("chainPath", chainPath.join("/"));
      const r = await fetch(url, { cache: "no-store" }); if (r.ok) L.balance = BigInt((await r.json()).balance ?? 0);
    },
    /**
     * One act, from reading the city to the chain having it: `make(city, me,
     * state)` builds it. Resolves to { ok: true } or { ok: false, text }; never
     * throws, and never sends twice.
     */
    async act(name, make) {
      let act, wrong;   // Selfhold's window opens on the tap itself, or a phone would block it; it waits there for the act
      const request = now().then(async (state) => { act = await make(name === undefined ? undefined : await C.city(state, name), L.me, state); const { fee: _, ...r } = C.writeRequest(chainPath, act); return r; }).catch((e) => { wrong = e; throw e; });   // Selfhold sets the fee
      const why = async () => (await now().then((state) => C.explain(state, act)).catch(() => undefined)) ?? "The chain refused it. Nothing was taken from you.";
      try {
        const answer = await asking(Promise.race([wallet.writeRecords(request, { account: L.me }), sleep(WALLET_MS).then(() => sleep)]));
        if (answer === sleep) return { ok: false, text: "Selfhold didn't answer. Look again in a minute." };
        if (answer === null) return { ok: false, text: "Nothing was sent." };
      } catch (e) {
        if (wrong) return { ok: false, text: wrong.message };
        const { code } = asSelfholdError(e);
        if (["AccountChanged", "NotConnected"].includes(code)) L.me = (await wallet.address().catch(() => null)) ?? null;
        return { ok: false, text: code === "Failed" ? await why() : walletText(e) };
      }
      for (const end = Date.now() + CONFIRM_MS; Date.now() < end; await sleep(1500)) {
        let values, state;
        try { state = await now(); values = await Promise.all(act.actions.map(({ key }) => state.get(key))); } catch { continue; }
        if (values.every((value, i) => value === act.actions[i].newValue)) return { ok: true };
        if (values.some((value, i) => value !== act.actions[i].oldValue && value !== act.actions[i].newValue)) return { ok: false, text: await why() };
      }
      return { ok: false, text: "The chain is slow. It may still happen; look again in a minute." };
    },
    /** Earn coin with this device, or stop. The sponsor pays what it earns to the player. */
    async earn(on) {
      if (!on) { L.earning?.stop(); L.earning = null; return; }
      const { grind } = await import("./grinder.mjs");
      L.earning = grind({ sponsor, chain: chainPath.join("/"), address: L.me, onStatus: (status) => { L.earned = status; } });
    },
    canEarn: !!sponsor,
  };
  return L;
}
