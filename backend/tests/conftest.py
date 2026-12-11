"""Test setup.

The tests run against their own database, medconnect_test by default (the name in DATABASE_URL
with "_test" added), so they never touch the development data. Set TEST_DATABASE_URL to use
another one. The database is created if it doesn't exist and emptied before every test.
"""

import os
import tempfile
from pathlib import Path

from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url

from app.config import settings

# Must happen before app.database is imported, since it builds the engine from the settings
test_url = make_url(os.environ.get("TEST_DATABASE_URL") or settings.database_url)
if not os.environ.get("TEST_DATABASE_URL"):
    test_url = test_url.set(database=f"{test_url.database}_test")
settings.database_url = test_url.render_as_string(hide_password=False)
# Codes are printed instead of emailed, and uploads go to a throwaway folder
settings.smtp_user = ""
settings.upload_dir = Path(tempfile.mkdtemp(prefix="medconnect-uploads-"))
settings.demo_mode = False
# Tests never read the partner pharmacies' websites
settings.partner_sync_minutes = 0

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.database import Base, SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.models import (  # noqa: E402
    Medicine,
    OtpCode,
    PharmacyProfile,
    User,
)
from app.security import create_token, hash_password  # noqa: E402

PASSWORD = "test1234"


def create_test_database():
    server = create_engine(test_url.set(database="postgres"), isolation_level="AUTOCOMMIT")
    with server.connect() as connection:
        exists = connection.scalar(
            text("SELECT 1 FROM pg_database WHERE datname = :name"), {"name": test_url.database}
        )
        if not exists:
            connection.execute(text(f'CREATE DATABASE "{test_url.database}"'))
    server.dispose()


@pytest.fixture(scope="session", autouse=True)
def database():
    create_test_database()
    # Dropped first so a test database made by an older version gets the current columns
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    yield
    engine.dispose()


@pytest.fixture(autouse=True)
def empty_tables():
    names = ", ".join(f'"{table.name}"' for table in Base.metadata.sorted_tables)
    with engine.begin() as connection:
        connection.execute(text(f"TRUNCATE {names} RESTART IDENTITY CASCADE"))


@pytest.fixture
def db():
    with SessionLocal() as session:
        yield session


@pytest.fixture
def client():
    return TestClient(app)


def auth(user):
    return {"Authorization": f"Bearer {create_token(user)}"}


def make_user(db, role, email, name="Test User"):
    user = User(
        full_name=name,
        email=email,
        password_hash=hash_password(PASSWORD),
        role=role,
        is_verified=True,
    )
    db.add(user)
    db.commit()
    return user


def make_pharmacy(db, email, license_number, status="approved", medicines=(), name=None):
    """medicines is a list of (name, price, stock, requires_prescription)."""
    user = make_user(db, "pharmacy", email, name="Pharmacy Owner")
    profile = PharmacyProfile(
        user=user,
        pharmacy_name=name or f"Pharmacy {license_number}",
        license_number=license_number,
        area="Clifton",
        address="Shop 1, Block 5, Clifton, Karachi",
        approval_status=status,
    )
    profile.medicines = [
        Medicine(name=medicine, price=price, stock=stock, requires_prescription=rx)
        for medicine, price, stock, rx in medicines
    ]
    db.add(profile)
    db.commit()
    return user, profile


def latest_code(db, email, purpose="verify"):
    return db.query(OtpCode).filter_by(email=email, purpose=purpose, used=False).one().code


# Smallest valid file headers, enough for the upload checks
PNG_FILE = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64
PDF_FILE = b"%PDF-1.4\n%test\n"
