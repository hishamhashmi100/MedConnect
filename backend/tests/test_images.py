"""Optional photos: profile photos for every account and photos of medicines."""

from app.config import settings
from conftest import PDF_FILE, PNG_FILE, auth, make_pharmacy, make_user

JPG_FILE = b"\xff\xd8\xff\xe0" + b"\x00" * 64
WEBP_FILE = b"RIFF\x24\x00\x00\x00WEBPVP8 " + b"\x00" * 32


def upload_avatar(client, user, content, name="me.png"):
    return client.put("/api/auth/me/avatar", files={"photo": (name, content)}, headers=auth(user))


def image_file(url):
    return settings.upload_path / "images" / url.removeprefix("/media/")


def test_accounts_have_no_photo_until_one_is_added(client, db):
    patient = make_user(db, "patient", "patient@example.com")
    me = client.get("/api/auth/me", headers=auth(patient)).json()
    assert me["avatar_url"] is None


def test_any_account_can_add_replace_and_remove_a_photo(client, db):
    doctor = make_user(db, "doctor", "doctor@example.com")

    first = upload_avatar(client, doctor, PNG_FILE)
    assert first.status_code == 200
    first_url = first.json()["avatar_url"]
    assert first_url.startswith("/media/avatars/") and first_url.endswith(".png")
    # The photo can be opened without logging in, so it shows on cards and in the sidebar
    assert client.get(first_url).content == PNG_FILE

    second = upload_avatar(client, doctor, JPG_FILE, name="new.jpg").json()["avatar_url"]
    assert second.endswith(".jpg")
    # The old file is cleaned up once the new one is saved
    assert not image_file(first_url).exists()
    assert image_file(second).exists()

    removed = client.delete("/api/auth/me/avatar", headers=auth(doctor))
    assert removed.json()["avatar_url"] is None
    assert not image_file(second).exists()


def test_webp_photos_are_accepted(client, db):
    patient = make_user(db, "patient", "patient@example.com")
    assert upload_avatar(client, patient, WEBP_FILE).json()["avatar_url"].endswith(".webp")


def test_only_small_images_are_accepted(client, db):
    patient = make_user(db, "patient", "patient@example.com")
    message = "Please choose a JPG, PNG or WebP image up to 2 MB"

    # A PDF renamed to .png is still a PDF
    renamed = upload_avatar(client, patient, PDF_FILE, name="photo.png")
    assert renamed.status_code == 400
    assert renamed.json()["detail"] == message

    too_big = upload_avatar(client, patient, PNG_FILE + b"\x00" * (2 * 1024 * 1024))
    assert too_big.status_code == 400
    assert upload_avatar(client, patient, b"").status_code == 400
    assert client.get("/api/auth/me", headers=auth(patient)).json()["avatar_url"] is None


def test_doctor_photo_shows_on_the_doctor_list(client, db):
    from datetime import time

    from app.models import Availability, Clinic, DoctorProfile

    doctor = make_user(db, "doctor", "doctor@example.com", name="Ayesha Khan")
    profile = DoctorProfile(
        user=doctor,
        specialty="General Physician",
        pmdc_number="12345-P",
        experience_years=5,
        approval_status="approved",
    )
    db.add(profile)
    db.flush()
    clinic = Clinic(
        doctor_id=profile.id,
        name="Care Clinic",
        area="Clifton",
        address="Block 5, Clifton, Karachi",
        fee=1500,
    )
    db.add(clinic)
    db.flush()
    for day in range(7):
        db.add(
            Availability(
                doctor_id=profile.id,
                clinic_id=clinic.id,
                day_of_week=day,
                start_time=time(9),
                end_time=time(17),
            )
        )
    db.commit()

    patient = make_user(db, "patient", "patient@example.com")
    before = client.get("/api/doctors", headers=auth(patient)).json()
    assert before[0]["avatar_url"] is None

    url = upload_avatar(client, doctor, PNG_FILE).json()["avatar_url"]
    after = client.get("/api/doctors", headers=auth(patient)).json()
    assert after[0]["avatar_url"] == url


def test_pharmacy_adds_and_removes_a_medicine_photo(client, db):
    user, profile = make_pharmacy(
        db, "pharmacy@example.com", "DSL-1001", medicines=[("Panadol", 35, 50, False)]
    )
    medicine = profile.medicines[0].id
    path = f"/api/pharmacy/medicines/{medicine}/image"

    listed = client.get("/api/medicines").json()
    assert listed[0]["image_url"] is None

    added = client.put(path, files={"photo": ("pack.png", PNG_FILE)}, headers=auth(user))
    assert added.status_code == 200
    url = added.json()["image_url"]
    assert url.startswith("/media/medicines/")
    # Patients see the photo in the catalogue
    assert client.get("/api/medicines").json()[0]["image_url"] == url

    removed = client.delete(path, headers=auth(user))
    assert removed.json()["image_url"] is None
    assert not image_file(url).exists()


def test_pharmacy_cannot_change_another_pharmacys_medicine_photo(client, db):
    _, profile = make_pharmacy(
        db, "one@example.com", "DSL-1001", medicines=[("Panadol", 35, 50, False)]
    )
    other, _ = make_pharmacy(db, "two@example.com", "DSL-1002")
    response = client.put(
        f"/api/pharmacy/medicines/{profile.medicines[0].id}/image",
        files={"photo": ("pack.png", PNG_FILE)},
        headers=auth(other),
    )
    assert response.status_code == 404


def test_prescriptions_are_not_reachable_through_media(client, db):
    prescriptions = settings.upload_path / "prescriptions"
    prescriptions.mkdir(parents=True, exist_ok=True)
    (prescriptions / "secret.pdf").write_bytes(PDF_FILE)
    for path in ("/media/prescriptions/secret.pdf", "/media/../prescriptions/secret.pdf"):
        assert client.get(path).status_code == 404
