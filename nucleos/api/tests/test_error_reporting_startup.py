"""The service starts with error reporting on, as production runs it.

Sentry is set up only when SENTRY_DSN_API is present, so a suite without it
never runs that code. On 29 November 2026 an unpinned sentry-sdk moved to 3.x,
which rejects `send_default_pii`, and production crashed at import while every
test passed.
"""

from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path

API = Path(__file__).resolve().parents[1]


def test_the_app_imports_with_error_reporting_on():
    env = {
        **os.environ,
        # Nothing is sent: no event is captured, and the address is local.
        "SENTRY_DSN_API": "http://public@127.0.0.1:9/1",
        "DATABASE_URL": "sqlite:///./cbam_test.db",
        "JWT_SECRET": "test-jwt-secret",
        "AUDIT_SIGNING_KEY": "test-audit-signing-key",
        "FIELD_ENCRYPTION_KEY": "test-field-encryption-key",
    }
    check = (
        "import main, sentry_sdk; o = sentry_sdk.get_client().options; "
        "assert o['send_default_pii'] is False; "
        "assert o['max_request_body_size'] == 'never'; "
        "assert o['include_local_variables'] is False"
    )
    run = subprocess.run(
        [sys.executable, "-c", check], cwd=API, env=env, capture_output=True, text=True, timeout=120
    )
    assert run.returncode == 0, run.stderr[-2000:]


def test_libraries_that_broke_or_can_break_startup_have_an_exact_version():
    lines = (API / "requirements.txt").read_text().splitlines()
    for name in ("sentry-sdk[fastapi]", "anthropic"):
        assert [line for line in lines if line.startswith(f"{name}==")], f"{name} is not pinned"
