"""Scores results/run.json against expected/cases.json.

    python3 eval/arbor_messy/score.py [run.json]

    SCORES_OUT=path   where to write the scores (default results/scores.md,
                      which holds the paid run's scores: CI and the free
                      baseline always name their own file)
    SUMMARY_OUT=path  also write the numbers the CI floor checks, as JSON
                      (scripts/ci/messy-floor.mjs, eval/arbor_messy/floor.json)

Three levels, because they differ a great deal:
  read    Arbor's extraction holds the right value somewhere, read generously
          (any sensible number format, date format or unit spelling, and inside
          line_items JSON).
  parsed  the same value after Arbor's own parsing, as its code would use it.
  stored  it reaches structure: a DataRecord (auto-accepted, or saved by a
          reviewer pressing Save with no edits) or a CBAM case payload.
"""
import json, math, os, re, sys, unicodedata, datetime as dt
from pathlib import Path
H = Path(__file__).parent
# The set scored: the free test set by default, or a folder outside the
# repository (refocus 1.5): SET_DIR holds expected/cases.json, RESULTS_DIR the run.
SET = Path(os.environ["SET_DIR"]) if os.environ.get("SET_DIR") else H
R = Path(os.environ["RESULTS_DIR"]) if os.environ.get("RESULTS_DIR") else SET / "results"
spec = json.loads((SET / "expected/cases.json").read_text())
run = {r["id"]: r for r in json.loads((R / (sys.argv[1] if len(sys.argv) > 1 else "run.json")).read_text())}
# SKIP=30,31 leaves cases out, to compare with a run that never read them.
import os
for skipped in filter(None, os.environ.get("SKIP", "").split(",")): run.pop(skipped, None)

def norm(s): return re.sub(r"[^a-z0-9]", "", unicodedata.normalize("NFKD", str(s).replace("ı", "i").replace("İ", "I").replace("&", "and")).encode("ascii", "ignore").decode().lower())
def numbers(s):
    """Every sensible reading of a printed number."""
    s = str(s).strip(); m = re.search(r"-?\d[\d.,'  ]*", s)
    if not m: return set()
    t = re.sub(r"[ ' ]", "", m.group()).rstrip(".,"); out = set()
    for dec in ".,":
        th = "," if dec == "." else "."
        c = t.replace(th, "")
        if c.count(dec) <= 1:
            try: out.add(float(c.replace(dec, ".")))
            except ValueError: pass
    try: out.add(float(t.replace(".", "").replace(",", "")))
    except ValueError: pass
    return out
def arbor_num(raw):
    t = re.sub(r",(?=\d{3}(\D|$))", "", str(raw).strip()); m = re.match(r"[-+]?\d*\.?\d+([eE][-+]?\d+)?", t)
    return float(m.group()) if m else None
def close(a, b): return a is not None and abs(a - b) <= max(1e-6, abs(b) * 1e-4)
SI = {"kg": ("kg", 1), "tonnes": ("kg", 1000), "lbs": ("kg", .453592), "kwh": ("mj", 3.6), "mwh": ("mj", 3600), "litres": ("m3", .001), "bundles": ("count", 1), "pcs": ("count", 1), "m3": ("m3", 1)}
ALIAS = {"t": "tonnes", "tonne": "tonnes", "tonnes": "tonnes", "mt": "tonnes", "ton": "tonnes", "tons": "tonnes", "kg": "kg", "kgs": "kg", "kgm": "kg", "lbs": "lbs", "lb": "lbs", "kwh": "kwh", "mwh": "mwh", "l": "litres", "ltr": "litres", "litre": "litres", "litres": "litres", "bundles": "bundles", "bundle": "bundles", "pcs": "pcs", "pc": "pcs", "pieces": "pcs", "m3": "m3"}
def unit(u): return ALIAS.get(re.sub(r"[^a-z]", "", str(u or "").lower())) or ALIAS.get(re.sub(r"[^a-z0-9]", "", str(u or "").lower().replace("³", "3")))
def dates(s):
    s = re.sub(r"(\d)(st|nd|rd|th)\b", r"\1", str(s)); out = set()
    for f in ("%Y-%m-%d", "%d/%m/%Y", "%d.%m.%Y", "%d/%m/%y", "%d %b %Y", "%d %B %Y", "%d %b %y", "%d-%b-%y", "%Y-%m-%dT%H:%M:%S.%fZ"):
        for c in (s.strip(), re.sub(r"^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)\w*,? ", "", s.strip()), s.strip().split(" ")[0]):
            try: out.add(dt.datetime.strptime(c, f).date().isoformat())
            except ValueError: pass
    return out
COUNTRY = {"tr": "TR", "turkey": "TR", "turkiye": "TR", "gb": "GB", "uk": "GB", "unitedkingdom": "GB", "de": "DE", "germany": "DE", "deutschland": "DE"}
def country(s): return COUNTRY.get(norm(s))

SUP = ["supplier_name", "operator_name", "shipper_name", "carrier_name", "contractor_name", "issuing_body", "installation_name", "entity_name", "declarant_name"]
PREF = {"FREIGHT_INVOICE": ["carrier_name"], "WASTE_RECORD": ["contractor_name"], "RENEWABLE_CERTIFICATE": ["issuing_body"], "PRODUCTION_LOG": ["entity_name"]}
REF = ["invoice_number", "delivery_note_reference", "po_number", "record_reference", "receipt_or_invoice_number", "certificate_number", "log_or_batch_reference", "entry_reference", "declaration_reference", "supporting_data_reference"]
DATE = {"DELIVERY_NOTE": ["delivery_date"], "FREIGHT_INVOICE": ["shipment_date"], "FUEL_RECEIPT": ["purchase_date"], "PURCHASE_ORDER": ["po_date"], "MATERIAL_INTAKE": ["delivery_date"], "CUSTOMS_DECLARATION": ["import_date", "invoice_date", "declaration_date"], "SUPPLIER_INVOICE": ["invoice_date"], "CBAM_DECLARATION": ["production_period_end", "import_date", "invoice_date"]}
QTY = {"total_consumption_kwh", "quantity", "quantity_produced", "shipment_weight", "quantity_mwh", "energy_consumption_total", "quantity_tonnes", "declared_weight"}

K = ["supplier", "product", "cn_code", "quantity", "unit", "date", "origin", "emissions", "document_ref"]
def blank(): return {k: dict(exp=0, got=0, read=0, parsed=0, stored=0) for k in K}
tot = blank(); per = {}; details = []

def line_candidates(r):
    """What Arbor read, as goods lines."""
    f = {x["name"]: x for x in r["fields"] if x["value"] not in (None, "")}
    out = {}
    for n, x in f.items():
        m = re.match(r"lines\[(\d+)\]\.(\w+)", n)
        if m: out.setdefault(int(m[1]), {})[m[2]] = x["value"]
    lines = [dict(product=v.get("description"), cn=v.get("cn_code"), qty=v.get("net_mass_kg"), unit="kg" if v.get("net_mass_kg") else None, direct=v.get("direct_embedded_kgco2e"), origin=v.get("origin_country"), cbam=True) for v in out.values()]
    if "line_items" in f:
        try:
            for it in json.loads(f["line_items"]["value"]):
                lines.append(dict(product=it.get("description") or it.get("material_name"), cn=it.get("cn_code") or it.get("commodity_code"), qty=it.get("quantity"), unit=it.get("unit"), direct=None, li=True))
        except Exception: pass
    for n in QTY:
        if n in f:
            u = f[n]["unit"] or next((f[k]["value"] for k in ("unit", "weight_unit", "energy_unit") if k in f), None)
            if n == "energy_consumption_total": u = f[n]["unit"] or (f["energy_unit"]["value"] if "energy_unit" in f else None)
            p = next((f[k]["value"] for k in ("product_type", "material_type", "fuel_type", "waste_type", "technology_type") if k in f), None)
            if n == "energy_consumption_total": p = "energy"
            lines.append(dict(product=p, cn=f.get("commodity_code", {}).get("value"), qty=f[n]["value"], unit=u, direct=None, field=n))
    return lines

# The model account ran out of credit part-way: a case with any failed call that
# left it unread is not a result and is left out.
_u = [json.loads(x) for x in (R / ((sys.argv[1] if len(sys.argv) > 1 else "run.json").replace(".json", ".usage.jsonl"))).read_text().splitlines()]
unread = [i for i, r in run.items() if r["status"] != "REJECTED_AT_UPLOAD" and (cu := [x for x in _u if r["started"] <= x["t"] <= r["started"] + r["ms"]]) and all(x["status"] != 200 for x in cu)]
for i in unread: run.pop(i)
for c in spec["cases"]:
    if c["kind"] != "good" or c["id"] not in run: continue
    r = run[c["id"]]; t = c.get("type"); S = per.setdefault(c["id"], blank())
    if "generate_lines" in c:
        g = c["generate_lines"]; c["lines"] = [dict(cn=g["cn_prefix"], qty=g["qty_start"] + i * g["qty_step"], unit="kg") for i in range(g["count"])]
    f = {x["name"]: x["value"] for x in r["fields"] if x["value"] not in (None, "")}
    conf = r.get("confirm") or {}
    recs = r["records"] or (conf.get("records") or [] if conf.get("outcome") in ("saved", "asks about duplicates") else [])
    # Typed facts the save would write (refocus 4C.5, 4C.6): a supplier or a reference is stored when one holds it.
    facts = conf.get("facts") or [] if conf.get("outcome") in ("saved", "asks about duplicates") else []
    fact_holds = lambda names, want: any(x["name"] in names and x.get("value") and want(x["value"]) for x in facts)
    cp = conf.get("casePayload") or {}; payload = cp.get("payload") or {}
    cplines = payload.get("lines") or []
    def add(k, exp, got, read, parsed=None, stored=False):
        s = S[k]; s["exp"] += exp; s["got"] += got; s["read"] += bool(read); s["parsed"] += bool(read if parsed is None else parsed); s["stored"] += bool(stored)
    # document-level
    if c.get("supplier"):
        v = next((f[k] for k in PREF.get(t, []) + SUP if k in f), None)
        ok = v and any(norm(a) in norm(v) or norm(v) in norm(a) for a in c["supplier"])
        st = ok and fact_holds(PREF.get(t, []) + SUP, lambda x: any(norm(a) in norm(x) or norm(x) in norm(a) for a in c["supplier"]))
        add("supplier", 1, bool(v), ok, None, st)
    if c.get("ref"):
        v = next((f[k] for k in REF if k in f), None)
        st = (v and payload.get("shipment", {}).get("entry_reference") and norm(payload["shipment"]["entry_reference"]) == norm(c["ref"])) or fact_holds(REF, lambda x: norm(x) == norm(c["ref"]) or norm(x).endswith(norm(c["ref"])))
        add("document_ref", 1, bool(v), v and (norm(v) == norm(c["ref"]) or norm(v).endswith(norm(c["ref"]))), None, st)
    want = c.get("period") or ([c["date"]] if c.get("date") else None)
    if want:
        if c.get("period"):
            v = [f.get("period_start"), f.get("period_end")]
            if t == "RENEWABLE_CERTIFICATE": v = [f"{f['vintage_year']}-01-01", f"{f['vintage_year']}-12-31"] if "vintage_year" in f else [None, None]
        else: v = [next((f[k] for k in DATE.get(t, []) + ["invoice_date", "import_date"] if k in f), None)]
        got = all(v); read = got and all(w in dates(x) for w, x in zip(want, v))
        ps = [(x["periodStart"][:10], x["periodEnd"][:10]) for x in recs]
        good = ps and all(p[0] == want[0] and p[1] == want[-1] for p in ps)
        add("date", 1, bool(got), read, good if recs else False, good)
    if c.get("origin"):
        v = next((f[k] for k in ("origin_country", "country_of_origin", "generation_country") if k in f), None) or next((l["origin"] for l in line_candidates(r) if l.get("origin")), None)
        st = cplines and all(country(l.get("origin_country") or "") == c["origin"] for l in cplines)
        add("origin", 1, bool(v), country(v or "") == c["origin"], None, st)
    # lines
    cand = line_candidates(r); used = set()
    for e in c.get("lines", []):
        best, bs = None, 0
        for i, l in enumerate(cand):
            if i in used: continue
            s = 4 * (e["qty"] in numbers(l["qty"]) if l["qty"] is not None else 0) + 2 * bool(e.get("cn") and l["cn"] and norm(l["cn"]).startswith(e["cn"][:6])) + bool(e.get("product") and l["product"] and norm(e["product"]) in norm(l["product"]))
            if s > bs: best, bs = i, s
        l = cand[best] if best is not None else {}
        if best is not None: used.add(best)
        if e.get("product") and t not in ("ELECTRICITY_BILL", "GAS_BILL", "FREIGHT_INVOICE"):
            add("product", 1, bool(l.get("product")), l.get("product") and (norm(e["product"]) in norm(l["product"]) or norm(l["product"]) in norm(e["product"])))
        if e.get("cn"):
            ok = l.get("cn") and norm(l["cn"])[:8] == e["cn"]
            add("cn_code", 1, bool(l.get("cn")), ok, l.get("cn") and norm(l["cn"]) == e["cn"], any(norm(x.get("cn_code")) == e["cn"] for x in cplines))
        sidim, k = SI[e["unit"]]; target = e["qty"] * k
        read = l.get("qty") is not None and any(close(n, e["qty"]) or (l.get("unit") and unit(l["unit"]) and close(n * SI[unit(l["unit"])][1], target)) for n in numbers(l["qty"]))
        parsed = l.get("qty") is not None and arbor_num(l["qty"]) is not None and unit(l.get("unit")) and close(arbor_num(l["qty"]) * SI[unit(l["unit"])][1], target)
        stored = any(close(x["value"], target) and x["unit"] == sidim for x in recs) or any(close(x.get("net_mass_kg"), target) for x in cplines)
        add("quantity", 1, l.get("qty") is not None, read, parsed, stored)
        add("unit", 1, bool(l.get("unit")), unit(l.get("unit")) in (e["unit"], "kg" if sidim == "kg" and l.get("cbam") else e["unit"]), None, stored)
        if e.get("direct_kg"):
            add("emissions", 1, bool(l.get("direct")), l.get("direct") and any(close(n, e["direct_kg"]) for n in numbers(l["direct"])), None, any(x.get("emissions") and close(x["emissions"]["direct_emissions_kgco2e"], e["direct_kg"]) for x in cplines) or any(x["fieldName"] == "embedded_emissions_tco2e" and close(x["value"], e["direct_kg"]) for x in recs))
    # values Arbor gave for goods lines that do not exist on the page
    for i, l in enumerate(cand):
        if i in used: continue
        if l["qty"] is not None and (l.get("cbam") or l.get("li")): S["quantity"]["got"] += 1
        if l["cn"]: S["cn_code"]["got"] += 1
    for k in K:
        for m in tot[k]: tot[k][m] += S[k][m]

pct = lambda a, b: f"{100*a/b:.0f}%" if b else "n/a"
L = [f"Not read (no model credit), left out: {', '.join(unread) or 'none'}", "", "| Field | Expected | Returned | Read: precision | Read: recall | Parsed recall | Stored recall |", "|---|---|---|---|---|---|---|"]
A = dict(exp=0, got=0, read=0, parsed=0, stored=0)
for k in K:
    s = tot[k]; [A.__setitem__(m, A[m] + s[m]) for m in A]
    L.append(f"| {k} | {s['exp']} | {s['got']} | {pct(s['read'], s['got'])} | {pct(s['read'], s['exp'])} | {pct(s['parsed'], s['exp'])} | {pct(s['stored'], s['exp'])} |")
L.append(f"| **all** | {A['exp']} | {A['got']} | {pct(A['read'], A['got'])} | {pct(A['read'], A['exp'])} | {pct(A['parsed'], A['exp'])} | {pct(A['stored'], A['exp'])} |")
L += ["", "Per good document (status; stored quantities/expected; period right):", ""]
auto_ok = one_ok = n_good = 0
for c in spec["cases"]:
    if c["kind"] != "good" or c["id"] not in run: continue
    n_good += 1; r = run[c["id"]]; S = per[c["id"]]; q = S["quantity"]; d = S["date"]
    complete = q["stored"] == q["exp"] and (d["exp"] == d["stored"])
    auto = bool(r.get("autoAccepted")) and r["status"] == "ACCEPTED" and r["records"]
    auto_ok += bool(auto and complete); one_ok += bool(complete)
    cf = r.get("confirm") or {}
    L.append(f"- {c['id']} {c['file']}: {r['status']}{' AUTO' if auto else ''}; qty {q['stored']}/{q['exp']}; date {'-' if not d['exp'] else 'ok' if d['stored']==d['exp'] else 'WRONG/none'}; save-as-shown: {cf.get('outcome','-')}{' ('+cf['reason'][:110]+')' if cf.get('reason') else ''}{' | case: '+'; '.join((cf.get('casePayload') or {}).get('problems') or []) if cf.get('casePayload') and (cf['casePayload'].get('problems')) else ''}{' THREW '+r['threw'][:100] if r.get('threw') else ''}")
L += ["", f"End to end with no person, all quantities and dates right: {auto_ok}/{n_good}", f"Right after one unedited Save: {one_ok}/{n_good}"]
# Per format (refocus 5.2): each good case's format, as cases.json names it.
FMT = {}
for c in spec["cases"]:
    if c["kind"] != "good" or c["id"] not in run: continue
    S = per[c["id"]]; q = S["quantity"]; d = S["date"]
    f = FMT.setdefault(c.get("format", "unknown"), dict(cases=0, right=0, exp=0, got=0, read=0, stored=0))
    f["cases"] += 1; f["right"] += bool(q["stored"] == q["exp"] and d["exp"] == d["stored"])
    for k in K:
        for m in ("exp", "got", "read", "stored"): f[m] += S[k][m]
L += ["", "Per format (refocus 5.2):", "", "| Format | Cases | Right after one Save | Returned | Returned right | Stored of expected |", "|---|---|---|---|---|---|"]
for name in sorted(FMT):
    f = FMT[name]
    L.append(f"| {name} | {f['cases']} | {f['right']} | {f['got']} | {pct(f['read'], f['got'])} | {f['stored']} of {f['exp']} |")
L += ["", "Bad inputs:", ""]
for c in spec["cases"]:
    if c["kind"] != "bad" or c["id"] not in run: continue
    r = run[c["id"]]; cf = r.get("confirm") or {}
    L.append(f"- {c['id']} {c['why']}: status {r['status']}{' (AUTO-ACCEPTED, records: '+str([(x['fieldName'],x['originalValue'],x['periodStart'][:10],x['periodEnd'][:10]) for x in r['records']])+')' if r['records'] else ''}; flagged fields {sum(1 for x in r['fields'] if x['flagged'])}/{len(r['fields'])}; record flags {r.get('flagsOnRecords')}; type read as {r.get('confirmedType')!r}; unedited Save: {cf.get('outcome')} tier {cf.get('tier')} {str(cf.get('reason') or '')[:120]}{' | jobError '+r['jobError'][:90] if r.get('jobError') else ''}{' THREW '+r['threw'][:140] if r.get('threw') else ''}")
u = _u
P = {"claude-sonnet-4-6": (3, 15), "claude-haiku-4-5-20251001": (1, 5)}
cost = lambda x: sum([(x["usage"]["input_tokens"] + 1.25 * x["usage"].get("cache_creation_input_tokens", 0) + .1 * x["usage"].get("cache_read_input_tokens", 0)) * P[x["model"]][0] + x["usage"]["output_tokens"] * P[x["model"]][1]]) / 1e6 if x.get("usage") else 0
docs = [r for r in run.values() if r["status"] != "REJECTED_AT_UPLOAD"]; ms = sorted(r["ms"] for r in docs)
L += ["", f"Model calls {len(u)} (failed {sum(x['status']!=200 for x in u)}; stopped at max_tokens {sum(x.get('stop_reason')=='max_tokens' for x in u)}; cache reads {sum((x.get('usage') or {}).get('cache_read_input_tokens',0) for x in u)} tokens)", f"Cost ${sum(map(cost,u)):.3f} over {len(docs)} documents read = ${sum(map(cost,u))/max(1,len(docs)):.4f} each", f"Time per document: median {ms[len(ms)//2]/1000:.1f}s, p90 {ms[int(len(ms)*.9)]/1000:.1f}s, max {ms[-1]/1000:.1f}s"]
for r in docs:
    nxt = r["started"] + r["ms"]; cu = [x for x in u if r["started"] <= x["t"] <= nxt]
    r["cost"] = sum(map(cost, cu))
cs = sorted(docs, key=lambda r: -r["cost"]); L.append("Dearest: " + ", ".join(f"{r['id']} ${r['cost']:.3f}" for r in cs[:4]))
for name, sel in (("generic route", lambda r: r.get("type") not in ("CUSTOMS_DECLARATION","SUPPLIER_INVOICE","CBAM_DECLARATION")), ("CBAM route", lambda r: r.get("type") in ("CUSTOMS_DECLARATION","SUPPLIER_INVOICE","CBAM_DECLARATION"))):
    g = [r for r in docs if sel(r) and r["cost"] > 0 and r["id"] not in ("16", "29")]; g and L.append(f"{name}: {len(g)} documents, ${sum(r['cost'] for r in g)/len(g):.4f} each, mean {sum(r['ms'] for r in g)/len(g)/1000:.1f}s")
# Flags worth reading (refocus 4F.5): of the fields a person is asked to check
# on the good cases, how many were real problems, judged against the expected
# answers; and whether any value wrong by ten times or more went unflagged.
# A flag whose field the expected answers do not cover is not judged.
DATE_FIELDS = {n for v in DATE.values() for n in v} | {"period_start", "period_end", "invoice_date"}
def field_right(c, name, value):
    """True when the value matches the expected answer, False when it does not, None when not judged."""
    if name in SUP and c.get("supplier"):
        return any(norm(e) and (norm(e) in norm(value) or norm(value) in norm(e)) for e in c["supplier"])
    if name in REF and c.get("ref"):
        return norm(c["ref"]) in norm(value)
    if name in DATE_FIELDS and (c.get("date") or c.get("period")):
        want = {c.get("date")} | set(c.get("period") or [])
        return bool(dates(value) & want)
    if name in QTY and c.get("lines"):
        return any(close(n, l["qty"]) for n in numbers(value) for l in c["lines"] if l.get("qty") is not None)
    return None
def tenfold(c, value):
    qs = [l["qty"] for l in c.get("lines") or [] if l.get("qty")]
    ns = [n for n in numbers(value) if n]
    if not qs or not ns: return False
    return min(abs(math.log10(abs(n) / abs(q))) for n in ns for q in qs) >= 1
flag_real = flag_noise = flag_unjudged = 0; noise = []; unflagged10 = []
for c in spec["cases"]:
    if c["kind"] != "good" or c["id"] not in run: continue
    r = run[c["id"]]
    for x in r["fields"]:
        v = x["value"]
        if x["flagged"]:
            if v in (None, ""):
                # Asked to type in what was not read: real when the answer exists.
                verdict = False if field_right(c, x["name"], "") is None else True
                if field_right(c, x["name"], "") is None: flag_unjudged += 1; continue
            else:
                ok = field_right(c, x["name"], v)
                if ok is None: flag_unjudged += 1; continue
                verdict = not ok
            if verdict: flag_real += 1
            else: flag_noise += 1; noise.append(f"{c['id']}.{x['name']}={str(v)[:40]}")
        elif v not in (None, "") and x["name"] in QTY and field_right(c, x["name"], v) is False and tenfold(c, v):
            unflagged10.append(f"{c['id']}.{x['name']}={v}")
    # A check inside the document (4F.1) is about the document as printed: real.
    flag_real += len(r.get("checks") or [])
judged = flag_real + flag_noise
L += ["", "Flags worth reading (refocus 4F.5):", f"- of {judged} judged flags, {flag_real} were real problems ({100*flag_real/max(1,judged):.0f}%); {flag_unjudged} not judged",
      f"- values wrong by ten times or more with no flag: {len(unflagged10)} {unflagged10}", f"- flags on values that were right: {noise}"]
txt = "\n".join(L); Path(os.environ.get("SCORES_OUT") or R / "scores.md").write_text(txt + "\n"); print(txt)
if os.environ.get("SUMMARY_OUT"):
    # Saved with no person: any case whose pipeline run itself wrote records.
    Path(os.environ["SUMMARY_OUT"]).write_text(json.dumps(dict(
        goodCases=n_good, oneSaveRight=one_ok, returned=A["got"], readRight=A["read"],
        savedWithoutPerson=sum(1 for r in run.values() if r.get("records")),
        expected=A["exp"], stored=A["stored"], unread=unread,
        flagsJudged=judged, flagsReal=flag_real, wrongTenfoldUnflagged=len(unflagged10),
        perFormat=FMT), indent=2) + "\n")
