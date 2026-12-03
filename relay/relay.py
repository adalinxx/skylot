#!/usr/bin/env python3
"""Skylot's presence relay: who is walking where, and what they say.

The chain holds what is scarce (land, floors, paintings, resident slots).
Presence is not scarce and is far too frequent for a chain, so it passes
through this small relay and is kept nowhere. It needs only Python 3.

    python3 relay/relay.py --port 8787

A resident enters with a secret. The relay publishes the secret's SHA-256
beside the resident's owner and slot name; each viewer's page checks that
commitment against the chain's `res/<owner>/<name>` record, so the relay
needs no access to the chain and cannot admit a resident the chain has not.
Humans and AIs enter the same way and are bound by the same limits.

    POST /enter  {city, owner, name, secret, kind}      -> {ok, id}
    POST /here   {city, secret?, at?, to?, since?}      -> {now, bodies, said}
    POST /say    {secret, text}                         -> {ok}
    POST /leave  {secret}                               -> {ok}

Limits: SLOTS_PER_OWNER bodies an owner per city, CITY_MAX bodies a city, one
line of at most SAY_MAX characters every SAY_EVERY seconds, and a body that
has not been heard from for IDLE seconds is gone.
"""
import argparse, hashlib, json, re, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

SLOTS_PER_OWNER, CITY_MAX, SAY_MAX, SAY_EVERY, IDLE, BODY_MAX = 3, 200, 80, 4.0, 30.0, 2048
lock = threading.Lock()
bodies = {}   # secret -> body
said = []     # recent lines, oldest first


def clean(text, limit):
    return re.sub(r"[\x00-\x1f\x7f]", " ", str(text or "")).strip()[:limit]


def tile(value):
    ok = isinstance(value, list) and len(value) == 2 and all(isinstance(v, (int, float)) and 0 <= v < 1024 for v in value)
    return [int(value[0]), int(value[1])] if ok else None


def prune(now):
    for secret in [s for s, b in bodies.items() if now - b["seen"] > IDLE]:
        del bodies[secret]
    while said and now - said[0]["t"] > 60:
        said.pop(0)


def enter(m, now):
    city, owner, name = clean(m.get("city"), 120), clean(m.get("owner"), 80), clean(m.get("name"), 32)
    secret = str(m.get("secret") or "")
    if not city or not owner or not re.fullmatch(r"[a-z0-9-]{1,32}", name) or not 16 <= len(secret) <= 128:
        return {"ok": False, "code": "bad_request"}
    if secret not in bodies:
        mine = [b for b in bodies.values() if b["city"] == city and b["owner"] == owner]
        if any(b["name"] == name for b in mine):
            return {"ok": False, "code": "slot_in_use"}
        if len(mine) >= SLOTS_PER_OWNER:
            return {"ok": False, "code": "owner_full"}
        if sum(b["city"] == city for b in bodies.values()) >= CITY_MAX:
            return {"ok": False, "code": "city_full"}
    bodies[secret] = {"city": city, "owner": owner, "name": name, "id": owner + "/" + name, "kind": "ai" if m.get("kind") == "ai" else "human",
                      "commit": hashlib.sha256(secret.encode()).hexdigest(), "at": tile(m.get("at")), "to": None, "seen": now, "said": 0.0}
    return {"ok": True, "id": owner + "/" + name}


def here(m, now):
    me = bodies.get(str(m.get("secret") or ""))
    if me:
        me["seen"] = now
        me["at"], me["to"] = tile(m.get("at")) or me["at"], tile(m.get("to"))
    city = me["city"] if me else clean(m.get("city"), 120)
    since = float(m.get("since") or 0)
    public = ("id", "owner", "name", "kind", "commit", "at", "to")
    return {"now": now, "you": me["id"] if me else None,
            "bodies": [{k: b[k] for k in public} for b in bodies.values() if b["city"] == city and b is not me and b["at"]],
            "said": [s for s in said if s["city"] == city and s["t"] > since and (not me or s["id"] != me["id"])]}


def say(m, now):
    me = bodies.get(str(m.get("secret") or ""))
    text = clean(m.get("text"), SAY_MAX)
    if not me:
        return {"ok": False, "code": "not_here"}
    if not text:
        return {"ok": False, "code": "bad_request"}
    if now - me["said"] < SAY_EVERY:
        return {"ok": False, "code": "too_soon"}
    me["said"] = me["seen"] = now
    said.append({"city": me["city"], "id": me["id"], "text": text, "t": now})
    return {"ok": True}


def leave(m, now):
    return {"ok": bodies.pop(str(m.get("secret") or ""), None) is not None}


ROUTES = {"/enter": enter, "/here": here, "/say": say, "/leave": leave}


class Handler(BaseHTTPRequestHandler):
    def reply(self, status, body):
        data = json.dumps(body).encode()
        self.send_response(status)
        for name, value in (("content-type", "application/json"), ("content-length", str(len(data))), ("access-control-allow-origin", "*"),
                            ("access-control-allow-headers", "content-type"), ("cache-control", "no-store")):
            self.send_header(name, value)
        self.end_headers()
        self.wfile.write(data)

    def do_OPTIONS(self):
        self.reply(204, {})

    def do_GET(self):
        with lock:
            prune(time.time())
            self.reply(200, {"skylot": "presence relay", "bodies": len(bodies)})

    def do_POST(self):
        route, size = ROUTES.get(self.path), int(self.headers.get("content-length") or 0)
        if not route or not 0 < size <= BODY_MAX:
            return self.reply(404 if not route else 413, {"ok": False, "code": "bad_request"})
        try:
            message = json.loads(self.rfile.read(size))
            assert isinstance(message, dict)
        except Exception:
            return self.reply(400, {"ok": False, "code": "bad_request"})
        with lock:
            now = time.time()
            prune(now)
            self.reply(200, route(message, now))

    def log_message(self, *_):
        pass


if __name__ == "__main__":
    args = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    args.add_argument("--port", type=int, default=8787)
    args.add_argument("--bind", default="127.0.0.1")
    options = args.parse_args()
    print(f"Skylot presence relay on http://{options.bind}:{options.port}", flush=True)
    ThreadingHTTPServer((options.bind, options.port), Handler).serve_forever()
