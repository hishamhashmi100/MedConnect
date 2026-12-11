"""Reads the stock of partner pharmacies from their own online stores.

Two of our partner pharmacies sell online: Medlife runs a WooCommerce store and Abbasi Medicos
a Shopify store. Both publish their catalogue as JSON (the same data their shop pages show), so
each sync reads every product with its name, price and availability, and updates that
pharmacy's medicines here:

- a product seen for the first time is added
- a product seen before gets its current name, price, stock and photo
- a product that is no longer on the website, or is out of stock there, gets stock 0, so
  patients stop seeing it (it is kept, because past orders point to it)

Medicines the pharmacy adds itself in MedConnect are never touched. The sync runs in the
background every PARTNER_SYNC_MINUTES (see config.py), and by hand with:
    python sync_stock.py
"""

import asyncio
import html
import logging
import re
import time
from datetime import datetime, timedelta
from urllib.parse import urlparse

import httpx
from sqlalchemy import select

from app.config import settings
from app.database import SessionLocal
from app.models import Medicine, PharmacyProfile

# Shown in the API console next to the other server messages
log = logging.getLogger("uvicorn.error")

USER_AGENT = "MedConnectPK-StockSync/1.0 (partner pharmacy catalogue sync)"
# Pause between pages, so a sync never puts real load on a partner's website
PAGE_PAUSE_SECONDS = 1.5
PAGE_SIZE = {"woocommerce": 100, "shopify": 250}
# Shopify only says whether a product is available, not how many are left
STOCK_WHEN_COUNT_UNKNOWN = 20
NAME_MAX = 150

# Category or tag words that mean a medicine is sold on prescription. The stores don't mark
# prescription medicines, so this is a best guess for new products; the pharmacy can change it
# afterwards and the sync keeps its choice.
PRESCRIPTION_WORDS = [
    "antibiotic",
    "bacterial infection",
    "injection",
    "cardiac",
    "cardio-vascular",
    "central nervous",
    "brain related",
    "anti-cancer",
    "cancer therapy",
    "anti-parkinson",
    "alzheimer",
    "dementia",
    "angina",
    "blood clot",
    "epilep",
    "seizure",
    "psychiatr",
    "depression",
    "diabetes",
    "hypertension",
    "cholesterol",
    "thyroid",
    "hormone",
    "steroid",
    "anesthesia",
    "antiviral",
    "tuberculosis",
    "prescription",
]


# Words in a product name that mean it is given by injection or drip, which always needs a
# prescription, even when the store didn't put it in a category
PRESCRIPTION_NAME_WORDS = re.compile(
    r"\b(injection|inj|infusion|vial|ampoule|amp|i/v|im/iv)\b", re.IGNORECASE
)
# Placeholder products some stores keep, which aren't real medicines
JUNK_NAMES = {"nill", "nil", "test", "test product", "sample"}
# Some partner stores also sell snacks and drinks, which don't belong in a medicine catalogue.
# Baby food and nutrition supplements are kept.
FOOD_WORDS = [
    "beverage",
    "biscuit",
    "cake",
    "candies",
    "candy",
    "chips",
    "chocolate",
    "coffee",
    "bubble gum",
    "confectionary",
    "snack",
    "juice",
    "soft drink",
]


def is_food(labels):
    text = " ".join(label.lower() for label in labels)
    return any(word in text for word in FOOD_WORDS)


class SyncError(Exception):
    pass


def store_kind(website):
    """Which kind of store a website is, from a quick look at its home page."""
    page = get(website).text.lower()
    if "cdn.shopify.com" in page:
        return "shopify"
    if "woocommerce" in page or "wp-content" in page:
        return "woocommerce"
    raise SyncError(f"{website} is not a WooCommerce or Shopify store")


def get(url, params=None):
    # A few tries with a growing wait, for the "too many requests" answers stores give
    for attempt in range(4):
        try:
            response = httpx.get(
                url,
                params=params,
                headers={"User-Agent": USER_AGENT, "Accept": "application/json, text/html"},
                timeout=30,
                follow_redirects=True,
            )
        except httpx.HTTPError as error:
            if attempt == 3:
                raise SyncError(f"Could not reach {url}: {error}") from error
        else:
            if response.status_code == 200:
                return response
            if response.status_code not in (429, 500, 502, 503, 504) or attempt == 3:
                raise SyncError(f"{url} answered {response.status_code}")
            retry_after = response.headers.get("retry-after", "")
            wait = int(retry_after) if retry_after.isdigit() else 10 * (attempt + 1)
            time.sleep(min(wait, 60))
            continue
        time.sleep(5 * (attempt + 1))
    raise SyncError(f"Could not read {url}")


def clean_name(name):
    name = " ".join(html.unescape(name).split())
    return name[:NAME_MAX]


def needs_prescription(labels, name=""):
    text = " ".join(label.lower() for label in labels)
    return any(word in text for word in PRESCRIPTION_WORDS) or bool(
        PRESCRIPTION_NAME_WORDS.search(name)
    )


def stock_from_text(text, in_stock):
    """WooCommerce says "4 in stock" when it tracks the count, or just "In stock"."""
    if not in_stock:
        return 0
    match = re.search(r"(\d+)\s+in stock", text or "", re.IGNORECASE)
    return int(match.group(1)) if match else STOCK_WHEN_COUNT_UNKNOWN


def woocommerce_products(website):
    """Every product of a WooCommerce store, from its public Store API."""
    url = website.rstrip("/") + "/wp-json/wc/store/v1/products"
    page = 1
    while True:
        response = get(url, {"per_page": PAGE_SIZE["woocommerce"], "page": page})
        items = response.json()
        for item in items:
            price = int(item["prices"]["price"] or 0) // 10 ** int(
                item["prices"].get("currency_minor_unit") or 0
            )
            labels = [html.unescape(c["name"]) for c in item.get("categories", [])]
            yield {
                "external_id": str(item["id"]),
                "name": clean_name(item["name"]),
                "price": price,
                "food": is_food(labels),
                "stock": stock_from_text(
                    item.get("stock_availability", {}).get("text"), item["is_in_stock"]
                ),
                "requires_prescription": needs_prescription(labels, item["name"]),
                "source_url": item.get("permalink"),
                "image": item["images"][0]["src"] if item.get("images") else None,
            }
        total_pages = int(response.headers.get("x-wp-totalpages", page))
        if page >= total_pages or not items:
            return
        page += 1
        time.sleep(PAGE_PAUSE_SECONDS)


def shopify_products(website):
    """Every product of a Shopify store, from its public products.json."""
    base = website.rstrip("/")
    page = 1
    while True:
        items = get(f"{base}/products.json", {"limit": PAGE_SIZE["shopify"], "page": page}).json()[
            "products"
        ]
        for item in items:
            labels = [item.get("product_type") or "", *item.get("tags", [])]
            image = item["images"][0]["src"] if item.get("images") else None
            # Each size or pack of a product is a variant with its own price
            variants = item.get("variants", [])
            for variant in variants:
                name = item["title"]
                if len(variants) > 1 and variant.get("title") not in (None, "", "Default Title"):
                    name = f"{name} ({variant['title']})"
                yield {
                    "external_id": str(variant["id"]),
                    "name": clean_name(name),
                    "price": round(float(variant.get("price") or 0)),
                    "food": is_food(labels),
                    "stock": STOCK_WHEN_COUNT_UNKNOWN if variant.get("available") else 0,
                    "requires_prescription": needs_prescription(labels, name),
                    "source_url": f"{base}/products/{item['handle']}",
                    "image": image,
                }
        if len(items) < PAGE_SIZE["shopify"]:
            return
        page += 1
        time.sleep(PAGE_PAUSE_SECONDS)


READERS = {"woocommerce": woocommerce_products, "shopify": shopify_products}


def sync_pharmacy(db, pharmacy, kind=None):
    """Brings one pharmacy's medicines in line with its website. Returns a short summary."""
    kind = kind or store_kind(pharmacy.website)
    products = {}
    for product in READERS[kind](pharmacy.website):
        # Free items, gifts, placeholder products and food aren't sold here
        if (
            product["price"] > 0
            and product["name"].lower() not in JUNK_NAMES
            and not product.get("food")
        ):
            products[product["external_id"]] = product

    existing = {
        medicine.external_id: medicine
        for medicine in db.scalars(
            select(Medicine).where(
                Medicine.pharmacy_id == pharmacy.id, Medicine.external_id.is_not(None)
            )
        )
    }
    added = updated = gone = 0
    for external_id, product in products.items():
        medicine = existing.get(external_id)
        if medicine is None:
            # Products that were never in stock aren't worth adding
            if product["stock"] == 0:
                continue
            db.add(
                Medicine(
                    pharmacy_id=pharmacy.id,
                    external_id=external_id,
                    name=product["name"],
                    price=product["price"],
                    stock=product["stock"],
                    requires_prescription=product["requires_prescription"],
                    source_url=product["source_url"],
                    remote_image_url=product["image"],
                )
            )
            added += 1
        else:
            medicine.name = product["name"]
            medicine.price = product["price"]
            medicine.stock = product["stock"]
            medicine.source_url = product["source_url"]
            medicine.remote_image_url = product["image"]
            updated += 1
    for external_id, medicine in existing.items():
        if external_id not in products and medicine.stock != 0:
            medicine.stock = 0
            gone += 1

    pharmacy.last_synced_at = datetime.now()
    db.commit()
    host = urlparse(pharmacy.website).netloc
    in_stock = sum(1 for product in products.values() if product["stock"] > 0)
    return (
        f"{pharmacy.pharmacy_name} ({host}, {kind}): {len(products)} products, "
        f"{in_stock} in stock; {added} added, {updated} updated, {gone} no longer listed"
    )


def sync_all(due_only=False):
    """Syncs every approved pharmacy that has a website. One failing store doesn't stop the rest.

    With due_only, a pharmacy synced less than PARTNER_SYNC_MINUTES ago is skipped, so
    restarting the API doesn't read every website again.
    """
    results = []
    with SessionLocal() as db:
        query = select(PharmacyProfile).where(
            PharmacyProfile.website.is_not(None),
            PharmacyProfile.approval_status == "approved",
        )
        if due_only:
            due = datetime.now() - timedelta(minutes=settings.partner_sync_minutes)
            query = query.where(
                (PharmacyProfile.last_synced_at.is_(None)) | (PharmacyProfile.last_synced_at < due)
            )
        pharmacies = db.scalars(query).all()
        for pharmacy in pharmacies:
            try:
                results.append(sync_pharmacy(db, pharmacy))
            except Exception as error:  # noqa: BLE001 - logged and the next store is tried
                db.rollback()
                results.append(f"{pharmacy.pharmacy_name}: not synced ({error})")
    for line in results:
        log.info(line)
    return results


# How often the background task looks for pharmacies that are due a sync
CHECK_EVERY_SECONDS = 5 * 60


async def sync_forever():
    """Runs in the background while the API is up (started in main.py)."""
    while True:
        try:
            # The sync makes slow web requests, so it runs outside the event loop
            await asyncio.to_thread(sync_all, True)
        except Exception:  # noqa: BLE001 - the next run tries again
            log.exception("Partner stock sync failed")
        await asyncio.sleep(CHECK_EVERY_SECONDS)
