from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.constants import CITY
from app.database import get_db
from app.models import CartItem, Medicine, Order, OrderItem, User
from app.prescriptions import delete_prescription, prescription_response, save_prescription
from app.routers.cart import cart_rows, line_problem
from app.schemas import PatientOrderOut
from app.security import require_role

# A patient's medicine orders. The patient always comes from the token, and the items always
# come from their saved cart, never from the request.
router = APIRouter(prefix="/api/orders", tags=["orders"])
current_patient = require_role("patient")


def find_own_order(db, order_id, user):
    order = db.get(Order, order_id)
    if order is None or order.patient_id != user.id:
        raise HTTPException(status_code=404, detail="Order not found")
    return order


def clean(value):
    return " ".join(value.split())


@router.post("", status_code=201, response_model=PatientOrderOut)
def place_order(
    # Sent as form fields because the prescription file comes in the same request
    delivery_street: Annotated[str, Form(max_length=255)],
    delivery_area: Annotated[str, Form(max_length=100)],
    prescription: Annotated[UploadFile | None, File()] = None,
    user: User = Depends(current_patient),
    db: Session = Depends(get_db),
):
    street = clean(delivery_street)
    area = clean(delivery_area)
    if len(street) < 10:
        raise HTTPException(
            status_code=400,
            detail="Please enter the full delivery address, with house number and street",
        )
    if len(area) < 3:
        raise HTTPException(status_code=400, detail="Please enter the area for delivery")

    rows = cart_rows(db, user.id)
    if not rows:
        raise HTTPException(status_code=400, detail="Your cart is empty")

    # Lock the medicine rows, so two patients can't both buy the last strip. The fresh read
    # also picks up any stock or price change made since the cart was loaded.
    db.scalars(
        select(Medicine)
        .where(Medicine.id.in_([row.medicine_id for row in rows]))
        .with_for_update()
        .execution_options(populate_existing=True)
    ).all()
    for row in rows:
        problem = line_problem(row.medicine, row.quantity)
        if problem:
            raise HTTPException(status_code=400, detail=f"{row.medicine.name}: {problem}")

    needs = [row.medicine.name for row in rows if row.medicine.requires_prescription]
    if needs and prescription is None:
        raise HTTPException(
            status_code=400, detail=f"Please upload a prescription for {', '.join(needs)}"
        )
    # A prescription is only kept when the order needs one
    path = save_prescription(prescription) if needs else None

    subtotal = sum(row.medicine.price * row.quantity for row in rows)
    order = Order(
        patient_id=user.id,
        pharmacy_id=rows[0].medicine.pharmacy_id,
        prescription_path=path,
        delivery_street=street,
        delivery_area=area,
        delivery_city=CITY,
        payment_method="cod",
        subtotal=subtotal,
        discount=0,
        total=subtotal,
        status="confirmed",
        # The price is copied, so a later price change doesn't alter this order
        items=[
            OrderItem(medicine=row.medicine, quantity=row.quantity, unit_price=row.medicine.price)
            for row in rows
        ],
    )
    for row in rows:
        row.medicine.stock -= row.quantity
    db.add(order)
    db.execute(delete(CartItem).where(CartItem.patient_id == user.id))

    try:
        db.commit()
    except Exception:
        db.rollback()
        if path:
            delete_prescription(path)
        raise
    db.refresh(order)
    return order


@router.get("/mine", response_model=list[PatientOrderOut])
def my_orders(user: User = Depends(current_patient), db: Session = Depends(get_db)):
    return db.scalars(
        select(Order).where(Order.patient_id == user.id).order_by(Order.created_at.desc())
    ).all()


@router.get("/{order_id}/prescription", response_class=FileResponse)
def order_prescription(
    order_id: int, user: User = Depends(current_patient), db: Session = Depends(get_db)
):
    return prescription_response(find_own_order(db, order_id, user))
