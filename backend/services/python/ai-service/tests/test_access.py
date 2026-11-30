"""Who may file, rate and diagnose an assessment (identity headers come from the api-gateway)."""
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.services import access, prediction_repo

OWNER = {"x-user-id": "me", "x-user-role": "owner"}
VET = {"x-user-id": "vet", "x-user-role": "vet"}
DOC = {"id": "x", "owner_id": "me", "pet_id": "p1"}


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setattr(prediction_repo, "get", lambda _id: dict(DOC))
    monkeypatch.setattr(prediction_repo, "set_feedback", lambda *_a: True)
    monkeypatch.setattr(prediction_repo, "set_diagnosis", lambda *_a: True)
    monkeypatch.setattr(access, "granted_pet_ids", lambda uid: ["p1"] if uid == "vet" else [])
    return TestClient(app)


def test_a_check_is_filed_under_the_pets_owner(client, monkeypatch):
    saved = {}
    monkeypatch.setattr(prediction_repo, "save", lambda payload, _r: saved.update(payload) or "id")
    body = {
        "pet_id": "p1", "owner_id": "someone-else", "species": "dog", "appetite_level": "normal", "water_intake": "normal",
        "activity_level": "normal", "urine_frequency": "normal", "vomiting_frequency": "none", "diarrhea_level": "none",
        "symptoms": ["coughing"], "notes": "", "symptom_duration_days": 1,
    }
    monkeypatch.setattr(access, "pet_owner", lambda *_a: None)
    assert client.post("/predict", json=body, headers=OWNER).status_code == 403
    assert saved == {}
    monkeypatch.setattr(access, "pet_owner", lambda *_a: "me")
    assert client.post("/predict", json=body, headers=OWNER).status_code == 200
    assert saved["owner_id"] == "me"


def test_only_the_owner_rates_a_check(client):
    body = {"rating": "helpful"}
    assert client.post("/predictions/x/feedback", json=body, headers=OWNER).status_code == 200
    assert client.post("/predictions/x/feedback", json=body, headers={**OWNER, "x-user-id": "other"}).status_code == 403
    assert client.post("/predictions/x/feedback", json=body, headers=VET).status_code == 403


def test_only_a_vet_with_a_grant_records_a_diagnosis(client):
    body = {"diagnosis": "Ear Infections", "notes": ""}
    assert client.post("/predictions/x/diagnosis", json=body, headers=VET).status_code == 200
    assert client.post("/predictions/x/diagnosis", json=body, headers={**VET, "x-user-id": "vet2"}).status_code == 403
    assert client.post("/predictions/x/diagnosis", json=body, headers=OWNER).status_code == 403


def test_the_evaluation_figures_are_for_admins(client, monkeypatch):
    monkeypatch.setattr(prediction_repo, "feedback_summary", lambda: {})
    assert client.get("/predictions/feedback/summary", headers=OWNER).status_code == 403
    assert client.get("/predictions/feedback/summary", headers={"x-user-id": "a", "x-user-role": "admin"}).status_code == 200
