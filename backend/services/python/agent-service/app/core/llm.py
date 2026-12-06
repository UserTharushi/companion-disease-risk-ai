"""Gemini LLM access with graceful degradation.

A call goes to GEMINI_MODEL first and, when that fails or is too slow, to
GEMINI_BACKUP_MODEL. If GOOGLE_API_KEY is unset or both fail, callers receive None / their fallback value and the graph continues in
deterministic rule-based mode (state.degraded = True).
"""
from __future__ import annotations

import functools
import json
from concurrent.futures import ThreadPoolExecutor, TimeoutError as FutureTimeout
import logging
import os
import re
import time
from typing import Any, Callable, Optional

logger = logging.getLogger("agent-service.llm")

_llm = None
_backup_llm = None
_llm_initialized = False

LLM_TIMEOUT_SECONDS = 8
# A hard ceiling on one model call, retries included. The client's own timeout
# covers a single HTTP request, but on 503 "high demand" it keeps retrying with
# back-off, which left the whole health check hanging for minutes instead of
# falling back to the rules. Past this deadline the call is abandoned.
LLM_HARD_DEADLINE_SECONDS = float(os.getenv("LLM_HARD_DEADLINE_SECONDS", "20"))
# How much of that ceiling the main model gets before the backup takes over, and
# how long it is then skipped, so one overloaded spell slows one call, not all.
PRIMARY_DEADLINE_SECONDS = LLM_HARD_DEADLINE_SECONDS / 2
PRIMARY_PAUSE_SECONDS = 120
# A used-up daily allowance does not come back in two minutes.
PRIMARY_QUOTA_PAUSE_SECONDS = 3600
_primary_paused_until = 0.0
# Abandoned calls keep their thread until the client gives up, so the pool needs
# room for them beside the live ones.
_executor = ThreadPoolExecutor(max_workers=16, thread_name_prefix="llm")


def _call(llm, payload, seconds: float):
    """llm.invoke(payload), but never longer than `seconds`."""
    future = _executor.submit(llm.invoke, payload)
    try:
        return future.result(timeout=seconds)
    except FutureTimeout:
        future.cancel()
        raise TimeoutError(f"LLM call exceeded {seconds:.0f}s")


def _invoke(llm, payload):
    """The main model, then the backup; together never longer than LLM_HARD_DEADLINE_SECONDS."""
    global _primary_paused_until
    if _backup_llm is None:
        return _call(llm, payload, LLM_HARD_DEADLINE_SECONDS)
    started = time.monotonic()
    if started >= _primary_paused_until:
        try:
            return _call(llm, payload, PRIMARY_DEADLINE_SECONDS)
        except Exception as ex:
            pause = PRIMARY_QUOTA_PAUSE_SECONDS if "per day" in str(ex).lower() else PRIMARY_PAUSE_SECONDS
            _primary_paused_until = time.monotonic() + pause
            logger.warning("Main Gemini model failed (%s) — using the backup model", ex)
    # Google answers 503 "high demand" in a couple of seconds; the backup tries again (1 s apart) while the
    # deadline allows, since its own client no longer retries behind our back.
    attempt = 0
    while True:
        attempt += 1
        left = LLM_HARD_DEADLINE_SECONDS - (time.monotonic() - started)
        try:
            return _call(_backup_llm, payload, max(left, 1.0))
        except Exception as ex:
            busy = any(w in str(ex) for w in ("503", "UNAVAILABLE", "high demand", "504", "Deadline"))
            if not busy or attempt >= 3 or LLM_HARD_DEADLINE_SECONDS - (time.monotonic() - started) < 4:
                raise
            logger.warning("Backup Gemini model busy (%s) — trying again", str(ex)[:80])
            time.sleep(1)


def get_llm():
    """Returns a ChatGoogleGenerativeAI instance, or None when no key is configured."""
    global _llm, _backup_llm, _llm_initialized
    if _llm_initialized:
        return _llm
    _llm_initialized = True

    api_key = (os.getenv("GOOGLE_API_KEY") or "").strip()
    if not api_key:
        logger.warning("GOOGLE_API_KEY not set — agents run in rule-based fallback mode")
        return None

    try:
        from langchain_google_genai import ChatGoogleGenerativeAI, chat_models

        # This client version retries every failure 10 times whatever max_retries says,
        # which delays the backup and spends the free daily allowance on one question.
        chat_models._create_retry_decorator = lambda: (lambda generate: generate)

        def client(model: str):
            chat = ChatGoogleGenerativeAI(
                model=model,
                google_api_key=api_key,
                temperature=0.2,
                timeout=LLM_TIMEOUT_SECONDS,
                max_retries=1,
            )
            # Google's own client (google.api_core) also retries a 503 "high demand" answer, for up to 10 minutes:
            # the main model then used up its whole share of the deadline, and every abandoned call kept a worker
            # thread busy until the pool was full and even the backup couldn't run. One attempt, with a real timeout.
            gapic = getattr(chat, "client", None)
            if gapic is not None and hasattr(gapic, "generate_content"):
                gapic.generate_content = functools.partial(gapic.generate_content, retry=None, timeout=LLM_TIMEOUT_SECONDS)
            return chat

        model = os.getenv("GEMINI_MODEL", "gemini-flash-latest")
        # Empty turns the backup off.
        backup = os.getenv("GEMINI_BACKUP_MODEL", "gemini-flash-lite-latest").strip()
        _llm = client(model)
        _backup_llm = client(backup) if backup and backup != model else None
        logger.info("Gemini LLM initialised (%s, backup %s)", model, backup or "none")
    except Exception as ex:
        logger.warning("Could not initialise Gemini LLM: %s", ex)
        _llm = _backup_llm = None
    return _llm


def _reply_text(reply) -> str:
    """The reply as text; newer Gemini models may send it as a list of parts."""
    content = reply.content if hasattr(reply, "content") else reply
    if isinstance(content, list):
        return "".join(p if isinstance(p, str) else str(p.get("text", "")) for p in content)
    return str(content)


def _extract_json(text: str) -> Optional[dict]:
    """Best-effort JSON extraction from an LLM reply (handles ```json fences)."""
    text = text.strip()
    fenced = re.search(r"```(?:json)?\s*(\{.*?\})\s*```", text, re.DOTALL)
    candidate = fenced.group(1) if fenced else text
    if not candidate.startswith("{"):
        brace = candidate.find("{")
        if brace == -1:
            return None
        candidate = candidate[brace:]
    try:
        # strict=False: a raw line break inside a string; raw_decode: text after the object.
        parsed, _ = json.JSONDecoder(strict=False).raw_decode(candidate)
    except json.JSONDecodeError:
        return None
    return parsed if isinstance(parsed, dict) else None


def invoke_json(prompt: str, fallback: Callable[[], Optional[dict]] = lambda: None) -> Optional[dict]:
    """Invoke the LLM expecting a JSON object reply; fall back on any failure."""
    llm = get_llm()
    if llm is None:
        return fallback()
    try:
        parsed = _extract_json(_reply_text(_invoke(llm, prompt)))
        if parsed is None:
            logger.warning("LLM reply was not parseable JSON — using fallback")
            return fallback()
        return parsed
    except Exception as ex:
        logger.warning("LLM invocation failed (%s) — using fallback", ex)
        return fallback()


def invoke_json_multimodal(prompt: str, image_data_url: str, fallback: Callable[[], Optional[dict]] = lambda: None) -> Optional[dict]:
    """Invoke Gemini with text + an inline image (data URL); JSON reply expected."""
    llm = get_llm()
    if llm is None:
        return fallback()
    try:
        from langchain_core.messages import HumanMessage

        message = HumanMessage(content=[
            {"type": "text", "text": prompt},
            {"type": "image_url", "image_url": image_data_url},
        ])
        parsed = _extract_json(_reply_text(_invoke(llm, [message])))
        if parsed is None:
            logger.warning("Multimodal LLM reply was not parseable JSON — using fallback")
            return fallback()
        return parsed
    except Exception as ex:
        logger.warning("Multimodal LLM invocation failed (%s) — using fallback", ex)
        return fallback()


def invoke_text(prompt: str) -> Optional[str]:
    """Invoke the LLM for free text; None on any failure."""
    llm = get_llm()
    if llm is None:
        return None
    try:
        return _reply_text(_invoke(llm, prompt)).strip() or None
    except Exception as ex:
        logger.warning("LLM invocation failed (%s)", ex)
        return None


def llm_available() -> bool:
    return get_llm() is not None
