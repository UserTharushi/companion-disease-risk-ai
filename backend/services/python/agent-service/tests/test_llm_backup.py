"""The backup Gemini model takes over when the main one fails or is too slow."""
import time

import pytest

from app.core import llm


class FakeLlm:
    def __init__(self, reply=None, error=None, delay=0.0):
        self.reply, self.error, self.delay, self.calls = reply, error, delay, 0

    def invoke(self, _payload):
        self.calls += 1
        time.sleep(self.delay)
        if self.error:
            raise self.error
        return self.reply


@pytest.fixture
def models(monkeypatch):
    def use(main, backup):
        monkeypatch.setattr(llm, "_llm", main)
        monkeypatch.setattr(llm, "_backup_llm", backup)
        monkeypatch.setattr(llm, "_llm_initialized", True)
        monkeypatch.setattr(llm, "_primary_paused_until", 0.0)
        return main, backup

    return use


def test_main_model_answers_without_the_backup(models):
    main, backup = models(FakeLlm("main"), FakeLlm("backup"))
    assert llm.invoke_text("hi") == "main"
    assert backup.calls == 0


def test_backup_answers_when_main_fails_and_main_is_then_skipped(models):
    main, backup = models(FakeLlm(error=RuntimeError("503 high demand")), FakeLlm("backup"))
    assert llm.invoke_text("hi") == "backup"
    assert llm.invoke_text("again") == "backup"
    assert (main.calls, backup.calls) == (1, 2)


def test_main_is_tried_again_after_the_pause(models, monkeypatch):
    main, backup = models(FakeLlm("main"), FakeLlm("backup"))
    monkeypatch.setattr(llm, "_primary_paused_until", time.monotonic() - 1)
    assert llm.invoke_text("hi") == "main"


def test_backup_answers_when_main_is_too_slow(models, monkeypatch):
    models(FakeLlm("main", delay=0.5), FakeLlm("backup"))
    monkeypatch.setattr(llm, "PRIMARY_DEADLINE_SECONDS", 0.05)
    assert llm.invoke_text("hi") == "backup"


def test_both_failing_still_falls_back_to_the_rules(models):
    models(FakeLlm(error=RuntimeError("503")), FakeLlm(error=RuntimeError("503")))
    assert llm.invoke_text("hi") is None
    assert llm.invoke_json("hi", lambda: {"rules": True}) == {"rules": True}


def test_no_backup_configured(models):
    models(FakeLlm("main"), None)
    assert llm.invoke_text("hi") == "main"


def test_a_reply_sent_as_parts_is_joined(models):
    class Reply:
        content = [{"type": "text", "text": '{"a":'}, " 1}"]

    models(FakeLlm(Reply()), None)
    assert llm.invoke_json("hi") == {"a": 1}


@pytest.mark.parametrize("reply", [
    '{"a": "line one\nline two"}',
    'Here it is: {"a": "line one\nline two"} I hope this helps.',
    '```json\n{"a": "line one\nline two"}\n```',
])
def test_untidy_json_is_still_read(models, reply):
    models(FakeLlm(reply), None)
    assert llm.invoke_json("hi") == {"a": "line one\nline two"}


def test_a_used_up_daily_allowance_pauses_the_main_model_longer(models):
    models(FakeLlm(error=RuntimeError("429 requests per day limit exceeded")), FakeLlm("backup"))
    assert llm.invoke_text("hi") == "backup"
    assert llm._primary_paused_until > time.monotonic() + llm.PRIMARY_PAUSE_SECONDS
