"""Demo seed data (synthetic only). Run after migrations: `python -m app.seed` from the backend folder.

Creates one demo caregiver, one family, one parent care profile and one medicine, then adds eight weeks
of sample data (app/sample_data.py). Safe to re-run: each part is skipped when it is already there.
"""

from sqlalchemy import select

from app.core.db import SessionLocal
from app.models.care_profile import CareProfile
from app.models.family import Family
from app.models.user import User
from app.sample_data import add_insurance, add_medical_documents, add_medicine_prices, add_sample_data
from app.services import care
from app.services import families

DEMO_EMAIL = "demo.caregiver@example.com"
DEMO_NAME = "Demo Caregiver"


def seed() -> None:
    db = SessionLocal()
    try:
        existing = db.execute(select(User).where(User.email == DEMO_EMAIL)).scalar_one_or_none()
        if existing is not None:
            family = db.execute(
                select(Family).where(Family.created_by_user_id == existing.id).order_by(Family.created_at)
            ).scalars().first()
            profile = family and db.execute(
                select(CareProfile).where(CareProfile.family_id == family.id).order_by(CareProfile.created_at)
            ).scalars().first()
            if profile is None:
                print("Demo user has no family; nothing to do.")
            elif add_sample_data(db, existing, profile):
                print(f"Added weekly sample data to family {family.id}.")
            else:
                add_medicine_prices(db, existing, profile)
                add_insurance(db, existing, profile)
                add_medical_documents(db, existing, profile)
                print("Demo data already present; made sure the sample medicines have prices and the sample insurance and medical file are there.")
            return
        caregiver = User(email=DEMO_EMAIL, display_name=DEMO_NAME)
        db.add(caregiver)
        db.commit()

        family = families.create_family(db, caregiver, "Demo Family")
        profile = care.create_care_profile(
            db, caregiver.id, family.id, "Demo Parent", "Amma", "en", "Asia/Kolkata"
        )
        care.create_medicine(
            db,
            caregiver.id,
            family.id,
            profile.id,
            "Demo Medicine",
            instructions_text="Take after breakfast (synthetic example)",
            quantity_remaining=30,
        )
        add_sample_data(db, caregiver, profile)
        print(f"Seeded family {family.id} with care profile {profile.id} and weekly sample data.")
    finally:
        db.close()


if __name__ == "__main__":
    seed()
