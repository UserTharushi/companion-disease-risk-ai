"""One time to see a vet on the page, and only people who may use the pet get an answer."""
import pytest
from fastapi.testclient import TestClient

from app.agents import nodes, tools
from app.core import cache, llm
from app.main import app


@pytest.fixture
def client():
    cache._store.clear()
    with TestClient(app) as test_client:
        yield test_client


@pytest.mark.parametrize("text,urgency,kept", [
    ("A mild itch. See a vet within 48 hours.", 72, "A mild itch."),
    ("See a vet within 72 hours.", 72, "See a vet within 72 hours."),
    ("Book a visit in the next 3 days.", 72, "Book a visit in the next 3 days."),
    ("It has lasted 2 days. Watch it for 24-48 hours.", 72, "It has lasted 2 days."),
    ("පැය 48ක් ඇතුළත යන්න. සුළු කැසීමකි.", 72, "සුළු කැසීමකි."),
    ("48 மணிநேரத்திற்குள் செல்லுங்கள். லேசான அரிப்பு.", 72, "லேசான அரிப்பு."),
    ("Your dog is 4 years old and scratches a lot.", 72, "Your dog is 4 years old and scratches a lot."),
])
def test_other_times_are_dropped(text, urgency, kept):
    assert nodes._same_timing(text, urgency, 2) == kept


def _recommend(client, **extra):
    return client.post("/recommend", json={
        "pet_id": "p1", "risk_level": "low", "confidence_score": 0.8,
        "predicted_diseases": [{"disease": "Ear Infections", "probability": 0.7}], "symptoms": [], **extra,
    }).json()


def test_a_reopened_assessment_keeps_its_timing(client, monkeypatch):
    reply = {"urgency_hours": 48, "rationale": "", "personalized_summary": "See a vet within 48 hours."}
    monkeypatch.setattr(llm, "invoke_json", lambda *_a, **_k: dict(reply))
    routine = _recommend(client, triage="routine")
    assert routine["urgency_hours"] == 72 and "48" not in routine["recommendations"][0]["message"]
    flagged = _recommend(client, risk_level="high", triage="red_flag", red_flags=["breathing"])
    assert flagged["urgency_hours"] == 4 and flagged["recommendations"][0]["type"] == "emergency"


def test_a_low_risk_with_a_time_is_a_visit_not_home_monitoring(client, monkeypatch):
    monkeypatch.setattr(llm, "invoke_json", lambda *_a, **_k: {"urgency_hours": 48, "personalized_summary": ""})
    body = _recommend(client)
    assert body["urgency_hours"] == 48 and body["recommendations"][0]["type"] == "vet_visit"


def test_only_someone_who_may_use_the_pet(client, monkeypatch):
    seen = {}

    def predict(payload):
        seen.update(payload)
        return None

    monkeypatch.setattr(tools, "predict_via_ml", predict)
    owner = {"x-user-id": "me", "x-user-role": "owner"}
    for status in (403, 503):
        monkeypatch.setattr(tools, "pet_owner", lambda *_a, s=status: (s, ""))
        assert client.post("/analyze", json={"pet_id": "p1"}, headers=owner).status_code == status
        assert client.post("/recommend", json={"pet_id": "p1", "risk_level": "low", "confidence_score": 0.5, "predicted_diseases": []}, headers=owner).status_code == status
    assert seen == {}
    monkeypatch.setattr(tools, "pet_owner", lambda *_a: (200, "me"))
    assert client.post("/analyze", json={"pet_id": "p1", "owner_id": "someone-else"}, headers=owner).status_code == 200
    assert seen["owner_id"] == "me"


def test_only_an_admin_starts_the_monitoring_job(client, monkeypatch):
    monkeypatch.setattr("app.api.router.run_monitoring_cycle", lambda: {})
    assert client.post("/monitor/run", headers={"x-user-id": "o", "x-user-role": "owner"}).status_code == 403
    assert client.post("/monitor/run", headers={"x-user-id": "a", "x-user-role": "admin"}).status_code == 200
