"""Weekly sample data for the demo family (synthetic only).

`add_sample_data` gives a family eight weeks of history and two weeks ahead: three more members,
four more medicines with doses and dummy prices, BP and sugar readings, check-ins, "I'm fine" taps, meals, notes for
the parent, appointments with doctor notes, and tasks assigned to the members. Every name and email
is made up. It runs once per family: a second run finds the sample members and changes nothing.
"""

import random
from datetime import date, datetime, time, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.activity import ActivityLog
from app.models.care_circle import MedicalDocument
from app.models.care_profile import CareProfile
from app.models.checkin import ChatMessage, HealthCheckin
from app.models.daily_fine import DailyFine
from app.models.dose import MedicineDose
from app.models.health_note import HealthNote
from app.models.insurance import InsurancePolicy
from app.models.meal import MealLog
from app.models.medicine import Medicine
from app.models.membership import FamilyMember
from app.models.parent_note import ParentNote
from app.models.role import Role
from app.models.task import Task
from app.models.user import User
from app.services import appointments, care, families, insurance, reminders

WEEKS_BACK = 8
MARKER_EMAIL = "priya.sample@example.com"

MEMBERS = [
    ("priya.sample@example.com", "Priya Sample", "daughter", "Caregiver"),
    ("arjun.sample@example.com", "Arjun Sample", "son", "Caregiver"),
    ("meena.sample@example.com", "Meena Sample (helper)", "other", "Viewer"),
]
PARENT_EMAIL = "amma.sample@example.com"

MEDICINES = [
    ("Metformin 500 mg (sample)", "Sugar", "After breakfast and after dinner", ["08:30", "20:30"]),
    ("Amlodipine 5 mg (sample)", "BP", "One in the morning", ["09:00"]),
    ("Atorvastatin 10 mg (sample)", "Cholesterol", "One at night", ["21:00"]),
    ("Calcium + Vitamin D3 (sample)", "Bones", "One after lunch", ["13:30"]),
]

# Dummy prices, so the "next month's medicines" estimate has numbers to work with:
# name -> (price per tablet, tablets in a pack, tablets in stock, days the course still runs or None if ongoing).
MEDICINE_PRICES = {
    "Demo Medicine": (Decimal("4.00"), 30, 30, None),
    "Metformin 500 mg (sample)": (Decimal("2.10"), 60, 18, None),
    "Amlodipine 5 mg (sample)": (Decimal("3.40"), 30, 12, None),
    "Atorvastatin 10 mg (sample)": (Decimal("7.80"), 30, 25, None),
    "Calcium + Vitamin D3 (sample)": (Decimal("9.50"), 15, 6, 14),
}

# Dummy insurance. Days are counted from today: renews in, last renewed ago. "parent" covers the parent,
# None is a family policy. The responsible person is a MEMBERS email, or None for the caregiver.
INSURANCE = [
    dict(policy_type="health", insurer="Sample Health Assurance", plan_name="Senior Citizen Care (sample)",
         policy_number="SAMPLE-HLT-100231", sum_insured=Decimal("500000"), premium=Decimal("32400"),
         premium_frequency="yearly", renews_in=24, renewed_ago=341, years=4, cover="parent",
         agent_name="Ravi Sample (agent)", agent_phone="+91 90000 00011", helpline="1800-000-0001",
         notes="Cashless at network hospitals. Waiting period for knee surgery is over.",
         responsible="priya.sample@example.com"),
    dict(policy_type="health", insurer="Sample General Insurance", plan_name="Super Top-up 10L (sample)",
         policy_number="SAMPLE-TOP-558812", sum_insured=Decimal("1000000"), premium=Decimal("8900"),
         premium_frequency="yearly", renews_in=140, renewed_ago=225, years=2, cover="parent",
         agent_name=None, agent_phone=None, helpline="1800-000-0002",
         notes="Pays after the first 5 lakh of a claim. Use with the main health policy.",
         responsible=None),
    dict(policy_type="accident", insurer="Sample Shield Insurance", plan_name="Personal Accident (sample)",
         policy_number="SAMPLE-PA-20417", sum_insured=Decimal("200000"), premium=Decimal("1200"),
         premium_frequency="yearly", renews_in=355, renewed_ago=10, years=3, cover="parent",
         agent_name=None, agent_phone=None, helpline="1800-000-0003",
         notes="Covers falls and fractures, including hospital stay.",
         responsible="arjun.sample@example.com"),
    dict(policy_type="critical_illness", insurer="Sample Life & Health", plan_name="Family Critical Care (sample)",
         policy_number="SAMPLE-CI-77310", sum_insured=Decimal("1500000"), premium=Decimal("2150"),
         premium_frequency="quarterly", renews_in=45, renewed_ago=47, years=1, cover=None,
         agent_name="Lakshmi Sample (agent)", agent_phone="+91 90000 00022", helpline="1800-000-0004",
         notes="Family policy. Pays a lump sum on diagnosis of a listed illness.",
         responsible=None),
]

TASKS = [
    ("Pick up medicine refill", Decimal("640.00")),
    ("Book the blood test", None),
    ("Call Amma in the evening", None),
    ("Buy fruits and vegetables", Decimal("350.00")),
    ("Pay the electricity bill", Decimal("1200.00")),
    ("Take Amma for a walk", None),
    ("Check the BP machine battery", Decimal("90.00")),
    ("Sort the weekly pill box", None),
    ("Bring the old reports to the clinic", None),
]

VISITS = [
    (-53, "Dr Rao (sample)", "Sugar checkup", "Fasting sugar 168. Sugar is there. Continue Metformin."),
    (-39, "City Eye Clinic (sample)", "Eye check", "Mild cataract, review in 6 months."),
    (-25, "Dr Rao (sample)", "BP follow-up", "Doctor said BP is high. Start Amlodipine 5 mg. Less salt."),
    (-11, "Dr Iyer (sample)", "Knee pain", "Low vitamin D. Start supplements, light exercise."),
    (4, "Dr Rao (sample)", "Monthly checkup", None),
    (12, "Sample Diagnostics", "HbA1c blood test", None),
]

# The sample medical file: text-only documents (no file bytes) that match the visits and medicines above, so
# search works ("When was the last HbA1c?"). Each is (kind, title, days from today, the words the file holds,
# one fact per line as a scan would be read). The insurance paper's number matches the policy in INSURANCE.
DOCUMENTS = [
    ("discharge", "Discharge summary — Sample City Hospital (sample)", -168,
     "Admitted for giddiness and high BP\n"
     "Diagnosis: Hypertension, Type 2 diabetes mellitus\n"
     "BP on discharge 150/92 mmHg\n"
     "Advice: start Amlodipine 5 mg once daily, continue Metformin 500 mg twice daily\n"
     "Review in 2 weeks"),
    ("prescription", "Prescription — Dr Rao, sugar (sample)", -53,
     "Metformin 500 mg, one after breakfast and one after dinner\n"
     "Diagnosis: Type 2 diabetes mellitus\n"
     "Advice: less sugar, walk 20 minutes daily\n"
     "Review after HbA1c test"),
    ("lab", "HbA1c and lipid profile — Sample Diagnostics (sample)", -52,
     "HbA1c 7.4 %\n"
     "Fasting blood sugar 168 mg/dL\n"
     "Total cholesterol 212 mg/dL\n"
     "LDL cholesterol 138 mg/dL\n"
     "HDL cholesterol 44 mg/dL\n"
     "Triglycerides 180 mg/dL"),
    ("scan", "Eye examination — City Eye Clinic (sample)", -39,
     "Both eyes: early (immature) cataract\n"
     "Intraocular pressure normal\n"
     "Advice: review in 6 months, no surgery needed now"),
    ("prescription", "Prescription — Dr Rao, BP (sample)", -25,
     "Amlodipine 5 mg, one in the morning\n"
     "Atorvastatin 10 mg, one at night\n"
     "Continue Metformin 500 mg twice daily\n"
     "Diagnosis: Hypertension\n"
     "Advice: reduce salt"),
    ("lab", "Vitamin D and bone profile — Sample Diagnostics (sample)", -12,
     "Vitamin D (25-OH) 14 ng/mL (low)\n"
     "Serum calcium 8.6 mg/dL\n"
     "Serum phosphorus 3.2 mg/dL\n"
     "Advice: start Calcium with Vitamin D3"),
    ("prescription", "Prescription — Dr Iyer, knee (sample)", -11,
     "Calcium + Vitamin D3, one after lunch\n"
     "Diagnosis: Low vitamin D, knee pain\n"
     "Advice: light exercise, physiotherapy"),
    ("insurance", "Policy schedule — Sample Health Assurance (sample)", -341,
     "Senior Citizen Care (sample)\n"
     "Policy number SAMPLE-HLT-100231\n"
     "Sum insured Rs 5,00,000\n"
     "Cashless at network hospitals\n"
     "Waiting period for knee surgery is over"),
    ("lab", "HbA1c follow-up — Sample Diagnostics (sample)", -5,
     "HbA1c 6.9 %\n"
     "Fasting blood sugar 142 mg/dL\n"
     "Advice: sugar better controlled, continue Metformin"),
]

FEELINGS = [
    "Feeling good today", "Slight knee pain in the morning", "Slept well", "A little tired",
    "Feeling fresh after the walk", "Mild headache, better after rest", "All fine",
]
NOTES = [
    "Remind Amma to drink more water",
    "Amma likes ragi dosa for breakfast",
    "Keep the evening walk to 20 minutes",
    "Ask the doctor about the knee pain",
    "Amma wants to visit the temple on Sunday",
    "New BP machine is in the cupboard",
    "Less salt in dinner this week",
    "Video call with the grandchildren on Saturday",
]
MEALS = {
    "breakfast": ["Idli and sambar", "Ragi dosa", "Upma", "Oats with milk"],
    "lunch": ["Rice, dal and beans poriyal", "Chapati and vegetable curry", "Curd rice and salad"],
    "dinner": ["Chapati and dal", "Vegetable soup and dosa", "Millet khichdi"],
}


def _at(day: date, hhmm: str, tz: ZoneInfo) -> datetime:
    return datetime.combine(day, time.fromisoformat(hhmm), tz)


def _role(db: Session, family_id: str, name: str) -> Role:
    return db.execute(select(Role).where(Role.family_id == family_id, Role.name == name)).scalar_one()


def _log(db, family_id, actor_id, action, kind, object_id, at, meta=None) -> None:
    db.add(ActivityLog(family_id=family_id, actor_id=actor_id, action=action, object_type=kind,
                       object_id=object_id, created_at=at, metadata_json=meta))


def _members(db: Session, owner: User, profile: CareProfile) -> tuple[list[User], User]:
    people = []
    for email, name, relationship, role in MEMBERS:
        families.add_member(db, owner.id, profile.family_id, email, _role(db, profile.family_id, role).id,
                            display_name=name, relationship=relationship)
        people.append(db.execute(select(User).where(User.email == email)).scalar_one())
    if profile.linked_member_id is None and profile.linked_user_id is None:
        families.add_member(db, owner.id, profile.family_id, PARENT_EMAIL, _role(db, profile.family_id, "Parent").id,
                            display_name=profile.display_name, relationship="mother", care_profile_id=profile.id)
        parent = db.execute(select(User).where(User.email == PARENT_EMAIL)).scalar_one()
        profile.linked_user_id = parent.id
        db.commit()
    else:
        parent = db.get(User, profile.linked_user_id) if profile.linked_user_id else owner
    return people, parent


def _medicines(db: Session, owner: User, profile: CareProfile) -> list[tuple[str, list[str]]]:
    """The sample medicines, made if missing, priced if they have no price yet. Safe to run again."""
    have = {m.display_name: m for m in db.execute(
        select(Medicine).where(Medicine.care_profile_id == profile.id)).scalars()}
    made = []
    for name, purpose, how, times in MEDICINES:
        med = have.get(name)
        if med is None:
            med = care.create_medicine(db, owner.id, profile.family_id, profile.id, name, instructions_text=how)
            med.purpose = purpose
            reminders.set_reminder_times(db, owner.id, profile.family_id, med.id, times)
            have[name] = med
        made.append((med.id, times))
    today = datetime.now(ZoneInfo(profile.timezone or "Asia/Kolkata")).date()
    for name, (price, pack, stock, course_days) in MEDICINE_PRICES.items():
        med = have.get(name)
        if med is None or med.unit_price is not None:
            continue
        med.quantity_remaining = stock
        changes = {"unit_price": price, "total_medicine_count": pack}
        if course_days is not None:
            changes["take_until"] = today + timedelta(days=course_days)
        care.update_medicine(db, owner.id, profile.family_id, med.id, changes)
    db.commit()
    return made


def add_medicine_prices(db: Session, owner: User, profile: CareProfile) -> None:
    """Give a family that already has the sample data the newer sample medicines and their prices."""
    _medicines(db, owner, profile)


def _insurance(db: Session, owner: User, profile: CareProfile) -> None:
    """The sample policies, each made only if its policy number is not there yet. Safe to run again."""
    have = set(db.execute(select(InsurancePolicy.policy_number)
                          .where(InsurancePolicy.family_id == profile.family_id)).scalars())
    today = datetime.now(ZoneInfo(profile.timezone or "Asia/Kolkata")).date()
    for p in INSURANCE:
        if p["policy_number"] in have:
            continue
        responsible = owner if p["responsible"] is None else db.execute(
            select(User).where(User.email == p["responsible"])).scalar_one_or_none() or owner
        values = {k: v for k, v in p.items()
                  if k not in ("renews_in", "renewed_ago", "years", "cover", "responsible")}
        values.update(care_profile_id=profile.id if p["cover"] == "parent" else None,
                      renewal_date=today + timedelta(days=p["renews_in"]),
                      start_date=today - timedelta(days=p["renewed_ago"] + 365 * (p["years"] - 1)),
                      responsible_user_id=responsible.id)
        policy = insurance.create_policy(db, owner.id, profile.family_id, values)
        policy.last_renewed_on = today - timedelta(days=p["renewed_ago"])
    db.commit()


def add_insurance(db: Session, owner: User, profile: CareProfile) -> None:
    """Give a family that already has the sample data the sample insurance policies."""
    _insurance(db, owner, profile)


def _medical_documents(db: Session, owner: User, profile: CareProfile) -> None:
    """The sample medical file: prescriptions, lab reports, a scan, a discharge summary and an insurance
    paper, each made only if its title is not there yet. Safe to run again."""
    have = set(db.execute(select(MedicalDocument.title)
                          .where(MedicalDocument.care_profile_id == profile.id)).scalars())
    tz = ZoneInfo(profile.timezone or "Asia/Kolkata")
    today = datetime.now(tz).date()
    for kind, title, offset, text in DOCUMENTS:
        if title in have:
            continue
        doc_date = today + timedelta(days=offset)
        created = min(_at(doc_date, "11:00", tz), datetime.now(tz))
        doc = MedicalDocument(family_id=profile.family_id, care_profile_id=profile.id, kind=kind,
                              title=title, doc_date=doc_date, text=text, uploaded_by_user_id=owner.id,
                              created_at=created)
        db.add(doc)
        db.flush()
        _log(db, profile.family_id, owner.id, "medical_file.added", "medical_document", doc.id, created,
             {"kind": kind})
    db.commit()


def add_medical_documents(db: Session, owner: User, profile: CareProfile) -> None:
    """Give a family that already has the sample data the sample medical file."""
    _medical_documents(db, owner, profile)


def _daily(db, rnd, profile, parent, owner, medicines, days, tz) -> None:
    for i, day in enumerate(days):
        recent = i >= len(days) - 14
        for med_id, times in medicines:
            for slot in times:
                roll = rnd.random()
                miss = 0.16 if recent and slot == "20:30" else 0.07
                status = "not_taken" if roll < miss else "skipped" if roll < miss + 0.03 else "taken"
                db.add(MedicineDose(family_id=profile.family_id, care_profile_id=profile.id, medicine_id=med_id,
                                    dose_date=day, slot=slot, status=status, source="chatbot",
                                    recorded_at=_at(day, slot, tz) + timedelta(minutes=rnd.randint(5, 50)),
                                    recorded_by_user_id=parent.id))
        if rnd.random() < 0.85:
            feeling = rnd.choice(FEELINGS)
            checkin = HealthCheckin(family_id=profile.family_id, care_profile_id=profile.id,
                                    parent_user_id=parent.id, checkin_date=day, step="done", health_text=feeling,
                                    urgent=rnd.random() < 0.04, started_at=_at(day, "08:00", tz),
                                    updated_at=_at(day, "08:10", tz))
            db.add(checkin)
            db.flush()
            for seq, (sender, text) in enumerate([("bot", "Good morning! How are you feeling today?"),
                                                  ("parent", feeling)], start=1):
                db.add(ChatMessage(checkin_id=checkin.id, sender=sender, text=text, language="en", seq=seq,
                                   created_at=_at(day, "08:00", tz) + timedelta(minutes=seq)))
            for meal, hhmm in (("breakfast", "09:30"), ("lunch", "13:30"), ("dinner", "20:00")):
                db.add(MealLog(family_id=profile.family_id, care_profile_id=profile.id, checkin_id=checkin.id,
                               log_date=day, meals=meal, text=rnd.choice(MEALS[meal]),
                               recorded_at=_at(day, hhmm, tz), recorded_by_user_id=parent.id))
        if rnd.random() < 0.7:
            db.add(DailyFine(family_id=profile.family_id, care_profile_id=profile.id, day=day,
                             asked_at=_at(day, "10:00", tz), fine_at=_at(day, "10:05", tz)))
        if i % 2 == 0:
            top = 128 + (i // 7) * 2 + rnd.randint(-4, 6)
            low = 80 + rnd.randint(-3, 6)
            db.add(HealthNote(family_id=profile.family_id, care_profile_id=profile.id, kind="reading", label="bp",
                              value=f"{top}/{low}", value_num=top, value_num2=low, source="family",
                              source_text=f"BP {top}/{low}", recorded_by_user_id=owner.id,
                              recorded_at=_at(day, "07:30", tz)))
        if i % 3 == 0:
            sugar = rnd.randint(125, 190)
            db.add(HealthNote(family_id=profile.family_id, care_profile_id=profile.id, kind="reading",
                              label="sugar", value=str(sugar), value_num=sugar, source="chat",
                              source_text=f"Sugar {sugar}", recorded_by_user_id=parent.id,
                              recorded_at=_at(day, "07:45", tz)))
    db.commit()


def _visits(db, owner, profile, people, today, tz) -> None:
    for offset, provider, reason, doctor_notes in VISITS:
        day = today + timedelta(days=offset)
        before = set(db.execute(select(HealthNote.id).where(HealthNote.care_profile_id == profile.id)).scalars())
        made = appointments.create_appointment(
            db, owner.id, profile.family_id, profile.id, day, "10:30", provider, reason,
            notes="Carry the old reports (sample)", location="Sample Clinic, MG Road", fee=Decimal("500.00"),
            doctor_notes=doctor_notes, responsible_user_id=people[offset % 2].id,
        )
        if offset < 0:
            made.status = "completed"
        booked = min(_at(day - timedelta(days=10), "18:00", tz), datetime.now(tz))
        for row in db.execute(select(ActivityLog).where(ActivityLog.object_id == made.id)).scalars():
            row.created_at = booked
        for note in db.execute(select(HealthNote).where(HealthNote.care_profile_id == profile.id)).scalars():
            if note.id not in before:
                note.recorded_at = _at(day, "11:00", tz)
    db.commit()


def _tasks(db, rnd, owner, profile, people, today, tz) -> None:
    assignees = [owner, *people]
    week_start = today - timedelta(days=today.weekday())
    for week in range(-WEEKS_BACK, 2):
        start = week_start + timedelta(weeks=week)
        for n in range(3):
            title, cost = TASKS[(week * 3 + n) % len(TASKS)]
            who = assignees[(week + n) % len(assignees)]
            created = min(_at(start, "09:00", tz) + timedelta(days=n), datetime.now(tz))
            due = created + timedelta(days=rnd.randint(1, 4))
            done = due.date() < today and rnd.random() < 0.85
            task = Task(family_id=profile.family_id, care_profile_id=profile.id, title=title,
                        description="Sample task", assigned_to_user_id=who.id, due_at=due,
                        priority="high" if n == 0 else "normal", cost=cost,
                        status="DONE" if done else ("IN_PROGRESS" if week == 0 and n == 0 else "OPEN"),
                        created_by_user_id=owner.id, created_at=created, updated_at=created)
            db.add(task)
            db.flush()
            _log(db, profile.family_id, owner.id, "task.created", "task", task.id, created, {"title": title})
            _log(db, profile.family_id, owner.id, "task.assigned", "task", task.id, created, {"assignee": who.id})
            if done:
                finished = due - timedelta(hours=rnd.randint(1, 20))
                task.updated_at = finished
                _log(db, profile.family_id, who.id, "task.status_changed", "task", task.id, finished,
                     {"status": "DONE"})
    db.commit()


def _notes(db, owner, profile, people, today, tz) -> None:
    writers = [owner, *people]
    for week in range(WEEKS_BACK):
        day = today - timedelta(weeks=week, days=2)
        db.add(ParentNote(family_id=profile.family_id, care_profile_id=profile.id,
                          created_by_user_id=writers[week % len(writers)].id, text=NOTES[week % len(NOTES)],
                          created_at=_at(day, "18:00", tz)))
    db.commit()


def add_sample_data(db: Session, owner: User, profile: CareProfile) -> bool:
    """Add the weekly sample data to `profile`'s family. Returns False when it is already there."""
    if db.execute(select(User).where(User.email == MARKER_EMAIL)).scalar_one_or_none() is not None:
        return False
    tz = ZoneInfo(profile.timezone or "Asia/Kolkata")
    today = datetime.now(tz).date()
    rnd = random.Random(7)
    people, parent = _members(db, owner, profile)
    medicines = _medicines(db, owner, profile)
    days = [today - timedelta(days=d) for d in range(WEEKS_BACK * 7, 0, -1)]
    _daily(db, rnd, profile, parent, owner, medicines, days, tz)
    _visits(db, owner, profile, people, today, tz)
    _tasks(db, rnd, owner, profile, people, today, tz)
    _notes(db, owner, profile, people, today, tz)
    _insurance(db, owner, profile)
    _medical_documents(db, owner, profile)
    return True
