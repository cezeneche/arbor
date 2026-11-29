"""Reads commercial invoices and supplier emissions declarations by their labels
and tables, with no model.

Runs only while AI is switched off: with it on, the model fills these gaps and
its readings are left as they are. The generic regex layer reads one goods line
from prose; an invoice prints a table, often in the supplier's own language.

Everything returned carries the text it was read from. A row of goods that could
not be read is named in the flags, because an invoice short a line looks exactly
like a complete one.
"""
from __future__ import annotations

import datetime
import re
from typing import Any, NamedTuple

from ledger_app.services.cbam_extraction._evidence import _append_evidence_atom
from ledger_app.services.cbam_extraction._validators import (
    _INCOTERM_WHITELIST,
    _normalize_method,
    AMBIGUOUS_CONFIDENCE,
    ambiguity_flag,
    decimal_separator_in,
    mass_in_kg,
    parse_quantity,
    stated_unit,
)

__all__ = ["parse_trade_document"]

LABELLED = 0.92
# Below the 0.85 a field needs to be shown without a question.
UNSURE = 0.6


class Found(NamedTuple):
    value: Any
    start: int
    end: int
    confidence: float = LABELLED


# Dates

_MONTHS: dict[str, int] = {}
for _number, _names in enumerate(
    [
        "jan january januar janvier ocak enero gennaio januari",
        "feb february februar fevrier février şubat subat febrero febbraio februari",
        "mar march märz marz mars mart marzo maart",
        "apr april avril nisan abril aprile",
        "may mai mayıs mayis mayo maggio mei",
        "jun june juni juin haziran junio giugno",
        "jul july juli juillet temmuz julio luglio",
        "aug august août aout ağustos agustos agosto augustus",
        "sep sept september septembre eylül eylul septiembre settembre",
        "oct october oktober octobre ekim octubre ottobre",
        "nov november novembre kasım kasim noviembre",
        "dec december dezember décembre decembre aralık aralik diciembre dicembre",
    ],
    start=1,
):
    for _name in _names.split():
        _MONTHS[_name] = _number

_DATE = re.compile(
    r"(?P<iso>\d{4}-\d{2}-\d{2})"
    r"|(?P<d>\d{1,2})[./-](?P<m>\d{1,2})[./-](?P<y>\d{4}|\d{2})(?!\d)"
    r"|(?P<d2>\d{1,2})(?:st|nd|rd|th|\.)?\s+(?P<mon>[^\W\d_]{3,10})\.?,?\s+(?P<y2>\d{4})"
)


def _date_of(m: re.Match[str]) -> str | None:
    try:
        if m.group("iso"):
            return datetime.date.fromisoformat(m.group("iso")).isoformat()
        if m.group("d"):
            year = int(m.group("y")) + (2000 if len(m.group("y")) == 2 else 0)
            # Day first, as the UK and Europe write it.
            return datetime.date(year, int(m.group("m")), int(m.group("d"))).isoformat()
        month = _MONTHS.get(m.group("mon").lower())
        return datetime.date(int(m.group("y2")), month, int(m.group("d2"))).isoformat() if month else None
    except ValueError:
        return None


# Labels, in the languages suppliers to UK and EU importers write

_NUMBER_LABEL = re.compile(
    r"(?:commercial\s+invoice|invoice|rechnung|facture|fatura|factura|fattura|factuur)"
    r"(?:s-|\s*-)?\s*(?:number|nummer|no\.?|nr\.?|num\.?|n[°ºo]\.?|numarası|numara|ref(?:erence)?)?"
    r"\s*[:#.]?[ \t|]*"
    r"(?P<value>(?=[\w./-]*\d)[A-Z0-9][A-Z0-9./-]{2,29})(?![\w])",
    re.I,
)
_BARE_NUMBER = re.compile(r"(?:^|[|\s])(?:no|nr|number|ref)\.?\s*[:#]\s*(?P<value>(?=[\w./-]*\d)[A-Z0-9][A-Z0-9./-]{2,29})(?!\w)", re.I | re.M)
_TITLE = re.compile(r"\b(?:invoice|rechnung|facture|fatura|factura|fattura|factuur)\b", re.I)
_DATE_LABEL = re.compile(
    r"(?P<label>(?:invoice|rechnungs|fatura|factuur)?\s*-?\s*(?:date|datum|tarihi|dated)|vom|date\s+de\s+(?:la\s+)?facture|fecha(?:\s+de\s+factura)?|data(?:\s+fattura)?)"
    r"\s*[:.]?[ \t|]*$",
    re.I,
)
_NOT_THE_INVOICE_DATE = re.compile(r"(?:due|delivery|ship(?:ment|ping)?|order|liefer|fällig|period|despatch|dispatch|import|arrival)\w*\s*$", re.I)
_ORIGIN = re.compile(
    r"(?:country\s+of\s+(?:origin|production)|origin(?:\s+country)?|ursprungsland(?:\s+der\s+ware)?|ursprung"
    r"|pays\s+d['’]origine|menşei?|mensei?|país\s+de\s+origen|paese\s+di\s+origine|land\s+van\s+oorsprong|made\s+in)"
    r"\s*[:.]?[ \t|]*(?P<value>[^\W\d_][^\n|;,(0-9.]{1,40})",
    re.I,
)
_INCOTERM = re.compile(rf"\b(?P<value>{'|'.join(sorted(_INCOTERM_WHITELIST))})\b(?=\s+[A-ZÀ-Ž]|\s*$|\s*[|,(])", re.M)
_BUYER = re.compile(
    r"(?:sold\s+to|bill(?:ed)?\s+to|invoice\s+to|buyer|importer|declarant|rechnungsempfänger|käufer|kunde|client|acheteur|alıcı|comprador|cliente|^to)"
    r"\s*:[ \t]*(?P<value>[^\n|]*)",
    re.I | re.M,
)
_NEXT_LABEL = re.compile(r"\s+(?:EORI|VAT|Reference|Ref|Installation|Method|Period|Date|Tel|Email|[A-ZÄÖÜ][\w./-]+)\s*:|\s+EORI\b", re.I)

_COMPANY_THEN_PLACE = re.compile(r"(.*?\b(?:ltd|limited|plc|llp|inc|gmbh|b\.?v|s\.?a)\.?),\s", re.I)

# Only names that need no guessing. A country nobody listed is left to the person.
_COUNTRIES = {
    "turkey": "TR", "türkiye": "TR", "turkiye": "TR", "germany": "DE", "deutschland": "DE", "france": "FR",
    "united kingdom": "GB", "great britain": "GB", "uk": "GB", "england": "GB", "italy": "IT", "italia": "IT",
    "spain": "ES", "españa": "ES", "netherlands": "NL", "nederland": "NL", "belgium": "BE", "poland": "PL",
    "polska": "PL", "austria": "AT", "österreich": "AT", "sweden": "SE", "czechia": "CZ", "czech republic": "CZ",
    "china": "CN", "india": "IN", "ukraine": "UA", "russia": "RU", "south korea": "KR", "korea": "KR",
    "japan": "JP", "taiwan": "TW", "vietnam": "VN", "egypt": "EG", "algeria": "DZ", "brazil": "BR",
    "united states": "US", "usa": "US", "south africa": "ZA", "serbia": "RS", "norway": "NO", "switzerland": "CH",
    "romania": "RO", "bulgaria": "BG", "greece": "GR", "portugal": "PT", "ireland": "IE", "finland": "FI",
    "slovakia": "SK", "slovenia": "SI", "hungary": "HU", "luxembourg": "LU", "denmark": "DK",
}


def _country(text: str) -> str | None:
    cleaned = text.strip().rstrip(".")
    if re.fullmatch(r"[A-Z]{2}", cleaned):
        return cleaned
    # Lower-casing a Turkish İ leaves a stray dot that matches no name.
    words = cleaned.replace("İ", "i").lower().split()
    for size in (3, 2, 1):
        if len(words) >= size and (code := _COUNTRIES.get(" ".join(words[:size]))):
            return code
    m = re.match(r"([A-Z]{2})\b", cleaned)
    return m.group(1) if m and m.group(1) in _COUNTRIES.values() else None


# Goods

_CODE = re.compile(r"(?<![\w.,/-])(\d{4}[ .]?\d{2}(?:[ .]?\d{2}){0,2})(?![\w/-]|[.,]\d)")
_HEADINGS: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("code", re.compile(r"\b(?:cn|hs|taric|tariff|commodity|customs)\b.*|^(?:warennummer|zolltarif\w*|code\s+douanier|gt[iİı]p.*|goederencode|codice\s+doganale)", re.I)),
    ("mass", re.compile(r"\b(?:net(?:t)?o?|net)\b.*\b(?:weight|mass|kg|wt)\b|^(?:nettogewicht|netto|poids\s+net|net\s+ağırlık|peso\s+net[ot])|^(?:weight|gewicht|poids|peso|ağırlık)\b", re.I)),
    ("quantity", re.compile(r"^(?:qty|quantity|menge|quantité|miktar|cantidad|quantità|hoeveelheid)\b", re.I)),
    ("unit", re.compile(r"^(?:unit|units|uom|einheit|unité|birim|unidad|eenheid)$", re.I)),
    ("description", re.compile(r"\b(?:description|bezeichnung|beschreibung|désignation|açıklama|descripción|descrizione|omschrijving)\b", re.I)),
    # Names the goods when nothing else does; beside a description it is a part number.
    ("item", re.compile(r"^(?:goods|product|item|artikel|mal|ürün|marchandise)$", re.I)),
)
_END_OF_TABLE = re.compile(r"^\W*(?:sub\s*-?\s*total|total|gesamt\w*|summe|toplam|totale|totaal|vat|mwst|net\s+total|amount\s+due)\b", re.I)
_NUMBER_AND_UNIT = re.compile(r"^\s*(?P<number>\d[\d.,\s  ]*\d|\d)\s*(?P<unit>[A-Za-z]{1,12})?\s*$")
_CODE_LIST = re.compile(r"\b(?:cn|hs|commodity|tariff)\s+codes?\s*:\s*(?P<list>[^\n]+)", re.I)
_LABELLED_CODE = re.compile(
    r"\b(?:hs\s*/\s*cn|cn\s*/\s*hs|cn|hs|commodity|tariff|taric|warennummer)(?:\s+codes?|\s+no\.?)?\s*[:#]?\s*"
    r"(?P<value>\d{4}[ .]?\d{2}(?:[ .]?\d{2}){1,2})(?![\w/-])",
    re.I,
)
_LABELLED_MASS = re.compile(
    r"(?:net(?:t)?\s+(?:weight|mass)|nettogewicht|poids\s+net|quantity(?:\s+supplied[\w ]{0,20})?)"
    r"\s*(?:\((?P<label_unit>[A-Za-z]{1,12})\))?\s*[:|]?\s*"
    r"(?P<number>\d[\d.,  ]*\d|\d)[ \t]*(?P<unit>[A-Za-z]{1,12})?",
    re.I,
)
_TOTAL_BEFORE = re.compile(r"total\s*$", re.I)


class Cell(NamedTuple):
    text: str
    start: int


def _cells(line: str, offset: int) -> list[Cell]:
    cells, at = [], 0
    for part in line.split("|"):
        stripped = part.strip()
        cells.append(Cell(stripped, offset + at + (len(part) - len(part.lstrip()))))
        at += len(part) + 1
    return cells


def _lines_of(text: str) -> list[tuple[str, int]]:
    out, at = [], 0
    for line in text.split("\n"):
        out.append((line, at))
        at += len(line) + 1
    return out


def _code_in(cell: Cell) -> Found | None:
    m = _CODE.search(cell.text)
    if not m:
        return None
    digits = re.sub(r"\D", "", m.group(1))
    # A chapter is 01 to 97; anything else is some other number.
    if len(digits) < 6 or not 1 <= int(digits[:2]) <= 97:
        return None
    return Found(digits[:8], cell.start + m.start(1), cell.start + m.end(1))


def _mass_in(cell: Cell | None, unit: str | None, decimal: str | None) -> tuple[Found | None, bool]:
    """A mass, and whether the cell held a number at all."""
    m = _NUMBER_AND_UNIT.match(cell.text) if cell else None
    if not m:
        return None, False
    kilograms, ambiguous = mass_in_kg(m.group("number"), m.group("unit") or unit, decimal)
    if kilograms is None:
        return None, True
    return (
        Found(
            kilograms,
            cell.start + m.start("number"),
            cell.start + m.end(),
            AMBIGUOUS_CONFIDENCE if ambiguous else LABELLED,
        ),
        True,
    )


def _headings(cells: list[Cell]) -> dict[str, int]:
    found: dict[str, int] = {}
    for index, cell in enumerate(cells):
        for kind, pattern in _HEADINGS:
            if kind not in found and pattern.search(cell.text):
                found[kind] = index
                break
    if "item" in found:
        item = found.pop("item")
        found.setdefault("description", item)
    return found


def _read_table(text: str, decimal: str | None, flags: list[str]) -> list[dict[str, Any]]:
    lines = _lines_of(text)
    for at, (heading, offset) in enumerate(lines):
        cells = _cells(heading, offset)
        columns = _headings(cells)
        if len(cells) < 3 or not ({"code", "description"} & columns.keys()) or not ({"mass", "quantity"} & columns.keys()):
            continue
        # "Net weight (kg)" states the unit for the whole column.
        unit_of = {
            kind: (m.group(1) if (m := re.search(r"\(?\b(kgs?|t|to|tonnes?|mt)\b\)?", cells[i].text, re.I)) else None)
            for kind, i in columns.items()
            if kind in ("mass", "quantity")
        }
        items: list[dict[str, Any]] = []
        for line, line_offset in lines[at + 1:]:
            if not line.strip() or _END_OF_TABLE.match(line):
                break
            row = _cells(line, line_offset)
            if len(row) == 1:
                # Prose after the table, or a description that wrapped.
                if items and not re.search(r"\d", line):
                    continue
                break
            if len(row) != len(cells):
                flags.append(f"invoice_row_not_read:{line.strip()[:120]}")
                continue
            cell = {kind: row[i] for kind, i in columns.items()}
            code = _code_in(cell["code"]) if "code" in cell else next((c for x in row if (c := _code_in(x))), None)
            unit = cell["unit"].text if "unit" in cell else None
            mass, seen = _mass_in(cell.get("mass"), unit_of.get("mass"), decimal)
            if not seen:
                # A bare count is not a mass: "12" with no unit stays a quantity.
                stated = unit or unit_of.get("quantity")
                q = cell.get("quantity")
                if q and (stated or re.search(r"[A-Za-z]", q.text)):
                    mass, seen = _mass_in(q, stated, decimal)
            quantity = _NUMBER_AND_UNIT.match(cell["quantity"].text) if "quantity" in cell else None
            # In a table that gives codes, a row with neither a code nor a mass is
            # packing or carriage, or a line that was not read: a person decides.
            if not mass and not code and ("code" in columns or not quantity):
                flags.append(f"invoice_row_not_read:{line.strip()[:120]}")
                continue
            items.append(
                {
                    "code": code,
                    "mass": mass,
                    "description": Found(cell["description"].text, cell["description"].start, cell["description"].start + len(cell["description"].text))
                    if cell.get("description") and cell["description"].text
                    else None,
                    "quantity": parse_quantity(quantity.group("number"), decimal)[0] if quantity else None,
                    "quantity_unit": ((quantity.group("unit") or unit or "").lower() or None) if quantity else None,
                }
            )
        if items:
            return items
    return []


def _codes_listed_apart(text: str, items: list[dict[str, Any]], flags: list[str]) -> None:
    """Codes given in one list under the table, in its order.

    Taken only when there is exactly one per line, and always asked about: the
    order is the document's habit, not something it says.
    """
    if not items or any(i["code"] for i in items):
        return
    m = _CODE_LIST.search(text)
    if not m:
        return
    codes = [c for c in (_code_in(Cell(x.group(0), m.start("list") + x.start())) for x in _CODE.finditer(m.group("list"))) if c]
    if len(codes) != len(items):
        return
    for index, (item, code) in enumerate(zip(items, codes, strict=True)):
        item["code"] = code._replace(confidence=UNSURE)
        flags.append(f"code_matched_by_order:lines[{index}].cn_code")


def _read_prose(text: str, decimal: str | None) -> list[dict[str, Any]]:
    """Goods described in sentences: each labelled code, and the mass after it."""
    matches = list(_LABELLED_CODE.finditer(text))
    items = []
    for index, m in enumerate(matches):
        end = matches[index + 1].start() if index + 1 < len(matches) else len(text)
        mass = None
        for found in _LABELLED_MASS.finditer(text, m.end(), end):
            if _TOTAL_BEFORE.search(text[max(0, found.start() - 12):found.start()]):
                continue
            kilograms, ambiguous = mass_in_kg(
                found.group("number"), stated_unit(found.group("unit"), found.group("label_unit")), decimal
            )
            # A bare "Quantity 12" has no unit and is not a mass.
            if kilograms is not None and (found.group("unit") or found.group("label_unit")):
                mass = Found(kilograms, found.start("number"), found.end(), AMBIGUOUS_CONFIDENCE if ambiguous else LABELLED)
                break
        digits = re.sub(r"\D", "", m.group("value"))[:8]
        items.append(
            {
                "code": Found(digits, m.start("value"), m.end("value")),
                "mass": mass,
                "description": None,
                "quantity": None,
                "quantity_unit": None,
            }
        )
    return items


# Emissions stated as a total for the goods. A figure per tonne is not one, and
# is left alone: multiplying it out is a calculation.
_TOTAL_EMISSIONS = re.compile(
    r"(?<!in)direct\s+(?:embedded\s+)?emissions?\s*[:|]?\s*(?P<number>\d[\d.,  ]*\d|\d)\s*(?P<unit>kg|t)\s*CO2e?(?!\w|\s*/)",
    re.I,
)
_TOTAL_INDIRECT = re.compile(_TOTAL_EMISSIONS.pattern.replace("(?<!in)direct", "indirect"), re.I)
_METHOD = re.compile(r"\bmethod\s*[:|]?\s*(?P<value>[A-Za-z ]{3,30})", re.I)


def _emissions(pattern: re.Pattern[str], text: str, decimal: str | None) -> Found | None:
    values = list(pattern.finditer(text))
    if len(values) != 1:
        return None
    m = values[0]
    amount, ambiguous = parse_quantity(m.group("number"), decimal)
    if amount is None:
        return None
    kilograms = round(amount * (1000.0 if m.group("unit").lower() == "t" else 1.0), 6)
    return Found(kilograms, m.start("number"), m.end(), AMBIGUOUS_CONFIDENCE if ambiguous else LABELLED)


# Invoice fields

def _invoice_number(text: str) -> Found | None:
    for m in _NUMBER_LABEL.finditer(text):
        value = m.group("value").rstrip("./-")
        # "Invoice 14/02/2026" is a date beside a label.
        if _DATE.fullmatch(value):
            continue
        return Found(value, m.start("value"), m.start("value") + len(value))
    if _TITLE.search(text[:400]):
        m = _BARE_NUMBER.search(text[:600])
        if m:
            return Found(m.group("value").rstrip("./-"), m.start("value"), m.end("value"), 0.86)
    return None


def _invoice_date(text: str) -> Found | None:
    for m in _DATE.finditer(text):
        line_start = text.rfind("\n", 0, m.start()) + 1
        before = text[line_start:m.start()]
        label = _DATE_LABEL.search(before)
        if not label or _NOT_THE_INVOICE_DATE.search(before[: label.start()]):
            continue
        value = _date_of(m)
        if value:
            return Found(value, m.start(), m.end())
    return None


def _origin(text: str) -> Found | None:
    found = []
    for m in _ORIGIN.finditer(text):
        code = _country(m.group("value"))
        if code:
            found.append(Found(code, m.start("value"), m.end("value")))
    # Goods from several countries are for the lines, and for a person.
    return found[0] if found and len({f.value for f in found}) == 1 else None


def _buyer(text: str) -> Found | None:
    for m in _BUYER.finditer(text):
        value = m.group("value")
        start = m.start("value")
        if not value.strip():
            # A label at the end of its column, with the name on the next line.
            line_start = text.rfind("\n", 0, m.start()) + 1
            column = text.count("|", line_start, m.start())
            next_start = text.find("\n", m.end()) + 1
            if not next_start:
                continue
            row = _cells(text[next_start:].split("\n", 1)[0], next_start)
            if column >= len(row):
                continue
            value, start = row[column].text, row[column].start
        cut = _NEXT_LABEL.search(value)
        name = (value[: cut.start()] if cut else value).strip().rstrip(",")
        company = _COMPANY_THEN_PLACE.match(name)
        if company:
            name = company.group(1)
        if re.search(r"[^\W\d_]{3}", name):
            return Found(name, start + (len(value) - len(value.lstrip())), start + len(name))
    return None


def parse_trade_document(text: str) -> dict[str, Any] | None:
    """Read an invoice or a supplier declaration; None when it gives nothing."""
    decimal = decimal_separator_in(text)
    flags: list[str] = []
    evidence: list[dict[str, Any]] = []

    def note(field: str, found: Found | None) -> Any:
        if found is None:
            return None
        _append_evidence_atom(
            evidence,
            field=field,
            value=found.value,
            source="invoice_parser",
            text=text,
            start=found.start,
            end=found.end,
            confidence=found.confidence,
        )
        return found.value

    items = _read_table(text, decimal, flags)
    _codes_listed_apart(text, items, flags)
    items = items or _read_prose(text, decimal)

    incoterm = _INCOTERM.search(text)
    invoice = {
        "invoice_number": note("invoice.invoice_number", _invoice_number(text)),
        "invoice_date": note("invoice.invoice_date", _invoice_date(text)),
        "origin_country": note("invoice.origin_country", _origin(text)),
        "incoterm": note("invoice.incoterm", Found(incoterm.group("value"), incoterm.start(), incoterm.end()) if incoterm else None),
    }
    importer = {"name": note("importer.name", _buyer(text)), "eori": ""}

    lines = []
    origin = _origin(text)
    for index, item in enumerate(items):
        prefix = f"lines[{index}]"
        mass = item["mass"]
        if mass and mass.confidence == AMBIGUOUS_CONFIDENCE:
            flags.append(ambiguity_flag(f"{prefix}.net_mass_kg", mass.value))
        lines.append(
            {
                "cn_code": note(f"{prefix}.cn_code", item["code"]),
                "description": note(f"{prefix}.description", item["description"]),
                "net_mass_kg": note(f"{prefix}.net_mass_kg", mass),
                "origin_country": note(f"{prefix}.origin_country", origin),
                "quantity": item["quantity"] if item["quantity"] is not None else mass.value / 1000.0 if mass else None,
                "quantity_unit": item["quantity_unit"] if item["quantity"] is not None else "t",
                "method": None,
                "direct_embedded_kgco2e": None,
                "indirect_embedded_kgco2e": None,
            }
        )

    # A total for the document belongs to a line only when there is one.
    if len(lines) == 1:
        direct = _emissions(_TOTAL_EMISSIONS, text, decimal)
        if direct:
            method = _METHOD.search(text)
            lines[0]["direct_embedded_kgco2e"] = note("lines[0].direct_embedded_kgco2e", direct)
            lines[0]["indirect_embedded_kgco2e"] = note("lines[0].indirect_embedded_kgco2e", _emissions(_TOTAL_INDIRECT, text, decimal))
            stated = _normalize_method(method.group("value")) if method else None
            lines[0]["method"] = stated
            if method and stated:
                note("lines[0].emissions_method", Found(stated, method.start(), method.end()))

    if not lines and not any(invoice.values()) and not importer["name"]:
        return None
    return {
        "importer": importer,
        "invoice": invoice,
        "lines": lines,
        "document_type": "commercial_invoice",
        "evidence": evidence,
        **({"flags": flags} if flags else {}),
    }
