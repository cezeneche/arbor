"""Gives Nucleos's real extraction chain a perfect transcription (pdftotext) and
no model key, to see what its deterministic layer does with customs and invoice
text. Run from the repo root with nucleos/.venv/bin/python."""
import os, subprocess, sys
os.environ["ANTHROPIC_API_KEY"] = ""
sys.path[:0] = ["nucleos/api", "nucleos"]
for k, v in dict(DATABASE_URL="sqlite:////tmp/messy_n.db", JWT_SECRET="test-jwt-secret-for-testing-only-32b", JWT_ISSUER="a", JWT_AUDIENCE="b", AUDIT_SIGNING_KEY="boundary-check-audit-signing-key-distinct", FIELD_ENCRYPTION_KEY="A" * 43 + "=").items(): os.environ.setdefault(k, v)
from ledger_app.services.text_ingest import run_text_ingest
I = "eval/arbor_messy/inputs/"
txt = lambda f: subprocess.run(["pdftotext", "-layout", I + f, "-"], capture_output=True, text=True).stdout
def show(name, text):
    try: r = run_text_ingest(text, pages=None)
    except Exception as e: print(name, "RAISED", type(e).__name__, e); return
    c = r["candidate"]; ls = c.get("lines") or []
    print(f"{name}: {len(ls)} lines {[(l.get('cn_code'), l.get('net_mass_kg'), l.get('direct_embedded_kgco2e')) for l in ls][:6]}{' ...' if len(ls) > 6 else ''}")
    return ls
for f in ["01_rechnung_de.pdf", "02_invoice_mixed_units.pdf", "04_customs_declaration.pdf", "05_supplier_emissions.pdf", "24_invoice_borusan_variant.pdf", "28_bad_customs_6digit.pdf"]: show(f, txt(f))
t = txt("34_customs_40_items.pdf"); ls = show("34_customs_40_items.pdf", t); print("  text characters:", len(t), "| the model gap-filler is sent the first 6000")
if ls: want = {507 + 7 * i for i in range(40)}; got = [l.get("net_mass_kg") for l in ls]; print("  correct masses:", len(want & set(got)), "of 40; correct 8-digit codes:", sum(str(l.get("cn_code")) == "73063077" for l in ls))
show("same customs item without the words IMPORT DECLARATION", "Supplier invoice INV-1\nInvoice date: 2026-03-19\nEORI: GB417283950000\nCommodity code: 73063077\nNet mass (kg): 12200.000\nCountry of origin: TR")
show("invoice, two lines, model absent", "Invoice number: A1\nCN code: 72071111\nNet mass: 24,500.00 kg\nsecond item CN 73079311 net weight 900 kg")
print("--- are the 1000x masses flagged?")
r = run_text_ingest(t, pages=None); print("  flags:", [str(f)[:120] for f in (r["candidate"].get("flags") or [])][:4], "| arbiter:", r["arbiter_warnings"][:3], "| repair:", r["repair_warnings"][:3], "| applied:", r.get("parsers_applied"))
for m in ["507.000", "12200.000", "12,200.000", "12200", "12 200.000", "1,234.5"]:
    show(f"customs, Net mass (kg): {m}", f"IMPORT DECLARATION (H1) - UK CDS\nMovement Reference Number: 26GB7KQ2M4X81L9AR3\nDeclaration date: 2026-03-19\nImporter: X LTD\nEORI: GB417283950000\nGOODS ITEM 1\nCommodity code: 7306307780\nDescription: tubes\nCountry of origin: TR\nNet mass (kg): {m}\n")
    r = run_text_ingest(f"IMPORT DECLARATION (H1) - UK CDS\nMovement Reference Number: 26GB7KQ2M4X81L9AR3\nDeclaration date: 2026-03-19\nEORI: GB417283950000\nGOODS ITEM 1\nCommodity code: 7306307780\nNet mass (kg): {m}\n", pages=None); print("    flags", [str(f)[:140] for f in (r["candidate"].get("flags") or [])], r["arbiter_warnings"])
