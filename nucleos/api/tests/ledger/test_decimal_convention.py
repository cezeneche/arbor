"""A lone separator before three digits is settled by the document, or reported.

Customs declarations print a mass to three decimals: "12200.000". Read alone,
"507.000" is undecidable, and it was read as 507,000 kg at confidence 0.88 with
the ambiguity discarded by every caller: a thousand times the mass the CBAM
charge is computed from, above the threshold at which anyone would look.
"""
from __future__ import annotations

import pytest

from ledger_app.services.cbam_extraction._validators import (
    decimal_separator_in,
    mass_in_kg,
    parse_quantity,
)
from ledger_app.services.text_ingest import run_text_ingest

pytestmark = pytest.mark.regulatory

DECLARATION = """IMPORT DECLARATION (H1) - UK CDS
Movement Reference Number: 26GB7KQ2M4X81L9AR3
Declaration date: 2026-03-19
Importer: MIDLAND PRECISION ENGINEERING LTD
EORI: GB417283950000
GOODS ITEM 1
Commodity code: 7306307780
Description: Welded tubes
Country of origin: TR
Net mass (kg): {mass}
"""


class TestANumberThatSettlesItself:
    @pytest.mark.parametrize(
        "text,expected",
        [
            ("12200.000", 12200.0),   # five digits before the dot: it cannot group
            ("24500.000", 24500.0),
            ("12200,000", 12200.0),
            ("12 200.000", 12200.0),  # the space groups, so the dot is decimal
            ("1 275.250", 1275.25),
            ("12 200,000", 12200.0),
            ("0.412", 0.412),         # a group never starts with a zero
            ("0,291", 0.291),
        ],
    )
    def test_reads(self, text, expected):
        assert parse_quantity(text) == (pytest.approx(expected), False)


class TestTheDocumentSettlesIt:
    @pytest.mark.parametrize(
        "text,expected",
        [
            ("Gross 12 480.500  Net 900.000", "."),
            ("Total 24,500.00", "."),
            ("intensity 0.412 tCO2e/t", "."),
            ("Nettogewicht 24.500,00 kg", ","),
            ("1,92 t CO2e/t", ","),
            ("Date 14.02.2026, code 7208.51.20", None),
            ("24,500 and 18.640", None),
            ("Net 1,234.50 but also 1.234,50", None),
        ],
    )
    def test_convention(self, text, expected):
        assert decimal_separator_in(text) == expected

    def test_an_english_uk_declaration_uses_the_dot(self):
        assert decimal_separator_in(DECLARATION.format(mass="507.000")) == "."

    def test_the_convention_decides_a_lone_separator(self):
        assert parse_quantity("507.000", decimal=".") == (507.0, False)
        assert parse_quantity("24,500", decimal=".") == (24500.0, False)
        assert parse_quantity("24.500", decimal=",") == (24500.0, False)
        assert parse_quantity("24,500", decimal=",") == (24.5, False)

    def test_it_is_carried_through_a_unit(self):
        assert mass_in_kg("507.000", "kg", decimal=".") == (507.0, False)


def _line(text):
    result = run_text_ingest(text)
    return result, result["candidate"]["lines"]


class TestCustomsDeclarations:
    @pytest.mark.parametrize(
        "mass,expected",
        [("507.000", 507.0), ("12200.000", 12200.0), ("12 200.000", 12200.0),
         ("12,200.000", 12200.0), ("12200", 12200.0), ("1,234.5", 1234.5)],
    )
    def test_mass_to_three_decimals(self, mass, expected):
        _, lines = _line(DECLARATION.format(mass=mass))
        assert [line["net_mass_kg"] for line in lines] == [pytest.approx(expected)]

    def test_forty_items(self):
        head = DECLARATION.split("GOODS ITEM 1")[0]
        items = "".join(
            f"GOODS ITEM {i}\nCommodity code: 73063077{i % 10}0\nDescription: tube\n"
            f"Country of origin: TR    Gross mass (kg): {527 + 7 * i}.000    Net mass (kg): {507 + 7 * i}.000\n"
            for i in range(40)
        )
        _, lines = _line(head + items)
        assert [line["net_mass_kg"] for line in lines] == [507 + 7 * i for i in range(40)]

    def test_what_cannot_be_settled_is_reported_and_not_confident(self):
        text = (
            "EINFUHRANMELDUNG\nMRN: 26DE7KQ2M4X81L9AR3\nCommodity code: 73063077\n"
            "Country of origin: TR\nNet mass: 24.500\n"
        )
        result, lines = _line(text)
        assert lines[0]["net_mass_kg"] == 24500.0
        assert any(str(f).startswith("ambiguous_quantity:lines[0].net_mass_kg") for f in result["candidate"]["flags"])
        atoms = [a for a in result["candidate"]["evidence"] if a["field"] == "lines[0].net_mass_kg"]
        assert atoms and all(a["confidence"] < 0.85 for a in atoms)


class TestInvoices:
    def test_an_invoice_mass_is_settled_the_same_way(self):
        _, lines = _line(
            "Supplier invoice INV-1\nInvoice date: 2026-03-19\nEORI: GB417283950000\n"
            "CN code: 73063077\nNet mass (kg): 12200.000\nCountry of origin: TR"
        )
        assert lines[0]["net_mass_kg"] == 12200.0

    def test_an_undecidable_invoice_mass_is_reported(self):
        result, _ = _line("INVOICE\nCN code: 73063077\nNet mass: 24.500 kg\nCountry of origin: TR")
        assert any(str(f).startswith("ambiguous_quantity:") for f in result["candidate"]["flags"])


class TestTheUnitInTheLabel:
    def test_the_next_field_on_the_line_is_not_the_unit(self):
        _, lines = _line(
            DECLARATION.split("Country of origin")[0]
            + "Country of origin: TR    Net mass (kg): 12 200.000    Statistical value: GBP 10,614\n"
        )
        assert lines[0]["net_mass_kg"] == 12200.0

    def test_a_unit_beside_the_number_still_wins(self):
        _, lines = _line(DECLARATION.split("Net mass")[0] + "Net mass (kg): 24.5 t\n")
        assert lines[0]["net_mass_kg"] == 24500.0

    def test_a_count_is_still_not_a_mass(self):
        _, lines = _line(DECLARATION.split("Net mass")[0] + "Net weight: 14 coils\n")
        assert lines[0]["net_mass_kg"] is None
