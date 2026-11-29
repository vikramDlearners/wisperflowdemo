"""Family tasks. Viewing a task or its photos needs tasks.view; creating and editing need tasks.create; assigning needs tasks.assign; completing and status updates need tasks.update_own; deleting needs tasks.assign."""

from datetime import date

from fastapi import APIRouter, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser, DbSession
from app.models.membership import FamilyMember
from app.models.task import Task
from app.models.user import User
from app.schemas import TaskAssign, TaskCreate, TaskOut, TaskStatusUpdate, TaskTextIn, TaskTextOut, TaskUpdate
from app.services import tasks as svc
from app.services.permissions import require
from app.services.task_text import parse_task_text

router = APIRouter(prefix="/api/families/{family_id}/tasks", tags=["tasks"])


def _out(task: Task, image_ids: list[str] | None = None, done: svc.Completion | None = None) -> TaskOut:
    return TaskOut(
        created_at=task.created_at,
        completed_at=done.at if done else None,
        completed_by_user_id=done.by_user_id if done else None,
        completed_via=done.via if done else None,
        id=task.id,
        title=task.title,
        description=task.description,
        due_at=task.due_at,
        status=task.status,
        priority=task.priority,
        assigned_to_user_id=task.assigned_to_user_id,
        created_by_user_id=task.created_by_user_id,
        cost=float(task.cost) if task.cost is not None else None,
        image_ids=image_ids or [],
    )


def _one(db: Session, task: Task) -> TaskOut:
    return _out(task, svc.image_ids(db, [task.id])[task.id], svc.completions(db, [task]).get(task.id))


@router.get("", response_model=list[TaskOut])
def list_tasks(family_id: str, db: Session = DbSession, user: User = CurrentUser) -> list[TaskOut]:
    tasks = svc.list_tasks(db, user.id, family_id)
    images = svc.image_ids(db, [t.id for t in tasks])
    done = svc.completions(db, tasks)
    return [_out(t, images[t.id], done.get(t.id)) for t in tasks]


@router.post("/parse-text", response_model=TaskTextOut)
def parse_text(
    family_id: str, body: TaskTextIn, db: Session = DbSession, user: User = CurrentUser
) -> TaskTextOut:
    """Voice mode: read a spoken task into the form (title, notes, due date, urgency, who does it).
    The person is matched only against this family's active members."""
    require(db, user.id, family_id, "tasks.create")
    rows = db.execute(
        select(User.id, User.display_name)
        .join(FamilyMember, FamilyMember.user_id == User.id)
        .where(FamilyMember.family_id == family_id, FamilyMember.status == "active")
        .order_by(User.display_name)
    ).all()
    members = [(uid, name) for uid, name in rows if name]
    return TaskTextOut(**parse_task_text(body.text, body.today or date.today(), members, me_id=user.id))


@router.post("", response_model=TaskOut, status_code=201)
def create_task(
    family_id: str, body: TaskCreate, db: Session = DbSession, user: User = CurrentUser
) -> TaskOut:
    task = svc.create_task(
        db,
        user.id,
        family_id,
        body.title,
        body.description,
        body.due_at,
        body.priority,
        body.assigned_to_user_id,
        body.care_profile_id,
        body.cost,
    )
    return _one(db, task)


@router.get("/{task_id}", response_model=TaskOut)
def get_task(
    family_id: str, task_id: str, db: Session = DbSession, user: User = CurrentUser
) -> TaskOut:
    return _one(db, svc.get_task(db, user.id, family_id, task_id))


@router.patch("/{task_id}", response_model=TaskOut)
def update_task(
    family_id: str, task_id: str, body: TaskUpdate,
    db: Session = DbSession, user: User = CurrentUser,
) -> TaskOut:
    changes = body.model_dump(exclude_unset=True)
    return _one(db, svc.update_task(db, user.id, family_id, task_id, changes))


@router.delete("/{task_id}", status_code=204)
def delete_task(
    family_id: str, task_id: str, db: Session = DbSession, user: User = CurrentUser
) -> Response:
    svc.delete_task(db, user.id, family_id, task_id)
    return Response(status_code=204)


@router.post("/{task_id}/assign", response_model=TaskOut)
def assign_task(
    family_id: str, task_id: str, body: TaskAssign, db: Session = DbSession, user: User = CurrentUser
) -> TaskOut:
    return _one(db, svc.assign_task(db, user.id, family_id, task_id, body.assignee_user_id))


@router.post("/{task_id}/complete", response_model=TaskOut)
def complete_task(
    family_id: str, task_id: str, db: Session = DbSession, user: User = CurrentUser
) -> TaskOut:
    return _one(db, svc.update_task_status(db, user.id, family_id, task_id, "DONE"))


@router.post("/{task_id}/notify", response_model=TaskOut)
def notify_task(
    family_id: str, task_id: str, db: Session = DbSession, user: User = CurrentUser
) -> TaskOut:
    return _one(db, svc.notify_task(db, user.id, family_id, task_id))


@router.patch("/{task_id}/status", response_model=TaskOut)
def update_task_status(
    family_id: str, task_id: str, body: TaskStatusUpdate,
    db: Session = DbSession, user: User = CurrentUser,
) -> TaskOut:
    return _one(db, svc.update_task_status(db, user.id, family_id, task_id, body.status))


@router.get("/{task_id}/images/{image_id}")
def get_task_image(
    family_id: str, task_id: str, image_id: str, db: Session = DbSession, user: User = CurrentUser
) -> Response:
    image = svc.get_image(db, user.id, family_id, task_id, image_id)
    return Response(
        content=image.data, media_type=image.content_type,
        headers={"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"},
    )
