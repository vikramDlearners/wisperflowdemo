"""A report or an appointment that says what the parent has ("Sugar is there", "Doctor said BP is high") is kept
as a health note and written onto the parent profile, where food advice in chat finds it."""

from datetime import date, datetime, timedelta, timezone

import pytest
from sqlalchemy import select

from app.models.health_note import HealthNote
from app.services import appointments as appt
from app.services import checkin as engine
from app.services import health_notes as hn
from app.services import medical_file as mf
from app.services.profile import get_care_profile_onboarding

from tests.test_checkin_engine import NOW, offline, world, no_meal_questions  # noqa: F401
from tests.test_parent_invites import email, family_setup  # noqa: F401


def _fields(db, w):
    return get_care_profile_onboarding(db, w["profile"])


def _conditions(db, w):
    rows = db.execute(select(HealthNote).where(HealthNote.kind == "condition")).scalars()
    return {(n.label, n.source) for n in rows}


def _appointment(db, w, notes="", doctor_notes=None):
    return appt.create_appointment(
        db, w["manager"].id, w["family_id"], w["profile"].id, date.today() + timedelta(days=3), "10:00",
        "Dr Rao", "Checkup", notes, doctor_notes=doctor_notes,
    )


@pytest.mark.parametrize(
    "words, expected",
    [
        ("Sugar is there", ["Sugar (diabetes)"]),
        ("Sugar is there, continue Metformin", ["Sugar (diabetes)"]),
        ("BP is there and sugar is there, review in a month", ["Sugar (diabetes)", "BP"]),
        ("Is there sugar, or is it sugar-free?", []),
        ("K/C/O DM, HTN", ["Sugar (diabetes)", "BP"]),
        ("Diagnosis: Hypertension", ["BP"]),
        ("Low vitamin D, start supplements", ["Low vitamin D"]),
        ("Is there sugar in this sweet?", []),
        ("Can I eat kheer, it has sugar", []),
    ],
)
def test_how_records_and_doctors_write_it(words, expected):
    assert [f.label for f in hn.read_notes(words) if f.kind == "condition"] == expected


def test_report_text_goes_to_the_profile(db_session, world):
    mf.add_document(db_session, world["manager"].id, world["family_id"], world["profile"].id, kind="lab",
                    title="Blood test", doc_date=None, text="Sugar is there. FBS 180 mg/dL", data=None, mime=None,
                    file_name=None, now=NOW)
    assert _conditions(db_session, world) == {("Sugar (diabetes)", "report")}
    fields = _fields(db_session, world)
    assert fields.deficiencies == "Sugar (diabetes)"
    assert "from a report: Sugar (diabetes)" in fields.notes


def test_appointment_notes_add_to_what_is_known(db_session, world):
    _appointment(db_session, world, notes="Sugar is there")
    made = _appointment(db_session, world)
    appt.update_appointment(db_session, world["manager"].id, made.id, {"doctor_notes": "Doctor said BP is high"})

    assert _conditions(db_session, world) == {("Sugar (diabetes)", "appointment"), ("BP", "appointment")}
    fields = _fields(db_session, world)
    assert fields.deficiencies == "Sugar (diabetes), BP"
    assert fields.notes.count("from an appointment") == 2
    assert hn.health_summary(db_session, world["profile"]).groups == ["tip_sugar", "tip_bp"]


def test_note_is_dated_on_the_parents_day(db_session, world):
    late_evening_utc = datetime(2026, 11, 29, 20, 0, tzinfo=timezone.utc)
    hn.note_text(db_session, world["profile"], "Sugar is there", "report", "Sugar is there",
                 world["manager"].id, late_evening_utc)
    db_session.commit()
    assert _fields(db_session, world).notes.startswith("30 Nov 2026, from a report")


def test_profile_keeps_what_the_family_wrote(db_session, world):
    fields = get_care_profile_onboarding(db_session, world["profile"], create=True)
    fields.deficiencies, fields.notes = "Sugar problem", "Walks every morning"
    db_session.commit()

    _appointment(db_session, world, doctor_notes="K/C/O DM, HTN")
    fields = _fields(db_session, world)
    assert fields.deficiencies == "Sugar problem, BP"
    assert fields.notes.startswith("Walks every morning\n")


def test_same_condition_twice_is_noted_once(db_session, world):
    _appointment(db_session, world, notes="Sugar is there")
    _appointment(db_session, world, notes="Sugar is there")
    fields = _fields(db_session, world)
    assert fields.deficiencies == "Sugar (diabetes)"
    assert fields.notes.count("Sugar") == 1


def test_nothing_said_changes_nothing(db_session, world):
    _appointment(db_session, world, notes="Bring the old file")
    assert _conditions(db_session, world) == set()
    assert _fields(db_session, world) is None or not _fields(db_session, world).deficiencies


def test_food_ideas_in_chat_use_the_doctor_note(db_session, world):
    _appointment(db_session, world, doctor_notes="Doctor said sugar is there")
    engine.start_or_resume(db_session, world["ctx"], NOW)
    turn = engine.handle_parent_text(db_session, world["ctx"], "What can I eat for breakfast?", NOW)
    said = " ".join(turn.bot_messages).lower()
    assert "sugar" in said, turn.bot_messages
