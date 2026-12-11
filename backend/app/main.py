import asyncio
from contextlib import asynccontextmanager, suppress

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.config import settings
from app.database import Base, add_new_columns, engine, get_db
from app.images import MEDIA_URL, images_path
from app.partner_stock import sync_forever
from app.routers import (
    admin,
    appointments,
    auth,
    cart,
    doctor,
    doctors,
    medicines,
    meta,
    orders,
    pharmacy,
)


@asynccontextmanager
async def lifespan(app):
    Base.metadata.create_all(bind=engine)
    add_new_columns()
    # Keeps the stock of partner pharmacies in line with their websites
    sync = asyncio.create_task(sync_forever()) if settings.partner_sync_minutes > 0 else None
    yield
    if sync:
        sync.cancel()
        with suppress(asyncio.CancelledError):
            await sync


app = FastAPI(title="MedConnect PK API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.frontend_url],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(meta.router)
app.include_router(doctor.router)
app.include_router(doctors.router)
app.include_router(appointments.router)
app.include_router(admin.router)
app.include_router(pharmacy.router)
app.include_router(medicines.router)
app.include_router(cart.router)
app.include_router(orders.router)

# Profile and medicine photos. Only the images folder is public, never the prescriptions.
images_path().mkdir(parents=True, exist_ok=True)
app.mount(MEDIA_URL, StaticFiles(directory=images_path()), name="media")


@app.get("/api/health")
def health(db: Session = Depends(get_db)):
    # A quick query so this also tells us the database is reachable
    db.execute(text("SELECT 1"))
    return {"status": "ok", "database": "ok"}
