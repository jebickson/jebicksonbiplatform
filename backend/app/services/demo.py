from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.core.config import DEMO_OWNER, ROOT, settings
from app.core.db import Session
from app.etl import extract, load_dataset, transform
from app.models import Dataset, User
from app.security import DB

DEMO_FILE = "synthetic-business-sales.csv"
DEMO_NAME = "Retail operations · Public synthetic demo"


def demo_dataset(db):
    return db.scalar(
        select(Dataset).join(User, User.id == Dataset.owner_id).where(
            User.email == DEMO_OWNER, Dataset.filename == DEMO_FILE,
            Dataset.name == DEMO_NAME, Dataset.synthetic.is_(True)
        )
    )


def public_dataset(db: DB):
    if not settings.demo_enabled:
        raise HTTPException(404, "The public demo is disabled.")
    dataset = demo_dataset(db)
    if not dataset:
        raise HTTPException(503, "The synthetic demo dataset is unavailable.")
    return dataset


def seed_public_demo():
    if not settings.demo_enabled:
        return
    with Session() as db:
        if demo_dataset(db):
            return
        try:
            owner = db.scalar(select(User).where(User.email == DEMO_OWNER).with_for_update())
            if owner is None:
                owner = User(email=DEMO_OWNER, name="Public demo data", role="viewer", password_hash="!")
                db.add(owner)
                db.flush()
            elif demo_dataset(db):
                return
            source = ROOT / "datasets" / DEMO_FILE
            raw, _ = extract(source.read_bytes(), source.name, {})
            records, stats, quality = transform(raw)
            load_dataset(db, owner.id, source.name, DEMO_NAME, records, stats, quality, synthetic=True)
            db.commit()
        except IntegrityError:
            db.rollback()
            if not demo_dataset(db):
                raise
