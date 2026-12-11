"""Pharmacy module: sign up, approval, catalogue, cart, checkout and order stages."""

from conftest import (
    PDF_FILE,
    PNG_FILE,
    auth,
    latest_code,
    make_pharmacy,
    make_user,
)

from app.config import settings
from app.models import CartItem, Medicine, Order, PharmacyProfile

PANADOL = ("Panadol 500mg", 35, 100, False)
AUGMENTIN = ("Augmentin 625mg", 520, 10, True)
CALPOL = ("Calpol Syrup", 140, 3, False)

ADDRESS = {"delivery_street": "House 12, Street 4, Block 7", "delivery_area": "Gulshan"}


def medicine_id(db, name, pharmacy):
    return db.query(Medicine).filter_by(name=name, pharmacy_id=pharmacy.id).one().id


def add_to_cart(client, patient, medicine, quantity=1, **extra):
    return client.post(
        "/api/cart/items",
        json={"medicine_id": medicine, "quantity": quantity, **extra},
        headers=auth(patient),
    )


# ---- Sign up, login and profile ----


def test_pharmacy_signs_up_and_waits_for_review(client, db):
    response = client.post(
        "/api/auth/register",
        json={
            "full_name": "Imran Sheikh",
            "email": "Store@Example.com",
            "password": "secret123",
            "role": "pharmacy",
            "pharmacy_profile": {
                "pharmacy_name": "Clifton Care Pharmacy",
                "license_number": "dsl-khi-2021-0457",
                "area": "Clifton",
                "address": "Shop 4, Block 5, Clifton, Karachi",
            },
        },
    )
    assert response.status_code == 201

    code = latest_code(db, "store@example.com")
    response = client.post(
        "/api/auth/verify-otp", json={"email": "store@example.com", "code": code}
    )
    assert response.status_code == 200
    assert response.json()["user"]["role"] == "pharmacy"

    token = {"Authorization": f"Bearer {response.json()['token']}"}
    profile = client.get("/api/pharmacy/profile", headers=token).json()
    assert profile["approval_status"] == "pending"
    assert profile["license_number"] == "DSL-KHI-2021-0457"
    assert profile["city"] == "Karachi"


def test_pharmacy_sign_up_needs_details(client):
    response = client.post(
        "/api/auth/register",
        json={
            "full_name": "Imran Sheikh",
            "email": "store@example.com",
            "password": "secret123",
            "role": "pharmacy",
        },
    )
    assert response.status_code == 422
    assert "pharmacy details" in response.json()["detail"][0]["msg"]


def test_licence_number_belongs_to_one_account(client, db):
    make_pharmacy(db, "first@example.com", "DSL-1001")
    response = client.post(
        "/api/auth/register",
        json={
            "full_name": "Someone Else",
            "email": "second@example.com",
            "password": "secret123",
            "role": "pharmacy",
            "pharmacy_profile": {
                "pharmacy_name": "Copy Pharmacy",
                "license_number": "DSL-1001",
                "area": "Saddar",
                "address": "Shop 2, Saddar Bazaar, Karachi",
            },
        },
    )
    assert response.status_code == 400
    assert response.json()["detail"] == (
        "This licence number is already registered with another account"
    )


def test_pharmacy_logs_in_on_provider_tab_only(client, db):
    make_pharmacy(db, "store@example.com", "DSL-1001")
    login = {"email": "store@example.com", "password": "test1234"}

    wrong_tab = client.post("/api/auth/login", json={**login, "role": "patient"})
    assert wrong_tab.status_code == 403
    assert "Provider tab" in wrong_tab.json()["detail"]

    right_tab = client.post("/api/auth/login", json={**login, "role": "provider"})
    assert right_tab.status_code == 200


def test_patient_and_doctor_tabs_still_work(client, db):
    make_user(db, "patient", "patient@example.com")
    make_user(db, "doctor", "doctor@example.com")
    ok = client.post(
        "/api/auth/login",
        json={"email": "patient@example.com", "password": "test1234", "role": "patient"},
    )
    assert ok.status_code == 200
    wrong = client.post(
        "/api/auth/login",
        json={"email": "doctor@example.com", "password": "test1234", "role": "patient"},
    )
    assert wrong.status_code == 403


def test_changing_licence_sends_profile_back_for_review(client, db):
    user, _ = make_pharmacy(db, "store@example.com", "DSL-1001")
    details = {
        "pharmacy_name": "Pharmacy DSL-1001",
        "license_number": "DSL-1001",
        "area": "Clifton",
        "address": "Shop 9, Block 2, Clifton, Karachi",
    }
    response = client.put("/api/pharmacy/profile", json=details, headers=auth(user))
    assert response.json()["approval_status"] == "approved"

    details["license_number"] = "DSL-2002"
    response = client.put("/api/pharmacy/profile", json=details, headers=auth(user))
    assert response.json()["approval_status"] == "pending"


def test_other_roles_cannot_use_pharmacy_routes(client, db):
    patient = make_user(db, "patient", "patient@example.com")
    assert client.get("/api/pharmacy/medicines", headers=auth(patient)).status_code == 403


# ---- Catalogue ----


def test_only_approved_pharmacies_can_list_medicines(client, db):
    pending, _ = make_pharmacy(db, "pending@example.com", "DSL-1001", status="pending")
    approved, _ = make_pharmacy(db, "approved@example.com", "DSL-2002")
    medicine = {"name": "Panadol 500mg", "price": 35, "stock": 50, "requires_prescription": False}

    refused = client.post("/api/pharmacy/medicines", json=medicine, headers=auth(pending))
    assert refused.status_code == 403
    assert refused.json()["detail"] == (
        "Your pharmacy must be approved before you can list medicines"
    )

    added = client.post("/api/pharmacy/medicines", json=medicine, headers=auth(approved))
    assert added.status_code == 201

    again = client.post("/api/pharmacy/medicines", json=medicine, headers=auth(approved))
    assert again.status_code == 400


def test_medicine_price_and_stock_are_checked(client, db):
    user, _ = make_pharmacy(db, "store@example.com", "DSL-1001")
    bad = {"name": "Panadol", "price": 0, "stock": -1, "requires_prescription": False}
    response = client.post("/api/pharmacy/medicines", json=bad, headers=auth(user))
    assert response.status_code == 422


def test_pharmacy_updates_price_stock_and_hides_medicines(client, db):
    user, profile = make_pharmacy(db, "store@example.com", "DSL-1001", medicines=[PANADOL])
    panadol = medicine_id(db, "Panadol 500mg", profile)

    response = client.patch(
        f"/api/pharmacy/medicines/{panadol}", json={"price": 40, "stock": 5}, headers=auth(user)
    )
    assert response.json()["price"] == 40
    assert response.json()["stock"] == 5

    client.patch(
        f"/api/pharmacy/medicines/{panadol}", json={"is_active": False}, headers=auth(user)
    )
    assert client.get("/api/medicines").json() == []
    # Still listed for the pharmacy itself
    assert len(client.get("/api/pharmacy/medicines", headers=auth(user)).json()) == 1


def test_pharmacy_cannot_edit_another_pharmacys_medicine(client, db):
    _, profile = make_pharmacy(db, "one@example.com", "DSL-1001", medicines=[PANADOL])
    other, _ = make_pharmacy(db, "two@example.com", "DSL-2002")
    panadol = medicine_id(db, "Panadol 500mg", profile)
    response = client.patch(
        f"/api/pharmacy/medicines/{panadol}", json={"price": 1}, headers=auth(other)
    )
    assert response.status_code == 404


def test_catalogue_shows_only_sellable_medicines(client, db):
    make_pharmacy(
        db,
        "approved@example.com",
        "DSL-1001",
        medicines=[PANADOL, ("Empty Shelf Syrup", 100, 0, False)],
        name="Clifton Care",
    )
    make_pharmacy(
        db, "pending@example.com", "DSL-2002", status="pending", medicines=[AUGMENTIN]
    )

    names = [item["name"] for item in client.get("/api/medicines").json()]
    assert names == ["Panadol 500mg"]

    found = client.get("/api/medicines", params={"q": "panad"}).json()
    assert found[0]["pharmacy"]["pharmacy_name"] == "Clifton Care"
    assert client.get("/api/medicines", params={"q": "augmentin"}).json() == []
    assert [p["pharmacy_name"] for p in client.get("/api/pharmacies").json()] == ["Clifton Care"]


# ---- Cart ----


def test_cart_adds_and_merges_quantities(client, db):
    patient = make_user(db, "patient", "patient@example.com")
    _, profile = make_pharmacy(db, "store@example.com", "DSL-1001", medicines=[PANADOL])
    panadol = medicine_id(db, "Panadol 500mg", profile)

    add_to_cart(client, patient, panadol, 2)
    cart = add_to_cart(client, patient, panadol, 3).json()
    assert cart["items"][0]["quantity"] == 5
    assert cart["subtotal"] == 5 * 35
    assert cart["can_checkout"] is True


def test_cart_cannot_hold_more_than_the_stock(client, db):
    patient = make_user(db, "patient", "patient@example.com")
    _, profile = make_pharmacy(db, "store@example.com", "DSL-1001", medicines=[CALPOL])
    calpol = medicine_id(db, "Calpol Syrup", profile)

    response = add_to_cart(client, patient, calpol, 4)
    assert response.status_code == 400
    assert response.json()["detail"] == "Only 3 left in stock"

    add_to_cart(client, patient, calpol, 3)
    response = client.patch(
        f"/api/cart/items/{calpol}", json={"quantity": 4}, headers=auth(patient)
    )
    assert response.status_code == 400


def test_cart_holds_one_pharmacy_at_a_time(client, db):
    patient = make_user(db, "patient", "patient@example.com")
    _, first = make_pharmacy(db, "one@example.com", "DSL-1001", medicines=[PANADOL])
    _, second = make_pharmacy(db, "two@example.com", "DSL-2002", medicines=[CALPOL])

    add_to_cart(client, patient, medicine_id(db, "Panadol 500mg", first))
    calpol = medicine_id(db, "Calpol Syrup", second)

    conflict = add_to_cart(client, patient, calpol)
    assert conflict.status_code == 409
    assert conflict.json()["detail"]["other_pharmacy"] is True

    replaced = add_to_cart(client, patient, calpol, replace_cart=True).json()
    assert [item["medicine"]["name"] for item in replaced["items"]] == ["Calpol Syrup"]


def test_cart_flags_a_medicine_that_ran_out(client, db):
    patient = make_user(db, "patient", "patient@example.com")
    _, profile = make_pharmacy(db, "store@example.com", "DSL-1001", medicines=[PANADOL])
    panadol = medicine_id(db, "Panadol 500mg", profile)
    add_to_cart(client, patient, panadol, 5)

    db.get(Medicine, panadol).stock = 2
    db.commit()

    cart = client.get("/api/cart", headers=auth(patient)).json()
    assert cart["items"][0]["problem"] == "Only 2 left in stock"
    assert cart["can_checkout"] is False

    # Lowering the quantity fixes it
    cart = client.patch(
        f"/api/cart/items/{panadol}", json={"quantity": 2}, headers=auth(patient)
    ).json()
    assert cart["can_checkout"] is True


def test_cart_belongs_to_patients_only(client, db):
    doctor = make_user(db, "doctor", "doctor@example.com")
    assert client.get("/api/cart", headers=auth(doctor)).status_code == 403


# ---- Checkout ----


def test_order_reduces_stock_and_empties_cart(client, db):
    patient = make_user(db, "patient", "patient@example.com")
    pharmacy, profile = make_pharmacy(db, "store@example.com", "DSL-1001", medicines=[PANADOL])
    panadol = medicine_id(db, "Panadol 500mg", profile)
    add_to_cart(client, patient, panadol, 4)

    response = client.post("/api/orders", data=ADDRESS, headers=auth(patient))
    assert response.status_code == 201
    order = response.json()
    assert order["status"] == "confirmed"
    assert order["payment_method"] == "cod"
    assert order["total"] == 4 * 35
    assert order["delivery_city"] == "Karachi"
    assert order["items"][0] == {
        "id": order["items"][0]["id"],
        "medicine_name": "Panadol 500mg",
        "quantity": 4,
        "unit_price": 35,
    }

    db.expire_all()
    assert db.get(Medicine, panadol).stock == 96
    assert db.query(CartItem).count() == 0

    # The price at order time is kept when the pharmacy changes it later
    client.patch(f"/api/pharmacy/medicines/{panadol}", json={"price": 50}, headers=auth(pharmacy))
    mine = client.get("/api/orders/mine", headers=auth(patient)).json()
    assert mine[0]["items"][0]["unit_price"] == 35
    assert mine[0]["pharmacy"]["id"] == profile.id


def test_order_needs_a_delivery_address(client, db):
    patient = make_user(db, "patient", "patient@example.com")
    _, profile = make_pharmacy(db, "store@example.com", "DSL-1001", medicines=[PANADOL])
    add_to_cart(client, patient, medicine_id(db, "Panadol 500mg", profile))

    response = client.post(
        "/api/orders",
        data={"delivery_street": "House", "delivery_area": "Clifton"},
        headers=auth(patient),
    )
    assert response.status_code == 400
    assert db.query(Order).count() == 0


def test_empty_cart_cannot_be_ordered(client, db):
    patient = make_user(db, "patient", "patient@example.com")
    response = client.post("/api/orders", data=ADDRESS, headers=auth(patient))
    assert response.status_code == 400
    assert response.json()["detail"] == "Your cart is empty"


def test_prescription_medicine_needs_a_prescription(client, db):
    patient = make_user(db, "patient", "patient@example.com")
    _, profile = make_pharmacy(db, "store@example.com", "DSL-1001", medicines=[AUGMENTIN])
    add_to_cart(client, patient, medicine_id(db, "Augmentin 625mg", profile))

    missing = client.post("/api/orders", data=ADDRESS, headers=auth(patient))
    assert missing.status_code == 400
    assert missing.json()["detail"] == "Please upload a prescription for Augmentin 625mg"

    not_an_image = client.post(
        "/api/orders",
        data=ADDRESS,
        files={"prescription": ("note.png", b"just some text", "image/png")},
        headers=auth(patient),
    )
    assert not_an_image.status_code == 400

    placed = client.post(
        "/api/orders",
        data=ADDRESS,
        files={"prescription": ("rx.pdf", PDF_FILE, "application/pdf")},
        headers=auth(patient),
    )
    assert placed.status_code == 201
    assert placed.json()["has_prescription"] is True


def test_prescription_larger_than_5_mb_is_refused(client, db):
    patient = make_user(db, "patient", "patient@example.com")
    _, profile = make_pharmacy(db, "store@example.com", "DSL-1001", medicines=[AUGMENTIN])
    add_to_cart(client, patient, medicine_id(db, "Augmentin 625mg", profile))

    big = PNG_FILE + b"\x00" * (5 * 1024 * 1024)
    response = client.post(
        "/api/orders",
        data=ADDRESS,
        files={"prescription": ("rx.png", big, "image/png")},
        headers=auth(patient),
    )
    assert response.status_code == 400


def test_prescription_is_shown_only_to_the_patient_and_the_pharmacy(client, db):
    patient = make_user(db, "patient", "patient@example.com")
    stranger = make_user(db, "patient", "stranger@example.com")
    pharmacy, profile = make_pharmacy(db, "store@example.com", "DSL-1001", medicines=[AUGMENTIN])
    other_pharmacy, _ = make_pharmacy(db, "other@example.com", "DSL-2002")
    add_to_cart(client, patient, medicine_id(db, "Augmentin 625mg", profile))
    order = client.post(
        "/api/orders",
        data=ADDRESS,
        files={"prescription": ("rx.png", PNG_FILE, "image/png")},
        headers=auth(patient),
    ).json()

    own = client.get(f"/api/orders/{order['id']}/prescription", headers=auth(patient))
    assert own.status_code == 200
    assert own.headers["content-type"] == "image/png"
    assert own.content == PNG_FILE

    seen_by_pharmacy = client.get(
        f"/api/pharmacy/orders/{order['id']}/prescription", headers=auth(pharmacy)
    )
    assert seen_by_pharmacy.status_code == 200

    assert (
        client.get(f"/api/orders/{order['id']}/prescription", headers=auth(stranger)).status_code
        == 404
    )
    assert (
        client.get(
            f"/api/pharmacy/orders/{order['id']}/prescription", headers=auth(other_pharmacy)
        ).status_code
        == 404
    )
    # Saved under the upload folder, not in a public place
    saved = list((settings.upload_path / "prescriptions").iterdir())
    assert any(path.read_bytes() == PNG_FILE for path in saved)


def test_order_is_refused_when_stock_ran_out_meanwhile(client, db):
    patient = make_user(db, "patient", "patient@example.com")
    _, profile = make_pharmacy(db, "store@example.com", "DSL-1001", medicines=[CALPOL])
    calpol = medicine_id(db, "Calpol Syrup", profile)
    add_to_cart(client, patient, calpol, 3)

    db.get(Medicine, calpol).stock = 1
    db.commit()

    response = client.post("/api/orders", data=ADDRESS, headers=auth(patient))
    assert response.status_code == 400
    assert response.json()["detail"] == "Calpol Syrup: Only 1 left in stock"
    db.expire_all()
    assert db.get(Medicine, calpol).stock == 1


def test_order_is_refused_when_the_pharmacy_was_rejected(client, db):
    patient = make_user(db, "patient", "patient@example.com")
    _, profile = make_pharmacy(db, "store@example.com", "DSL-1001", medicines=[PANADOL])
    add_to_cart(client, patient, medicine_id(db, "Panadol 500mg", profile))

    db.get(PharmacyProfile, profile.id).approval_status = "rejected"
    db.commit()

    response = client.post("/api/orders", data=ADDRESS, headers=auth(patient))
    assert response.status_code == 400


# ---- Order stages ----


def place(client, db, patient, profile, name="Panadol 500mg"):
    add_to_cart(client, patient, medicine_id(db, name, profile))
    return client.post("/api/orders", data=ADDRESS, headers=auth(patient)).json()


def test_order_moves_forward_one_stage_at_a_time(client, db):
    patient = make_user(db, "patient", "patient@example.com")
    pharmacy, profile = make_pharmacy(db, "store@example.com", "DSL-1001", medicines=[PANADOL])
    order = place(client, db, patient, profile)
    url = f"/api/pharmacy/orders/{order['id']}"

    skip = client.patch(url, json={"status": "delivered"}, headers=auth(pharmacy))
    assert skip.status_code == 400
    assert "one stage at a time" in skip.json()["detail"]

    for stage in ["preparing", "out_for_delivery", "delivered"]:
        response = client.patch(url, json={"status": stage}, headers=auth(pharmacy))
        assert response.status_code == 200
        assert response.json()["status"] == stage

    done = client.patch(url, json={"status": "delivered"}, headers=auth(pharmacy))
    assert done.status_code == 400

    mine = client.get("/api/orders/mine", headers=auth(patient)).json()
    assert mine[0]["status"] == "delivered"


def test_pharmacy_sees_and_updates_only_its_own_orders(client, db):
    patient = make_user(db, "patient", "patient@example.com")
    _, profile = make_pharmacy(db, "one@example.com", "DSL-1001", medicines=[PANADOL])
    other, _ = make_pharmacy(db, "two@example.com", "DSL-2002")
    order = place(client, db, patient, profile)

    assert client.get("/api/pharmacy/orders", headers=auth(other)).json() == []
    response = client.patch(
        f"/api/pharmacy/orders/{order['id']}", json={"status": "preparing"}, headers=auth(other)
    )
    assert response.status_code == 404


def test_patient_sees_only_their_own_orders(client, db):
    patient = make_user(db, "patient", "patient@example.com")
    other = make_user(db, "patient", "other@example.com")
    _, profile = make_pharmacy(db, "store@example.com", "DSL-1001", medicines=[PANADOL])
    place(client, db, patient, profile)

    assert len(client.get("/api/orders/mine", headers=auth(patient)).json()) == 1
    assert client.get("/api/orders/mine", headers=auth(other)).json() == []


# ---- Admin ----


def test_admin_approves_and_rejects_pharmacies(client, db):
    admin = make_user(db, "admin", "admin@example.com", name="Admin Team")
    _, pending = make_pharmacy(
        db, "store@example.com", "DSL-1001", status="pending", medicines=[PANADOL]
    )

    queue = client.get("/api/admin/pharmacies", headers=auth(admin)).json()
    assert [item["id"] for item in queue] == [pending.id]
    assert client.get("/api/admin/stats", headers=auth(admin)).json()["pending_pharmacies"] == 1

    # The admin approves once the licence certificate is there to check
    pending.license_scan_path = "licences/test.pdf"
    db.commit()
    approved = client.post(
        f"/api/admin/pharmacies/{pending.id}/approve", headers=auth(admin)
    ).json()
    assert approved["approval_status"] == "approved"
    assert approved["reviewed_by_name"] == "Admin Team"
    assert len(client.get("/api/medicines").json()) == 1

    short = client.post(
        f"/api/admin/pharmacies/{pending.id}/reject", json={"reason": "no"}, headers=auth(admin)
    )
    assert short.status_code == 422

    rejected = client.post(
        f"/api/admin/pharmacies/{pending.id}/reject",
        json={"reason": "Licence could not be verified"},
        headers=auth(admin),
    ).json()
    assert rejected["approval_status"] == "rejected"
    assert rejected["rejection_reason"] == "Licence could not be verified"
    # Its medicines leave the catalogue straight away
    assert client.get("/api/medicines").json() == []


def test_admin_stats_count_orders_and_pharmacies(client, db):
    admin = make_user(db, "admin", "admin@example.com")
    patient = make_user(db, "patient", "patient@example.com")
    _, profile = make_pharmacy(db, "store@example.com", "DSL-1001", medicines=[PANADOL])
    place(client, db, patient, profile)

    stats = client.get("/api/admin/stats", headers=auth(admin)).json()
    assert stats["orders_this_month"] == 1
    assert stats["approved_pharmacies"] == 1
    assert stats["pending_approvals"] == 0


def test_only_admins_review_pharmacies(client, db):
    pharmacy, profile = make_pharmacy(db, "store@example.com", "DSL-1001", status="pending")
    response = client.post(
        f"/api/admin/pharmacies/{profile.id}/approve", headers=auth(pharmacy)
    )
    assert response.status_code == 403
