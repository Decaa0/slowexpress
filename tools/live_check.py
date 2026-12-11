"""Live post-deployment check on the deployed candidate (synthetic guest data only, no staff password).
Usage: python3 tools/live_check.py <label> [base URL]   -> prints a log and writes live_check_<label>.txt in the current folder
Default base URL = the team Cloud Run service (or env SLOWEXPRESS_URL). Creates one synthetic guest order on table SE-1 and cancels it.
Sprint 1 continuity (AC-07, AC-09..AC-13, AC-23, AC-27, NFR-01) + Sprint 2 customer/role rules (F-09 cancel, F-07/F-08 forbidden for guests,
F-18 ready board) + Sprint 3 rules when deployed (F-19 sweetness, F-13 add to order, CR-02 edit line)."""
import json, os, sys, time, urllib.request, urllib.error

U = (sys.argv[2] if len(sys.argv) > 2 else os.environ.get("SLOWEXPRESS_URL", "https://sa3454e86-4d7hbszvwq-as.a.run.app")).rstrip("/")
HERE = os.getcwd()
LOG = []


def log(*a):
    s = " ".join(str(x) for x in a)
    print(s)
    LOG.append(s)


def call(method, path, body=None, token=None):
    h = {"Content-Type": "application/json"}
    if token:
        h["Authorization"] = "Bearer " + token
    r = urllib.request.Request(U + path, method=method, data=json.dumps(body).encode() if body is not None else None, headers=h)
    try:
        with urllib.request.urlopen(r, timeout=30) as x:
            return x.status, json.loads(x.read() or b"null")
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.loads(e.read() or b"null")
        except Exception:
            return e.code, None


label = sys.argv[1] if len(sys.argv) > 1 else "run"
log(f"Live check '{label}' on {U} at {time.strftime('%Y-%m-%d %H:%M:%S %z')}")
st, b = call("GET", "/api/health"); log("health", st, b)
st, g = call("POST", "/api/guest-sessions", {"tableCode": "demo-se-1"}); tok = g["token"]
log("AC-07 guest session table SE-1 ->", st, g["table"]["label"], g["shop"]["name"])
st, m = call("GET", "/api/menu", token=tok)
items = {i["name"]: i for c in m["categories"] for i in c["items"]}
tops = {t["name"]: t for t in m["toppings"]}
log("AC-09 menu ->", st, len(m["categories"]), "categories,", len(items), "drinks,", len(tops), "toppings")
thai = items.get("Thai Milk Tea") or list(items.values())[0]
top = list(tops.values())[0]
line = {"menuItemId": thai["id"], "quantity": 2, "toppingIds": [top["id"]]}
st, o = call("POST", "/api/orders", {"items": [line], "callName": "LIVE-CHECK"}, tok)
expect = (thai["priceCents"] + top["priceCents"]) * 2
log(f"AC-10/AC-11 place 2x {thai['name']} + {top['name']} ->", st, o.get("status"), o.get("totalCents"), f"(server; expected ({thai['priceCents']}+{top['priceCents']})x2={expect})")
oid = o["id"]
st, rb = call("GET", f"/api/orders/{oid}", token=tok); log("persistence read back GET /api/orders/:id ->", st, rb.get("status"), rb.get("totalCents"), "lines", len(rb.get("items", [])))
st, e = call("POST", "/api/orders", {"items": [{**line, "quantity": 11}]}, tok); log("AC-13 rule: quantity 11 ->", st, (e or {}).get("error", {}).get("code"))
four = [t["id"] for t in list(tops.values())[:4]]
if len(four) == 4:
    st, e = call("POST", "/api/orders", {"items": [{**line, "toppingIds": four}]}, tok); log("AC-17 rule: 4 toppings ->", st, (e or {}).get("error", {}).get("code"))
st, e = call("POST", f"/api/orders/{oid}/accept", {}, tok); log("AC-27 forbidden role: guest accepts ->", st, (e or {}).get("error", {}).get("code"))
st, e = call("POST", f"/api/orders/{oid}/status", {"status": "PREPARING"}, tok); log("AC-42 forbidden role: guest moves to PREPARING ->", st, (e or {}).get("error", {}).get("code"))
st, e = call("POST", f"/api/orders/{oid}/pay", {}, tok); log("AC-44 forbidden role: guest marks paid ->", st, (e or {}).get("error", {}).get("code"))
st, g2 = call("POST", "/api/guest-sessions", {"tableCode": "demo-se-1"}); tok2 = g2["token"]
st, e = call("GET", f"/api/orders/{oid}", token=tok2); log("AC-23 ownership: other guest opens it ->", st, (e or {}).get("error", {}).get("code"), "| data leaked:", "items" in (e or {}))
st, e = call("POST", f"/api/orders/{oid}/cancel", {}, tok2); log("AC-45 ownership: other guest cancels it ->", st, (e or {}).get("error", {}).get("code"))
st, e = call("GET", "/api/orders"); log("NFR-01 no token GET /api/orders ->", st, (e or {}).get("error", {}).get("code"))
# Sprint 3 rules (only on a Sprint 3 deployment)
st, e = call("POST", "/api/orders", {"items": [{**line, "sweetness": 33}]}, tok)
if st == 400:
    log("AC-67 F-19 rule: sweetness 33 ->", st, (e or {}).get("error", {}).get("code"))
    st, s3 = call("POST", f"/api/orders/{oid}/items", {"items": [{"menuItemId": list(items.values())[1]["id"], "quantity": 1, "sweetness": 50}]}, tok)
    log("AC-65 F-13 add a drink (sweetness 50) to own PLACED order ->", st, (s3 or {}).get("totalCents"), [(i["itemName"], i.get("sweetness")) for i in (s3 or {}).get("items", [])])
else:
    log("Sprint 3 sweetness rule not on this deployment (sweetness 33 ->", st, ") - expected before the Sprint 3 release")
    if st == 201 and e and e.get("id"):  # the probe created a real order on the old version: cancel it so no stray order stays PLACED
        cs, _ = call("POST", f"/api/orders/{e['id']}/cancel", {}, tok); log("   probe order cancelled ->", cs)
st, c = call("POST", f"/api/orders/{oid}/cancel", {}, tok); log("AC-45 F-09 owner cancels own PLACED order ->", st, (c or {}).get("status"), "cancelledAt set:", bool((c or {}).get("cancelledAt")))
st, e = call("POST", f"/api/orders/{oid}/cancel", {}, tok); log("AC-45 cancel again ->", st, (e or {}).get("error", {}).get("code"))
st, rb = call("GET", f"/api/orders/{oid}", token=tok); log("persistence after cancel ->", st, rb.get("status"))
st, rd = call("GET", f"/api/shops/{g['shop']['id']}/ready"); log("AC-43 F-18 public ready board (no token) ->", st, "keys", sorted((rd or {}).keys()))
log("order id left on the live demo (cancelled):", oid)
open(os.path.join(HERE, f"live_check_{label}.txt"), "w").write("\n".join(LOG) + "\n")
