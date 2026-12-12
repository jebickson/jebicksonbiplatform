import argparse
from getpass import getpass

from sqlalchemy import select

from app.core.db import Session
from app.models import User
from app.schemas import Registration
from app.security import audit, hasher


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("command", choices=["create-admin"])
    parser.add_argument("--email", required=True)
    parser.add_argument("--name", required=True)
    args = parser.parse_args()
    info = Registration(email=args.email, name=args.name, password=getpass("Administrator password: "))
    with Session() as db:
        if db.scalar(select(User).where(User.email == info.email.lower())):
            parser.error("An account with that email already exists.")
        db.add(User(email=info.email.lower(), name=info.name, password_hash=hasher.hash(info.password), role="admin"))
        audit(db, None, "admin.created", email=info.email.lower())
        db.commit()


if __name__ == "__main__":
    main()
