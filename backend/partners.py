"""Adds our partner doctors and pharmacies, the ones who signed an MOU with MedConnect PK.

Run from the backend folder (safe to run again, it only adds who isn't there yet):
    python partners.py

seed.py also runs this, so the partners are there after a reset.

Every partner gets an approved account with a login of our own (@example.com, so no email
ever goes to them from a test) and the demo password. Details the MOUs didn't give are
placeholders, marked "To be confirmed" below, until each partner confirms them; a partner can
then fix them by logging in, or we change them here.

Medlife and Abbasi Medicos have online stores, so their medicines come from their websites
(see app/partner_stock.py). Sky Medicos and Clifton Medico have no website yet, so they start
with a list of common medicines that they can change from their own login.
"""

from datetime import datetime, time

from sqlalchemy import select

from app.database import Base, SessionLocal, add_new_columns, engine
from app.models import Availability, Clinic, DoctorProfile, Medicine, PharmacyProfile, User
from app.security import hash_password

PASSWORD = "demo1234"
ADMIN_EMAIL = "admin@example.com"

# Days of the week as the app stores them: Monday is 0
MON, TUE, WED, THU, FRI, SAT = range(6)

# ---- Doctors (MOUs of 7, 10 and 11 October and 1 December 2026) ----
# Specialties come from the MOUs. PMDC numbers, experience, fees, hours and Mariya
# Moochhala's clinic address are placeholders until the doctors confirm them.
DOCTORS = [
    {
        "name": "Syeda Hamna Kazmi",
        "email": "hamna.kazmi@example.com",
        "specialty": "Radiologist",
        "pmdc": "41275-P",
        "experience": 6,
        "clinic": (
            "Karachi X-Rays",
            "M.A. Jinnah Road",
            "296 M.A. Jinnah Road, Opp. Quaid's Mazar, Karachi",
            2500,
        ),
        "days": [MON, WED, FRI],
        "hours": ("10:00", "14:00"),
    },
    {
        "name": "Syeda Aysha Jeelani",
        "email": "aysha.jeelani@example.com",
        "specialty": "General Physician",
        "pmdc": "52864-P",
        "experience": 8,
        "clinic": (
            "Aga Khan University Hospital",
            "Stadium Road",
            "Aga Khan University Hospital, Stadium Road, Karachi",
            3000,
        ),
        "days": [MON, TUE, WED, THU],
        "hours": ("16:00", "20:00"),
    },
    {
        "name": "Dr. Rizwan Ahmed",
        "email": "rizwan.ahmed@example.com",
        "specialty": "Urologist",
        "pmdc": "36109-S",
        "experience": 12,
        "clinic": (
            "Burhani Hospital",
            "Garikhata",
            "Burhani Hospital, Tayebjee Road, Garikhata, Karachi",
            3500,
        ),
        "days": [TUE, THU, SAT],
        "hours": ("18:00", "21:00"),
    },
    {
        "name": "Mariya Moochhala",
        "email": "mariya.moochhala@example.com",
        "specialty": "General Physician",
        "pmdc": "67420-P",
        "experience": 4,
        "clinic": (
            "Gulshan Family Clinic",
            "Gulshan-e-Iqbal",
            "Plot 12, Block 13-D, Gulshan-e-Iqbal, Karachi",
            1500,
        ),
        "days": [MON, TUE, WED, THU, FRI, SAT],
        "hours": ("11:00", "15:00"),
    },
]

# ---- Pharmacies (MOUs of 7 October 2026) ----
COMMON_MEDICINES = [
    ("Panadol 500mg (20 tablets)", 70, False),
    ("Panadol Extra (20 tablets)", 110, False),
    ("Brufen 400mg (20 tablets)", 120, False),
    ("Ponstan 500mg (20 tablets)", 170, False),
    ("Disprin (10 tablets)", 30, False),
    ("Calpol Syrup 120ml", 150, False),
    ("Arinac Forte (10 tablets)", 120, False),
    ("Zyrtec 10mg (10 tablets)", 220, False),
    ("Gaviscon Liquid 120ml", 390, False),
    ("Motilium 10mg (10 tablets)", 150, False),
    ("ORS sachet", 30, False),
    ("Surbex Z (30 tablets)", 650, False),
    ("CaC-1000 Plus (10 effervescent tablets)", 450, False),
    ("Dettol Antiseptic Liquid 250ml", 420, False),
    ("Augmentin 625mg (6 tablets)", 540, True),
    ("Amoxil 500mg (12 capsules)", 270, True),
    ("Flagyl 400mg (10 tablets)", 95, True),
    ("Risek 20mg (14 capsules)", 460, True),
    ("Glucophage 500mg (30 tablets)", 190, True),
    ("Concor 5mg (30 tablets)", 530, True),
    ("Ventolin Inhaler 100mcg", 660, True),
    # Pain and fever
    ("Panadol CF (20 tablets)", 130, False),
    ("Nims 100mg (10 tablets)", 90, False),
    ("Calpol 6+ Syrup 100ml", 170, False),
    ("Brufen Syrup 90ml", 140, False),
    ("Voltral Emulgel 20g", 360, False),
    ("Deep Heat Rub 35g", 450, False),
    # Cough, cold and allergy
    ("Rigix 10mg (10 tablets)", 200, False),
    ("Softin 10mg (10 tablets)", 180, False),
    ("Hydryllin Syrup 120ml", 120, False),
    ("Benadryl Syrup 120ml", 150, False),
    ("Corex D Syrup 120ml", 210, False),
    ("Tixylix Syrup 100ml", 260, False),
    ("Strepsils Honey and Lemon (24 lozenges)", 420, False),
    ("Otrivin 0.1% Nasal Spray", 260, False),
    ("Vicks VapoRub 25ml", 280, False),
    # Stomach
    ("Imodium 2mg (6 capsules)", 220, False),
    ("Buscopan 10mg (20 tablets)", 230, False),
    ("Mucaine Syrup 120ml", 230, False),
    ("Entamizole (10 tablets)", 120, False),
    ("Lacteol Forte Sachet", 70, False),
    ("Enterogermina 5ml (10 vials)", 950, False),
    ("Eno Fruit Salt Sachet", 25, False),
    ("Pedialyte Apple 500ml", 300, False),
    ("Duphalac Syrup 120ml", 450, False),
    # Vitamins and supplements
    ("Centrum (30 tablets)", 1450, False),
    ("Qalsan-D (30 tablets)", 430, False),
    ("Sangobion (20 capsules)", 380, False),
    ("Neurobion (30 tablets)", 300, False),
    ("Folic Acid 5mg (30 tablets)", 60, False),
    ("Vitamin C 500mg Chewable (30 tablets)", 280, False),
    # Skin and first aid
    ("Polyfax Ointment 20g", 290, False),
    ("Fucidin Cream 15g", 380, False),
    ("Canesten Cream 20g", 420, False),
    ("Betnovate Cream 20g", 110, True),
    ("Savlon Antiseptic Liquid 250ml", 360, False),
    ("Pyodine Solution 60ml", 150, False),
    ("Band-Aid Plasters (10 strips)", 120, False),
    ("Cotton Bandage 4 inch", 60, False),
    ("Clinical Thermometer (digital)", 450, False),
    # Eyes and ears
    ("Tears Naturale II Eye Drops 15ml", 520, False),
    ("Polyfax Eye Ointment 5g", 210, False),
    # Common prescription medicines
    ("Ciproxin 500mg (10 tablets)", 520, True),
    ("Klaricid 250mg (10 tablets)", 690, True),
    ("Cefspan 400mg (5 capsules)", 650, True),
    ("Nexum 40mg (14 tablets)", 520, True),
    ("Lipiget 10mg (10 tablets)", 320, True),
    ("Norvasc 5mg (20 tablets)", 520, True),
    ("Lowplat 75mg (14 tablets)", 260, True),
    ("Getryl 2mg (20 tablets)", 300, True),
    ("Montika 10mg (14 tablets)", 520, True),
]

PHARMACIES = [
    {
        "owner": "Bilal Shafiq Mufti",
        "email": "medlife.pharmacy@example.com",
        "name": "Medlife Pharmacies & Clinics",
        "area": "Karachi",
        "address": "Shop #07, Al Rehman Residency, Karachi",
        "website": "https://medlife.pk",
    },
    {
        "owner": "Muhammad Shehryar",
        "email": "abbasi.medicos@example.com",
        "name": "Abbasi Medicos",
        "area": "Clifton Block 9",
        "address": "Premier Arcade, opp. Naval Headquarters, Khaleeq-uz-Zaman Road, Gizri, Karachi",
        "website": "https://www.abbasimedicos.com",
    },
    {
        "owner": "Asad Abbas",
        "email": "sky.medicos@example.com",
        "name": "Sky Medicos",
        "area": "DHA Phase 7",
        "address": "Shop #3, Plot #C-85, Khayaban-e-Jami, DHA Phase VII, Karachi",
        "medicines": COMMON_MEDICINES,
    },
    {
        "owner": "Sameer Ahmed",
        "email": "clifton.medico@example.com",
        "name": "Clifton Medico",
        "area": "DHA Phase 7",
        "address": "Plot No. 1, 18-C, Khayaban-e-Jami, Phase VII, DHA, Karachi",
        # A few rupees apart from Sky Medicos, as real shops are, so sorting by price matters
        "medicines": [(name, price + 5, rx) for name, price, rx in COMMON_MEDICINES],
    },
]

STARTER_STOCK = 50


def add_user(db, full_name, email, role):
    user = User(
        full_name=full_name,
        email=email,
        password_hash=hash_password(PASSWORD),
        role=role,
        is_verified=True,
    )
    db.add(user)
    return user


def add_partners(db):
    """Adds the partners that aren't there yet. Returns the names added."""
    reviewer = db.scalar(select(User).where(User.email == ADMIN_EMAIL))
    now = datetime.now()
    added = []

    for data in DOCTORS:
        if db.scalar(select(User).where(User.email == data["email"])):
            continue
        name, area, address, fee = data["clinic"]
        clinic = Clinic(name=name, area=area, address=address, fee=fee)
        profile = DoctorProfile(
            user=add_user(db, data["name"], data["email"], "doctor"),
            specialty=data["specialty"],
            pmdc_number=data["pmdc"],
            experience_years=data["experience"],
            city="Karachi",
            offers_home_visit=False,
            slot_minutes=30,
            approval_status="approved",
            submitted_at=now,
            reviewer=reviewer,
            reviewed_at=now,
            clinics=[clinic],
        )
        profile.availability = [
            Availability(
                clinic=clinic,
                day_of_week=day,
                start_time=time.fromisoformat(data["hours"][0]),
                end_time=time.fromisoformat(data["hours"][1]),
            )
            for day in data["days"]
        ]
        db.add(profile)
        added.append(data["name"])

    for data in PHARMACIES:
        if db.scalar(select(User).where(User.email == data["email"])):
            continue
        profile = PharmacyProfile(
            user=add_user(db, data["owner"], data["email"], "pharmacy"),
            pharmacy_name=data["name"],
            # Partners signed an MOU with us instead of applying, so no licence is on file
            license_number=None,
            city="Karachi",
            area=data["area"],
            address=data["address"],
            website=data.get("website"),
            approval_status="approved",
            submitted_at=now,
            reviewer=reviewer,
            reviewed_at=now,
        )
        profile.medicines = [
            Medicine(name=name, price=price, stock=STARTER_STOCK, requires_prescription=rx)
            for name, price, rx in data.get("medicines", [])
        ]
        db.add(profile)
        added.append(data["name"])

    db.commit()
    return added


def main():
    Base.metadata.create_all(bind=engine)
    add_new_columns()
    with SessionLocal() as db:
        added = add_partners(db)
    if added:
        print("Added:", ", ".join(added))
        print("Each partner logs in with the password:", PASSWORD)
        print("Run python sync_stock.py to read the online pharmacies' stock now.")
    else:
        print("All partners are already there.")


if __name__ == "__main__":
    main()
