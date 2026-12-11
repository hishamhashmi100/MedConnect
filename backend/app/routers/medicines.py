from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Medicine, PharmacyProfile
from app.schemas import CatalogueMedicineOut, PharmacyCardOut
from app.search import starts_with, starts_word

# The medicine catalogue and the pharmacy list patients browse. Like the doctor directory they
# only read data.
router = APIRouter(prefix="/api", tags=["medicines"])

# One page of results; the page asks for the next one with offset
PAGE_SIZE = 60


def sellable_medicines():
    # Patients only ever see active, in-stock medicines from approved pharmacies
    return (
        select(Medicine)
        .join(Medicine.pharmacy)
        .where(
            PharmacyProfile.approval_status == "approved",
            Medicine.is_active.is_(True),
            Medicine.stock > 0,
        )
    )


@router.get("/medicines", response_model=list[CatalogueMedicineOut])
def search_medicines(
    q: str | None = None,
    pharmacy_id: int | None = None,
    min_price: int | None = Query(None, ge=0),
    max_price: int | None = Query(None, ge=0),
    prescription: Literal["needed", "not_needed"] | None = None,
    sort: Literal["name", "price_low", "price_high"] = "name",
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    if min_price is not None and max_price is not None and min_price > max_price:
        raise HTTPException(
            status_code=400, detail="The lowest price can't be more than the highest price"
        )
    query = sellable_medicines()
    if q and q.strip():
        query = query.where(
            or_(starts_word(Medicine.name, q), starts_with(PharmacyProfile.pharmacy_name, q))
        )
    if pharmacy_id is not None:
        query = query.where(Medicine.pharmacy_id == pharmacy_id)
    if min_price is not None:
        query = query.where(Medicine.price >= min_price)
    if max_price is not None:
        query = query.where(Medicine.price <= max_price)
    if prescription is not None:
        query = query.where(Medicine.requires_prescription.is_(prescription == "needed"))

    # The id comes last so equal names or prices always come out in the same order, which
    # paging relies on
    order = {
        "name": (Medicine.name, Medicine.price),
        "price_low": (Medicine.price, Medicine.name),
        "price_high": (Medicine.price.desc(), Medicine.name),
    }[sort]
    return db.scalars(
        query.order_by(*order, Medicine.id).offset(offset).limit(PAGE_SIZE)
    ).all()


@router.get("/pharmacies", response_model=list[PharmacyCardOut])
def list_pharmacies(
    q: str | None = None,
    area: str | None = None,
    online_only: bool = False,
    sort: Literal["name", "most_medicines", "lowest_price"] = "name",
    db: Session = Depends(get_db),
):
    # What each pharmacy has for sale right now, counted in one query
    sellable = (
        select(
            Medicine.pharmacy_id,
            func.count().label("medicine_count"),
            func.count().filter(Medicine.requires_prescription.is_(False)).label("otc_count"),
            func.min(Medicine.price).label("lowest_price"),
        )
        .where(Medicine.is_active.is_(True), Medicine.stock > 0)
        .group_by(Medicine.pharmacy_id)
        .subquery()
    )
    count = func.coalesce(sellable.c.medicine_count, 0)
    query = (
        select(
            PharmacyProfile,
            count,
            func.coalesce(sellable.c.otc_count, 0),
            sellable.c.lowest_price,
        )
        .outerjoin(sellable, sellable.c.pharmacy_id == PharmacyProfile.id)
        .where(PharmacyProfile.approval_status == "approved")
    )
    if q and q.strip():
        query = query.where(
            or_(starts_word(PharmacyProfile.pharmacy_name, q), starts_word(PharmacyProfile.area, q))
        )
    if area:
        query = query.where(PharmacyProfile.area == area)
    if online_only:
        query = query.where(PharmacyProfile.website.is_not(None))
    order = {
        "name": (PharmacyProfile.pharmacy_name,),
        "most_medicines": (count.desc(), PharmacyProfile.pharmacy_name),
        # Pharmacies with nothing for sale go last
        "lowest_price": (sellable.c.lowest_price.asc().nulls_last(), PharmacyProfile.pharmacy_name),
    }[sort]

    return [
        PharmacyCardOut(
            id=pharmacy.id,
            pharmacy_name=pharmacy.pharmacy_name,
            area=pharmacy.area,
            address=pharmacy.address,
            city=pharmacy.city,
            avatar_url=pharmacy.avatar_url,
            website=pharmacy.website,
            last_synced_at=pharmacy.last_synced_at,
            medicine_count=medicine_count,
            prescription_free_count=otc_count,
            lowest_price=lowest_price,
        )
        for pharmacy, medicine_count, otc_count, lowest_price in db.execute(
            query.order_by(*order, PharmacyProfile.id)
        )
    ]


@router.get("/pharmacies/areas", response_model=list[str])
def pharmacy_areas(db: Session = Depends(get_db)):
    # For the area filter on the Pharmacies page
    return db.scalars(
        select(PharmacyProfile.area)
        .where(PharmacyProfile.approval_status == "approved")
        .distinct()
        .order_by(PharmacyProfile.area)
    ).all()
