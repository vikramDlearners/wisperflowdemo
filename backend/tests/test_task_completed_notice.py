"""A task shows who created and completed it, and its creator hears when someone else completes it."""

import pytest

from app.models.membership import FamilyMember
from app.models.notification import Notification
from app.models.role import Role
from app.models.user import User
from app.services import families as families_svc
from app.services.auth import create_auth_session


@pytest.fixture()
def setup(db_session):
    manager = User(email="manager@example.com", display_name="Priya")
    carer = User(email="carer@example.com", display_name="Deepak")
    db_session.add_all([manager, carer])
    db_session.commit()
    family = families_svc.create_family(db_session, manager, "Doe family")
    roles = {r.name: r for r in db_session.query(Role).filter_by(family_id=family.id)}
    db_session.add(FamilyMember(family_id=family.id, user_id=carer.id, role_id=roles["Caregiver"].id, status="active"))
    db_session.commit()

    def headers(user):
        return {"Authorization": f"Bearer {create_auth_session(db_session, user.id)}"}

    return {
        "db": db_session, "manager": manager, "carer": carer,
        "base": f"/api/families/{family.id}/tasks",
        "as_manager": headers(manager), "as_carer": headers(carer),
    }


def _completed_notices(setup, user):
    return setup["db"].query(Notification).filter_by(recipient_user_id=user.id, type="task.completed").all()


def _new_task(client, setup):
    r = client.post(setup["base"], json={"title": "Buy BP strips", "assigned_to_user_id": setup["carer"].id},
                    headers=setup["as_manager"])
    assert r.status_code == 201, r.text
    return r.json()


def test_completing_someone_elses_task_tells_the_creator(client, setup):
    task = _new_task(client, setup)
    assert task["created_by_user_id"] == setup["manager"].id
    assert task["created_at"] and task["completed_at"] is None

    r = client.post(f"{setup['base']}/{task['id']}/complete", headers=setup["as_carer"])
    assert r.status_code == 200, r.text
    done = r.json()
    assert done["completed_by_user_id"] == setup["carer"].id
    assert done["completed_at"]

    listed = client.get(setup["base"], headers=setup["as_manager"]).json()[0]
    assert listed["completed_by_user_id"] == setup["carer"].id

    [notice] = _completed_notices(setup, setup["manager"])
    assert notice.payload == {"task_id": task["id"], "title": "Buy BP strips", "completed_by": "Deepak"}


def test_completing_your_own_task_sends_nothing(client, setup):
    task = _new_task(client, setup)
    client.patch(f"{setup['base']}/{task['id']}/status", json={"status": "DONE"}, headers=setup["as_manager"])
    assert _completed_notices(setup, setup["manager"]) == []


def test_reopening_clears_the_completion_and_a_second_finish_notifies_again(client, setup):
    task = _new_task(client, setup)
    url = f"{setup['base']}/{task['id']}/status"
    client.patch(url, json={"status": "DONE"}, headers=setup["as_carer"])
    client.patch(url, json={"status": "DONE"}, headers=setup["as_carer"])
    assert len(_completed_notices(setup, setup["manager"])) == 1

    reopened = client.patch(url, json={"status": "OPEN"}, headers=setup["as_carer"]).json()
    assert reopened["completed_at"] is None and reopened["completed_by_user_id"] is None

    client.patch(url, json={"status": "DONE"}, headers=setup["as_carer"])
    assert len(_completed_notices(setup, setup["manager"])) == 2
