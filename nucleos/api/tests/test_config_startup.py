"""Startup configuration validation.

Paid AI is off unless AI_CALLS=on, and then the service needs no key and can
reach no model whatever key is present. With it on, a missing key in production
is a hard startup failure so a pipeline degraded by accident never reaches a
customer's return.
"""

from __future__ import annotations

import pytest

from pathlib import Path

from ledger_app.core.config import AppConfig, optional_startup_warnings, validate_startup_config


def _set_required_config(monkeypatch) -> None:
    """Set every hard-required startup value except ANTHROPIC_API_KEY."""
    monkeypatch.setenv("DATABASE_URL", "sqlite:///./cbam_test.db")
    monkeypatch.setenv("JWT_SECRET", "test-jwt-secret")
    monkeypatch.setenv("AUDIT_SIGNING_KEY", "test-audit-signing-key")
    monkeypatch.setenv("FIELD_ENCRYPTION_KEY", "test-field-encryption-key")


def test_production_starts_without_a_key_when_ai_is_off(monkeypatch):
    _set_required_config(monkeypatch)
    monkeypatch.setenv("ENVIRONMENT", "production")
    monkeypatch.delenv("AI_CALLS", raising=False)
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)

    validate_startup_config()
    assert not [w for w in optional_startup_warnings() if "ANTHROPIC" in w]


@pytest.mark.parametrize("value", [None, "", "off", "true", "1", "ON"])
def test_a_key_left_in_the_environment_is_not_used_when_ai_is_off(monkeypatch, value):
    monkeypatch.setenv("ANTHROPIC_API_KEY", "sk-ant-left-behind")
    if value is None:
        monkeypatch.delenv("AI_CALLS", raising=False)
    else:
        monkeypatch.setenv("AI_CALLS", value)

    assert AppConfig.anthropic_api_key() == ""
    assert not AppConfig.narrative_enabled()


def test_only_the_config_reads_the_key():
    api = Path(__file__).resolve().parents[1]
    readers = [
        str(p.relative_to(api))
        for folder in ("app", "ledger_app", "shared_auth")
        for p in (api / folder).rglob("*.py")
        if 'getenv("ANTHROPIC_API_KEY' in p.read_text() or 'environ["ANTHROPIC_API_KEY' in p.read_text()
    ]
    assert readers == ["ledger_app/core/config.py"]


def test_production_requires_anthropic_key_when_ai_is_on(monkeypatch):
    _set_required_config(monkeypatch)
    monkeypatch.setenv("AI_CALLS", "on")
    monkeypatch.setenv("ENVIRONMENT", "production")
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)

    with pytest.raises(RuntimeError, match="ANTHROPIC_API_KEY is required in production"):
        validate_startup_config()


def test_production_passes_with_anthropic_key(monkeypatch):
    _set_required_config(monkeypatch)
    monkeypatch.setenv("ENVIRONMENT", "production")
    monkeypatch.setenv("AI_CALLS", "on")
    monkeypatch.setenv("ANTHROPIC_API_KEY", "sk-ant-test")

    validate_startup_config()


def test_development_allows_missing_anthropic_key(monkeypatch):
    _set_required_config(monkeypatch)
    monkeypatch.setenv("ENVIRONMENT", "development")
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)

    validate_startup_config()
