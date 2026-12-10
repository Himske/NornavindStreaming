import argparse

from dotenv import load_dotenv
from sqlalchemy import select

from app.database.session import SessionLocal, verify_database_revision
from app.models.user import User
from app.services.admin import grant_admin


def main() -> None:
    parser = argparse.ArgumentParser(description="Grant the admin role to an existing user.")
    parser.add_argument("username", help="Exact username of the existing account")
    args = parser.parse_args()
    load_dotenv()
    verify_database_revision()
    with SessionLocal() as session:
        user = session.scalar(select(User).where(User.username == args.username))
        if user is None:
            parser.exit(1, "User not found; no changes made.\n")
        grant_admin(session, user.id)
        print(f"Admin role granted to user {user.id}.")


if __name__ == "__main__":
    main()
