"""Field validators and normalisers for CBAM document extraction.

Deterministic-first: every extracted value is validated against format rules
before being accepted. Invalid values are cleared and flagged, never silently
kept.
"""
from __future__ import annotations

import datetime
import re
import unicodedata
from typing import Any, Callable


# Separators that group thousands but never mark a decimal.
_GROUPING_WHITESPACE = re.compile(r"[\s  ]")


# A number in a document proves which separator is the decimal point when only
# one reading of it is possible. Dates, dotted codes and references are not
# numbers and prove nothing, so they are removed first.
_NOT_A_QUANTITY = re.compile(
    r"\b\d{1,2}[./]\d{1,2}[./]\d{2,4}\b"      # 14.02.2026
    r"|\b\d{4}(?:\.\d{2}){2,}\b"             # 7208.51.20
    r"|\b\d{1,2}[.:]\d{2}\s*(?:am|pm|hrs?|h)\b",
    re.I,
)


def _proofs_of(decimal: str, text: str) -> int:
    d, g = re.escape(decimal), re.escape("," if decimal == "." else ".")
    start, end = r"(?<![\w.,/\-])", r"(?![\w]*\d|[.,]\d)"
    patterns = (
        rf"{start}\d{{1,3}}(?:{g}\d{{3}})+{d}\d+{end}",             # 24,500.00
        rf"{start}\d{{1,3}}(?:[ \u00a0\u202f]\d{{3}})+{d}\d+{end}",  # 12 480.500
        rf"{start}\d{{5,}}{d}\d+{end}",                              # 12200.000
        rf"{start}0{d}\d+{end}",                                     # 0.412
        rf"{start}\d{{1,3}}{d}(?:\d{{1,2}}|\d{{4,}}){end}",           # 1.92
    )
    return sum(len(re.findall(p, text)) for p in patterns)


# HMRC's declarations are in English and print a decimal point. The reference
# number says which country's declaration it is; an English label alone does
# not, because a supplier abroad writes its invoice in English too.
_UK_DECLARATION = re.compile(r"\b\d{2}GB[0-9A-Z]{14}\b")
_ENGLISH_LABEL = re.compile(r"\b(?:net\s+(?:mass|weight)|commodity\s+code|country\s+of\s+origin)\b", re.I)


def decimal_separator_in(text: str | None) -> str | None:
    """Which separator this document writes decimals with, if it shows it.

    Every other number on the page is evidence about the one that cannot be
    settled alone: beside "12 480.500", "507.000" is 507. Evidence both ways
    settles nothing, and None sends the number to a reviewer.
    """
    cleaned = _NOT_A_QUANTITY.sub(" ", text or "")
    dot, comma = _proofs_of(".", cleaned), _proofs_of(",", cleaned)
    if dot and comma:
        return None
    if dot or comma:
        return "." if dot else ","
    if _UK_DECLARATION.search(text or "") and _ENGLISH_LABEL.search(text or ""):
        return "."
    return None


def parse_quantity(text: str | None, decimal: str | None = None) -> tuple[float | None, bool]:
    """Parse a quantity written in either separator convention.

    ``decimal`` is the document's own convention, from ``decimal_separator_in``.

    Returns ``(value, ambiguous)``.

    Trade documents use both conventions, frequently in the same corpus, so
    neither can simply be preferred. The rule is that the rightmost separator
    which could be a decimal point is the decimal point:

        24,500.00  ->  24500.0    dot is rightmost, comma groups thousands
        24.500,00  ->  24500.0    comma is rightmost, dot groups thousands
        24,5       ->  24.5       lone comma, not a thousands group
        1,234,567  ->  1234567.0  a decimal point cannot repeat
        12 200.000 ->  12200.0    the space groups, so the dot does not
        12200.000  ->  12200.0    a group has at most three digits before it
        0.412      ->  0.412      a group does not start with a zero

    One case is genuinely undecidable on its own: a lone separator with one to
    three digits before it and exactly three after. "24,500" is 24500 in the UK
    and 24.5 in Germany. The document's convention settles it when there is
    one. Otherwise it is read as a thousands separator and returned with
    ``ambiguous=True``, which a caller must report and must never drop: read the
    wrong way it is a thousandfold error in the mass a charge is computed from.
    """
    if text is None:
        return None, False

    spaced = bool(re.search(r"[0-9][\s\u00a0\u202f][0-9]{3}(?![0-9])", str(text).strip()))
    cleaned = _GROUPING_WHITESPACE.sub("", str(text)).strip()
    if not cleaned:
        return None, False

    # A leading sign is kept; everything else must be digits or separators.
    if not re.fullmatch(r"[+-]?[0-9][0-9.,]*", cleaned):
        return None, False

    has_comma = "," in cleaned
    has_dot = "." in cleaned
    ambiguous = False

    if has_comma and has_dot:
        # The rightmost separator is the decimal point; the other groups.
        if cleaned.rfind(",") > cleaned.rfind("."):
            cleaned = cleaned.replace(".", "").replace(",", ".")
        else:
            cleaned = cleaned.replace(",", "")
    elif has_comma or has_dot:
        sep = "," if has_comma else "."
        parts = cleaned.split(sep)
        whole = parts[0].lstrip("+-")
        if len(parts) > 2:
            # Repeated separator can only be grouping.
            cleaned = cleaned.replace(sep, "")
        elif len(parts[1]) != 3 or spaced or len(whole) > 3 or whole.startswith("0"):
            cleaned = cleaned.replace(sep, ".")
        elif decimal is not None:
            cleaned = cleaned.replace(sep, "." if sep == decimal else "")
        else:
            # Undecidable. Read as grouping, and say that it was undecidable.
            cleaned = cleaned.replace(sep, "")
            ambiguous = True

    try:
        return float(cleaned), ambiguous
    except ValueError:
        return None, False


# What an undecidable figure is worth. Below Arbor's review threshold (0.85), so
# a person is asked rather than shown a guess as a reading.
AMBIGUOUS_CONFIDENCE = 0.5


def ambiguity_flag(field: str, value: float) -> str:
    """The flag for a figure the page does not settle, naming both readings."""
    return f"ambiguous_quantity:{field}:could be {value:,.0f} or {value / 1000:g}"


def _parse_number(text: str | None, decimal: str | None = None) -> float | None:
    """Backwards-compatible wrapper: the value only.

    Callers that need to know a reading was undecidable use parse_quantity.
    """
    return parse_quantity(text, decimal)[0]


def _normalize_method(value: str | None) -> str | None:
    if not value:
        return None
    lowered = value.strip().lower().replace("_", " ").replace("-", " ")
    if "actual" in lowered:
        return "actual"
    if "estimated" in lowered or "estimate" in lowered:
        return "estimated"
    if "default" in lowered:
        return "default"
    return None


# Field validators

_INCOTERM_WHITELIST: frozenset[str] = frozenset(
    {"EXW", "FCA", "FAS", "FOB", "CFR", "CIF", "CPT", "CIP", "DAP", "DPU", "DDP"}
)


def _valid_incoterm(v: Any) -> bool:
    return isinstance(v, str) and v.strip().upper() in _INCOTERM_WHITELIST


def _valid_iso2(v: Any) -> bool:
    return isinstance(v, str) and bool(re.fullmatch(r"[A-Z]{2}", v.strip()))


def _valid_eori(v: Any) -> bool:
    return isinstance(v, str) and bool(re.fullmatch(r"[A-Z]{2}\d{6,}", v.strip()))


def _valid_cn_code(v: Any) -> bool:
    return isinstance(v, str) and bool(re.fullmatch(r"\d{6,8}", v.strip()))


def _valid_mass(v: Any) -> bool:
    try:
        return float(v) > 0
    except (TypeError, ValueError):
        return False


def _valid_date(v: Any) -> bool:
    if not isinstance(v, str):
        return False
    s = v.strip()
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", s):
        return False
    try:
        datetime.date.fromisoformat(s)
        return True
    except ValueError:
        return False


_FIELD_VALIDATORS: dict[str, Callable[[Any], bool]] = {
    "incoterm": _valid_incoterm,
    "origin_country": _valid_iso2,
    "importer_eori": _valid_eori,
    "cn_code": _valid_cn_code,
    "invoice_date": _valid_date,
}

_FIELD_VALIDATOR_REASONS: dict[str, str] = {
    "incoterm": "not in Incoterms 2020 whitelist",
    "origin_country": "not a valid ISO-3166-1 alpha-2 code",
    "importer_eori": r"does not match EORI format [A-Z]{2}\d{6,}",
    "cn_code": "not a 6-8 digit numeric CN code",
    "invoice_date": "not a valid YYYY-MM-DD date",
}


def _validate_deterministic_fields(
    structured: dict[str, Any],
    flags: list[dict[str, Any]],
) -> None:
    """Validate regex-extracted fields in-place; clear invalids and record flags."""
    for field, validator in _FIELD_VALIDATORS.items():
        val = structured.get(field)
        if val is not None and not validator(val):
            flags.append(
                {
                    "field": field,
                    "issue": "deterministic_validation_failed",
                    "value": val,
                    "reason": _FIELD_VALIDATOR_REASONS[field],
                    "source": "regex",
                }
            )
            structured[field] = None

    mass = structured.get("net_mass_kg")
    if mass is not None and not _valid_mass(mass):
        flags.append(
            {
                "field": "net_mass_kg",
                "issue": "deterministic_validation_failed",
                "value": mass,
                "reason": "not a positive numeric mass",
                "source": "regex",
            }
        )
        structured["net_mass_kg"] = None


def _value_in_text(value: Any, text: str) -> bool:
    """Return True if *value* appears in *text* (case-insensitive).

    Also checks a whitespace-collapsed form of both needle and haystack so
    that OCR-injected spaces (e.g. "720 612" for CN code "720612") do not
    cause valid Claude values to be rejected.
    """
    if value is None:
        return False
    s = str(value).strip()
    if not s:
        return False
    if re.search(re.escape(s), text, flags=re.IGNORECASE):
        return True
    norm_s = re.sub(r"\s+", "", s)
    norm_text = re.sub(r"\s+", "", text)
    if norm_s and re.search(re.escape(norm_s), norm_text, flags=re.IGNORECASE):
        return True
    try:
        f = float(value)
        if f == int(f):
            return bool(re.search(re.escape(str(int(f))), text, flags=re.IGNORECASE))
    except (TypeError, ValueError):
        pass
    return False


# What the unit beside a mass means in kilograms. net_mass_kg is kilograms by
# its name, and the unit was never read: "Net mass 24.5 t" was stored as 24.5,
# understating a steel import a thousandfold on the figure the CBAM charge is
# computed from.
_MASS_UNITS_IN_KG: dict[str, float] = {
    "kg": 1.0, "kgs": 1.0, "kilo": 1.0, "kilos": 1.0,
    "kilogram": 1.0, "kilograms": 1.0, "kilogramme": 1.0, "kilogrammes": 1.0,
    "t": 1000.0, "mt": 1000.0, "ton": 1000.0, "tons": 1000.0,
    "tonne": 1000.0, "tonnes": 1000.0,
    "metricton": 1000.0, "metrictons": 1000.0,
    "metrictonne": 1000.0, "metrictonnes": 1000.0,
    "g": 0.001, "gram": 0.001, "grams": 0.001, "gramme": 0.001, "grammes": 0.001,
}


def _unit_key(unit: str | None) -> str:
    return re.sub(r"[^a-z]", "", str(unit or "").lower())


def stated_unit(beside: str | None, in_label: str | None) -> str | None:
    """The unit a mass is stated in: beside the number, or in its label.

    A form prints several fields on a line, so the word after the number is
    often the next field's label. "Net mass (kg): 12 200.000    Statistical
    value" read "Statistical" as the unit, and the mass was refused.
    """
    if in_label and _unit_key(beside) not in _MASS_UNITS_IN_KG:
        return in_label
    return beside or in_label


# Half a million tonnes: above any consignment that has ever moved, and well
# clear of the largest real one, so nothing legitimate is refused.
_LARGEST_PLAUSIBLE_CONSIGNMENT_KG = 500_000_000.0


def mass_in_kg(
    text: str | None, unit: str | None, decimal: str | None = None
) -> tuple[float | None, bool]:
    """A declared mass in kilograms, in whatever unit the document stated it.

    Returns ``(kilograms, ambiguous)``, carrying parse_quantity's ambiguity
    flag through the conversion.

    A unit that is not a mass — boxes, coils, pallets — returns None rather
    than a number in the wrong dimension: a missing mass is visible to a
    reviewer, a wrong one is not. No unit at all is read as kilograms, which is
    what customs Box 38 and the field's own name mean.

    A negative mass is refused. Goods cannot weigh less than nothing, so the
    sign is a misread of the document rather than a value.
    """
    value, ambiguous = parse_quantity(text, decimal)
    if value is None:
        return None, ambiguous
    if value <= 0:
        # Goods that weigh nothing are not goods, and nothing weighs less than
        # nothing. Both are misreads of the document, and a zero would reach
        # the charge as zero embedded emissions.
        return None, ambiguous

    if unit is None or not str(unit).strip():
        return value, ambiguous

    factor = _MASS_UNITS_IN_KG.get(_unit_key(unit))
    if factor is None:
        return None, ambiguous

    kilograms = value * factor
    if kilograms > _LARGEST_PLAUSIBLE_CONSIGNMENT_KG:
        # The largest bulk carrier afloat moves about 400,000 tonnes, so a
        # figure past half a million is digits run together rather than a
        # cargo — and it would carry a CBAM liability to match.
        return None, ambiguous
    return kilograms, ambiguous


# Words that count things. A number followed by one is not a mass.
_COUNT_WORDS = frozenset(
    "bundle bundles coil coils pc pcs piece pieces unit units box boxes pallet pallets "
    "ea each no nos set sets roll rolls sheet sheets bar bars carton cartons drum drums".split()
)
# A printed number and the unit beside it. A transcribed table puts a pipe
# between the two.
_NUMBER_AND_UNIT = re.compile(
    r"(?<![\w.,/\-])(?P<number>[0-9]{1,3}(?:[ \u00a0\u202f][0-9]{3})+(?:[.,][0-9]+)?|[0-9][0-9.,]*[0-9]|[0-9])"
    r"[ \t]*\|?[ \t]*(?P<unit>[A-Za-z]{1,12}\b)?"
)

_MONTHS = {
    name: number
    for number, names in enumerate(
        (
            "jan januar janvier", "feb februar fevrier", "mar marz mars", "apr april avril", "may mai",
            "jun juni juin", "jul juli juillet", "aug august aout", "sep sept september", "oct okt oktober octobre",
            "nov november novembre", "dec dez dezember decembre",
        ),
        start=1,
    )
    for name in names.split()
}
_DATE_PRINTED = re.compile(
    r"\b(?:(?P<iso>\d{4}-\d{2}-\d{2})"
    r"|(?P<a>\d{1,2})[./-](?P<b>\d{1,2})[./-](?P<y>\d{4}|\d{2})"
    r"|(?P<d>\d{1,2})(?:st|nd|rd|th|\.)?[ -](?P<m>[A-Za-z\u00c0-\u017f]{3,10})\.?,?[ -](?P<y2>\d{4}|\d{2})"
    r"|(?P<m2>[A-Za-z\u00c0-\u017f]{3,10})\.? (?P<d2>\d{1,2})(?:st|nd|rd|th)?,? (?P<y3>\d{4}))\b"
)

# Spelled-out countries a declaration's origin may be printed as. A code the
# model returned is supported by the name as well as by the code itself.
_COUNTRY_NAMES: dict[str, str] = {
    "AE": "united arab emirates", "AU": "australia", "BR": "brazil", "BY": "belarus", "CA": "canada",
    "CH": "switzerland", "CN": "china", "CZ": "czech", "DE": "germany|deutschland", "DZ": "algeria",
    "EG": "egypt", "ES": "spain|espana", "FR": "france", "GB": "united kingdom|great britain|\\buk\\b",
    "ID": "indonesia", "IN": "india", "IT": "italy|italia", "JP": "japan", "KR": "korea", "MA": "morocco",
    "MX": "mexico", "MY": "malaysia", "NL": "netherlands|nederland", "NO": "norway", "PL": "poland|polska",
    "RO": "romania", "RS": "serbia", "RU": "russia", "SA": "saudi", "SE": "sweden", "TH": "thailand",
    "TN": "tunisia", "TR": "turkey|turkiye", "TW": "taiwan", "UA": "ukraine", "US": "united states|\\busa\\b",
    "VN": "vietnam|viet nam", "ZA": "south africa",
}


def _plain(text: str) -> str:
    """Lower case without accents, one character out per character in."""
    out = []
    for ch in text:
        base = unicodedata.normalize("NFKD", ch)[0]
        out.append({"\u0131": "i"}.get(base, base).lower()[:1] or " ")
    return "".join(out)


def _dates_of(m: re.Match[str]) -> list[str]:
    def iso(y: str, month: int, day: int) -> str | None:
        year = int(y) + 2000 if len(y) == 2 else int(y)
        try:
            return datetime.date(year, month, day).isoformat()
        except ValueError:
            return None

    if m.group("iso"):
        return [m.group("iso")]
    if m.group("a"):
        # Day first, as the UK and Europe write it. Month first only when day
        # first is not a date at all.
        day_first = iso(m.group("y"), int(m.group("b")), int(m.group("a")))
        return [d for d in (day_first or iso(m.group("y"), int(m.group("a")), int(m.group("b"))),) if d]
    name = _plain(m.group("m") or m.group("m2"))
    month = _MONTHS.get(name) or _MONTHS.get(name[:3])
    if not month:
        return []
    found = iso(m.group("y2") or m.group("y3"), month, int(m.group("d") or m.group("d2")))
    return [found] if found else []


_DATE_FIELDS = frozenset({"invoice_date", "import_date"})
_MASS_FIELDS = frozenset({"net_mass_kg", "direct_embedded_kgco2e", "indirect_embedded_kgco2e"})


def evidence_in_text(field: str, value: Any, text: str) -> tuple[int, int] | None:
    """Where the page prints this value, in whatever form it prints it.

    The check exists so that a value the model made up cannot pass. It must not
    fail one the model read correctly and wrote in the form it was asked for:
    "2026-03-12" for "12 March 2026", 1850 for "1,850", 2400 for "2.4 t".
    """
    if value in (None, ""):
        return None

    if field in _DATE_FIELDS:
        for m in _DATE_PRINTED.finditer(text):
            if str(value) in _dates_of(m):
                return m.span()
        return None

    if field in _MASS_FIELDS:
        wanted = json_number(value)
        if wanted is None:
            return None
        decimal = decimal_separator_in(text)
        for m in _NUMBER_AND_UNIT.finditer(text):
            unit = m.group("unit")
            if _unit_key(unit) in _COUNT_WORDS:
                continue
            kilograms, _ = mass_in_kg(
                m.group("number"), unit if _unit_key(unit) in _MASS_UNITS_IN_KG else None, decimal
            )
            if kilograms is not None and abs(kilograms - wanted) <= max(1e-6, abs(wanted) * 1e-9):
                return m.span()
        return None

    if field == "cn_code":
        digits = re.sub(r"\D", "", str(value))
        if len(digits) < 6:
            return None
        spaced = r"[ .\u00a0]?".join(digits)
        # Ten digits is the UK's own code; its first eight are the CN code.
        m = re.search(rf"(?:(?<![\w.\-/])|(?<=\bHS)|(?<=\bCN)){spaced}(?:[ .\u00a0]?\d{{2}})?(?![\w\-/])", text)
        return m.span() if m else None

    if field == "origin_country":
        code = str(value).strip().upper()
        if m := re.search(rf"(?<![A-Za-z]){re.escape(code)}(?![A-Za-z])", text):
            return m.span()
        names = _COUNTRY_NAMES.get(code)
        m = re.search(names, _plain(text)) if names else None
        return m.span() if m else None

    if not _value_in_text(value, text):
        return None
    m = re.search(re.escape(str(value).strip()), text, flags=re.IGNORECASE)
    return m.span() if m else (0, 0)


def json_number(value: Any) -> float | None:
    """A number from the model's JSON. Not printed text: 507.125 is 507.125."""
    if isinstance(value, bool) or value is None:
        return None
    if isinstance(value, (int, float)):
        return float(value)
    try:
        return float(str(value))
    except ValueError:
        return _parse_number(str(value))
