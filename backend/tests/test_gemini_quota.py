"""The daily cap on Gemini calls: a call past the limit is never sent, and callers fall back."""

import io
import json
from datetime import date

import pytest

from app.core.config import settings
from app.services import gemini_quota, prescription_scan, understanding
from app.services.adapters.intent import ONLINE_LLM
from app.services.doses import DueDose


class _Reply(io.BytesIO):
    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False


@pytest.fixture()
def gemini(monkeypatch):
    monkeypatch.setattr(settings, "gemini_api_key", "test-key")
    monkeypatch.setattr(settings, "gemini_daily_limit", 3)
    sent = []

    def fake(request, timeout=None):
        sent.append(request)
        text = json.dumps({"document_type": "other", "medicines": []})
        return _Reply(json.dumps({"candidates": [{"content": {"parts": [{"text": text}]}}]}).encode("utf-8"))

    monkeypatch.setattr(understanding.urllib.request, "urlopen", fake)
    return sent


def test_calls_stop_at_the_daily_limit(gemini):
    for _ in range(3):
        understanding.ask_gemini("hello")
    with pytest.raises(gemini_quota.GeminiLimitReached):
        understanding.ask_gemini("hello")
    assert len(gemini) == 3


def test_prescription_scans_share_the_same_limit(gemini):
    understanding.ask_gemini("hello")
    understanding.ask_gemini("hello")
    prescription_scan.scan_document(b"img", "image/png")
    with pytest.raises(prescription_scan.PrescriptionScanUpstreamError, match="daily limit"):
        prescription_scan.scan_document(b"img", "image/png")
    assert len(gemini) == 3


def test_the_count_starts_again_the_next_day(gemini, monkeypatch):
    monkeypatch.setattr(gemini_quota, "_today", lambda: date(2026, 1, 1))
    for _ in range(3):
        understanding.ask_gemini("hello")
    monkeypatch.setattr(gemini_quota, "_today", lambda: date(2026, 1, 2))
    understanding.ask_gemini("hello")
    assert gemini_quota.calls_today() == 1


def test_no_key_uses_no_call(monkeypatch):
    monkeypatch.setattr(settings, "gemini_api_key", None)
    with pytest.raises(ValueError):
        understanding.ask_gemini("hello")
    assert gemini_quota.calls_today() == 0


def test_the_parent_chat_falls_back_to_rules_at_the_limit(gemini, monkeypatch):
    monkeypatch.setattr(settings, "gemini_daily_limit", 0)
    dose = DueDose(medicine_id="a", name="BP", slot="08:00", due_at=None, status=None)
    result = understanding.understand_medicines("I took it", [dose], ONLINE_LLM)
    assert len(gemini) == 0
    assert [item.outcome for item in result.items] == ["taken"]


def test_default_limit_is_100():
    assert type(settings).model_fields["gemini_daily_limit"].default == 100
