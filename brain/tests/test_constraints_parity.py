"""Refocus 4F.3: Arbor runs these checks in TypeScript now
(src/lib/constraints/physical-checks.ts), tested against a fixture of this
module's answers. If check_record changes, the fixture is stale and this fails:
regenerate it with scripts/constraints/brain-parity.py and port the change."""
import json
import unittest
from pathlib import Path

from app.constraints import check_record

FIXTURE = Path(__file__).resolve().parents[2] / "src/lib/constraints/__tests__/fixtures/brain-parity.json"


class TestParityFixture(unittest.TestCase):
    def test_fixture_holds_the_brain_answers(self):
        cases = json.loads(FIXTURE.read_text())
        self.assertGreater(len(cases), 20)
        for case in cases:
            self.assertEqual(check_record(case["fields"], case["sector"]), case["violations"], case)


if __name__ == "__main__":
    unittest.main()
