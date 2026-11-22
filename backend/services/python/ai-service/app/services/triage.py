"""Clinical safety rules applied after the models (red flags and routine cases).

The models score how a case resembles the training data; they cannot know that
some signs are emergencies on their own. The 2026 case review showed every case
landing on "moderate, see a vet within 48 hours", including jaundice, laboured
breathing and persistent vomiting with abdominal pain. These rules are
deterministic overrides on top of the model:

* red flag  -> risk at least "high" (the agent then advises contacting a vet today)
* routine   -> ear / skin / parasite pattern with no red flag and normal general
               signs -> "low" (a routine vet visit within a few days)

The flag keys are stable identifiers; the front end and agents translate them.
"""
from __future__ import annotations

import re

from app.schemas.prediction import SymptomPayload

# Checklist symptoms that are red flags by themselves.
RED_FLAG_SYMPTOMS = {
    "yellow-gums": "jaundice",
    "pale-gums": "pale_gums",
    "breathing-difficulty": "breathing",
    "fainting": "collapse",
    "swollen-abdomen": "swollen_abdomen",
}

# Owner's own words. "no blood" and similar negations must not trigger a flag.
_NOTE_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    ("breathing", re.compile(r"(breath\w*|panting)\s+(very\s+)?(fast|rapid(ly)?|heav(y|ily)|hard|laboured|labored)|"
                             r"(fast|rapid|heavy|laboured|labored|open[- ]mouth(ed)?)\s+breath\w*|struggl\w+ to breathe|"
                             r"can'?t breathe|gasping", re.I)),
    ("jaundice", re.compile(r"yellow\w*\s+(gums|eyes|skin)|jaundice", re.I)),
    ("pale_gums", re.compile(r"(pale|white)\s+gums", re.I)),
    ("abdominal_pain", re.compile(r"(abdominal|belly|stomach|tummy)\s+(pain|swelling|swollen|bloat\w*)|"
                                  r"pain\s+in\s+(the\s+)?(belly|abdomen|stomach|tummy)|bloat(ed|ing)?\b", re.I)),
    ("collapse", re.compile(r"collaps\w*|seizure|fitting|unconscious|can'?t stand|unable to stand|won'?t stand", re.I)),
    ("cannot_keep_water", re.compile(r"(can'?t|cannot|unable to)\s+keep\s+(water|anything|food)\s+down", re.I)),
    ("blood", re.compile(r"(?<!no )(?<!without )\b(blood(y)?)\b", re.I)),
    # Black, tar-like stool can mean bleeding in the gut (e.g. ulcers in kidney
    # failure). Owners describe colour, not blood: "diarrhea mainly like black colour".
    ("black_stool", re.compile(r"\b(black|tarry|tar[- ]like)\s+(?:\w+\s+){0,2}(stool|stools|poo|poop|faeces|feces|diarrh\w*|motion\w*)|"
                               r"\b(stool|stools|poo|poop|faeces|feces|diarrh\w*|motion\w*)\s+(?:\w+\s+){0,3}(black|tarry|tar[- ]like)\b|"
                               r"\bmela?ena\b", re.I)),
]
_RATE = re.compile(r"(\d{2,3})\s*(breaths|bpm|breaths per minute|breaths a minute)", re.I)
_NEGATED_BLOOD = re.compile(r"\bno\s+blood|\bwithout\s+blood|\bnot\s+bloody", re.I)
_NEGATED_BLACK = re.compile(r"\b(no|not|never)\s+(?:\w+\s+){0,2}(black|tarry)", re.I)

# Resting breathing rate above this is abnormal for dogs and cats (owner-countable).
RESTING_RATE_LIMIT = 40

ROUTINE_CONDITIONS = {"Ear Infections", "Skin Irritations", "Parasites"}

HIGH_FLOOR = 0.70   # risk score shown for a red-flag case at least
LOW_CAP = 0.35      # risk score shown for a routine case at most


def red_flags(p: SymptomPayload) -> list[str]:
    flags: list[str] = []

    def add(key: str) -> None:
        if key not in flags:
            flags.append(key)

    for s in p.symptoms or []:
        key = RED_FLAG_SYMPTOMS.get(str(s).strip().lower())
        if key:
            add(key)
    if p.vomiting_frequency == "persistent":
        add("persistent_vomiting")
    if p.appetite_level == "none" and p.activity_level == "lethargic":
        add("not_eating_lethargic")
    if p.diarrhea_level == "severe":
        add("severe_diarrhoea")

    notes = p.notes or ""
    for key, pattern in _NOTE_PATTERNS:
        if key == "blood" and _NEGATED_BLOOD.search(notes):
            continue
        if key == "black_stool" and _NEGATED_BLACK.search(notes):
            continue
        if pattern.search(notes):
            add(key)
    for m in _RATE.finditer(notes):
        if int(m.group(1)) > RESTING_RATE_LIMIT:
            add("breathing")
    return flags


def is_routine(p: SymptomPayload, top_condition: str | None, flags: list[str]) -> bool:
    if flags or top_condition not in ROUTINE_CONDITIONS:
        return False
    return (
        p.activity_level in ("normal", "mild")
        and p.appetite_level == "normal"
        and p.vomiting_frequency in ("none", "once")
        and p.diarrhea_level in ("none", "mild")
    )


def apply(p: SymptomPayload, risk_level: str, risk_score: float, top_condition: str | None) -> tuple[str, float, list[str], str | None]:
    """Return (risk_level, risk_score, red_flags, triage) after the safety rules."""
    flags = red_flags(p)
    if flags:
        return "high", round(max(risk_score, HIGH_FLOOR), 4), flags, "red_flag"
    if is_routine(p, top_condition, flags):
        return "low", round(min(risk_score, LOW_CAP), 4), flags, "routine"
    return risk_level, risk_score, flags, None
