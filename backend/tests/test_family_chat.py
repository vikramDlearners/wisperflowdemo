"""Chat for family members: rule answers, Gemini answers, and who may see what."""

from datetime import date, timedelta

import pytest

from app.core.config import settings
from app.models.appointment import Appointment
from app.models.care_profile import CareProfile
from app.models.dose import MedicineDose
from app.models.medicine import Medicine
from app.models.membership import FamilyMember
from app.models.role import Role
from app.models.task import Task
from app.models.user import User
from app.services import families as families_svc
from app.services import family_chat, understanding
from app.services.adapters import messaging
from app.services.auth import create_auth_session


@pytest.fixture
def home(client, db_session, monkeypatch):
    monkeypatch.setattr(settings, "gemini_api_key", None)
    manager = User(email="m@example.com", display_name="Manager")
    db_session.add(manager)
    db_session.commit()
    family = families_svc.create_family(db_session, manager, "Doe family")
    mother = CareProfile(
        family_id=family.id, display_name="Lakshmi Doe", greeting_name="Amma", timezone="Asia/Kolkata"
    )
    db_session.add(mother)
    db_session.commit()
    db_session.add(Medicine(care_profile_id=mother.id, display_name="Metformin", quantity_remaining=3))
    db_session.add(Task(family_id=family.id, title="Pay the bill", created_by_user_id=manager.id))
    db_session.commit()

    def ask(text, history=(), user=manager):
        headers = {"Authorization": f"Bearer {create_auth_session(db_session, user.id)}"}
        return client.post(
            f"/api/families/{family.id}/chat", json={"text": text, "history": list(history)}, headers=headers
        )

    return {"ask": ask, "db": db_session, "family": family, "mother": mother, "manager": manager}


@pytest.mark.parametrize(
    ("text", "words", "page"),
    [
        ("Did she take her medicines today?", "taken 0 of 1 dose", "medicines.view"),
        ("Which medicines need a refill?", "Metformin: 3 left", "medicines.view"),
        ("What medicines does she take?", "Metformin", "medicines.view"),
        (
            "How many medicines do I need for this next week? Do I need to get? Will there be enough medicine for this week?",
            "Metformin: 1 a day, 7 needed, 3 left. Short by 4.",
            "medicines.view",
        ),
        ("Any upcoming appointments?", "no upcoming appointments", "appointments.view"),
        ("Show open tasks", "Pay the bill", "tasks.view"),
        ("Show my tasks", "You have no open tasks", "tasks.view"),
        ("How is Amma doing?", "Metformin", "overview"),
        ("Any emergencies?", "no open emergencies", "activity.view"),
        ("Who won the match?", "can't answer", None),
        ("hello", "Hello", None),
    ],
)
def test_answers_by_rules(home, text, words, page):
    r = home["ask"](text)
    assert r.status_code == 200, r.text
    body = r.json()
    assert words in body["reply"]
    assert (body["destination"], body["source"]) == (page, "rules")


def test_lists_upcoming_appointments_but_not_cancelled(home):
    for provider, status in (("Dr Rao", "scheduled"), ("Dr Gone", "cancelled")):
        home["db"].add(Appointment(
            family_id=home["family"].id, care_profile_id=home["mother"].id, provider=provider, reason="Review",
            scheduled_date=date.today() + timedelta(days=3), start_time="10:00", status=status,
        ))
    home["db"].commit()
    reply = home["ask"]("next appointment").json()["reply"]
    assert "Dr Rao" in reply and "Dr Gone" not in reply


def test_answers_for_the_parent_that_is_named(home):
    home["db"].add(CareProfile(
        family_id=home["family"].id, display_name="Ravi Doe", greeting_name="Appa", timezone="Asia/Kolkata"
    ))
    home["db"].commit()
    assert "Ravi Doe" in home["ask"]("medicines today for Ravi").json()["reply"]
    history = [{"role": "user", "text": "medicines for Ravi"}, {"role": "assistant", "text": "none"}]
    assert "Ravi Doe" in home["ask"]("and refills?", history).json()["reply"]
    assert "Lakshmi Doe" in home["ask"]("medicines for Lakshmi", history).json()["reply"]


def test_urgent_text_gets_the_fixed_reply_and_never_reaches_gemini(home, monkeypatch):
    monkeypatch.setattr(settings, "gemini_api_key", "test-key")
    monkeypatch.setattr(understanding, "ask_gemini", lambda prompt: pytest.fail("called"))
    assert home["ask"]("she has chest pain").json()["reply"] == family_chat.URGENT_REPLY


def test_gemini_answers_and_only_listed_pages_pass(home, monkeypatch):
    monkeypatch.setattr(settings, "gemini_api_key", "test-key")
    prompts = []

    def fake(prompt):
        prompts.append(prompt)
        return {"reply": " She is fine. ", "destination": "https://evil.example"}

    monkeypatch.setattr(understanding, "ask_gemini", fake)
    out = home["ask"]("how is she").json()
    assert out.pop("conversation_id")  # the exchange is saved (tests/test_family_chat_saved.py)
    assert out.pop("card") is None  # only the month's analysis has a card
    assert out == {"reply": "She is fine.", "destination": None, "source": "ai"}
    assert "Metformin" in prompts[0] and "m@example.com" not in prompts[0]


@pytest.mark.parametrize("bad", [RuntimeError("down"), {}, {"reply": ""}, {"reply": 3}])
def test_rules_answer_when_gemini_cannot(home, monkeypatch, bad):
    monkeypatch.setattr(settings, "gemini_api_key", "test-key")

    def fake(prompt):
        if isinstance(bad, Exception):
            raise bad
        return bad

    monkeypatch.setattr(understanding, "ask_gemini", fake)
    assert home["ask"]("show tasks").json()["source"] == "rules"


def test_hides_what_the_user_may_not_view(home, monkeypatch):
    monkeypatch.setattr(family_chat, "permission_codes_for", lambda *a: {"tasks.view"})
    assert "Pay the bill" in home["ask"]("show tasks").json()["reply"]
    for text in ("medicines today", "next appointment", "how is she"):
        assert home["ask"](text).json()["reply"] == family_chat.NO_ACCESS
    facts = family_chat.collect_facts(home["db"], home["manager"].id, home["family"].id, ["hi"])
    assert set(facts) == {"open_tasks", "open_tasks_count"}


def test_members_only_and_limits(home):
    stranger = User(email="s@example.com", display_name="Stranger")
    home["db"].add(stranger)
    home["db"].commit()
    assert home["ask"]("hi", user=stranger).status_code in (403, 404)
    assert home["ask"]("").status_code == 422
    assert home["ask"]("x" * 1001).status_code == 422
    assert home["ask"]("hi", [{"role": "system", "text": "x"}]).status_code == 422


def test_week_supply_says_enough_when_stock_covers_the_week(home):
    med = home["db"].query(Medicine).filter_by(care_profile_id=home["mother"].id).one()
    med.quantity_remaining = 20
    home["db"].commit()
    reply = home["ask"]("Will there be enough tablets for next week?").json()["reply"]
    assert "needs 7 tablets across 1 medicine" in reply
    assert "20 left. Enough." in reply
    assert "Nothing to buy" in reply


def _add_parent(home, **contact):
    parent_role = home["db"].query(Role).filter_by(family_id=home["family"].id, name="Parent").one()
    user = User(display_name="Lakshmi Doe", **contact)
    home["db"].add(user)
    home["db"].commit()
    home["db"].add(FamilyMember(family_id=home["family"].id, user_id=user.id, role_id=parent_role.id, relationship="mother"))
    home["db"].commit()


@pytest.mark.parametrize(
    ("contact", "how", "outbox"),
    [
        ({"phone": "+919876543210"}, "by WhatsApp and text message (+919876543210)", "whatsapp"),
        ({"email": "amma@example.com"}, "by email (amma@example.com)", "email"),
    ],
)
@pytest.mark.parametrize("text", ["Send Website link to parent", "Send the invite to Amma", "resend mother's sign-in link"])
def test_sends_the_parent_invite_and_gives_the_link(home, monkeypatch, contact, how, outbox, text):
    monkeypatch.setattr(settings, "smtp_host", None)
    boxes = {"whatsapp": messaging._whatsapp_provider.outbox, "email": messaging._email_provider.outbox}
    boxes[outbox].clear()
    _add_parent(home, **contact)
    body = home["ask"](text).json()
    assert body["reply"].startswith(f"Invite sent to Lakshmi Doe {how}. Here is a copy of the link:\n")
    link = body["reply"].rsplit("\n", 1)[1]
    assert link.startswith(settings.parent_invite_base_url + "?token=")
    assert link in boxes[outbox][-1].body
    assert (body["destination"], body["source"]) == ("members.view", "rules")


def test_invite_needs_a_parent_member_and_the_permission(home, monkeypatch):
    assert home["ask"]("Send invite to parent").json()["reply"].startswith("No parent has been added")
    _add_parent(home, phone="+919876543210")
    monkeypatch.setattr(family_chat, "create_parent_invite", _deny)
    assert home["ask"]("Send invite to parent").json()["reply"] == family_chat.NO_ACCESS


def _deny(*_):
    raise family_chat.PermissionDenied("Missing permission: members.manage")


def _health(home, deficiencies="", allergies=""):
    from app.services.profile import get_care_profile_onboarding

    fields = get_care_profile_onboarding(home["db"], home["mother"], create=True)
    fields.deficiencies, fields.allergies = deficiencies, allergies
    home["db"].commit()


def test_food_ideas_use_the_parents_health_notes(home):
    _health(home, deficiencies="Sugar (diabetes), BP", allergies="Peanuts")
    out = home["ask"]("What can Amma eat for breakfast?").json()
    assert out["reply"].startswith("For breakfast, Lakshmi Doe could have ")
    assert "Go easy on sweets, sugary tea and fruit juice and pickles, papad and salty snacks." in out["reply"]
    assert "I kept away from Peanuts, as Lakshmi Doe is allergic." in out["reply"]
    assert "peanut" not in out["reply"].split("\n")[0]
    assert out["destination"] == "care_profile.view"


def test_gemini_gets_the_health_notes_for_food(home, monkeypatch):
    _health(home, deficiencies="BP")
    monkeypatch.setattr(settings, "gemini_api_key", "test-key")
    prompts = []
    monkeypatch.setattr(understanding, "ask_gemini", lambda p: prompts.append(p) or {"reply": "Idli.", "destination": None})
    home["ask"]("Suggest dinner for Amma")
    assert '"conditions": ["BP"]' in prompts[0] and "pickles, papad and salty snacks" in prompts[0]


def test_food_needs_the_profile_permission(home, monkeypatch):
    _health(home, deficiencies="BP")
    monkeypatch.setattr(family_chat, "permission_codes_for", lambda *a: {"dashboard.view"})
    assert home["ask"]("What can Amma eat for lunch?").json()["reply"] == family_chat.NO_ACCESS


def test_counts_missed_doses_over_the_last_30_days(home):
    db, mother = home["db"], home["mother"]
    bp = Medicine(care_profile_id=mother.id, display_name="Amlodipine")
    db.add(bp)
    db.commit()
    metformin = db.query(Medicine).filter_by(display_name="Metformin").one()
    for med, days_ago, status in ((metformin, 2, "missed"), (bp, 2, "not_taken"), (metformin, 5, "missed"),
                                  (metformin, 6, "taken"), (bp, 40, "missed")):
        db.add(MedicineDose(family_id=home["family"].id, care_profile_id=mother.id, medicine_id=med.id,
                            dose_date=date.today() - timedelta(days=days_ago), slot="08:00", status=status,
                            source="chatbot"))
    db.commit()
    body = home["ask"]("Can you check and tell me how many days my parent missed the medicines and what "
                       "medicines my parents missed?").json()
    assert "missed 3 doses on 2 days" in body["reply"]
    assert "- Metformin: 2 times" in body["reply"] and "- Amlodipine: 1 time" in body["reply"]
    assert body["destination"] == "medicines.view"
