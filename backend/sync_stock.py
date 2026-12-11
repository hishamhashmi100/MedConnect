"""Reads the stock of partner pharmacies from their websites now, instead of waiting for the
hourly background sync.

Run from the backend folder:
    python sync_stock.py
"""

from app.database import Base, add_new_columns, engine
from app.partner_stock import sync_all

if __name__ == "__main__":
    Base.metadata.create_all(bind=engine)
    add_new_columns()
    for line in sync_all():
        print(line)
