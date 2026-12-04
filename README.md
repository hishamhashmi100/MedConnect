# MedConnect PK

MedConnect PK is a web platform where patients in Pakistan can find verified doctors and book real,
open appointment slots, either at the clinic or as a home visit. Karachi is the pilot city. It is our
final year project for BS Computer Science at SZABIST Karachi.

Team: Syed Hisham Ali Hashmi and Muhammad Mustafa Giani.
Supervisor: Dr. Husnain Mansoor.

## What this build includes (FYP-I)

- **Sign up and log in** for patients, doctors and pharmacies, with a 6-digit email code (OTP) to
  verify the email address and to reset a forgotten password. Patients log in on the Patient tab;
  doctors and pharmacies on the Provider tab. "Remember me" keeps you logged in.
- **Doctor onboarding:** doctors give their specialty, PMDC number and experience on the sign up form.
  After verifying their email they add each clinic or hospital they work at (name, area, address and
  the fee there) and can turn on home visits with their own fee. Then they set an appointment length
  and weekly hours, where each time block is at one of their clinics or for home visits. Changing the
  PMDC number or specialty sends the profile back for review.
- **Admin approval:** an admin reviews each doctor and pharmacy and approves or rejects them with a
  reason. Only approved providers are visible to patients. The admin page also shows live platform
  counts, including medicine orders this month.
- **Doctor search:** filter by specialty, symptom and consultation type, search by name, clinic or area, and sort
  by earliest available slot, fee or experience. Each doctor shows their next open slot.
- **Booking:** pick a clinic (or a home visit), then a day in the next 14 days and an open slot there.
  The fee shown is the one for that place. Home visits take an address. The same
  slot can never be booked twice, and a patient can't hold two appointments at the same time.
  Patients can reschedule or cancel upcoming appointments.
- **Patient dashboard:** upcoming appointments, a countdown to the next one, and a full list split into
  upcoming, past and cancelled.
- **Doctor dashboard:** today's, this week's and upcoming counts, the appointment list, marking
  visits as completed, and cancelling a booking with a reason the patient can see. Saving new weekly
  hours lists any bookings that fall outside them.
- **Pharmacies:** a pharmacy signs up with its name, drug sale licence number and address, and once
  approved lists medicines with price, stock and whether a prescription is needed. It can change
  prices and stock, hide medicines, and sees what is running low.
- **Medicine orders:** patients search medicines from approved pharmacies, fill a cart (from one
  pharmacy at a time, saved to their account) and check out with a delivery address, cash on
  delivery. Medicines that need a prescription need an uploaded JPG, PNG or PDF (up to 5 MB), which
  only the patient and that pharmacy can open. Stock is checked again and reduced when the order is
  placed, and each item keeps the price it was ordered at.
- **Order tracking:** the pharmacy moves each order from Confirmed to Preparing, Out for Delivery
  and Delivered, one stage at a time, and the patient sees the progress on My Orders.
- **Photos (optional):** anyone can add a profile photo by clicking their picture in the sidebar
  (doctors and pharmacies can also do it on their profile page), and pharmacies can add a photo of
  each medicine. Patients see doctors' photos on the doctor list and medicine photos in the
  catalogue and cart. Without a photo, initials are shown as before.
- **Search as you type:** the medicine search and the doctor search in the top bar update the
  results with each letter, matching the start of a word, so "p" finds Panadol but not "capsules".
  The doctor filters (specialty, symptom, visit type) apply with the "Apply filters" button.
- **Form checks:** every form checks its fields as you fill it in and shows the problem under the field.

Equipment rental, caretakers, the AI health assistant, health records, reminders and promo codes
are planned for FYP-II. The database already has
all 22 tables from our ERD; the tables for these later features are created empty.

## Tech stack

- Frontend: React 19 (Vite), JavaScript, Tailwind CSS 4, React Router, Axios, lucide-react icons
- Backend: FastAPI, SQLAlchemy 2, Pydantic 2, Uvicorn
- Database: PostgreSQL 17
- Auth: JWT, bcrypt password hashing, email OTP over Gmail SMTP

## Project layout

```
backend/
  app/
    main.py          FastAPI app, CORS, routers
    models.py        all database tables
    schemas.py       request and response shapes
    security.py      passwords, tokens, role checks
    slots.py         turns weekly hours into bookable slots
    constants.py     specialties, symptoms, cities
    prescriptions.py checks, stores and serves uploaded prescriptions
    images.py        checks and stores optional profile and medicine photos
    search.py        matches search text against the start of words
    routers/         auth, meta, doctor, doctors, appointments, admin,
                     pharmacy, medicines, cart, orders
  seed.py            demo data
  tests/             automated API tests (pytest)
frontend/
  src/
    api/client.js    Axios setup
    context/         logged-in user
    components/      shared UI pieces
    pages/           auth, patient, doctor, pharmacy and admin pages
design/              screen designs
```

## Running it

See [SETUP.md](SETUP.md) for setup, demo logins and how to run the tests.
