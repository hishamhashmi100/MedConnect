from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import CartItem, Medicine, User
from app.routers.medicines import sellable_medicines
from app.schemas import CartItemIn, CartOut, CartQuantityIn
from app.security import require_role

# The patient's cart is kept in the database, so it is the same on every device.
# It holds medicines from one pharmacy at a time, because one order goes to one pharmacy.
router = APIRouter(prefix="/api/cart", tags=["cart"])
current_patient = require_role("patient")

OTHER_PHARMACY = "Your cart has medicines from another pharmacy. Empty the cart to add this one?"


def cart_rows(db, patient_id):
    return db.scalars(
        select(CartItem).where(CartItem.patient_id == patient_id).order_by(CartItem.added_at)
    ).all()


def stock_message(stock):
    if stock == 0:
        return "Out of stock"
    return f"Only {stock} left in stock"


def line_problem(medicine, quantity):
    """Why a cart line can't be ordered as it is, or None when it can."""
    if medicine.pharmacy.approval_status != "approved" or not medicine.is_active:
        return "No longer available. Please remove it from your cart"
    if quantity > medicine.stock:
        return stock_message(medicine.stock)
    return None


def cart_summary(rows):
    items = [
        {
            "medicine": row.medicine,
            "quantity": row.quantity,
            "problem": line_problem(row.medicine, row.quantity),
        }
        for row in rows
    ]
    return {
        "items": items,
        "pharmacy": rows[0].medicine.pharmacy if rows else None,
        "subtotal": sum(row.medicine.price * row.quantity for row in rows),
        "needs_prescription": [
            row.medicine.name for row in rows if row.medicine.requires_prescription
        ],
        "can_checkout": bool(rows) and all(item["problem"] is None for item in items),
    }


def check_stock(medicine, quantity):
    if quantity > medicine.stock:
        raise HTTPException(status_code=400, detail=stock_message(medicine.stock))


def find_row(rows, medicine_id):
    row = next((row for row in rows if row.medicine_id == medicine_id), None)
    if row is None:
        raise HTTPException(status_code=404, detail="This medicine is not in your cart")
    return row


@router.get("", response_model=CartOut)
def read_cart(user: User = Depends(current_patient), db: Session = Depends(get_db)):
    return cart_summary(cart_rows(db, user.id))


@router.post("/items", response_model=CartOut)
def add_to_cart(
    data: CartItemIn, user: User = Depends(current_patient), db: Session = Depends(get_db)
):
    medicine = db.scalar(sellable_medicines().where(Medicine.id == data.medicine_id))
    if medicine is None:
        raise HTTPException(status_code=404, detail="This medicine is not available")

    rows = cart_rows(db, user.id)
    if any(row.medicine.pharmacy_id != medicine.pharmacy_id for row in rows):
        if not data.replace_cart:
            # The page asks the patient first, then sends the request again with replace_cart
            raise HTTPException(
                status_code=409, detail={"message": OTHER_PHARMACY, "other_pharmacy": True}
            )
        db.execute(delete(CartItem).where(CartItem.patient_id == user.id))
        rows = []

    # Adding a medicine that is already in the cart raises its quantity
    row = next((row for row in rows if row.medicine_id == medicine.id), None)
    quantity = data.quantity + (row.quantity if row else 0)
    check_stock(medicine, quantity)
    if row:
        row.quantity = quantity
    else:
        db.add(CartItem(patient_id=user.id, medicine=medicine, quantity=quantity))
    db.commit()
    return cart_summary(cart_rows(db, user.id))


@router.patch("/items/{medicine_id}", response_model=CartOut)
def change_quantity(
    medicine_id: int,
    data: CartQuantityIn,
    user: User = Depends(current_patient),
    db: Session = Depends(get_db),
):
    rows = cart_rows(db, user.id)
    row = find_row(rows, medicine_id)
    # Lowering the quantity is always allowed, so a patient can fix a line that is over the stock
    if data.quantity > row.quantity:
        check_stock(row.medicine, data.quantity)
    row.quantity = data.quantity
    db.commit()
    return cart_summary(cart_rows(db, user.id))


@router.delete("/items/{medicine_id}", response_model=CartOut)
def remove_from_cart(
    medicine_id: int, user: User = Depends(current_patient), db: Session = Depends(get_db)
):
    row = find_row(cart_rows(db, user.id), medicine_id)
    db.delete(row)
    db.commit()
    return cart_summary(cart_rows(db, user.id))


@router.delete("", response_model=CartOut)
def empty_cart(user: User = Depends(current_patient), db: Session = Depends(get_db)):
    db.execute(delete(CartItem).where(CartItem.patient_id == user.id))
    db.commit()
    return cart_summary([])
