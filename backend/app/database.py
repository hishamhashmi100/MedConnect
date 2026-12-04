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
