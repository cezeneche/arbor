"""What the model read is kept when the page supports it, and reported when not.

The gap-filler's values were thrown away because the page was searched for the
value as normalised: "2026-03-12" is not literally in "12 March 2026", and 1850
is not literally in "1,850". And one goods line found by regex suppressed every
line the model read, so an invoice with a code and no labelled mass produced a
line with no mass at all.
"""
from __future__ import annotations

import json

import pytest

from ledger_app.services.cbam_extraction._extractor import ClaudeCBAMExtractor
from ledger_app.services.cbam_extraction._validators import evidence_in_text

pytestmark = pytest.mark.regulatory


class TestEvidence:
    @pytest.mark.parametrize(
        "field,value,text",
        [
            ("invoice_date", "2026-03-12", "Date 12 March 2026"),
            ("invoice_date", "2026-02-14", "Rechnungsdatum: 14.02.2026"),
            ("invoice_date", "2026-04-05", "Date: 05/04/2026"),
            ("invoice_date", "2026-03-18", "Delivered 18 Mar 2026"),
            ("net_mass_kg", 1850.0, "1,850 kg"),
            ("net_mass_kg", 24500.0, "24.500,00 kg"),
            ("net_mass_kg", 2400.0, "2.4 t"),
            ("net_mass_kg", 412600.0, "Quantity supplied in period: 412.6 tonnes"),
            ("net_mass_kg", 8250.5, "8.250,50 kg"),
            ("cn_code", "72085120", "7208 51 20"),
            ("cn_code", "73063077", "Commodity code: 7306 30 77 80"),
            ("origin_country", "TR", "Origin: Turkey"),
            ("origin_country", "TR", "Country of origin Türkiye"),
        ],
    )
    def test_found_as_printed(self, field, value, text):
        found = evidence_in_text(field, value, text)
        assert found is not None
        assert text[found[0] : found[1]].strip()

    @pytest.mark.parametrize(
        "field,value,text",
        [
            ("invoice_date", "2026-03-12", "Date 13 March 2026"),
            ("net_mass_kg", 1850.0, "18,500 kg"),
            ("net_mass_kg", 2400.0, "2.4 coils"),
            ("cn_code", "72085120", "invoice RW-2026-0072085120"),
            ("cn_code", "004417", "Rechnungs-Nr.: RW-2026-004417"),
            ("origin_country", "TR", "Trade terms"),
        ],
    )
    def test_not_found(self, field, value, text):
        assert evidence_in_text(field, value, text) is None


def _extract(tmp_path, monkeypatch, text, reply):
    path = tmp_path / "d.txt"
    path.write_text(text, encoding="utf-8")
    monkeypatch.setenv("AI_CALLS", "on")
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test")
    extractor = ClaudeCBAMExtractor()
    seen = []
    monkeypatch.setattr(extractor, "_call_claude", lambda t: (seen.append(t), json.dumps(reply))[1])
    return extractor.extract(str(path)), seen


TEXT = (
    "BORUSAN BORU\nCommercial invoice BMB-26-0917    Date 12 March 2026\n"
    "EORI GB417283950000\nHS/CN 73063077   Welded steel tube   Net weight 6,750 kg   Origin TR\n"
    "HS/CN 73079311   Elbows   Net weight 900 kg\n"
)
LINES = [
    {"cn_code": "73063077", "description": "Welded steel tube", "net_mass_kg": 6750},
    {"cn_code": "73079311", "description": "Elbows", "net_mass_kg": 900},
]


class TestMerging:
    def test_one_regex_line_does_not_suppress_the_rest(self, tmp_path, monkeypatch):
        out, _ = _extract(tmp_path, monkeypatch, TEXT, {"invoice_date": "2026-03-12", "lines": LINES})
        assert [(line["cn_code"], line["net_mass_kg"]) for line in out["lines"]] == [
            ("73063077", 6750.0),
            ("73079311", 900.0),
        ]

    def test_a_line_with_no_mass_takes_the_one_on_the_page(self, tmp_path, monkeypatch):
        text = "INVOICE\nCN code: 73063077\nWelded tube, 6,750 kg in all\n"
        out, _ = _extract(
            tmp_path, monkeypatch, text,
            {"lines": [{"cn_code": "73063077", "description": "Welded tube", "net_mass_kg": 6750}]},
        )
        assert [line["net_mass_kg"] for line in out["lines"]] == [6750.0]

    def test_a_deterministic_mass_is_never_overridden(self, tmp_path, monkeypatch):
        text = "INVOICE\nCN code: 73063077\nNet mass: 500 kg\nother 700 kg\n"
        out, _ = _extract(
            tmp_path, monkeypatch, text, {"lines": [{"cn_code": "73063077", "net_mass_kg": 700}]}
        )
        assert out["lines"][0]["net_mass_kg"] == 500.0
        assert any(f.get("issue") == "claude_line_same_cn_different_mass" for f in out["flags"] if isinstance(f, dict))

    def test_the_date_is_kept_as_printed(self, tmp_path, monkeypatch):
        out, _ = _extract(tmp_path, monkeypatch, TEXT, {"invoice_date": "2026-03-12", "lines": LINES})
        assert out["invoice"]["invoice_date"] == "2026-03-12"

    def test_a_kept_mass_carries_its_source_text(self, tmp_path, monkeypatch):
        out, _ = _extract(tmp_path, monkeypatch, TEXT, {"lines": LINES})
        atoms = {a["field"]: a for a in out["evidence"]}
        assert "900" in atoms["lines[1].net_mass_kg"]["snippet"]

    def test_the_whole_document_is_sent(self, tmp_path, monkeypatch):
        _, seen = _extract(tmp_path, monkeypatch, "x " * 6000 + "CN code: 73063077", {})
        assert "73063077" in seen[0]

    def test_a_part_that_was_not_sent_is_reported(self, tmp_path, monkeypatch):
        out, _ = _extract(tmp_path, monkeypatch, "word " * 60_000, {})
        assert any("text_not_read" in str(f) for f in out["flags"])

    def test_an_invoice_number_is_not_a_commodity_code(self, tmp_path, monkeypatch):
        out, _ = _extract(tmp_path, monkeypatch, "Rechnungs-Nr.: RW-2026-004417\n", {})
        assert not out["lines"]

    def test_a_count_is_not_a_mass(self, tmp_path, monkeypatch):
        out, _ = _extract(tmp_path, monkeypatch, "Line 1: 73063077 | Tube | 12 bundles\n", {})
        assert out["lines"][0]["net_mass_kg"] is None


class TestFlagsAsStrings:
    def test_a_flag_names_its_field_and_value(self):
        from ledger_app.api.cbam_extraction import _flag_text

        assert _flag_text({"field": "invoice_date", "issue": "claude_value_not_evidenced_in_text",
                           "value": "2026-03-12", "source": "claude"}) == \
            "claude_value_not_evidenced_in_text:invoice_date:2026-03-12"
        assert _flag_text({"issue": "claude_line_mass_not_evidenced", "line_index": 0, "value": 5.0}) == \
            "claude_line_mass_not_evidenced:goods line 1:5.0"
        assert _flag_text("ambiguous_quantity:lines[0].net_mass_kg:x") == "ambiguous_quantity:lines[0].net_mass_kg:x"
