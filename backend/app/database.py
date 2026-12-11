from sqlalchemy import create_engine, text
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from app.config import settings

engine = create_engine(settings.database_url)
SessionLocal = sessionmaker(bind=engine, autoflush=False)


class Base(DeclarativeBase):
    pass


# create_all only makes missing tables, so columns added after a table exists are added here.
# Each one is optional, so existing rows are fine without a value.
NEW_COLUMNS = [
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_path VARCHAR(255)",
    "ALTER TABLE medicines ADD COLUMN IF NOT EXISTS image_path VARCHAR(255)",
    "ALTER TABLE pharmacy_profiles ADD COLUMN IF NOT EXISTS website VARCHAR(255)",
    "ALTER TABLE pharmacy_profiles ADD COLUMN IF NOT EXISTS last_synced_at TIMESTAMP",
    "ALTER TABLE medicines ADD COLUMN IF NOT EXISTS external_id VARCHAR(100)",
    "ALTER TABLE medicines ADD COLUMN IF NOT EXISTS source_url VARCHAR(500)",
    "ALTER TABLE medicines ADD COLUMN IF NOT EXISTS remote_image_url VARCHAR(500)",
    "ALTER TABLE pharmacy_profiles ALTER COLUMN license_number DROP NOT NULL",
    "ALTER TABLE pharmacy_profiles ADD COLUMN IF NOT EXISTS license_scan_path VARCHAR(255)",
    "ALTER TABLE pharmacy_profiles ADD COLUMN IF NOT EXISTS license_expires_on DATE",
    "CREATE UNIQUE INDEX IF NOT EXISTS medicines_pharmacy_external_id"
    " ON medicines (pharmacy_id, external_id)",
]


def add_new_columns():
    with engine.begin() as connection:
        for statement in NEW_COLUMNS:
            connection.execute(text(statement))


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
