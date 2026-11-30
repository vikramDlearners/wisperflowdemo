"""The demo seed's sample data: members with tasks, appointments, notes, and something in every week."""

from datetime import datetime, timedelta, timezone

from sqlalchemy import select

from app.models.appointment import Appointment
from app.models.care_circle import MedicalDocument
from app.models.health_note import HealthNote
from app.models.medicine import Medicine
from app.models.membership import FamilyMember
from app.models.parent_note import ParentNote
from app.models.task import Task
from app.models.user import User
from app.sample_data import WEEKS_BACK, add_insurance, add_medical_documents, add_medicine_prices, add_sample_data
from app.services import care, families, insurance, medical_file, tasks
from app.services.dashboard import build_family_dashboard
from app.services.health_notes import health_summary
from app.services.weekly_summary import build_week


def _family(db):
    owner = User(email="owner@example.com", display_name="Owner")
    db.add(owner)
    db.commit()
    family = families.create_family(db, owner, "Sample Family")
    profile = care.create_care_profile(db, owner.id, family.id, "Parent", "Amma", "en", "Asia/Kolkata")
    return owner, family, profile


def test_every_past_week_has_data(db_session):
    owner, family, profile = _family(db_session)
    assert add_sample_data(db_session, owner, profile)
    now = datetime.now(timezone.utc)
    for back in range(WEEKS_BACK):
        week = build_week(db_session, profile, now, end=(now - timedelta(weeks=back, days=1)).date())
        assert week.taken > 0 and week.checkin_days > 0 and week.fine_days > 0, back
        readings = db_session.execute(select(HealthNote.label).where(
            HealthNote.kind == "reading",
            HealthNote.recorded_at >= now - timedelta(weeks=back + 1, days=1),
            HealthNote.recorded_at < now - timedelta(weeks=back, days=1),
        )).scalars().all()
        assert {"bp", "sugar"} <= set(readings), back


def test_members_get_tasks_and_finish_some(db_session):
    owner, family, profile = _family(db_session)
    add_sample_data(db_session, owner, profile)
    members = db_session.execute(select(FamilyMember).where(FamilyMember.family_id == family.id)).scalars().all()
    assert len(members) == 5
    rows = tasks.list_tasks(db_session, owner.id, family.id)
    assert {t.assigned_to_user_id for t in rows} == {m.user_id for m in members if m.relationship != "mother"}
    done = [t for t in rows if t.status == "DONE"]
    assert done and set(tasks.completions(db_session, rows)) == {t.id for t in done}
    assert any(t.status == "OPEN" for t in rows)


def test_appointments_notes_and_health(db_session):
    owner, family, profile = _family(db_session)
    add_sample_data(db_session, owner, profile)
    visits = db_session.execute(select(Appointment).where(Appointment.family_id == family.id)).scalars().all()
    assert {v.status for v in visits} == {"completed", "scheduled"}
    assert db_session.execute(select(ParentNote)).scalars().all()
    assert {"Sugar (diabetes)", "BP"} <= set(health_summary(db_session, profile).conditions)


def test_second_run_adds_nothing(db_session):
    owner, family, profile = _family(db_session)
    add_sample_data(db_session, owner, profile)
    count = len(db_session.execute(select(Task)).scalars().all())
    assert not add_sample_data(db_session, owner, profile)
    assert len(db_session.execute(select(Task)).scalars().all()) == count


def test_next_month_medicine_cost_can_be_estimated(db_session):
    owner, family, profile = _family(db_session)
    add_sample_data(db_session, owner, profile)
    estimate = build_family_dashboard(db_session, family.id, profile.id)["next_month_estimate"]
    assert estimate["unpriced_count"] == 0
    assert estimate["amount"] > 0
    by_name = {i["display_name"]: i for i in estimate["items"]}
    assert by_name["Calcium + Vitamin D3 (sample)"]["days_needed"] < estimate["days"]


def test_older_sample_family_gets_prices(db_session):
    owner, family, profile = _family(db_session)
    add_sample_data(db_session, owner, profile)
    for med in db_session.execute(select(Medicine)).scalars():
        med.unit_price = None
    db_session.commit()
    add_medicine_prices(db_session, owner, profile)
    names = [m.display_name for m in db_session.execute(select(Medicine)).scalars()]
    assert len(names) == len(set(names)) == 4
    assert build_family_dashboard(db_session, family.id, profile.id)["next_month_estimate"]["unpriced_count"] == 0


def test_sample_family_has_a_medical_file_and_search_finds_the_latest_hba1c(db_session):
    owner, family, profile = _family(db_session)
    add_sample_data(db_session, owner, profile)
    docs = db_session.execute(
        select(MedicalDocument).where(MedicalDocument.care_profile_id == profile.id)).scalars().all()
    assert {"prescription", "lab", "scan", "discharge", "insurance"} <= {d.kind for d in docs}
    found = medical_file.search(db_session, owner.id, family.id, profile.id, "When was the last HbA1c?")
    assert found and found[0]["doc"].title.startswith("HbA1c follow-up")

    before = len(docs)
    add_medical_documents(db_session, owner, profile)
    assert len(db_session.execute(
        select(MedicalDocument).where(MedicalDocument.care_profile_id == profile.id)).scalars().all()) == before


def test_sample_family_has_insurance_and_reseeding_adds_no_copies(db_session):
    owner, family, profile = _family(db_session)
    add_sample_data(db_session, owner, profile)
    add_insurance(db_session, owner, profile)
    policies = insurance.list_policies(db_session, owner.id, family.id)
    assert len(policies) == 4
    assert {p.policy_type for p in policies} == {"health", "accident", "critical_illness"}
    today = datetime.now(timezone.utc).date()
    assert (policies[0].renewal_date - today).days <= 30
    assert all(p.premium and p.sum_insured and p.last_renewed_on for p in policies)
