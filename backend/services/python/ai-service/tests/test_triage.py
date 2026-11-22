"""Clinical safety rules (app/services/triage.py) from the 2026 case review."""
from app.schemas.prediction import SymptomPayload
from app.services import triage


def payload(**kw) -> SymptomPayload:
    base = dict(pet_id="p", species="dog", appetite_level="normal", water_intake="normal", activity_level="normal",
                urine_frequency="normal", vomiting_frequency="none", diarrhea_level="none", symptoms=[], notes="",
                symptom_duration_days=2)
    base.update(kw)
    return SymptomPayload(**base)


def test_yellow_gums_is_a_red_flag():
    level, score, flags, kind = triage.apply(payload(symptoms=["yellow-gums"]), "medium", 0.55, "Liver Disease")
    assert (level, kind) == ("high", "red_flag") and "jaundice" in flags and score >= triage.HIGH_FLOOR


def test_fast_resting_breathing_rate_in_notes_is_a_red_flag():
    flags = triage.red_flags(payload(notes="Breathing fast while resting, about 46 breaths per minute."))
    assert "breathing" in flags


def test_normal_breathing_rate_is_not_flagged():
    assert triage.red_flags(payload(notes="About 24 breaths per minute at rest.")) == []


def test_persistent_vomiting_and_belly_pain():
    flags = triage.red_flags(payload(vomiting_frequency="persistent", notes="seems to have pain in the belly"))
    assert "persistent_vomiting" in flags and "abdominal_pain" in flags


def test_no_blood_is_not_flagged():
    assert "blood" not in triage.red_flags(payload(notes="Vomited three times today. No blood seen."))


def test_black_stool_in_owner_words_is_a_red_flag():
    # The background case (Section 8.8): owners describe the colour, not blood.
    notes = "not eating or eating less, vomiting in white color, diarrhea mainly like black colour"
    assert "black_stool" in triage.red_flags(payload(notes=notes))
    assert "black_stool" in triage.red_flags(payload(notes="Passing black, tarry stools since yesterday."))


def test_stool_that_is_not_black_is_not_flagged():
    assert "black_stool" not in triage.red_flags(payload(notes="Soft stools, not black, no blood."))
    assert "black_stool" not in triage.red_flags(payload(notes="Black dog, slightly loose stool."))


def test_routine_ear_case_is_lowered():
    level, score, flags, kind = triage.apply(payload(symptoms=["ear-scratching"]), "medium", 0.45, "Ear Infections")
    assert (level, kind, flags) == ("low", "routine", []) and score <= triage.LOW_CAP


def test_routine_rule_needs_normal_general_signs():
    level, _, _, kind = triage.apply(payload(activity_level="lethargic"), "medium", 0.5, "Skin Irritations")
    assert (level, kind) == ("medium", None)


def test_other_conditions_unchanged_without_flags():
    level, score, flags, kind = triage.apply(payload(water_intake="increased"), "medium", 0.5, "Diabetes Mellitus")
    assert (level, score, flags, kind) == ("medium", 0.5, [], None)
