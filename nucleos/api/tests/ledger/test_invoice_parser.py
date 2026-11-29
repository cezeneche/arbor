"""The invoice reader used while AI is switched off.

The invoices here are made up, in the languages suppliers write, and differ from
the ones Arbor's audit measures.
"""
from __future__ import annotations

import pytest

from ledger_app.services.cbam_invoice_parser import parse_trade_document
from ledger_app.services.text_ingest import run_text_ingest

FRENCH = """Aciéries du Nord SA
FACTURE N° FA-2026/0381
Date de facture : 17/04/2026 | Client : Tarrant Forgings Ltd
Code douanier | Désignation | Poids net (kg) | Montant EUR
7207 11 14 | Billettes acier 120 mm | 18 240 | 14 592,00
7214 20 00 | Ronds à béton | 6 410,5 | 5 449,00
Total | | 24 650,5 | 20 041,00
Pays d'origine : France
Incoterm : DAP Poole"""

TURKISH = """EGE DEMİR ÇELİK SANAYİ A.Ş.
Ticari Fatura / Commercial Invoice
Invoice No: EGE26-1180 | Invoice Date: 02.05.2026
Buyer: Tarrant Forgings Ltd EORI: GB998877665000
GTIP | Description | Quantity | Unit | Unit Price USD | Amount
72139110 | Wire rod 5.5mm | 42.18 | MT | 598.00 | 25,223.64
72139141 | Wire rod 8mm | 21.06 | MT | 601.00 | 12,657.06
Country of Origin: TÜRKİYE
Delivery: CFR Southampton"""

LETTER = """Hindalloy Castings Pvt
Tax Invoice
Invoice # HC/4471 dated 9 March 2026
Bill to: Tarrant Forgings Ltd, Poole
We have supplied aluminium bars, HS code 7604 29 10, net weight 3,980 kg and
aluminium tubes, HS code 7608 20 89, net weight 1,245.5 kg.
Origin: India. Terms CIF Felixstowe."""

GERMAN = """Hartmann Stahl GmbH
Rechnung Nr. 90217 vom 11. März 2026
Käufer: Tarrant Forgings Ltd
Pos. | Artikel | Zolltarifnummer | Menge | Einheit | Gesamt
1 | Vierkantstahl 80 mm | 72149179 | 5,250 | t | 4.987,50
2 | Verpackung | | 12 | Stk | 60,00
Ursprungsland: Deutschland"""


def _lines(parsed):
    return [(line["cn_code"], line["net_mass_kg"]) for line in parsed["lines"]]


@pytest.mark.parametrize(
    ("text", "number", "date", "origin", "incoterm", "lines"),
    [
        (FRENCH, "FA-2026/0381", "2026-04-17", "FR", "DAP", [("72071114", 18240.0), ("72142000", 6410.5)]),
        (TURKISH, "EGE26-1180", "2026-05-02", "TR", "CFR", [("72139110", 42180.0), ("72139141", 21060.0)]),
        (LETTER, "HC/4471", "2026-03-09", "IN", "CIF", [("76042910", 3980.0), ("76082089", 1245.5)]),
        (GERMAN, "90217", "2026-03-11", "DE", None, [("72149179", 5250.0)]),
    ],
)
def test_reads_invoices_in_the_languages_suppliers_write(text, number, date, origin, incoterm, lines):
    parsed = parse_trade_document(text)
    invoice = parsed["invoice"]
    assert (invoice["invoice_number"], invoice["invoice_date"]) == (number, date)
    assert (invoice["origin_country"], invoice["incoterm"]) == (origin, incoterm)
    assert parsed["importer"]["name"] == "Tarrant Forgings Ltd"
    assert _lines(parsed) == lines


def test_every_value_carries_the_text_it_was_read_from():
    parsed = parse_trade_document(TURKISH)
    by_field = {atom["field"]: atom for atom in parsed["evidence"]}
    assert "42.18" in by_field["lines[0].net_mass_kg"]["snippet"]
    assert "72139141" in by_field["lines[1].cn_code"]["snippet"]
    assert by_field["invoice.invoice_number"]["snippet"]


def test_a_total_is_not_a_goods_line():
    assert len(parse_trade_document(FRENCH)["lines"]) == 2


def test_a_row_that_was_not_read_is_named():
    assert any(f.startswith("invoice_row_not_read:2 | Verpackung") for f in parse_trade_document(GERMAN)["flags"])
    broken = TURKISH.replace("72139141 | Wire rod 8mm | 21.06 | MT | 601.00 | 12,657.06", "72139141 | Wire rod 8mm | 21.06 MT")
    assert any("72139141" in f for f in parse_trade_document(broken)["flags"])


def test_a_count_is_not_a_mass():
    parsed = parse_trade_document(
        "INVOICE\nInvoice number: NF-118\nItem | Description | Qty | Price\n1 | Steel brackets | 400 | 1,200.00\n"
    )
    assert parsed["lines"][0]["net_mass_kg"] is None
    assert parsed["lines"][0]["quantity"] == 400
    bundles = TURKISH.replace("| MT |", "| bundles |")
    assert [line["net_mass_kg"] for line in parse_trade_document(bundles)["lines"]] == [None, None]


def test_codes_listed_apart_are_matched_by_order_and_asked_about():
    text = (
        "INVOICE\nNo: B/77\nDescription | Qty | Unit\nBar | 2.4 | t\nFlat | 1,850 | kg\nCN codes: 7215 50 11 / 7214 91 10"
    )
    parsed = parse_trade_document(text)
    assert _lines(parsed) == [("72155011", 2400.0), ("72149110", 1850.0)]
    assert "code_matched_by_order:lines[0].cn_code" in parsed["flags"]
    assert all(a["confidence"] < 0.85 for a in parsed["evidence"] if a["field"].endswith("cn_code"))
    # One code for two lines settles nothing.
    short = parse_trade_document(text.replace(" / 7214 91 10", ""))
    assert [line["cn_code"] for line in short["lines"]] == [None, None]


def test_a_part_number_is_not_the_description():
    parsed = parse_trade_document(
        "INVOICE\nItem | Description | CN code | Net weight\nBS-60 | Bright bar | 72155011 | 2,400 kg\n"
    )
    assert parsed["lines"][0]["description"] == "Bright bar"


def test_emissions_per_tonne_are_never_multiplied_out():
    per_tonne = LETTER.split("and\n")[0] + "\nDirect embedded emissions: 1.92 t CO2e/t"
    assert parse_trade_document(per_tonne)["lines"][0]["direct_embedded_kgco2e"] is None
    total = LETTER.split("and\n")[0] + "\nDirect embedded emissions 7,560 kgCO2e Method actual"
    line = parse_trade_document(total)["lines"][0]
    assert (line["direct_embedded_kgco2e"], line["method"]) == (7560.0, "actual")
    # A total for a document with two lines belongs to neither.
    assert parse_trade_document(LETTER + "\nDirect embedded emissions 7,560 kgCO2e")["lines"][0]["direct_embedded_kgco2e"] is None


def test_the_invoice_date_is_not_the_due_date():
    parsed = parse_trade_document("INVOICE\nInvoice number: NF-118\nDue date: 05/07/2026\nInvoice date: 01/06/2026")
    assert parsed["invoice"]["invoice_date"] == "2026-06-01"
    assert parse_trade_document("INVOICE\nInvoice number: NF-118\nDue date: 05/07/2026")["invoice"]["invoice_date"] is None


def test_goods_from_two_countries_have_no_one_origin():
    text = "INVOICE\nInvoice number: X-100\nOrigin: France\nOrigin: Germany"
    assert parse_trade_document(text)["invoice"]["origin_country"] is None


def test_text_with_nothing_in_it_is_nothing():
    assert parse_trade_document("Dear sirs\nThank you for your business.") is None


def test_runs_only_while_ai_is_off(monkeypatch):
    monkeypatch.delenv("AI_CALLS", raising=False)
    assert run_text_ingest(TURKISH)["parsers_applied"] == ["invoice_parser"]
    monkeypatch.setenv("AI_CALLS", "on")
    monkeypatch.setenv("ANTHROPIC_API_KEY", "")
    assert run_text_ingest(TURKISH)["parsers_applied"] == []


def test_leaves_customs_declarations_to_their_own_parser(monkeypatch):
    monkeypatch.delenv("AI_CALLS", raising=False)
    text = "IMPORT DECLARATION\nMovement Reference Number: 26GB7KQ2M4X81L9AR3\nCommodity code: 7306307780\nNet mass (kg): 12200.000"
    assert run_text_ingest(text)["parsers_applied"] == ["customs_parser"]


def test_the_whole_chain_keeps_every_line(monkeypatch):
    monkeypatch.delenv("AI_CALLS", raising=False)
    candidate = run_text_ingest(FRENCH)["candidate"]
    assert _lines(candidate) == [("72071114", 18240.0), ("72142000", 6410.5)]
    assert candidate["structured"]["invoice_number"] == "FA-2026/0381"
