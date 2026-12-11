"""Pharmacy list and medicine filters, the partner stock sync and the partner accounts.

The sync tests give it a fake store, so no test ever reads a real website.
"""

from sqlalchemy import select

from app import partner_stock
from app.models import DoctorProfile, Medicine, PharmacyProfile
from conftest import make_pharmacy, make_user
from partners import DOCTORS, PHARMACIES, add_partners

PANADOL = ("Panadol 500mg", 35, 100, False)
AUGMENTIN = ("Augmentin 625mg", 520, 10, True)
BRUFEN = ("Brufen 400mg", 60, 50, False)


def names(response):
    assert response.status_code == 200, response.text
    return [item["name"] for item in response.json()]


# ---- Medicine filters ----


def test_medicines_filter_by_price_range(client, db):
    make_pharmacy(db, "a@example.com", "DSL-1", medicines=[PANADOL, AUGMENTIN, BRUFEN])

    assert names(client.get("/api/medicines", params={"min_price": 50})) == [
        "Augmentin 625mg",
        "Brufen 400mg",
    ]
    assert names(client.get("/api/medicines", params={"max_price": 60, "sort": "price_high"})) == [
        "Brufen 400mg",
        "Panadol 500mg",
    ]
    assert names(client.get("/api/medicines", params={"min_price": 40, "max_price": 100})) == [
        "Brufen 400mg"
    ]
    response = client.get("/api/medicines", params={"min_price": 100, "max_price": 50})
    assert response.status_code == 400


def test_medicines_filter_by_prescription(client, db):
    make_pharmacy(db, "a@example.com", "DSL-1", medicines=[PANADOL, AUGMENTIN])

    assert names(client.get("/api/medicines", params={"prescription": "needed"})) == [
        "Augmentin 625mg"
    ]
    assert names(client.get("/api/medicines", params={"prescription": "not_needed"})) == [
        "Panadol 500mg"
    ]


def test_medicines_come_in_pages(client, db):
    many = [(f"Medicine {n:03d}", 10 + n, 5, False) for n in range(70)]
    make_pharmacy(db, "a@example.com", "DSL-1", medicines=many)

    first = names(client.get("/api/medicines"))
    second = names(client.get("/api/medicines", params={"offset": len(first)}))
    assert len(first) == 60 and len(second) == 10
    assert first + second == [name for name, *_ in many]


# ---- Pharmacy list ----


def test_pharmacies_list_counts_what_is_for_sale(client, db):
    make_pharmacy(
        db,
        "big@example.com",
        "DSL-1",
        name="Big Pharmacy",
        medicines=[PANADOL, AUGMENTIN, ("Sold Out Syrup", 90, 0, False)],
    )
    make_pharmacy(db, "small@example.com", "DSL-2", name="Small Medicos", medicines=[BRUFEN])
    make_pharmacy(db, "empty@example.com", "DSL-3", name="Empty Store")
    make_pharmacy(db, "wait@example.com", "DSL-4", name="Waiting", status="pending")

    cards = {card["pharmacy_name"]: card for card in client.get("/api/pharmacies").json()}
    assert list(cards) == ["Big Pharmacy", "Empty Store", "Small Medicos"]
    assert cards["Big Pharmacy"]["medicine_count"] == 2
    assert cards["Big Pharmacy"]["prescription_free_count"] == 1
    assert cards["Big Pharmacy"]["lowest_price"] == 35
    assert cards["Empty Store"]["medicine_count"] == 0
    assert cards["Empty Store"]["lowest_price"] is None

    by_count = client.get("/api/pharmacies", params={"sort": "most_medicines"}).json()
    assert [card["pharmacy_name"] for card in by_count] == [
        "Big Pharmacy",
        "Small Medicos",
        "Empty Store",
    ]
    by_price = client.get("/api/pharmacies", params={"sort": "lowest_price"}).json()
    assert [card["pharmacy_name"] for card in by_price] == [
        "Big Pharmacy",
        "Small Medicos",
        "Empty Store",
    ]
    found = client.get("/api/pharmacies", params={"q": "sma"}).json()
    assert [card["pharmacy_name"] for card in found] == ["Small Medicos"]
    assert client.get("/api/pharmacies/areas").json() == ["Clifton"]


def test_pharmacies_list_can_show_online_stores_only(client, db):
    make_pharmacy(db, "a@example.com", "DSL-1", name="Shop Only")
    _, online = make_pharmacy(db, "b@example.com", "DSL-2", name="Online Store")
    online.website = "https://store.example.com"
    db.commit()

    cards = client.get("/api/pharmacies", params={"online_only": True}).json()
    assert [card["pharmacy_name"] for card in cards] == ["Online Store"]
    assert cards[0]["website"] == "https://store.example.com"


# ---- Stock sync ----


def fake_store(products):
    def read(_website):
        yield from products

    return read


def product(external_id, name, price, stock, rx=False):
    return {
        "external_id": external_id,
        "name": name,
        "price": price,
        "stock": stock,
        "requires_prescription": rx,
        "source_url": f"https://store.example.com/products/{external_id}",
        "image": None,
    }


def synced(db, pharmacy):
    db.expire_all()
    return {
        m.external_id or m.name: m
        for m in db.scalars(select(Medicine).where(Medicine.pharmacy_id == pharmacy.id))
    }


def test_sync_adds_updates_and_retires_products(db, monkeypatch):
    _, pharmacy = make_pharmacy(db, "a@example.com", "DSL-1", medicines=[PANADOL])
    pharmacy.website = "https://store.example.com"
    db.commit()

    monkeypatch.setitem(
        partner_stock.READERS,
        "woocommerce",
        fake_store(
            [
                product("1", "Calpol Syrup", 140, 12),
                product("2", "Amoxil 500mg", 260, 20, rx=True),
                product("3", "Never In Stock", 99, 0),
                product("4", "Free Sample", 0, 5),
                product("5", "nill", 1, 5),
                {**product("6", "7Up 500ml", 100, 9), "food": True},
            ]
        ),
    )
    partner_stock.sync_pharmacy(db, pharmacy, kind="woocommerce")
    medicines = synced(db, pharmacy)
    # The pharmacy's own medicine is kept, out of stock and free products aren't added
    assert set(medicines) == {"Panadol 500mg", "1", "2"}
    assert medicines["2"].requires_prescription is True
    assert medicines["1"].source_url.endswith("/1")
    assert pharmacy.last_synced_at is not None

    # The pharmacy decides Amoxil needs no prescription; the next sync keeps that choice
    medicines["2"].requires_prescription = False
    db.commit()
    monkeypatch.setitem(
        partner_stock.READERS,
        "woocommerce",
        fake_store([product("1", "Calpol Syrup 120ml", 150, 3), product("2", "Amoxil", 260, 0)]),
    )
    partner_stock.sync_pharmacy(db, pharmacy, kind="woocommerce")
    medicines = synced(db, pharmacy)
    assert (medicines["1"].name, medicines["1"].price, medicines["1"].stock) == (
        "Calpol Syrup 120ml",
        150,
        3,
    )
    assert medicines["2"].stock == 0
    assert medicines["2"].requires_prescription is False
    assert medicines["Panadol 500mg"].stock == 100

    # A product taken off the website is no longer sold
    monkeypatch.setitem(partner_stock.READERS, "woocommerce", fake_store([]))
    partner_stock.sync_pharmacy(db, pharmacy, kind="woocommerce")
    assert synced(db, pharmacy)["1"].stock == 0


def test_sync_all_skips_failing_stores(db, monkeypatch):
    for n, email in enumerate(["a@example.com", "b@example.com"]):
        _, pharmacy = make_pharmacy(db, email, f"DSL-{n}", name=f"Store {n}")
        pharmacy.website = f"https://store{n}.example.com"
    db.commit()

    def kind(website):
        if "store0" in website:
            raise partner_stock.SyncError("store0 answered 429")
        return "shopify"

    monkeypatch.setattr(partner_stock, "store_kind", kind)
    monkeypatch.setitem(partner_stock.READERS, "shopify", fake_store([product("9", "Ors", 30, 5)]))
    results = partner_stock.sync_all()
    assert "Store 0: not synced (store0 answered 429)" in results
    assert any(line.startswith("Store 1 (") for line in results)
    # The background task leaves the store synced just now alone until the hour is up, and
    # tries the one that failed again
    monkeypatch.setitem(partner_stock.READERS, "shopify", fake_store([]))
    monkeypatch.setattr(partner_stock.settings, "partner_sync_minutes", 60)
    again = partner_stock.sync_all(due_only=True)
    assert len(again) == 1 and again[0].startswith("Store 0")


def test_injections_need_a_prescription_even_without_a_category():
    assert partner_stock.needs_prescription([], "Pantra Im/Iv Injection 100Mg 2Ml")
    assert partner_stock.needs_prescription([], "Ceftriaxone 1g Inj")
    assert not partner_stock.needs_prescription([], "Panadol Extra Tablets")
    assert not partner_stock.needs_prescription(["Cough & Cold"], "Dr. Koff Lozenges")


def test_store_readers_turn_store_data_into_medicines(monkeypatch):
    class Response:
        def __init__(self, data, headers=None):
            self.data = data
            self.headers = headers or {}

        def json(self):
            return self.data

    woo_item = {
        "id": 77,
        "name": "Rupataget 1 mg Oral Solution 60&#8217;s",
        "prices": {"price": "185", "currency_minor_unit": 0},
        "is_in_stock": True,
        "stock_availability": {"text": "4 in stock"},
        "categories": [{"name": "Bacterial Infection"}],
        "permalink": "https://medlife.example/product/rupataget/",
        "images": [],
    }
    shopify_item = {
        "title": "Dr. Koff Lozenges",
        "handle": "dr-koff",
        "product_type": "Cough & Cold",
        "tags": [],
        "images": [{"src": "https://cdn.example/koff.jpg"}],
        "variants": [
            {"id": 5, "title": "Orange", "price": "120.00", "available": True},
            {"id": 6, "title": "Honey", "price": "120.00", "available": False},
        ],
    }
    answers = {
        "wp-json": Response([woo_item], {"x-wp-totalpages": "1"}),
        "products.json": Response({"products": [shopify_item]}),
    }
    def fake_get(url, params=None):
        return next(answer for path, answer in answers.items() if path in url)

    monkeypatch.setattr(partner_stock, "get", fake_get)
    monkeypatch.setattr(partner_stock, "PAGE_PAUSE_SECONDS", 0)

    [woo] = partner_stock.woocommerce_products("https://medlife.example")
    assert woo == {
        "external_id": "77",
        "name": "Rupataget 1 mg Oral Solution 60’s",
        "price": 185,
        "stock": 4,
        "requires_prescription": True,
        "source_url": "https://medlife.example/product/rupataget/",
        "image": None,
        "food": False,
    }
    orange, honey = partner_stock.shopify_products("https://abbasi.example")
    assert orange["name"] == "Dr. Koff Lozenges (Orange)"
    assert (orange["price"], orange["stock"]) == (120, 20)
    assert honey["stock"] == 0
    assert orange["source_url"] == "https://abbasi.example/products/dr-koff"
    assert orange["requires_prescription"] is False


# ---- Partner accounts ----


def test_add_partners_is_safe_to_run_twice(db):
    make_user(db, "admin", "admin@example.com")
    added = add_partners(db)
    assert len(added) == len(DOCTORS) + len(PHARMACIES)
    assert add_partners(db) == []

    doctors = db.scalars(select(DoctorProfile)).all()
    assert {d.approval_status for d in doctors} == {"approved"}
    assert all(d.availability and d.clinics for d in doctors)
    online = db.scalars(select(PharmacyProfile).where(PharmacyProfile.website.is_not(None))).all()
    assert {p.pharmacy_name for p in online} == {"Medlife Pharmacies & Clinics", "Abbasi Medicos"}


def test_partner_doctors_can_be_booked(client, db):
    make_user(db, "admin", "admin@example.com")
    add_partners(db)
    cards = client.get("/api/doctors", params={"specialty": "Urologist"}).json()
    assert [card["full_name"] for card in cards] == ["Dr. Rizwan Ahmed"]
    assert cards[0]["next_open_slot"] is not None


def test_partner_pharmacy_without_a_licence_works(client, db):
    from conftest import auth

    admin = make_user(db, "admin", "admin@example.com")
    add_partners(db)
    medlife = db.scalar(
        select(PharmacyProfile).where(PharmacyProfile.website == "https://medlife.pk")
    )
    assert medlife.license_number is None

    profile = client.get("/api/pharmacy/profile", headers=auth(medlife.user))
    assert profile.status_code == 200 and profile.json()["license_number"] is None
    listed = client.get(
        "/api/admin/pharmacies", params={"status": "approved"}, headers=auth(admin)
    )
    assert listed.status_code == 200
    assert None in [pharmacy["license_number"] for pharmacy in listed.json()]
