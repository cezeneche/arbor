"""Writes the brain's own answers for the physical-check parity fixture
(refocus 4F.3). The TypeScript port must give the same answers on the same
inputs: src/lib/constraints/__tests__/physical-checks.test.ts reads this file.

    brain/.venv/bin/python scripts/constraints/brain-parity.py
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "brain"))
from app.constraints import check_record  # noqa: E402

CASES = [
    ({}, None),
    ({"quantity_tonnes": 100.0, "embedded_emissions_tco2e": 200.0, "embedded_emissions_per_tonne": 2.0}, "steel"),
    ({"quantity_tonnes": 100.0, "embedded_emissions_tco2e": 260.0, "embedded_emissions_per_tonne": 2.0}, "steel"),
    ({"quantity_tonnes": 100.0, "embedded_emissions_tco2e": 210.0, "embedded_emissions_per_tonne": 2.0}, "steel"),
    ({"quantity_tonnes": 100.0, "embedded_emissions_tco2e": 205.0, "embedded_emissions_per_tonne": 2.0}, None),
    ({"quantity_tonnes": 0.0, "embedded_emissions_tco2e": 5.0, "embedded_emissions_per_tonne": 2.0}, "steel"),
    ({"quantity_tonnes": 10.0, "embedded_emissions_tco2e": 5.0, "embedded_emissions_per_tonne": 0.0}, None),
    ({"quantity_tonnes": 10.0, "embedded_emissions_tco2e": 5.0, "embedded_emissions_per_tonne": -1.0}, None),
    ({"embedded_emissions_per_tonne": 4.2}, "steel"),
    ({"embedded_emissions_per_tonne": 0.49}, "steel"),
    ({"embedded_emissions_per_tonne": 0.5}, "steel"),
    ({"embedded_emissions_per_tonne": 3.5}, "steel"),
    ({"embedded_emissions_per_tonne": 30.0}, "aluminium"),
    ({"embedded_emissions_per_tonne": 1.3}, "cement"),
    ({"embedded_emissions_per_tonne": 9.0}, "fertiliser"),
    ({"embedded_emissions_per_tonne": 13.0}, "hydrogen"),
    ({"embedded_emissions_per_tonne": 99.0}, "textiles"),
    ({"embedded_emissions_per_tonne": 99.0}, None),
    ({"quantity_tonnes": -1.0}, None),
    ({"total_consumption_kwh": -48250.0, "shipment_weight": -2.0, "declared_weight": -0.5}, None),
    ({"quantity": -3.0, "quantity_produced": -1e21, "embedded_emissions_tco2e": -0.0001}, None),
    ({"embedded_emissions_tco2e": -0.00001, "embedded_emissions_per_tonne": -2.5}, "steel"),
    ({"total_consumption_kwh": 0.0, "quantity": 0.0}, None),
    ({"nitrogen_content_percent": 101.0, "phosphorus_content_percent": -1.0, "potassium_content_percent": 50.0}, None),
    ({"nitrogen_content_percent": 100.0, "phosphorus_content_percent": 0.0}, None),
    ({"quantity_tonnes": 1234567.0, "embedded_emissions_tco2e": 1.0, "embedded_emissions_per_tonne": 1.5}, "steel"),
    ({"quantity_tonnes": 3.0, "embedded_emissions_tco2e": 0.1, "embedded_emissions_per_tonne": 0.333333333}, None),
    ({"quantity_tonnes": 1e-5, "embedded_emissions_tco2e": 7.0, "embedded_emissions_per_tonne": 2.0}, "steel"),
    ({"quantity_tonnes": 12.0, "embedded_emissions_tco2e": None, "embedded_emissions_per_tonne": 2.0}, "steel"),
    ({"other_field": -5.0, "unit_rate_p_per_kwh": -1.0}, None),
]

out = [{"fields": f, "sector": s, "violations": check_record(f, s)} for f, s in CASES]
target = ROOT / "src/lib/constraints/__tests__/fixtures/brain-parity.json"
target.write_text(json.dumps(out, indent=1) + "\n")
print(f"{len(out)} cases written to {target.relative_to(ROOT)}")
