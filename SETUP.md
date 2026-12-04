# Setup

How we run MedConnect PK on a Windows machine for development.

## What you need

- Python 3.11 or newer (we use 3.15)
- Node.js 20 or newer (we use 24)
- PostgreSQL 17, running on port 5432

On our machine PostgreSQL is installed at `D:\postgres` and its `bin` folder is not on PATH,
so the commands below use the full path. Change it if yours is somewhere else.

## 1. Create the database

```
D:\postgres\bin\createdb.exe -U postgres -h localhost medconnect
```

It asks for the `postgres` user's password.

## 2. Backend

```
cd backend
py -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
```

Create a file called `.env` in the `backend` folder with these lines:

```
DATABASE_URL=postgresql+psycopg2://postgres:your_db_password@localhost:5432/medconnect
FRONTEND_URL=http://localhost:5173
JWT_SECRET=change_me_to_a_long_random_string
JWT_EXPIRE_MINUTES=1440
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=
SMTP_PASSWORD=
DEMO_MODE=true
UPLOAD_DIR=uploads
```

Then fill it in:

- `DATABASE_URL`: put the real database password in it.
- `JWT_SECRET`: any long random string. Generate one with
  `python -c "import secrets; print(secrets.token_hex(32))"`.
- `SMTP_USER` and `SMTP_PASSWORD`: a Gmail address and a Gmail app password (Google Account, then
  Security, then 2-Step Verification, then App passwords). If you leave `SMTP_USER` empty, OTP codes are
  printed in the backend terminal instead of being emailed, which is fine for development.
  If sign up says "We could not send the verification email right now" and the backend terminal shows
  `Username and Password not accepted`, the app password was revoked (this happens when the Google
  password changes). Make a new app password and put it in `SMTP_PASSWORD`.

The backend creates any missing tables on startup, but it does not add new columns to tables that
already exist. If your database was made by an older version, run `python seed.py --reset` (this
wipes it and fills it with demo data again).

Then start the API:

```
uvicorn app.main:app --reload
```

The API runs on http://localhost:8000. Check http://localhost:8000/api/health, which should return
`{"status": "ok", "database": "ok"}`. The interactive API docs are at http://localhost:8000/docs.

We install plain `uvicorn`, not `uvicorn[standard]`. The extras pull in `pyyaml`, which has no
ready-made wheel for Python 3.15 yet and needs a C compiler to build.

## 3. Frontend

In a second terminal:

```
cd frontend
npm install
npm run dev
```

Before the first `npm run dev`, create `frontend\.env` with:

```
VITE_API_URL=http://localhost:8000/api
VITE_DEMO_MODE=true
```

The app runs on http://localhost:5173. `VITE_API_URL` in `frontend\.env` points it at the backend.

## 4. Demo data

The backend creates its tables when it starts, so there is no migration step. To fill the database
with demo doctors, patients and appointments, run this from the `backend` folder (with the venv active):

```
python seed.py --reset
```

`--reset` drops every table first, so it also wipes any accounts you made by hand. Without it, the
script only adds the demo data if it isn't there yet. Appointment dates are worked out from the day you
run it, so run it again before a demo to get fresh upcoming appointments.

It adds 12 approved doctors in Karachi (one or more for every specialty), 1 doctor waiting for
approval, 2 approved pharmacies with their medicines, 1 pharmacy waiting for approval, a few medicine
orders at different stages, 3 patients and an admin. Ahmed Raza's cart already has a medicine in it.
Every demo account uses the password `demo1234`:

| Role | Email |
|---|---|
| Patient (Ahmed Raza) | ahmed.raza@example.com |
| Doctor (Dr. Ayesha Siddiqui, approved) | ayesha.siddiqui@example.com |
| Doctor (Dr. Mariam Akhtar, pending) | mariam.akhtar@example.com |
| Pharmacy (Clifton Care Pharmacy, approved) | clifton.pharmacy@example.com |
| Pharmacy (Gulshan Medicos, approved) | gulshan.pharmacy@example.com |
| Pharmacy (Nazimabad Medical Store, pending) | nazimabad.pharmacy@example.com |
| Admin | admin@example.com |

Doctors and pharmacies log in on the Provider tab.

Admin accounts are never created through the app; this script is the only way to get one.

With `DEMO_MODE=true` (backend) and `VITE_DEMO_MODE=true` (frontend), the login and register pages show
an "Explore the patient demo" link that logs straight in as Ahmed Raza.

## 5. Tests

The backend has automated tests for the pharmacy module (sign up, approval, catalogue, cart,
checkout with prescriptions, order stages). They use their own database, `medconnect_test` (the
name in `DATABASE_URL` with `_test` added), which they create if it is missing and empty before
every test, so your development data is never touched. From the `backend` folder:

```
pip install pytest httpx
python -m pytest
```

Set `TEST_DATABASE_URL` to use a different test database.

## Environment variables

| File | Variable | What it is |
|---|---|---|
| `backend/.env` | `DATABASE_URL` | PostgreSQL connection string |
| `backend/.env` | `FRONTEND_URL` | Allowed origin for CORS |
| `backend/.env` | `JWT_SECRET` | Secret used to sign login tokens |
| `backend/.env` | `JWT_EXPIRE_MINUTES` | How long a login lasts (default 1440, one day) |
| `backend/.env` | `SMTP_HOST`, `SMTP_PORT` | Mail server, `smtp.gmail.com` and `587` for Gmail |
| `backend/.env` | `SMTP_USER`, `SMTP_PASSWORD` | Gmail address and app password used to send OTP emails |
| `backend/.env` | `DEMO_MODE` | `true` turns on the one-click demo patient login |
| `backend/.env` | `UPLOAD_DIR` | Folder for uploaded prescriptions and photos (default `uploads`, inside `backend`). Photos in `uploads/images` are served at `/media`; prescriptions are never served there |
| `frontend/.env` | `VITE_API_URL` | Base URL of the backend API |
| `frontend/.env` | `VITE_DEMO_MODE` | `true` shows the "Explore the patient demo" link |

`.env` files are never committed, because they hold passwords and secrets. The `backend/uploads`
folder isn't committed either, since it holds patients' prescriptions and uploaded photos.
