from typing import Literal

from fastapi import APIRouter, Depends
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Medicine, PharmacyProfile
from app.schemas import CatalogueMedicineOut, PharmacyBriefOut
from app.search import starts_with, starts_word

# The medicine catalogue patients browse. Like the doctor directory it only reads data.
router = APIRouter(prefix="/api", tags=["medicines"])

# Enough for one page of results; patients narrow it down by searching
MAX_RESULTS = 100


def sellable_medicines():
    # Patients only ever see active medicines from approved pharmacies
    return (
        select(Medicine)
        .join(Medicine.pharmacy)
        .where(PharmacyProfile.approval_status == "approved", Medicine.is_active.is_(True))
    )


@router.get("/medicines", response_model=list[CatalogueMedicineOut])
def search_medicines(
    q: str | None = None,
    pharmacy_id: int | None = None,
    sort: Literal["name", "price_low", "price_high"] = "name",
    db: Session = Depends(get_db),
):
    # Out of stock medicines can't be ordered, so they are left out of the list
    query = sellable_medicines().where(Medicine.stock > 0)
    if q and q.strip():
        query = query.where(
            or_(starts_word(Medicine.name, q), starts_with(PharmacyProfile.pharmacy_name, q))
        )
    if pharmacy_id is not None:
        query = query.where(Medicine.pharmacy_id == pharmacy_id)

    # The id comes last so equal names or prices always come out in the same order
    order = {
        "name": (Medicine.name, Medicine.price),
        "price_low": (Medicine.price, Medicine.name),
        "price_high": (Medicine.price.desc(), Medicine.name),
    }[sort]
    return db.scalars(query.order_by(*order, Medicine.id).limit(MAX_RESULTS)).all()


@router.get("/pharmacies", response_model=list[PharmacyBriefOut])
def list_pharmacies(db: Session = Depends(get_db)):
    # For the pharmacy filter on the catalogue page
    return db.scalars(
        select(PharmacyProfile)
        .where(PharmacyProfile.approval_status == "approved")
        .order_by(PharmacyProfile.pharmacy_name)
    ).all()
