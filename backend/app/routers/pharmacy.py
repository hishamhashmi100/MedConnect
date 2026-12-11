from datetime import date, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.constants import ORDER_STAGES
from app.database import get_db
from app.images import remove_image, replace_image
from app.models import Medicine, Order, PharmacyProfile, User
from app.prescriptions import (
    delete_private_file,
    licence_response,
    prescription_response,
    save_licence,
)
from app.schemas import (
    MedicineIn,
    MedicineOut,
    MedicineUpdateIn,
    OrderStatusIn,
    PharmacyOrderOut,
    PharmacyProfileIn,
    PharmacyProfileOut,
)
from app.security import require_role

# Everything here is about the logged-in pharmacy's own data
router = APIRouter(prefix="/api/pharmacy", tags=["pharmacy"])
current_pharmacy = require_role("pharmacy")

# The admin checks these against the drug sale licence, so changing one means a new review
REVIEWED_FIELDS = ("license_number", "pharmacy_name")

STAGE_LABELS = {
    "confirmed": "Confirmed",
    "preparing": "Preparing",
    "out_for_delivery": "Out for Delivery",
    "delivered": "Delivered",
}


def claim_license(db, license_number, user):
    """Stops two accounts from using one licence number. user is the one claiming it (or None)."""
    holder = db.scalar(
        select(PharmacyProfile).where(PharmacyProfile.license_number == license_number)
    )
    if holder is None or (user is not None and holder.user_id == user.id):
        return
    if holder.user.is_verified:
        raise HTTPException(
            status_code=400,
            detail="This licence number is already registered with another account",
        )
    # A sign up that never verified its email can't block the real owner of the licence
    db.delete(holder)
    db.flush()


def own_profile(user):
    # Pharmacies give their details on sign up, so this only fails for a broken account
    if user.pharmacy_profile is None:
        raise HTTPException(status_code=404, detail="Pharmacy profile not found")
    return user.pharmacy_profile


def find_own_medicine(db, medicine_id, profile):
    medicine = db.get(Medicine, medicine_id)
    # Another pharmacy's medicine gets the same answer as a missing one
    if medicine is None or medicine.pharmacy_id != profile.id:
        raise HTTPException(status_code=404, detail="Medicine not found")
    return medicine


def find_own_order(db, order_id, profile):
    order = db.get(Order, order_id)
    if order is None or order.pharmacy_id != profile.id:
        raise HTTPException(status_code=404, detail="Order not found")
    return order


def send_for_review(profile):
    profile.approval_status = "pending"
    profile.rejection_reason = None
    profile.reviewer = None
    profile.reviewed_at = None
    profile.submitted_at = datetime.now()


@router.get("/profile", response_model=PharmacyProfileOut)
def read_profile(user: User = Depends(current_pharmacy)):
    return own_profile(user)


@router.put("/profile", response_model=PharmacyProfileOut)
def save_profile(
    data: PharmacyProfileIn, user: User = Depends(current_pharmacy), db: Session = Depends(get_db)
):
    profile = own_profile(user)
    claim_license(db, data.license_number, user)

    reviewed_change = profile.approval_status == "approved" and any(
        getattr(profile, field) != getattr(data, field) for field in REVIEWED_FIELDS
    )
    for field, value in data.model_dump().items():
        setattr(profile, field, value)

    # A rejected pharmacy that fixes its details, or an approved one that changes what the
    # admin checked, goes back into the review queue
    if profile.approval_status == "rejected" or reviewed_change:
        send_for_review(profile)

    db.commit()
    db.refresh(profile)
    return profile


# The admin team approves a pharmacy only after checking a scan of its drug sale licence
@router.put("/licence", response_model=PharmacyProfileOut)
def upload_licence(
    scan: Annotated[UploadFile, File()],
    expires_on: Annotated[date, Form()],
    user: User = Depends(current_pharmacy),
    db: Session = Depends(get_db),
):
    profile = own_profile(user)
    if expires_on <= date.today():
        raise HTTPException(
            status_code=400,
            detail="This licence has expired. Please upload your renewed licence",
        )
    old_path = profile.license_scan_path
    profile.license_scan_path = save_licence(scan)
    profile.license_expires_on = expires_on
    # A new certificate is checked again, whether it fixes a rejection or renews a licence
    send_for_review(profile)
    db.commit()
    delete_private_file(old_path)
    db.refresh(profile)
    return profile


@router.get("/licence", response_class=FileResponse)
def my_licence(user: User = Depends(current_pharmacy)):
    return licence_response(own_profile(user))


@router.get("/medicines", response_model=list[MedicineOut])
def my_medicines(user: User = Depends(current_pharmacy)):
    # Hidden medicines are listed too, so the pharmacy can turn them back on
    return own_profile(user).medicines


@router.post("/medicines", status_code=201, response_model=MedicineOut)
def add_medicine(
    data: MedicineIn, user: User = Depends(current_pharmacy), db: Session = Depends(get_db)
):
    profile = own_profile(user)
    if profile.approval_status != "approved":
        raise HTTPException(
            status_code=403,
            detail="Your pharmacy must be approved before you can list medicines",
        )
    name_taken = any(
        medicine.name.lower() == data.name.lower() for medicine in profile.medicines
    )
    if name_taken:
        raise HTTPException(
            status_code=400,
            detail=f"{data.name} is already in your catalogue. Change its price or stock instead",
        )

    medicine = Medicine(pharmacy=profile, **data.model_dump())
    db.add(medicine)
    db.commit()
    db.refresh(medicine)
    return medicine


@router.patch("/medicines/{medicine_id}", response_model=MedicineOut)
def update_medicine(
    medicine_id: int,
    data: MedicineUpdateIn,
    user: User = Depends(current_pharmacy),
    db: Session = Depends(get_db),
):
    profile = own_profile(user)
    medicine = find_own_medicine(db, medicine_id, profile)
    changes = data.model_dump(exclude_unset=True)
    # Only the fields the pharmacy sent are changed; an empty value means "leave it"
    changes = {field: value for field, value in changes.items() if value is not None}

    new_name = changes.get("name")
    if new_name and any(
        other.id != medicine.id and other.name.lower() == new_name.lower()
        for other in profile.medicines
    ):
        raise HTTPException(
            status_code=400, detail=f"{new_name} is already in your catalogue"
        )

    for field, value in changes.items():
        setattr(medicine, field, value)
    db.commit()
    db.refresh(medicine)
    return medicine


# A photo of the pack is optional; medicines without one show a plain placeholder
@router.put("/medicines/{medicine_id}/image", response_model=MedicineOut)
def upload_medicine_image(
    medicine_id: int,
    photo: UploadFile = File(...),
    user: User = Depends(current_pharmacy),
    db: Session = Depends(get_db),
):
    medicine = find_own_medicine(db, medicine_id, own_profile(user))
    replace_image(db, medicine, "image_path", photo, "medicines")
    return medicine


@router.delete("/medicines/{medicine_id}/image", response_model=MedicineOut)
def delete_medicine_image(
    medicine_id: int,
    user: User = Depends(current_pharmacy),
    db: Session = Depends(get_db),
):
    medicine = find_own_medicine(db, medicine_id, own_profile(user))
    remove_image(db, medicine, "image_path")
    return medicine


@router.get("/orders", response_model=list[PharmacyOrderOut])
def my_orders(user: User = Depends(current_pharmacy), db: Session = Depends(get_db)):
    profile = own_profile(user)
    # Newest first, since new orders are the ones that need action
    return db.scalars(
        select(Order).where(Order.pharmacy_id == profile.id).order_by(Order.created_at.desc())
    ).all()


@router.patch("/orders/{order_id}", response_model=PharmacyOrderOut)
def update_order(
    order_id: int,
    data: OrderStatusIn,
    user: User = Depends(current_pharmacy),
    db: Session = Depends(get_db),
):
    order = find_own_order(db, order_id, own_profile(user))
    current = ORDER_STAGES.index(order.status)
    if order.status == "delivered":
        raise HTTPException(status_code=400, detail="This order has already been delivered")
    if ORDER_STAGES.index(data.status) != current + 1:
        next_stage = STAGE_LABELS[ORDER_STAGES[current + 1]]
        raise HTTPException(
            status_code=400,
            detail=f"Orders move forward one stage at a time. The next stage is {next_stage}",
        )

    order.status = data.status
    db.commit()
    db.refresh(order)
    return order


@router.get("/orders/{order_id}/prescription", response_class=FileResponse)
def order_prescription(
    order_id: int, user: User = Depends(current_pharmacy), db: Session = Depends(get_db)
):
    order = find_own_order(db, order_id, own_profile(user))
    return prescription_response(order)
